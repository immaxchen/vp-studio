import { CONTROL_REGISTRY, FORM_EVENTS } from '../controls/registry';
import { useProjectStore } from '../store/useProjectStore';

const MONACO_CDN_BASE = 'https://cdn.jsdelivr.net/npm/monaco-editor@0.52.2/min/vs';

let monacoLoadPromise: Promise<any> | null = null;
let completionRegistered = false;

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
        registerVpIntelliSense(monaco);
        resolve(monaco);
      }, reject);
    };
    loaderScript.onerror = () => reject(new Error('Failed to load Monaco Editor from CDN.'));
    document.head.appendChild(loaderScript);
  });

  return monacoLoadPromise;
}

function registerVpIntelliSense(monaco: any) {
  if (completionRegistered) return;
  completionRegistered = true;

  monaco.languages.registerCompletionItemProvider('python', {
    triggerCharacters: ['.', '@'],
    provideCompletionItems: (model: any, position: any) => {
      const linePrefix = model.getValueInRange({
        startLineNumber: position.lineNumber,
        startColumn: 1,
        endLineNumber: position.lineNumber,
        endColumn: position.column,
      });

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

      // 1. After `form.<control_name>.`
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

      // 2. After `form.`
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

      // 3. After `app.`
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

      // 4. General top-level VP helpers
      const helpers = [
        { label: 'form', kind: monaco.languages.CompletionItemKind.Variable, detail: 'Active Form object', insertText: 'form' },
        { label: 'app', kind: monaco.languages.CompletionItemKind.Variable, detail: 'Application & multi-form controller', insertText: 'app' },
        { label: 'alert', kind: monaco.languages.CompletionItemKind.Function, detail: 'alert(message)', insertText: 'alert("${1:Hello!}")', snippet: true },
        { label: 'confirm', kind: monaco.languages.CompletionItemKind.Function, detail: 'confirm(message) -> bool', insertText: 'confirm("${1:Are you sure?}")', snippet: true },
        { label: 'prompt', kind: monaco.languages.CompletionItemKind.Function, detail: 'prompt(message, default="") -> str | None', insertText: 'prompt("${1:Enter value:}")', snippet: true },
        { label: 'sleep', kind: monaco.languages.CompletionItemKind.Function, detail: 'await sleep(seconds) — use inside async def', insertText: 'await sleep(${1:0.5})', snippet: true },
      ];
      for (const h of helpers) {
        suggestions.push({
          label: h.label,
          kind: h.kind,
          detail: h.detail,
          insertText: h.insertText,
          insertTextRules: h.snippet
            ? monaco.languages.CompletionItemInsertTextRule.InsertAsSnippet
            : undefined,
          range,
        });
      }

      return { suggestions };
    },
  });
}
