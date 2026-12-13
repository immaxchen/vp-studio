import { describe, expect, it } from 'vitest';
import { parseProjectFile } from '../store/storageService';
import { STARTER_TEMPLATES } from '../templates';
import { buildStandaloneHtml } from './htmlExporter';

describe('Standalone HTML Exporter & Project Serialization', () => {
  it('builds a clean self-contained HTML file with Pyodide CDN and embedded runtime', () => {
    const todo = STARTER_TEMPLATES.find((t) => t.id === 'todo')!.build();
    const html = buildStandaloneHtml(todo, {
      title: 'My Tasks',
      windowStyle: 'desktop',
      consoleMode: 'auto',
    });

    expect(html).toContain('<!doctype html>');
    expect(html).toContain('cdn.jsdelivr.net/pyodide/');
    expect(html).toContain('async function mountVpApp(');
    expect(html).not.toContain('export { mountVpApp }');
    expect(html).toContain('"Simple To-Do List"');
    expect(html).toContain('class FormProxy');
  });

  it('round-trips all starter templates cleanly through .vpproj JSON parser', () => {
    for (const tpl of STARTER_TEMPLATES) {
      const proj = tpl.build();
      const reparsed = parseProjectFile(JSON.stringify(proj));
      expect(reparsed.name).toBe(proj.name);
      expect(reparsed.forms.length).toBe(proj.forms.length);
      expect(reparsed.modules.length).toBe(proj.modules.length);
    }
  });
});
