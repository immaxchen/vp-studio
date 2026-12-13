import { describe, expect, it } from 'vitest';
import { parseProjectFile } from '../store/storageService';
import { STARTER_TEMPLATES } from '../templates';
import { buildStandaloneHtml } from './htmlExporter';

describe('Standalone HTML Exporter & Project Serialization', () => {
  it('builds a clean self-contained HTML file with Pyodide CDN, package loader & toggleable console', () => {
    const csvProj = STARTER_TEMPLATES.find((t) => t.id === 'csv_pandas')!.build();
    const html = buildStandaloneHtml(csvProj, {
      title: 'CSV Explorer',
      windowStyle: 'desktop',
      consoleMode: 'auto',
    });

    expect(html).toContain('<!doctype html>');
    expect(html).toContain('cdn.jsdelivr.net/pyodide/');
    expect(html).toContain('async function mountVpApp(');
    expect(html).not.toContain('export { mountVpApp }');
    expect(html).toContain('vp-console-toggle');
    expect(html).toContain('pyodide.loadPackage(pkgs)');
    expect(html).toContain('"pandas"');
    expect(html).toContain('class FilePickerControlProxy');
  });

  it('round-trips all .vpproj starter templates cleanly through .vpproj JSON parser', () => {
    expect(STARTER_TEMPLATES.length).toBeGreaterThanOrEqual(9);
    for (const tpl of STARTER_TEMPLATES) {
      const proj = tpl.build();
      const reparsed = parseProjectFile(JSON.stringify(proj));
      expect(reparsed.name).toBe(proj.name);
      expect(reparsed.forms.length).toBe(proj.forms.length);
      expect(reparsed.modules.length).toBe(proj.modules.length);
      expect(reparsed.packages ?? []).toEqual(proj.packages ?? []);
      expect((reparsed.resources ?? []).length).toEqual((proj.resources ?? []).length);
    }
  });
});
