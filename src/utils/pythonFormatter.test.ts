import { describe, expect, it } from 'vitest';
import { extractPythonSymbols, getLineCursorContext } from './monacoConfig';
import { formatPythonCode } from './pythonFormatter';

describe('formatPythonCode', () => {
  it('normalizes sloppy indentation, operator/comma spacing, and PEP 8 blank lines', () => {
    const messy = [
      'from vp import form',
      'counter=0',
      '@form.btn_add.on_click',
      'def add_one(x,y):',
      '  global counter',
      '  counter+=1',
      '  if counter>=5:',
      '     form.cvs_stage.rect(10,20,30,40,fill="#3b82f6")#draw box',
      '     msg=f"Count={counter+1}"',
      '     neg = -5',
    ].join('\n');

    const formatted = formatPythonCode(messy);
    expect(formatted).toContain('counter = 0');
    expect(formatted).toContain('counter = 0\n\n\n@form.btn_add.on_click\ndef add_one(x, y):');
    expect(formatted).toContain('    global counter');
    expect(formatted).toContain('    counter += 1');
    expect(formatted).toContain('    if counter >= 5:');
    expect(formatted).toContain('        form.cvs_stage.rect(10, 20, 30, 40, fill="#3b82f6")  # draw box');
    expect(formatted).toContain('        msg = f"Count={counter+1}"');
    expect(formatted).toContain('        neg = -5');
  });

  it('preserves strings, slices and dicts cleanly', () => {
    const src = 's = "a+b=c,d"\nxs = items[1:3]\nd = {"a":1,"b":2}\n';
    const formatted = formatPythonCode(src);
    expect(formatted).toContain('s = "a+b=c,d"');
    expect(formatted).toContain('xs = items[1:3]');
    expect(formatted).toContain('d = {"a": 1, "b": 2}');
  });
});

describe('Monaco Python symbol extraction & f-string context', () => {
  it('detects f-string expression context vs plain strings and comments', () => {
    expect(getLineCursorContext('form.lbl_hello.text = f"Clicked {co')).toBe('fstring-expr');
    expect(getLineCursorContext('form.lbl_hello.text = f"Clicked co')).toBe('string-or-comment');
    expect(getLineCursorContext('form.lbl_hello.text = "Clicked {co')).toBe('string-or-comment');
    expect(getLineCursorContext('# counter = co')).toBe('string-or-comment');
    expect(getLineCursorContext('x = co')).toBe('code');
  });

  it('extracts local variables, functions, params, loop vars and globals', () => {
    const src = [
      'counter = 0',
      'W, H = 480, 334',
      'def helper(a, b=1):',
      '    for idx, item in enumerate(items):',
      '        total = a + b',
    ].join('\n');

    const syms = extractPythonSymbols(src);
    const names = syms.map((s) => s.name);
    expect(names).toContain('counter');
    expect(names).toContain('W');
    expect(names).toContain('H');
    expect(names).toContain('helper');
    expect(names).toContain('a');
    expect(names).toContain('b');
    expect(names).toContain('idx');
    expect(names).toContain('item');
    expect(names).toContain('total');
  });
});
