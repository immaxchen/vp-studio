import { describe, expect, it } from 'vitest';
import {
  ensureEventHandler,
  ensureVpImports,
  renameControlInCode,
  renameCrossFormControlInCode,
  renameFormInCode,
  renameModuleInCode,
  renameResourceInCode,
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

  it('updates cross-form control accesses via app.forms["..."]', () => {
    const src = 'app.forms["quiz_form"].lbl_score.text = "10"\napp.forms["other"].lbl_score.text = "0"\n';
    const res = renameCrossFormControlInCode(src, 'quiz_form', 'lbl_score', 'lbl_points');
    expect(res.count).toBe(1);
    expect(res.code).toContain('app.forms["quiz_form"].lbl_points.text = "10"');
    expect(res.code).toContain('app.forms["other"].lbl_score.text = "0"');
  });
});

describe('renameFormInCode', () => {
  it('updates app.show, app.forms indexing, app.forms.get, and starter header without touching comments', () => {
    const src = [
      '# quiz_form — Write Python code here!',
      '# app.show("quiz_form") in comment stays',
      'app.show("quiz_form")',
      "app.forms['quiz_form'].title = 'Hi'",
      'f = app.forms.get("quiz_form")',
    ].join('\n');

    const res = renameFormInCode(src, 'quiz_form', 'game_form');
    expect(res.count).toBe(3);
    expect(res.code).toContain('# game_form — Write Python code here!');
    expect(res.code).toContain('# app.show("quiz_form") in comment stays');
    expect(res.code).toContain('app.show("game_form")');
    expect(res.code).toContain("app.forms['game_form'].title = 'Hi'");
    expect(res.code).toContain('f = app.forms.get("game_form")');
  });
});

describe('renameModuleInCode', () => {
  it('updates from-imports, bare imports, and attribute usages safely', () => {
    const src = [
      '# Shared Python module: helpers.py',
      'from helpers import calc_score',
      'import math, helpers',
      'x = helpers.greet("kid")',
      'txt = "helpers.greet stays plain"',
      'msg = f"{helpers.greet(name)}"',
    ].join('\n');

    const res = renameModuleInCode(src, 'helpers.py', 'utils.py');
    expect(res.count).toBe(4);
    expect(res.code).toContain('# Shared Python module: utils.py');
    expect(res.code).toContain('from utils import calc_score');
    expect(res.code).toContain('import math, utils');
    expect(res.code).toContain('x = utils.greet("kid")');
    expect(res.code).toContain('txt = "helpers.greet stays plain"');
    expect(res.code).toContain('msg = f"{utils.greet(name)}"');
  });

  it('preserves alias when module is imported with `as`', () => {
    const src = 'import helpers as h\nh.greet("hi")\n';
    const res = renameModuleInCode(src, 'helpers.py', 'utils.py');
    expect(res.count).toBe(1);
    expect(res.code).toBe('import utils as h\nh.greet("hi")\n');
  });
});

describe('renameResourceInCode', () => {
  it('updates resources.path/text/bytes and /vp_resources/ string paths', () => {
    const src = [
      '# resources.path("cat.png") in comment stays',
      'form.img_pet.src = resources.path("cat.png")',
      "raw = resources.bytes('cat.png')",
      'txt = resources.text("cat.png")',
      'p = "/vp_resources/cat.png"',
    ].join('\n');

    const res = renameResourceInCode(src, 'cat.png', 'mochi.jpg');
    expect(res.count).toBe(4);
    expect(res.code).toContain('# resources.path("cat.png") in comment stays');
    expect(res.code).toContain('form.img_pet.src = resources.path("mochi.jpg")');
    expect(res.code).toContain("raw = resources.bytes('mochi.jpg')");
    expect(res.code).toContain('txt = resources.text("mochi.jpg")');
    expect(res.code).toContain('p = "/vp_resources/mochi.jpg"');
  });
});
