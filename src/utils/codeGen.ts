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

function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Walks Python source while preserving comments and string literals, calling:
 * - `transformCode(chunk)` on code segments (and inside f-string `{...}` expressions)
 * - optional `transformString(rawStr)` on string literals
 */
function transformPythonSource(
  code: string,
  transformCode: (chunk: string) => string,
  transformString?: (rawStr: string) => string
): string {
  let result = '';
  let i = 0;
  const len = code.length;
  let codeBuffer = '';

  const flushBuffer = () => {
    if (codeBuffer) {
      result += transformCode(codeBuffer);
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

      let rawStr = code.slice(startIdx, i);
      if (isFString) {
        rawStr = rawStr.replace(/\{([^{}]+)\}/g, (_full, expr) => `{${transformCode(expr)}}`);
      }
      if (transformString) {
        rawStr = transformString(rawStr);
      }
      result += rawStr;
      continue;
    }

    codeBuffer += ch;
    i += 1;
  }

  flushBuffer();
  return result;
}

/**
 * Safely renames `form.<oldName>` references (and `def handle_<oldName>_...`)
 * to `form.<newName>` in Python code, skipping comments and non-f-string literals.
 */
export function renameControlInCode(
  code: string,
  oldName: string,
  newName: string
): string {
  if (!oldName || !newName || oldName === newName) return code;
  const esc = escapeRegExp(oldName);
  const formAttrPattern = new RegExp(`(?<![A-Za-z0-9_])(form\\s*\\.\\s*)${esc}(?![A-Za-z0-9_])`, 'g');
  const handlerFnPattern = new RegExp(
    `(?<![A-Za-z0-9_])(def\\s+handle_)${esc}(_[a-z0-9_]+\\s*\\()`,
    'g'
  );
  return transformPythonSource(code, (chunk) =>
    chunk.replace(formAttrPattern, `$1${newName}`).replace(handlerFnPattern, `$1${newName}$2`)
  );
}

/**
 * Updates cross-form control accesses like `app.forms["quiz_form"].lbl_score`
 * when a control on `formName` is renamed.
 */
export function renameCrossFormControlInCode(
  code: string,
  formName: string,
  oldControlName: string,
  newControlName: string
): { code: string; count: number } {
  if (!formName || !oldControlName || !newControlName || oldControlName === newControlName) {
    return { code, count: 0 };
  }
  const escForm = escapeRegExp(formName);
  const escCtrl = escapeRegExp(oldControlName);
  const pattern = new RegExp(
    `(app\\s*\\.\\s*forms\\s*\\[\\s*['"]${escForm}['"]\\s*\\]\\s*\\.\\s*)${escCtrl}(?![A-Za-z0-9_])`,
    'g'
  );
  let count = 0;
  const updated = code.replace(pattern, (_m, prefix) => {
    count++;
    return `${prefix}${newControlName}`;
  });
  return { code: updated, count };
}

/**
 * Updates references to a renamed Form across Python code:
 * `app.show("old")`, `app.forms["old"]`, `app.forms.get("old")`, and starter header comment.
 */
export function renameFormInCode(
  code: string,
  oldFormName: string,
  newFormName: string
): { code: string; count: number } {
  if (!oldFormName || !newFormName || oldFormName === newFormName) {
    return { code, count: 0 };
  }
  const esc = escapeRegExp(oldFormName);
  let count = 0;

  const showRe = new RegExp(`(app\\s*\\.\\s*show\\s*\\(\\s*)(['"])${esc}\\2`, 'g');
  const formsIdxRe = new RegExp(`(app\\s*\\.\\s*forms\\s*\\[\\s*)(['"])${esc}\\2`, 'g');
  const formsGetRe = new RegExp(`(app\\s*\\.\\s*forms\\s*\\.\\s*get\\s*\\(\\s*)(['"])${esc}\\2`, 'g');

  // Replace only outside comments (line-by-line stripping comment tail safely via regex on non-comment parts)
  const lines = code.split('\n').map((line, idx) => {
    if (idx === 0 && line.startsWith(`# ${oldFormName} `)) {
      return `# ${newFormName}${line.slice(oldFormName.length + 2)}`;
    }
    if (line.trimStart().startsWith('#')) return line;
    return line
      .replace(showRe, (_m, p1, q) => {
        count++;
        return `${p1}${q}${newFormName}${q}`;
      })
      .replace(formsIdxRe, (_m, p1, q) => {
        count++;
        return `${p1}${q}${newFormName}${q}`;
      })
      .replace(formsGetRe, (_m, p1, q) => {
        count++;
        return `${p1}${q}${newFormName}${q}`;
      });
  });

  return { code: lines.join('\n'), count };
}

/**
 * Updates imports & module attribute usages when a shared Python module (`helpers.py`) is renamed.
 */
export function renameModuleInCode(
  code: string,
  oldModuleName: string,
  newModuleName: string
): { code: string; count: number } {
  const oldStem = oldModuleName.replace(/\.py$/i, '').trim();
  const newStem = newModuleName.replace(/\.py$/i, '').trim();
  if (!oldStem || !newStem || oldStem === newStem) {
    return { code, count: 0 };
  }

  const esc = escapeRegExp(oldStem);
  let count = 0;
  let hasBareImport = false;

  // Step 1: Update import statements line-by-line (safe from strings/comments)
  const fromRe = new RegExp(`^(\\s*from\\s+)${esc}(\\s+import\\b.*)$`);
  const importLineRe = /^(\s*import\s+)(.+)$/;

  const updatedImportLines = code.split('\n').map((line) => {
    if (line.trimStart().startsWith('#')) {
      if (line.includes(`: ${oldStem}.py`)) {
        return line.replace(`: ${oldStem}.py`, `: ${newStem}.py`);
      }
      return line;
    }

    // Preserve inline trailing comment if any
    const hashIdx = line.indexOf('#');
    const codePart = hashIdx >= 0 ? line.slice(0, hashIdx) : line;
    const commentPart = hashIdx >= 0 ? line.slice(hashIdx) : '';

    if (fromRe.test(codePart)) {
      count++;
      return codePart.replace(fromRe, `$1${newStem}$2`) + commentPart;
    }

    const impMatch = codePart.match(importLineRe);
    if (impMatch) {
      const items = impMatch[2].split(',');
      let changed = false;
      const nextItems = items.map((rawItem) => {
        const asMatch = rawItem.match(new RegExp(`^(\\s*)${esc}(\\s+as\\s+[A-Za-z_][A-Za-z0-9_]*\\s*)$`));
        if (asMatch) {
          changed = true;
          count++;
          return `${asMatch[1]}${newStem}${asMatch[2]}`;
        }
        const bareMatch = rawItem.match(new RegExp(`^(\\s*)${esc}(\\s*)$`));
        if (bareMatch) {
          changed = true;
          hasBareImport = true;
          count++;
          return `${bareMatch[1]}${newStem}${bareMatch[2]}`;
        }
        return rawItem;
      });
      if (changed) {
        return `${impMatch[1]}${nextItems.join(',')}${commentPart}`;
      }
    }

    return line;
  });

  let nextCode = updatedImportLines.join('\n');

  // Step 2: If the file had a bare `import <oldStem>`, update `<oldStem>.member` calls cleanly
  if (hasBareImport) {
    const attrRe = new RegExp(`(?<![A-Za-z0-9_.])${esc}(\\s*\\.)`, 'g');
    nextCode = transformPythonSource(nextCode, (chunk) =>
      chunk.replace(attrRe, (_m, dot) => {
        count++;
        return `${newStem}${dot}`;
      })
    );
  }

  return { code: nextCode, count };
}

/**
 * Updates references to a renamed Project Resource across Python code:
 * `resources.path("old")`, `resources.text("old")`, `resources.bytes("old")`,
 * and string literals `"/vp_resources/old"`.
 */
export function renameResourceInCode(
  code: string,
  oldName: string,
  newName: string
): { code: string; count: number } {
  if (!oldName || !newName || oldName === newName) {
    return { code, count: 0 };
  }
  const esc = escapeRegExp(oldName);
  let count = 0;

  // 1. Update `resources.path/text/bytes("oldName")`
  const resCallRe = new RegExp(
    `(resources\\s*\\.\\s*(?:path|text|bytes)\\s*\\(\\s*)(['"])${esc}\\2`,
    'g'
  );
  // 2. Update literal `"/vp_resources/oldName"` anywhere in non-comment strings
  const vpPathRe = new RegExp(`(['"])(/vp_resources/)${esc}\\1`, 'g');

  const lines = code.split('\n').map((line) => {
    if (line.trimStart().startsWith('#')) return line;
    return line
      .replace(resCallRe, (_m, prefix, q) => {
        count++;
        return `${prefix}${q}${newName}${q}`;
      })
      .replace(vpPathRe, (_m, q, dir) => {
        count++;
        return `${q}${dir}${newName}${q}`;
      });
  });

  return { code: lines.join('\n'), count };
}

export function createStarterFormCode(formTitle: string): string {
  return `# ${formTitle} — Write Python code here!\nfrom vp import form, app, alert, confirm, prompt\n\n\n@form.on_load\ndef init():\n    pass\n`;
}
