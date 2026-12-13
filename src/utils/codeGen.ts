import { CONTROL_REGISTRY, FORM_EVENTS } from '../controls/registry';
import { ControlType } from '../types/project';

const PYTHON_KEYWORDS = new Set([
  'False', 'None', 'True', 'and', 'as', 'assert', 'async', 'await', 'break',
  'class', 'continue', 'def', 'del', 'elif', 'else', 'except', 'finally',
  'for', 'from', 'global', 'if', 'import', 'in', 'is', 'lambda', 'nonlocal',
  'not', 'or', 'pass', 'raise', 'return', 'try', 'while', 'with', 'yield',
  'match', 'case',
]);

const RESERVED_FORM_ATTRS = new Set([
  'title', 'width', 'height', 'bg_color', 'name',
  'on_load', 'on_close', 'on_key_down', 'close', 'show',
]);

export interface ValidationResult {
  valid: boolean;
  error?: string;
}

export function validatePythonIdentifier(
  name: string,
  existingNames: string[],
  options?: { allowReservedFormAttr?: boolean; kindLabel?: string }
): ValidationResult {
  const kind = options?.kindLabel ?? 'Control';
  const trimmed = name.trim();

  if (!trimmed) {
    return { valid: false, error: `${kind} name cannot be empty.` };
  }
  if (/[A-Z]/.test(trimmed)) {
    return {
      valid: false,
      error: `Use snake_case (lowercase letters and underscores), e.g. "${trimmed.toLowerCase()}".`,
    };
  }
  if (!/^[a-z][a-z0-9_]*$/.test(trimmed)) {
    return {
      valid: false,
      error: 'Must start with a lowercase letter and contain only a-z, 0-9, or _.',
    };
  }
  if (trimmed.endsWith('_') && trimmed.length <= 4) {
    return {
      valid: false,
      error: 'Add a descriptive word after the prefix, e.g. "btn_submit" or "txt_name".',
    };
  }
  if (PYTHON_KEYWORDS.has(trimmed)) {
    return {
      valid: false,
      error: `"${trimmed}" is a Python reserved keyword. Choose another name.`,
    };
  }
  if (!options?.allowReservedFormAttr && RESERVED_FORM_ATTRS.has(trimmed)) {
    return {
      valid: false,
      error: `"${trimmed}" is reserved by the Form object. Choose another name.`,
    };
  }
  if (existingNames.includes(trimmed)) {
    return {
      valid: false,
      error: `"${trimmed}" already exists. Pick a unique name.`,
    };
  }
  return { valid: true };
}

export function validateModuleName(name: string, existingNames: string[]): ValidationResult {
  const trimmed = name.trim();
  const base = trimmed.endsWith('.py') ? trimmed.slice(0, -3) : trimmed;
  const res = validatePythonIdentifier(base, existingNames.map((n) => n.replace(/\.py$/, '')), {
    allowReservedFormAttr: true,
    kindLabel: 'Module',
  });
  if (!res.valid) return res;
  if (base === 'vp' || base === 'vp_debugger') {
    return { valid: false, error: `"${base}" is a built-in VP Studio module name.` };
  }
  return { valid: true };
}

/**
 * Ensures all specified symbols are present in `from vp import ...` at the top of the file.
 */
export function ensureVpImports(code: string, requiredSymbols: string[]): string {
  const uniqueNeeded = Array.from(new Set(requiredSymbols));
  if (uniqueNeeded.length === 0) return code;

  const lines = code.split('\n');
  const vpImportRegex = /^from\s+vp\s+import\s+(.+)$/;

  for (let i = 0; i < lines.length; i++) {
    const match = lines[i].match(vpImportRegex);
    if (match) {
      const existing = match[1]
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      const missing = uniqueNeeded.filter((sym) => !existing.includes(sym));
      if (missing.length === 0) return code;
      lines[i] = `from vp import ${[...existing, ...missing].join(', ')}`;
      return lines.join('\n');
    }
  }

  // No existing `from vp import ...` line — insert right after top comment header
  let insertAt = 0;
  while (insertAt < lines.length && lines[insertAt].trim().startsWith('#')) {
    insertAt++;
  }
  lines.splice(insertAt, 0, `from vp import ${uniqueNeeded.join(', ')}`);
  return lines.join('\n');
}

/**
 * Finds an existing event decorator in code, or appends a clean Pythonic event handler stub.
 */
export function ensureEventHandler(
  code: string,
  target: { kind: 'form' } | { kind: 'control'; name: string; type: ControlType },
  eventName: string
): { code: string; lineNumber: number; created: boolean } {
  const decorator =
    target.kind === 'form' ? `@form.${eventName}` : `@form.${target.name}.${eventName}`;

  const lines = code.split('\n');
  const escaped = decorator.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const existingRegex = new RegExp(`^\\s*${escaped}\\b`);

  for (let i = 0; i < lines.length; i++) {
    if (existingRegex.test(lines[i])) {
      // Jump to function body line if present
      const targetLine = Math.min(i + 3, lines.length);
      return { code, lineNumber: targetLine, created: false };
    }
  }

  // Determine handler parameter list
  let params: string[] = [];
  if (target.kind === 'form') {
    const ev = FORM_EVENTS.find((e) => e.name === eventName);
    params = ev?.params ?? [];
  } else {
    const def = CONTROL_REGISTRY[target.type];
    const ev = def?.events.find((e) => e.name === eventName);
    params = ev?.params ?? [];
  }

  const shortEvent = eventName.replace(/^on_/, '');
  const fnName =
    target.kind === 'form'
      ? `handle_form_${shortEvent}`
      : `handle_${target.name}_${shortEvent}`;

  let updated = ensureVpImports(code, ['form']);
  const trimmedEnd = updated.replace(/\s+$/, '');
  const stub = [
    `${decorator}`,
    `def ${fnName}(${params.join(', ')}):`,
    `    pass`,
  ].join('\n');

  updated = trimmedEnd ? `${trimmedEnd}\n\n${stub}\n` : `${stub}\n`;
  const newLines = updated.split('\n');
  // Point directly to the `pass` line
  const passLine = newLines.length - 1;
  return { code: updated, lineNumber: passLine, created: true };
}

/**
 * Safely renames `form.<oldName>` references to `form.<newName>` in Python code,
 * skipping comments and string literals (while still refactoring inside f-string {expressions}
 * or standard Python code tokens).
 */
export function renameControlInCode(
  code: string,
  oldName: string,
  newName: string
): string {
  if (!oldName || !newName || oldName === newName) return code;

  // Tokenize Python into comments, strings, and code chunks so we never corrupt plain strings/comments
  let result = '';
  let i = 0;
  const len = code.length;

  const replaceInChunk = (chunk: string): string => {
    const formAttrPattern = new RegExp(
      `(?<![A-Za-z0-9_])(form\\s*\\.\\s*)${oldName}(?![A-Za-z0-9_])`,
      'g'
    );
    const handlerFnPattern = new RegExp(
      `(?<![A-Za-z0-9_])(def\\s+handle_)${oldName}(_[a-z0-9_]+\\s*\\()`,
      'g'
    );
    return chunk
      .replace(formAttrPattern, `$1${newName}`)
      .replace(handlerFnPattern, `$1${newName}$2`);
  };

  let codeBuffer = '';
  const flushBuffer = () => {
    if (codeBuffer) {
      result += replaceInChunk(codeBuffer);
      codeBuffer = '';
    }
  };

  while (i < len) {
    const ch = code[i];

    // Comment
    if (ch === '#') {
      flushBuffer();
      const nl = code.indexOf('\n', i);
      if (nl === -1) {
        result += code.slice(i);
        break;
      }
      result += code.slice(i, nl);
      i = nl;
      continue;
    }

    // String prefix detection (f, r, b, u, fr, rf, etc.)
    let prefixLen = 0;
    let isFString = false;
    if (/[fFrRbBuU]/.test(ch)) {
      const next1 = code[i + 1] ?? '';
      const next2 = code[i + 2] ?? '';
      if (next1 === '"' || next1 === "'") {
        prefixLen = 1;
        isFString = ch === 'f' || ch === 'F';
      } else if (/[fFrRbBuU]/.test(next1) && (next2 === '"' || next2 === "'")) {
        prefixLen = 2;
        isFString = ch === 'f' || ch === 'F' || next1 === 'f' || next1 === 'F';
      }
    }

    const quoteStart = i + prefixLen;
    const q = code[quoteStart];
    if (q === '"' || q === "'") {
      flushBuffer();
      const isTriple = code[quoteStart + 1] === q && code[quoteStart + 2] === q;
      const delim = isTriple ? q + q + q : q;
      const startIdx = i;
      i = quoteStart + delim.length;

      while (i < len) {
        if (code[i] === '\\') {
          i += 2;
          continue;
        }
        if (isTriple) {
          if (code.slice(i, i + 3) === delim) {
            i += 3;
            break;
          }
        } else if (code[i] === q || code[i] === '\n') {
          i += 1;
          break;
        }
        i += 1;
      }

      const rawStr = code.slice(startIdx, i);
      if (isFString) {
        // Refactor expressions inside { ... } within f-strings
        result += rawStr.replace(/\{([^{}]+)\}/g, (full, expr) => {
          return `{${replaceInChunk(expr)}}`;
        });
      } else {
        result += rawStr;
      }
      continue;
    }

    codeBuffer += ch;
    i += 1;
  }

  flushBuffer();
  return result;
}

export function createStarterFormCode(formTitle: string): string {
  return `# ${formTitle} — Write Python code here!\nfrom vp import form, app, alert, confirm, prompt\n\n\n@form.on_load\ndef init():\n    pass\n`;
}
