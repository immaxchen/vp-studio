import { describe, expect, it } from 'vitest';
import {
  ensureEventHandler,
  ensureVpImports,
  renameControlInCode,
  validatePythonIdentifier,
} from './codeGen';

describe('validatePythonIdentifier', () => {
  it('accepts clean snake_case identifiers', () => {
    expect(validatePythonIdentifier('btn_submit', []).valid).toBe(true);
    expect(validatePythonIdentifier('txt_user_name2', ['btn_submit']).valid).toBe(true);
  });

  it('rejects uppercase, keywords, duplicates and bare prefixes', () => {
    expect(validatePythonIdentifier('BtnSubmit', []).valid).toBe(false);
    expect(validatePythonIdentifier('class', []).valid).toBe(false);
    expect(validatePythonIdentifier('title', []).valid).toBe(false);
    expect(validatePythonIdentifier('btn_', []).valid).toBe(false);
    expect(validatePythonIdentifier('btn_add', ['btn_add']).valid).toBe(false);
  });
});

describe('ensureVpImports', () => {
  it('merges missing imports into existing from vp import line', () => {
    const src = 'from vp import form\n\n@form.on_load\ndef init():\n    pass\n';
    expect(ensureVpImports(src, ['form', 'alert', 'sleep'])).toContain(
      'from vp import form, alert, sleep'
    );
  });

  it('adds import line after top comment when missing', () => {
    const src = '# My app\n\ndef foo():\n    pass\n';
    const out = ensureVpImports(src, ['form', 'alert']);
    expect(out.startsWith('# My app\nfrom vp import form, alert')).toBe(true);
  });
});

describe('ensureEventHandler', () => {
  it('scaffolds new event handler and returns pass line', () => {
    const src = 'from vp import form\n';
    const res = ensureEventHandler(src, { kind: 'control', name: 'btn_go', type: 'Button' }, 'on_click');
    expect(res.created).toBe(true);
    expect(res.code).toContain('@form.btn_go.on_click\ndef handle_btn_go_click():\n    pass');
    // Calling again finds existing without duplicating
    const second = ensureEventHandler(res.code, { kind: 'control', name: 'btn_go', type: 'Button' }, 'on_click');
    expect(second.created).toBe(false);
    expect(second.code).toBe(res.code);
  });

  it('includes (x, y) parameters for Canvas click events', () => {
    const res = ensureEventHandler('from vp import form\n', { kind: 'control', name: 'cvs_stage', type: 'Canvas' }, 'on_click');
    expect(res.code).toContain('def handle_cvs_stage_click(x, y):');
  });
});

describe('renameControlInCode', () => {
  it('updates code & f-strings without modifying plain strings, comments, or longer prefixes', () => {
    const src = [
      '# Comment mentioning form.btn_add should stay untouched',
      '@form.btn_add.on_click',
      'def handle_btn_add_click():',
      '    label = "form.btn_add is a plain string"',
      '    msg = f"Clicked {form.btn_add.text}"',
      '    form.btn_add_all.enabled = False',
      '    form.btn_add.text = "Done"',
    ].join('\n');

    const out = renameControlInCode(src, 'btn_add', 'btn_save');
    expect(out).toContain('# Comment mentioning form.btn_add should stay untouched');
    expect(out).toContain('@form.btn_save.on_click');
    expect(out).toContain('def handle_btn_save_click():');
    expect(out).toContain('label = "form.btn_add is a plain string"');
    expect(out).toContain('msg = f"Clicked {form.btn_save.text}"');
    expect(out).toContain('form.btn_add_all.enabled = False');
    expect(out).toContain('form.btn_save.text = "Done"');
  });
});
