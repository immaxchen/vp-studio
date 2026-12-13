import { CONTROL_REGISTRY, FORM_EVENTS } from '../controls/registry';
import { getIntrospectedMembers, POPULAR_PACKAGES } from '../runtime/packageManager';
import { useProjectStore } from '../store/useProjectStore';
import { formatPythonCode } from './pythonFormatter';

const MONACO_CDN_BASE = 'https://cdn.jsdelivr.net/npm/monaco-editor@0.52.2/min/vs';

let monacoLoadPromise: Promise<any> | null = null;
let providersRegistered = false;

export interface ExtractedSymbol {
  name: string;
  kind: 'variable' | 'function' | 'module';
  detail: string;
}

const PYTHON_BUILTINS: Array<{ name: string; detail: string; snippet?: string }> = [
  { name: 'print', detail: 'print(*objects) — write to Output Console', snippet: 'print(${1})' },
  { name: 'len', detail: 'len(obj) -> int', snippet: 'len(${1})' },
  { name: 'range', detail: 'range(stop) or range(start, stop, step)', snippet: 'range(${1})' },
  { name: 'str', detail: 'str(obj) -> str', snippet: 'str(${1})' },
  { name: 'int', detail: 'int(x) -> int', snippet: 'int(${1})' },
  { name: 'float', detail: 'float(x) -> float', snippet: 'float(${1})' },
  { name: 'round', detail: 'round(number, ndigits=None)', snippet: 'round(${1})' },
  { name: 'abs', detail: 'abs(x)', snippet: 'abs(${1})' },
  { name: 'min', detail: 'min(iterable)', snippet: 'min(${1})' },
  { name: 'max', detail: 'max(iterable)', snippet: 'max(${1})' },
  { name: 'sum', detail: 'sum(iterable)', snippet: 'sum(${1})' },
  { name: 'sorted', detail: 'sorted(iterable)', snippet: 'sorted(${1})' },
  { name: 'enumerate', detail: 'enumerate(iterable)', snippet: 'enumerate(${1})' },
  { name: 'zip', detail: 'zip(*iterables)', snippet: 'zip(${1})' },
  { name: 'list', detail: 'list(iterable)' },
  { name: 'dict', detail: 'dict(**kwargs)' },
  { name: 'True', detail: 'bool constant' },
  { name: 'False', detail: 'bool constant' },
  { name: 'None', detail: 'None constant' },
];

const IGNORED_WORDS = new Set([
  'form', 'app', 'alert', 'confirm', 'prompt', 'sleep', 'self', 'cls',
  'if', 'elif', 'else', 'for', 'while', 'def', 'async', 'await', 'class',
  'return', 'pass', 'break', 'continue', 'import', 'from', 'as', 'in',
  'not', 'and', 'or', 'is', 'try', 'except', 'finally', 'with', 'global',
  'nonlocal', 'lambda', 'yield', 'raise', 'assert', 'del', 'True', 'False', 'None',
]);

/**
 * Determines whether the cursor at the end of `linePrefix` is in normal Python code,
 * inside an f-string `{...}` interpolation, or inside a plain string / comment.
 */
export function getLineCursorContext(linePrefix: string): 'code' | 'fstring-expr' | 'string-or-comment' {
  let i = 0;
  const len = linePrefix.length;
  let inQuote: string | null = null;
  let isFString = false;
  let braceDepth = 0;

  while (i < len) {
    const ch = linePrefix[i];

    if (!inQuote) {
      if (ch === '#') return 'string-or-comment';

      let prefixLen = 0;
      let nextIsF = false;
      if (/[fFrRbBuU]/.test(ch)) {
        const n1 = linePrefix[i + 1] ?? '';
        const n2 = linePrefix[i + 2] ?? '';
        if (n1 === '"' || n1 === "'") {
          prefixLen = 1;
          nextIsF = ch === 'f' || ch === 'F';
        } else if (/[fFrRbBuU]/.test(n1) && (n2 === '"' || n2 === "'")) {
          prefixLen = 2;
          nextIsF = ch === 'f' || ch === 'F' || n1 === 'f' || n1 === 'F';
        }
      }

      const qPos = i + prefixLen;
      const q = linePrefix[qPos];
      if (q === '"' || q === "'") {
        const isTriple = linePrefix[qPos + 1] === q && linePrefix[qPos + 2] === q;
        inQuote = isTriple ? q.repeat(3) : q;
        isFString = nextIsF;
        braceDepth = 0;
        i = qPos + inQuote.length;
        continue;
      }
      i += 1;
      continue;
    }

    // Inside a string literal
    if (ch === '\\') {
      i += 2;
      continue;
    }

    if (isFString) {
      if (ch === '{') {
        if (linePrefix[i + 1] === '{') {
          i += 2; // escaped {{
          continue;
        }
        braceDepth += 1;
        i += 1;
        continue;
      }
      if (ch === '}') {
        if (linePrefix[i + 1] === '}') {
          i += 2; // escaped }}
          continue;
        }
        braceDepth = Math.max(0, braceDepth - 1);
        i += 1;
        continue;
      }
    }

    if (braceDepth === 0) {
      if (inQuote.length === 3 && linePrefix.slice(i, i + 3) === inQuote) {
        inQuote = null;
        isFString = false;
        i += 3;
        continue;
      }
      if (inQuote.length === 1 && ch === inQuote) {
        inQuote = null;
        isFString = false;
        i += 1;
        continue;
      }
    }

    i += 1;
  }

  if (!inQuote) return 'code';
  if (isFString && braceDepth > 0) return 'fstring-expr';
  return 'string-or-comment';
}

/**
 * Extracts user-defined functions, parameters, variables, and imported names from Python source.
 */
export function extractPythonSymbols(code: string): ExtractedSymbol[] {
  const map = new Map<string, ExtractedSymbol>();
  const addSym = (name: string, kind: ExtractedSymbol['kind'], detail: string) => {
    const clean = name.trim();
    if (!clean || !/^[A-Za-z_][A-Za-z0-9_]*$/.test(clean) || IGNORED_WORDS.has(clean)) return;
    // Prefer function definition over variable if both seen
    const existing = map.get(clean);
    if (!existing || (existing.kind === 'variable' && kind === 'function')) {
      map.set(clean, { name: clean, kind, detail });
    }
  };

  const lines = code.split('\n');
  for (const rawLine of lines) {
    const line = rawLine.replace(/#.*$/, '').trim();
    if (!line) continue;

    // 1. Function definitions & parameters
    const defMatch = line.match(/^(?:async\s+)?def\s+([A-Za-z_][A-Za-z0-9_]*)\s*\(([^)]*)\)/);
    if (defMatch) {
      const fnName = defMatch[1];
      const rawParams = defMatch[2].trim();
      addSym(fnName, 'function', `def ${fnName}(${rawParams})`);
      if (rawParams) {
        for (const seg of rawParams.split(',')) {
          const pName = seg.replace(/^\*+/, '').split('=')[0].split(':')[0].trim();
          addSym(pName, 'variable', `parameter of ${fnName}()`);
        }
      }
      continue;
    }

    // 2. global / nonlocal declarations
    const globalMatch = line.match(/^(?:global|nonlocal)\s+(.+)$/);
    if (globalMatch) {
      for (const v of globalMatch[1].split(',')) {
        addSym(v, 'variable', 'global variable');
      }
      continue;
    }

    // 3. `for x, y in ...:`
    const forMatch = line.match(/^for\s+(.+?)\s+in\s+/);
    if (forMatch) {
      for (const v of forMatch[1].replace(/[()]/g, '').split(',')) {
        addSym(v, 'variable', 'loop variable');
      }
      continue;
    }

    // 4. `import foo` / `from mod import a, b`
    const fromImport = line.match(/^from\s+[A-Za-z0-9_.]+\s+import\s+(.+)$/);
    if (fromImport) {
      for (const seg of fromImport[1].split(',')) {
        const parts = seg.trim().split(/\s+as\s+/);
        addSym(parts[parts.length - 1], 'variable', 'imported symbol');
      }
      continue;
    }
    const plainImport = line.match(/^import\s+(.+)$/);
    if (plainImport) {
      for (const seg of plainImport[1].split(',')) {
        const parts = seg.trim().split(/\s+as\s+/);
        addSym(parts[parts.length - 1].split('.')[0], 'module', 'imported module');
      }
      continue;
    }

    // 5. `with ... as var:` or `except ... as err:`
    const asMatch = line.match(/^(?:with|except)\b.*\bas\s+([A-Za-z_][A-Za-z0-9_]*)\s*:/);
    if (asMatch) {
      addSym(asMatch[1], 'variable', 'local variable');
      continue;
    }

    // 6. Assignments: `counter = 0`, `W, H = 480, 334`, `counter += 1`, `x: int = 5`
    const assignMatch = line.match(/^([A-Za-z_][A-Za-z0-9_,\s()]*?)(?:\s*:\s*[A-Za-z0-9_\[\], ]+)?\s*(?:\+|-|\*|\/|\/\/|%)?=(?!=)/);
    if (assignMatch) {
      const lhs = assignMatch[1];
      if (!lhs.includes('.')) {
        for (const v of lhs.replace(/[()]/g, '').split(',')) {
          addSym(v, 'variable', 'local variable');
        }
      }
    }
  }

  return Array.from(map.values());
}

export function loadMonacoFromCdn(): Promise<any> {
  if ((window as any).monaco) {
    return Promise.resolve((window as any).monaco);
  }
  if (monacoLoadPromise) return monacoLoadPromise;

  monacoLoadPromise = new Promise((resolve, reject) => {
    const loaderScript = document.createElement('script');
    loaderScript.src = `${MONACO_CDN_BASE}/loader.js`;
    loaderScript.async = true;
    loaderScript.onload = () => {
      const amdRequire = (window as any).require;
      if (!amdRequire) {
        reject(new Error('Monaco AMD loader failed to initialize.'));
        return;
      }
      amdRequire.config({ paths: { vs: MONACO_CDN_BASE } });
      (window as any).MonacoEnvironment = {
        getWorkerUrl: () =>
          `data:text/javascript;charset=utf-8,${encodeURIComponent(
            `self.MonacoEnvironment = { baseUrl: '${MONACO_CDN_BASE.replace(/\/vs$/, '')}/' }; importScripts('${MONACO_CDN_BASE}/base/worker/workerMain.js');`
          )}`,
      };
      amdRequire(['vs/editor/editor.main'], (monaco: any) => {
        registerVpProviders(monaco);
        resolve(monaco);
      }, reject);
    };
    loaderScript.onerror = () => reject(new Error('Failed to load Monaco Editor from CDN.'));
    document.head.appendChild(loaderScript);
  });

  return monacoLoadPromise;
}

function registerVpProviders(monaco: any) {
  if (providersRegistered) return;
  providersRegistered = true;

  // 1. Format Document Provider (Shift+Alt+F and Context Menu -> Format Document)
  monaco.languages.registerDocumentFormattingEditProvider('python', {
    provideDocumentFormattingEdits: (model: any) => {
      const formatted = formatPythonCode(model.getValue());
      return [
        {
          range: model.getFullModelRange(),
          text: formatted,
        },
      ];
    },
  });

  // 2. Pythonic + Local Symbols + F-String IntelliSense Provider
  monaco.languages.registerCompletionItemProvider('python', {
    triggerCharacters: ['.', '@', '{'],
    provideCompletionItems: (model: any, position: any) => {
      const linePrefix = model.getValueInRange({
        startLineNumber: position.lineNumber,
        startColumn: 1,
        endLineNumber: position.lineNumber,
        endColumn: position.column,
      });

      const ctx = getLineCursorContext(linePrefix);
      if (ctx === 'string-or-comment') {
        return { suggestions: [] };
      }

      const word = model.getWordUntilPosition(position);
      const range = {
        startLineNumber: position.lineNumber,
        endLineNumber: position.lineNumber,
        startColumn: word.startColumn,
        endColumn: word.endColumn,
      };

      const state = useProjectStore.getState();
      const activeForm = state.getActiveForm();
      const suggestions: any[] = [];

      // A. After `form.<control_name>.`
      const ctrlMatch = linePrefix.match(/(?:^|[^A-Za-z0-9_])form\.([a-z][a-z0-9_]*)\.[A-Za-z0-9_]*$/);
      if (ctrlMatch && activeForm) {
        const ctrlName = ctrlMatch[1];
        const ctrl = activeForm.controls.find((c) => c.name === ctrlName);
        if (ctrl) {
          const def = CONTROL_REGISTRY[ctrl.type];
          for (const prop of def.properties) {
            suggestions.push({
              label: prop.key,
              kind: monaco.languages.CompletionItemKind.Property,
              detail: `${prop.pythonType} — ${ctrl.type}`,
              documentation: prop.description,
              insertText: prop.key,
              range,
            });
          }
          if (ctrl.type === 'ListBox' || ctrl.type === 'ComboBox') {
            suggestions.push({
              label: 'selected',
              kind: monaco.languages.CompletionItemKind.Property,
              detail: 'str | None',
              documentation: 'Currently selected item text (or None).',
              insertText: 'selected',
              range,
            });
          }
          if (ctrl.type === 'Table') {
            suggestions.push({
              label: 'selected_row',
              kind: monaco.languages.CompletionItemKind.Property,
              detail: 'list | None',
              documentation: 'Currently selected row values (or None).',
              insertText: 'selected_row',
              range,
            });
          }
          if (ctrl.type === 'TabControl') {
            suggestions.push({
              label: 'selected_tab',
              kind: monaco.languages.CompletionItemKind.Property,
              detail: 'str | None',
              documentation: 'Currently active tab title (get or set by name).',
              insertText: 'selected_tab',
              range,
            });
          }
          if (ctrl.type === 'FilePicker') {
            for (const fp of [
              { label: 'file_name', detail: 'str', doc: 'Uploaded file name (e.g. "scores.csv").' },
              { label: 'path', detail: 'str', doc: 'Virtual disk path (e.g. "/vp_uploads/scores.csv") for open() or pandas.read_csv().' },
              { label: 'text', detail: 'str', doc: 'Uploaded file content decoded as UTF-8 text.' },
              { label: 'bytes', detail: 'bytes', doc: 'Raw binary bytes of the uploaded file.' },
              { label: 'size', detail: 'int', doc: 'File size in bytes.' },
            ]) {
              suggestions.push({
                label: fp.label,
                kind: monaco.languages.CompletionItemKind.Property,
                detail: fp.detail,
                documentation: fp.doc,
                insertText: fp.label,
                range,
              });
            }
          }
          for (const method of def.methods) {
            suggestions.push({
              label: method.name,
              kind: monaco.languages.CompletionItemKind.Method,
              detail: method.signature,
              documentation: method.description,
              insertText: `${method.name}()`,
              range,
            });
          }
          for (const ev of def.events) {
            suggestions.push({
              label: ev.name,
              kind: monaco.languages.CompletionItemKind.Event,
              detail: `Event decorator (@form.${ctrl.name}.${ev.name})`,
              documentation: ev.description,
              insertText: ev.name,
              range,
            });
          }
          return { suggestions };
        }
      }

      // B. After `form.`
      if (/(?:^|[^A-Za-z0-9_])form\.[A-Za-z0-9_]*$/.test(linePrefix) && activeForm) {
        for (const ctrl of activeForm.controls) {
          const def = CONTROL_REGISTRY[ctrl.type];
          suggestions.push({
            label: ctrl.name,
            kind: monaco.languages.CompletionItemKind.Field,
            detail: `${ctrl.type} control`,
            documentation: def.description,
            insertText: ctrl.name,
            range,
          });
        }
        for (const prop of ['title', 'width', 'height', 'bg_color']) {
          suggestions.push({
            label: prop,
            kind: monaco.languages.CompletionItemKind.Property,
            detail: 'Form property',
            insertText: prop,
            range,
          });
        }
        for (const ev of FORM_EVENTS) {
          suggestions.push({
            label: ev.name,
            kind: monaco.languages.CompletionItemKind.Event,
            detail: 'Form event decorator',
            documentation: ev.description,
            insertText: ev.name,
            range,
          });
        }
        return { suggestions };
      }

      // C. After `app.`
      if (/(?:^|[^A-Za-z0-9_])app\.[A-Za-z0-9_]*$/.test(linePrefix)) {
        const formNames = state.project.forms.map((f) => `"${f.name}"`).join(' | ');
        suggestions.push(
          {
            label: 'show',
            kind: monaco.languages.CompletionItemKind.Method,
            detail: `show(form_name) — available: ${formNames}`,
            documentation: 'Switch to another form in this project.',
            insertText: 'show("${1:form_name}")',
            insertTextRules: monaco.languages.CompletionItemInsertTextRule.InsertAsSnippet,
            range,
          },
          {
            label: 'state',
            kind: monaco.languages.CompletionItemKind.Variable,
            detail: 'dict — shared across all forms',
            documentation: 'Store values shared between multiple forms, e.g. app.state["score"] = 10.',
            insertText: 'state',
            range,
          },
          {
            label: 'close',
            kind: monaco.languages.CompletionItemKind.Method,
            detail: 'close()',
            documentation: 'Close the running application.',
            insertText: 'close()',
            range,
          }
        );
        return { suggestions };
      }

      // C2. After `resources.`
      if (/(?:^|[^A-Za-z0-9_])resources\.[A-Za-z0-9_]*$/.test(linePrefix)) {
        const resNames = (state.project.resources ?? []).map((r) => `"${r.name}"`);
        const firstRes = (state.project.resources ?? [])[0]?.name ?? 'image.png';
        const availDoc = resNames.length > 0 ? `Available: ${resNames.join(', ')}` : 'Add files under Project Explorer -> Resources.';
        suggestions.push(
          {
            label: 'path',
            kind: monaco.languages.CompletionItemKind.Method,
            detail: 'path(name) -> str',
            documentation: `Virtual disk path (/vp_resources/<name>) usable with Image.src, Sound.play_audio, Canvas.image, open(), and pandas. ${availDoc}`,
            insertText: `path("\${1:${firstRes}}")`,
            insertTextRules: monaco.languages.CompletionItemInsertTextRule.InsertAsSnippet,
            range,
          },
          {
            label: 'text',
            kind: monaco.languages.CompletionItemKind.Method,
            detail: 'text(name) -> str',
            documentation: `Read an embedded text resource as a string. ${availDoc}`,
            insertText: `text("\${1:${firstRes}}")`,
            insertTextRules: monaco.languages.CompletionItemInsertTextRule.InsertAsSnippet,
            range,
          },
          {
            label: 'bytes',
            kind: monaco.languages.CompletionItemKind.Method,
            detail: 'bytes(name) -> bytes',
            documentation: `Read an embedded resource as raw bytes. ${availDoc}`,
            insertText: `bytes("\${1:${firstRes}}")`,
            insertTextRules: monaco.languages.CompletionItemInsertTextRule.InsertAsSnippet,
            range,
          },
          {
            label: 'exists',
            kind: monaco.languages.CompletionItemKind.Method,
            detail: 'exists(name) -> bool',
            documentation: 'Return True if the named resource exists in this project.',
            insertText: `exists("\${1:${firstRes}}")`,
            insertTextRules: monaco.languages.CompletionItemInsertTextRule.InsertAsSnippet,
            range,
          },
          {
            label: 'names',
            kind: monaco.languages.CompletionItemKind.Method,
            detail: 'names() -> list[str]',
            documentation: 'Return a list of all embedded resource filenames.',
            insertText: 'names()',
            range,
          }
        );
        return { suggestions };
      }

      // D0. After `import ` or `from ` -> suggest installed project packages, shared modules, and stdlib
      if (/^\s*(?:import|from)\s+[A-Za-z0-9_]*$/.test(linePrefix)) {
        const pkgImports = new Map<string, string>();
        pkgImports.set('vp', 'VP Studio SDK (form, app, alert, upload_file, download_file)');
        for (const mod of state.project.modules) {
          pkgImports.set(mod.name.replace(/\.py$/, ''), `Project module (${mod.name})`);
        }
        const popMap = new Map(POPULAR_PACKAGES.map((p) => [p.name.toLowerCase(), p]));
        for (const pkg of state.project.packages ?? []) {
          const pop = popMap.get(pkg.toLowerCase());
          const impName = pop?.imports[0] ?? pkg.replace(/-/g, '_');
          pkgImports.set(impName, `Installed project package (${pkg})`);
        }
        for (const std of ['math', 'random', 'json', 'datetime', 'csv', 're', 'os', 'pathlib', 'statistics', 'collections', 'itertools', 'time']) {
          if (!pkgImports.has(std)) pkgImports.set(std, 'Python standard library');
        }
        for (const [modName, detail] of pkgImports.entries()) {
          suggestions.push({
            label: modName,
            kind: monaco.languages.CompletionItemKind.Module,
            detail,
            insertText: modName,
            range,
          });
        }
        return { suggestions };
      }

      // D. After `<shared_module>.` OR `<imported_pkg_or_alias>.` (e.g. `pd.`, `np.`, `random.`, `math.`)
      const modDotMatch = linePrefix.match(/(?:^|[^A-Za-z0-9_])([A-Za-z_][A-Za-z0-9_]*)\.[A-Za-z0-9_]*$/);
      if (modDotMatch) {
        const ident = modDotMatch[1];
        const projMod = state.project.modules.find(
          (m) => m.name.replace(/\.py$/, '') === ident
        );
        if (projMod) {
          for (const sym of extractPythonSymbols(projMod.code)) {
            suggestions.push({
              label: sym.name,
              kind:
                sym.kind === 'function'
                  ? monaco.languages.CompletionItemKind.Function
                  : monaco.languages.CompletionItemKind.Variable,
              detail: `${sym.detail} (${projMod.name})`,
              insertText: sym.kind === 'function' ? `${sym.name}()` : sym.name,
              range,
            });
          }
          return { suggestions };
        }

        // Resolve aliases like `import pandas as pd` -> `pandas`
        const fullCode = model.getValue();
        const aliasMap = new Map<string, string>();
        for (const line of fullCode.split('\n')) {
          const mAlias = line.match(/^\s*import\s+([A-Za-z_][A-Za-z0-9_.]*)\s+as\s+([A-Za-z_][A-Za-z0-9_]*)/);
          if (mAlias) aliasMap.set(mAlias[2], mAlias[1]);
          const mPlain = line.match(/^\s*import\s+([A-Za-z_][A-Za-z0-9_]*)\b/);
          if (mPlain) aliasMap.set(mPlain[1], mPlain[1]);
        }
        const realModName = aliasMap.get(ident) ?? ident;
        const members = getIntrospectedMembers(realModName);
        if (members && members.length > 0) {
          for (const mem of members) {
            suggestions.push({
              label: mem.name,
              kind:
                mem.kind === 'function'
                  ? monaco.languages.CompletionItemKind.Function
                  : mem.kind === 'class'
                    ? monaco.languages.CompletionItemKind.Class
                    : mem.kind === 'module'
                      ? monaco.languages.CompletionItemKind.Module
                      : monaco.languages.CompletionItemKind.Variable,
              detail: mem.detail,
              insertText: mem.kind === 'function' ? `${mem.name}()` : mem.name,
              range,
            });
          }
          return { suggestions };
        }

        // Unknown member access — return empty
        return { suggestions: [] };
      }

      // E. Local variables & functions defined in current editor file (highest sort priority!)
      const fullCode = model.getValue();
      const localSymbols = extractPythonSymbols(fullCode);
      const seen = new Set<string>();

      for (const sym of localSymbols) {
        seen.add(sym.name);
        suggestions.push({
          label: sym.name,
          kind:
            sym.kind === 'function'
              ? monaco.languages.CompletionItemKind.Function
              : sym.kind === 'module'
                ? monaco.languages.CompletionItemKind.Module
                : monaco.languages.CompletionItemKind.Variable,
          detail: sym.detail,
          insertText: sym.kind === 'function' ? `${sym.name}()` : sym.name,
          sortText: `0_${sym.name}`,
          range,
        });
      }

      // F. VP Studio helpers
      const helpers = [
        { label: 'form', kind: monaco.languages.CompletionItemKind.Variable, detail: 'Active Form object', insertText: 'form' },
        { label: 'app', kind: monaco.languages.CompletionItemKind.Variable, detail: 'Application & multi-form controller', insertText: 'app' },
        { label: 'resources', kind: monaco.languages.CompletionItemKind.Variable, detail: 'Embedded project resources (resources.path, .text, .bytes)', insertText: 'resources' },
        { label: 'alert', kind: monaco.languages.CompletionItemKind.Function, detail: 'alert(message)', insertText: 'alert("${1:Hello!}")', snippet: true },
        { label: 'confirm', kind: monaco.languages.CompletionItemKind.Function, detail: 'confirm(message) -> bool', insertText: 'confirm("${1:Are you sure?}")', snippet: true },
        { label: 'prompt', kind: monaco.languages.CompletionItemKind.Function, detail: 'prompt(message, default="") -> str | None', insertText: 'prompt("${1:Enter value:}")', snippet: true },
        { label: 'sleep', kind: monaco.languages.CompletionItemKind.Function, detail: 'await sleep(seconds) — use inside async def', insertText: 'await sleep(${1:0.5})', snippet: true },
        { label: 'upload_file', kind: monaco.languages.CompletionItemKind.Function, detail: 'await upload_file(accept="") -> UploadedFile | None', insertText: 'await upload_file("${1:.csv,.txt}")', snippet: true },
        { label: 'download_file', kind: monaco.languages.CompletionItemKind.Function, detail: 'download_file(filename, content=None) — download text/bytes or virtual disk file', insertText: 'download_file("${1:output.txt}", ${2:text})', snippet: true },
      ];
      for (const h of helpers) {
        if (seen.has(h.label)) continue;
        seen.add(h.label);
        suggestions.push({
          label: h.label,
          kind: h.kind,
          detail: h.detail,
          insertText: h.insertText,
          insertTextRules: h.snippet
            ? monaco.languages.CompletionItemInsertTextRule.InsertAsSnippet
            : undefined,
          sortText: `1_${h.label}`,
          range,
        });
      }

      // G. Common Python builtins
      for (const b of PYTHON_BUILTINS) {
        if (seen.has(b.name)) continue;
        suggestions.push({
          label: b.name,
          kind: b.snippet
            ? monaco.languages.CompletionItemKind.Function
            : monaco.languages.CompletionItemKind.Keyword,
          detail: b.detail,
          insertText: b.snippet ?? b.name,
          insertTextRules: b.snippet
            ? monaco.languages.CompletionItemInsertTextRule.InsertAsSnippet
            : undefined,
          sortText: `2_${b.name}`,
          range,
        });
      }

      return { suggestions };
    },
  });
}
