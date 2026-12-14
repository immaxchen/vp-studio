import { describe, expect, it } from 'vitest';
import { CONTROL_REGISTRY } from '../controls/registry';
import renderPreviewRaw from '../controls/renderPreview.tsx?raw';
import runtimeEngineRaw from './runtimeEngine.js?raw';
import runtimeStylesRaw from './runtimeStyles.css?raw';

function extractCssRuleBlock(css: string, selector: string): string | null {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const re = new RegExp(`(?:^|[},\\s])${escaped}\\s*\\{([^}]*)\\}`, 'm');
  const match = css.match(re);
  return match ? match[1] : null;
}

describe('Designer vs Runtime Layout & Control Consistency', () => {
  it('keeps .vp-ctrl absolutely positioned and forbids any root .vp-ctrl-* class from overriding position', () => {
    const baseRule = extractCssRuleBlock(runtimeStylesRaw, '.vp-ctrl');
    expect(baseRule).not.toBeNull();
    expect(baseRule!).toMatch(/position\s*:\s*absolute/);

    // Collect every companion class assigned alongside `vp-ctrl` in runtimeEngine.js
    const rootClasses = new Set<string>();
    for (const match of runtimeEngineRaw.matchAll(/el\.className\s*=\s*['"]([^'"]+)['"]/g)) {
      const classes = match[1].split(/\s+/).filter(Boolean);
      if (classes.includes('vp-ctrl')) {
        for (const cls of classes) {
          if (cls !== 'vp-ctrl') rootClasses.add(cls);
        }
      }
    }

    expect(rootClasses.size).toBeGreaterThan(0);

    for (const cls of rootClasses) {
      const block = extractCssRuleBlock(runtimeStylesRaw, `.${cls}`);
      if (!block) continue;
      expect(
        block,
        `.${cls} must not override .vp-ctrl's position: absolute (causes flow stacking shift in Run/Debug mode)`
      ).not.toMatch(/position\s*:/);
    }
  });

  it('implements every visual control type in both Designer (renderPreview.tsx) and Runtime (runtimeEngine.js)', () => {
    const visualTypes = Object.values(CONTROL_REGISTRY)
      .filter((def) => !def.isNonVisual)
      .map((def) => def.type);

    expect(visualTypes.length).toBeGreaterThan(0);

    for (const type of visualTypes) {
      expect(
        renderPreviewRaw,
        `Missing Designer preview handler for ${type} in renderPreview.tsx`
      ).toContain(`case '${type}':`);
      expect(
        runtimeEngineRaw,
        `Missing Runtime handler for ${type} in runtimeEngine.js`
      ).toContain(`case '${type}':`);
    }
  });

  it('mounts children for every container type declared in CONTROL_REGISTRY', () => {
    const containerTypes = Object.values(CONTROL_REGISTRY)
      .filter((def) => def.isContainer)
      .map((def) => def.type);

    expect(containerTypes.length).toBeGreaterThan(0);

    for (const ctype of containerTypes) {
      expect(
        runtimeEngineRaw,
        `Container "${ctype}" is missing child-mounting logic in runtimeEngine.js`
      ).toContain(`parentState.def.type === '${ctype}'`);
    }
  });
});
