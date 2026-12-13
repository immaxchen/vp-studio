/**
 * Lightweight, safe PEP 8-inspired Python formatter for VP Studio.
 * Normalizes indentation to 4 spaces, cleans operator/comma/comment spacing
 * without ever corrupting strings, f-strings, comments, keyword args, or slices.
 */

function isIdentChar(ch: string): boolean {
  return /[A-Za-z0-9_]/.test(ch);
}

/**
 * Formats spacing inside a single non-empty Python code line (already trimmed),
 * preserving string literals, f-strings, and comments verbatim.
 */
function formatCodeLine(line: string): string {
  // Separate code portion from trailing comment safely (respecting quotes)
  let codePart = line;
  let commentPart = '';

  {
    let i = 0;
    while (i < line.length) {
      const ch = line[i];
      if (ch === '#') {
        codePart = line.slice(0, i).trimEnd();
        commentPart = line.slice(i);
        break;
      }
      if (ch === '"' || ch === "'") {
        const isTriple = line[i + 1] === ch && line[i + 2] === ch;
        const delim = isTriple ? ch.repeat(3) : ch;
        i += delim.length;
        while (i < line.length) {
          if (line[i] === '\\') {
            i += 2;
            continue;
          }
          if (isTriple) {
            if (line.slice(i, i + 3) === delim) {
              i += 3;
              break;
            }
          } else if (line[i] === ch) {
            i += 1;
            break;
          }
          i += 1;
        }
        continue;
      }
      i += 1;
    }
  }

  // Format comment spacing: `#foo` -> `# foo` (keep `#!`, `##`, `#`)
  if (commentPart) {
    if (commentPart.length > 1 && commentPart[1] !== ' ' && commentPart[1] !== '#' && commentPart[1] !== '!') {
      commentPart = `# ${commentPart.slice(1)}`;
    }
    if (!codePart) return commentPart;
  }

  // Tokenize codePart into strings vs non-string segments so strings stay untouched
  const out: string[] = [];
  let parenDepth = 0;
  let bracketDepth = 0;
  let braceDepth = 0;
  let prevNonSpace = '';
  let i = 0;
  const len = codePart.length;

  const pushSpaceIfNeeded = () => {
    const last = out[out.length - 1];
    if (last && !last.endsWith(' ') && !last.endsWith('(') && !last.endsWith('[') && !last.endsWith('{')) {
      out.push(' ');
    }
  };

  const trimTrailingSpace = () => {
    while (out.length > 0 && out[out.length - 1] === ' ') {
      out.pop();
    }
  };

  while (i < len) {
    const ch = codePart[i];

    // Collapse multiple spaces inside code to single space
    if (ch === ' ' || ch === '\t') {
      pushSpaceIfNeeded();
      while (i < len && (codePart[i] === ' ' || codePart[i] === '\t')) i++;
      continue;
    }

    // String literal (including f/r/b/u prefixes)
    let strPrefix = 0;
    if (/[fFrRbBuU]/.test(ch)) {
      const n1 = codePart[i + 1] ?? '';
      const n2 = codePart[i + 2] ?? '';
      if (n1 === '"' || n1 === "'") strPrefix = 1;
      else if (/[fFrRbBuU]/.test(n1) && (n2 === '"' || n2 === "'")) strPrefix = 2;
    }
    const qPos = i + strPrefix;
    const q = codePart[qPos];
    if (q === '"' || q === "'") {
      const start = i;
      const isTriple = codePart[qPos + 1] === q && codePart[qPos + 2] === q;
      const delim = isTriple ? q.repeat(3) : q;
      i = qPos + delim.length;
      while (i < len) {
        if (codePart[i] === '\\') {
          i += 2;
          continue;
        }
        if (isTriple) {
          if (codePart.slice(i, i + 3) === delim) {
            i += 3;
            break;
          }
        } else if (codePart[i] === q) {
          i += 1;
          break;
        }
        i += 1;
      }
      out.push(codePart.slice(start, i));
      prevNonSpace = q;
      continue;
    }

    // Track nesting delimiters
    if (ch === '(') {
      parenDepth++;
      out.push('(');
      prevNonSpace = '(';
      i++;
      continue;
    }
    if (ch === ')') {
      parenDepth = Math.max(0, parenDepth - 1);
      trimTrailingSpace();
      out.push(')');
      prevNonSpace = ')';
      i++;
      continue;
    }
    if (ch === '[') {
      bracketDepth++;
      out.push('[');
      prevNonSpace = '[';
      i++;
      continue;
    }
    if (ch === ']') {
      bracketDepth = Math.max(0, bracketDepth - 1);
      trimTrailingSpace();
      out.push(']');
      prevNonSpace = ']';
      i++;
      continue;
    }
    if (ch === '{') {
      braceDepth++;
      out.push('{');
      prevNonSpace = '{';
      i++;
      continue;
    }
    if (ch === '}') {
      braceDepth = Math.max(0, braceDepth - 1);
      trimTrailingSpace();
      out.push('}');
      prevNonSpace = '}';
      i++;
      continue;
    }

    // Comma: no space before, single space after
    if (ch === ',') {
      trimTrailingSpace();
      out.push(',');
      if (i + 1 < len && codePart[i + 1] !== ')' && codePart[i + 1] !== ']' && codePart[i + 1] !== '}') {
        out.push(' ');
      }
      prevNonSpace = ',';
      i++;
      continue;
    }

    // Colon: keep slices compact (`a[1:3]`), add space after dict key colon (`{"a": 1}`), no space before block colon (`if x:`)
    if (ch === ':') {
      trimTrailingSpace();
      out.push(':');
      if (braceDepth > 0 && bracketDepth === 0 && i + 1 < len && codePart[i + 1] !== ' ') {
        out.push(' ');
      }
      prevNonSpace = ':';
      i++;
      continue;
    }

    // Multi-char operators: //=, **=, +=, -=, *=, /=, %=, ==, !=, <=, >=, ->, //, **
    const three = codePart.slice(i, i + 3);
    const two = codePart.slice(i, i + 2);
    if (three === '//=' || three === '**=') {
      pushSpaceIfNeeded();
      out.push(three, ' ');
      prevNonSpace = '=';
      i += 3;
      continue;
    }
    if (
      two === '==' ||
      two === '!=' ||
      two === '<=' ||
      two === '>=' ||
      two === '+=' ||
      two === '-=' ||
      two === '*=' ||
      two === '/=' ||
      two === '%=' ||
      two === '->' ||
      two === '//'
    ) {
      pushSpaceIfNeeded();
      out.push(two, ' ');
      prevNonSpace = two[1];
      i += 2;
      continue;
    }
    if (two === '**') {
      // Keep **kwargs compact when after '(' or ','
      if (prevNonSpace === '(' || prevNonSpace === ',' || prevNonSpace === '') {
        out.push('**');
      } else {
        pushSpaceIfNeeded();
        out.push('**', ' ');
      }
      prevNonSpace = '*';
      i += 2;
      continue;
    }

    // Single '=': space around top-level assignment, keep compact inside () for keyword args
    if (ch === '=') {
      if (parenDepth === 0 && bracketDepth === 0) {
        pushSpaceIfNeeded();
        out.push('=', ' ');
      } else {
        trimTrailingSpace();
        out.push('=');
        while (i + 1 < len && codePart[i + 1] === ' ') i++;
      }
      prevNonSpace = '=';
      i++;
      continue;
    }

    // Comparison <, >
    if (ch === '<' || ch === '>') {
      pushSpaceIfNeeded();
      out.push(ch, ' ');
      prevNonSpace = ch;
      i++;
      continue;
    }

    // Binary arithmetic +, -, *, /, %
    if (ch === '+' || ch === '-' || ch === '*' || ch === '/' || ch === '%') {
      const isUnary =
        prevNonSpace === '' ||
        prevNonSpace === '(' ||
        prevNonSpace === '[' ||
        prevNonSpace === '{' ||
        prevNonSpace === ',' ||
        prevNonSpace === ':' ||
        prevNonSpace === '=' ||
        prevNonSpace === '+' ||
        prevNonSpace === '-' ||
        prevNonSpace === '*' ||
        prevNonSpace === '/' ||
        prevNonSpace === '%' ||
        prevNonSpace === '<' ||
        prevNonSpace === '>';

      // Check for scientific notation like 1e-5
      const isSciSign =
        (ch === '-' || ch === '+') &&
        (prevNonSpace === 'e' || prevNonSpace === 'E') &&
        i >= 2 &&
        /[0-9]/.test(codePart[i - 2]);

      // Check for keyword before unary minus like `return -1` or `in -1`
      const joinedSoFar = out.join('');
      const afterKeyword = /\b(?:return|if|elif|while|not|and|or|in|yield|assert)\s*$/.test(joinedSoFar);

      if (isUnary || isSciSign || (afterKeyword && (ch === '-' || ch === '+' || ch === '*'))) {
        out.push(ch);
      } else {
        pushSpaceIfNeeded();
        out.push(ch, ' ');
      }
      prevNonSpace = ch;
      i++;
      continue;
    }

    // Identifier / number / punctuation
    if (isIdentChar(ch)) {
      const start = i;
      while (i < len && isIdentChar(codePart[i])) i++;
      out.push(codePart.slice(start, i));
      prevNonSpace = codePart[i - 1];
      continue;
    }

    out.push(ch);
    prevNonSpace = ch;
    i++;
  }

  const formattedCode = out.join('').trimEnd();
  return commentPart ? `${formattedCode}  ${commentPart}` : formattedCode;
}

export function formatPythonCode(source: string): string {
  const rawLines = source.replace(/\r\n?/g, '\n').split('\n');

  // Track triple-quoted multiline strings so we never touch lines inside them
  let inTripleQuote: string | null = null;
  const indentStack: number[] = [0];
  const normalizedLines: Array<{ indent: number; text: string; isBlank: boolean; raw?: boolean }> = [];

  for (const rawLine of rawLines) {
    if (inTripleQuote) {
      normalizedLines.push({ indent: 0, text: rawLine.trimEnd(), isBlank: false, raw: true });
      if (rawLine.includes(inTripleQuote)) {
        inTripleQuote = null;
      }
      continue;
    }

    const trimmedEnd = rawLine.trimEnd();
    if (trimmedEnd.trim() === '') {
      normalizedLines.push({ indent: 0, text: '', isBlank: true });
      continue;
    }

    // Expand leading tabs to 4 spaces
    let rawIndent = 0;
    let contentStart = 0;
    while (contentStart < trimmedEnd.length) {
      if (trimmedEnd[contentStart] === ' ') rawIndent += 1;
      else if (trimmedEnd[contentStart] === '\t') rawIndent += 4;
      else break;
      contentStart++;
    }

    const content = trimmedEnd.slice(contentStart);

    // Update indentation stack to snap sloppy indents (2/3/5/6 spaces) cleanly to multiples of 4
    const top = indentStack[indentStack.length - 1];
    if (rawIndent > top) {
      indentStack.push(rawIndent);
    } else if (rawIndent < top) {
      while (indentStack.length > 1 && indentStack[indentStack.length - 1] > rawIndent) {
        indentStack.pop();
      }
    }
    const cleanIndent = (indentStack.length - 1) * 4;

    // Detect if this line opens an unclosed triple-quoted string
    const tripleMatch = content.match(/("""|''')/);
    if (tripleMatch) {
      const q = tripleMatch[1];
      const occurrences = content.split(q).length - 1;
      if (occurrences % 2 === 1) {
        inTripleQuote = q;
        normalizedLines.push({ indent: cleanIndent, text: content, isBlank: false, raw: true });
        continue;
      }
    }

    normalizedLines.push({
      indent: cleanIndent,
      text: formatCodeLine(content),
      isBlank: false,
    });
  }

  // Apply PEP 8 blank-line rules:
  // - Max 2 consecutive blank lines
  // - Ensure 2 blank lines before top-level def/async def/class/decorator blocks
  const result: string[] = [];
  let blankRun = 0;
  let prevNonBlankTop = '';

  for (let idx = 0; idx < normalizedLines.length; idx++) {
    const item = normalizedLines[idx];

    if (item.raw) {
      result.push(`${' '.repeat(item.indent)}${item.text}`);
      blankRun = 0;
      prevNonBlankTop = 'raw';
      continue;
    }

    if (item.isBlank) {
      if (result.length === 0) continue; // drop leading blank lines
      if (blankRun < 2) {
        result.push('');
        blankRun++;
      }
      continue;
    }

    const isTopLevel = item.indent === 0;
    const isDefStart =
      isTopLevel &&
      (/^(?:async\s+)?def\s+/.test(item.text) ||
        /^class\s+/.test(item.text) ||
        /^@/.test(item.text));

    // Don't insert blank lines between stacked decorators (`@form.a\n@form.b\ndef fn():`)
    const prevWasDecorator = prevNonBlankTop === 'decorator';
    if (isDefStart && result.length > 0 && !prevWasDecorator && prevNonBlankTop !== 'comment') {
      while (blankRun < 2) {
        result.push('');
        blankRun++;
      }
    }

    result.push(`${' '.repeat(item.indent)}${item.text}`);
    blankRun = 0;

    if (isTopLevel) {
      if (item.text.startsWith('@')) prevNonBlankTop = 'decorator';
      else if (item.text.startsWith('#')) prevNonBlankTop = 'comment';
      else prevNonBlankTop = 'code';
    } else {
      prevNonBlankTop = 'indented';
    }
  }

  // Trim trailing blank lines and guarantee a single newline at EOF
  while (result.length > 0 && result[result.length - 1] === '') {
    result.pop();
  }

  return result.length > 0 ? `${result.join('\n')}\n` : '';
}
