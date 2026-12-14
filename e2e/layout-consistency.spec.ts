import { expect, test, Page } from '@playwright/test';
import { CONTROL_REGISTRY } from '../src/controls/registry';
import type { ControlDef, VPProject } from '../src/types/project';

interface RectBox {
  x: number;
  y: number;
  width: number;
  height: number;
  type: string;
}

/**
 * Minimal offline Pyodide stub served via Playwright route interception so
 * Run & Debug mode mount the real runtimeEngine.js + runtimeStyles.css DOM
 * without downloading Pyodide WASM from the internet.
 */
const MOCK_PYODIDE_JS = `
window.loadPyodide = async function () {
  const files = new Map();
  const globalsMap = new Map();
  const noop = () => {};
  const dbgStub = { resume: noop, set_breakpoints: noop };
  globalsMap.set('__vp_dispatch_form_event__', noop);
  globalsMap.set('__vp_dispatch_control_event__', noop);
  globalsMap.set('__vp_sync_control_from_dom__', noop);
  globalsMap.set('__vp_dbg__', dbgStub);

  return {
    FS: {
      mkdir() {},
      readdir() { return []; },
      unlink(p) { files.delete(p); },
      writeFile(p, data) { files.set(p, data); },
      readFile(p) {
        if (!files.has(p)) throw new Error('ENOENT: ' + p);
        return files.get(p);
      },
    },
    globals: {
      set(k, v) { globalsMap.set(k, v); },
      get(k) { return globalsMap.get(k); },
    },
    setStdout() {},
    setStderr() {},
    loadPackage: async () => {},
    runPython() { return '{}'; },
  };
};
`;

/**
 * Dynamically builds a test project directly from CONTROL_REGISTRY so that:
 * 1. EVERY visual control type (including any added in the future) is rendered
 *    at least twice side-by-side at the same y (catching any flow-stacking bugs).
 * 2. EVERY container control (`isContainer: true`) receives nested child controls
 *    at known local offsets, automatically verifying `getContainerInnerOffset`
 *    consistency (whether 0px, 32px, or any future container's header height!).
 */
function buildDynamicParityProject(): VPProject {
  const controls: ControlDef[] = [];
  let z = 1;

  const visualDefs = Object.values(CONTROL_REGISTRY).filter((d) => !d.isNonVisual);
  const nonContainerDefs = visualDefs.filter((d) => !d.isContainer);
  const containerDefs = visualDefs.filter((d) => d.isContainer);

  // Place TWO side-by-side instances of EVERY non-container visual control
  // at the same y so any control accidentally using relative/static flow will shift!
  const colW = 170;
  const gapX = 14;
  const padX = 16;
  let curY = 16;

  for (const def of nonContainerDefs) {
    const w = Math.min(def.defaultWidth || 120, colW);
    const h = Math.min(def.defaultHeight || 30, 56);
    for (let copy = 0; copy < 2; copy++) {
      controls.push({
        id: `c_${def.type}_${copy}`,
        type: def.type,
        name: `${def.prefix}pair_${copy}`,
        x: padX + copy * (colW + gapX),
        y: curY,
        width: w,
        height: h,
        zIndex: z++,
        props: structuredClone(def.defaultProps),
      });
    }
    curY += h + 10;
  }

  // Place EVERY container control in the right column with nested side-by-side children
  // (a Label + two ProgressBars) so any inner-offset mismatch (0 vs 32 vs N) is caught automatically!
  const containerX = padX + 2 * (colW + gapX) + 16;
  const containerW = 280;
  const containerH = 140;
  let containerY = 16;

  for (const cdef of containerDefs) {
    const cid = `c_container_${cdef.type}`;
    controls.push({
      id: cid,
      type: cdef.type,
      name: `${cdef.prefix}box`,
      x: containerX,
      y: containerY,
      width: containerW,
      height: containerH,
      zIndex: z++,
      props: structuredClone(cdef.defaultProps),
    });

    const childTabIndex = cdef.type === 'TabControl' ? 0 : undefined;

    controls.push({
      id: `${cid}_lbl`,
      type: 'Label',
      name: `lbl_in_${cdef.type.toLowerCase()}`,
      parentId: cid,
      tabIndex: childTabIndex,
      x: 14,
      y: 16,
      width: 220,
      height: 22,
      zIndex: z++,
      props: { ...structuredClone(CONTROL_REGISTRY.Label.defaultProps), text: `Inside ${cdef.type}` },
    });

    for (let i = 0; i < 2; i++) {
      controls.push({
        id: `${cid}_prg_${i}`,
        type: 'ProgressBar',
        name: `prg_in_${cdef.type.toLowerCase()}_${i}`,
        parentId: cid,
        tabIndex: childTabIndex,
        x: 14 + i * 130,
        y: 48,
        width: 118,
        height: 20,
        zIndex: z++,
        props: { ...structuredClone(CONTROL_REGISTRY.ProgressBar.defaultProps), value: 50 + i * 25 },
      });
    }

    containerY += containerH + 16;
  }

  return {
    schemaVersion: 1,
    id: 'e2e_dynamic_layout_parity',
    name: 'Dynamic Layout Parity Test',
    startupFormId: 'form_parity',
    packages: [],
    modules: [],
    resources: [],
    updatedAt: '2026-12-14T00:00:00.000Z',
    forms: [
      {
        id: 'form_parity',
        name: 'parity_form',
        title: 'Dynamic Layout Parity Form',
        width: containerX + containerW + 20,
        height: Math.max(curY, containerY) + 16,
        bgColor: '#f8fafc',
        code: '# Auto-generated registry parity test form\nfrom vp import form\n',
        controls,
      },
    ],
  };
}

async function collectRelativeRects(page: Page, surfaceSelector: string): Promise<Record<string, RectBox>> {
  return page.evaluate((sel) => {
    const surface = document.querySelector(sel);
    if (!surface) throw new Error(`Surface not found: ${sel}`);
    const sRect = surface.getBoundingClientRect();
    const out: Record<string, RectBox> = {};
    const nodes = surface.querySelectorAll<HTMLElement>('[data-vp-ctrl-name]');
    for (const node of nodes) {
      const name = node.dataset.vpCtrlName!;
      const type = node.dataset.vpCtrlType || '';
      const r = node.getBoundingClientRect();
      out[name] = {
        x: Math.round((r.left - sRect.left) * 10) / 10,
        y: Math.round((r.top - sRect.top) * 10) / 10,
        width: Math.round(r.width * 10) / 10,
        height: Math.round(r.height * 10) / 10,
        type,
      };
    }
    return out;
  }, surfaceSelector);
}

function assertRectsMatch(
  modeLabel: string,
  designerRects: Record<string, RectBox>,
  runtimeRects: Record<string, RectBox>,
  tolerancePx = 2
) {
  const names = Object.keys(designerRects).sort();
  expect(Object.keys(runtimeRects).sort()).toEqual(names);

  for (const name of names) {
    const d = designerRects[name];
    const r = runtimeRects[name];
    for (const prop of ['x', 'y', 'width', 'height'] as const) {
      const diff = Math.abs(d[prop] - r[prop]);
      expect(
        diff,
        `[${modeLabel}] Control "${name}" (${d.type}) ${prop} mismatch: designer=${d[prop]}px vs runtime=${r[prop]}px (diff=${diff}px > ${tolerancePx}px)`
      ).toBeLessThanOrEqual(tolerancePx);
    }
  }
}

test('Every visual control & container in CONTROL_REGISTRY aligns identically across Designer, Run, and Debug modes', async ({
  page,
}) => {
  const project = buildDynamicParityProject();

  await page.route('**/pyodide.js', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/javascript',
      body: MOCK_PYODIDE_JS,
    })
  );

  await page.goto('/');

  const fileInput = page.locator('input[type="file"][accept*=".vpproj"]').last();
  await fileInput.setInputFiles({
    name: 'dynamic_layout_parity.vpproj',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(project), 'utf-8'),
  });

  await page.getByTitle('Designer Only').click();

  const designerSurface = '[data-vp-designer-surface="parity_form"]';
  await expect(page.locator(designerSurface)).toBeVisible();

  const designerRects = await collectRelativeRects(page, designerSurface);
  expect(Object.keys(designerRects).length).toBe(project.forms[0].controls.length);

  // 1. Verify Run Mode (F5)
  await page.getByTitle('Run Python App (F5)').click();
  const runtimeSurface = '[data-vp-runtime-surface="parity_form"]';
  await expect(page.locator(runtimeSurface)).toBeVisible();

  const runRects = await collectRelativeRects(page, runtimeSurface);
  assertRectsMatch('Run Mode', designerRects, runRects);

  await page.getByTitle('Stop Running App').click();
  await expect(page.locator(runtimeSurface)).toBeHidden();

  // 2. Verify Debug Mode (Shift+F5)
  await page.getByTitle('Debug with Breakpoints & Step Execution (Shift+F5)').click();
  await expect(page.locator(runtimeSurface)).toBeVisible();

  const debugRects = await collectRelativeRects(page, runtimeSurface);
  assertRectsMatch('Debug Mode', designerRects, debugRects);

  await page.getByTitle('Stop Running App').click();
});
