import { describe, expect, it } from 'vitest';
import { VPProject } from '../types/project';
import {
  BROWSER_STORAGE_LIMIT_BYTES,
  calculateStorageBreakdown,
  canFitInStorage,
  clearVpAppStorageKeys,
  deleteBrowserStorageKey,
  estimateBase64DataUrlBytes,
  estimateDataUrlDecodedBytes,
  estimateStringStorageBytes,
  formatByteSize,
  listOtherBrowserStorageEntries,
  SLOTS_STORAGE_KEY,
} from './storageQuota';

function makeProject(overrides: Partial<VPProject> = {}): VPProject {
  return {
    schemaVersion: 1,
    id: 'proj_test',
    name: 'Test App',
    startupFormId: 'form_1',
    forms: [
      {
        id: 'form_1',
        name: 'main_form',
        title: 'Main',
        width: 560,
        height: 400,
        bgColor: '#ffffff',
        controls: [],
        code: 'from vp import form\n',
      },
    ],
    modules: [],
    packages: [],
    resources: [],
    updatedAt: '2026-01-01T00:00:00.000Z',
    ...overrides,
  };
}

describe('storageQuota', () => {
  it('formats byte sizes cleanly', () => {
    expect(formatByteSize(0)).toBe('0 B');
    expect(formatByteSize(512)).toBe('512 B');
    expect(formatByteSize(2048)).toBe('2.0 KB');
    expect(formatByteSize(1.5 * 1024 * 1024)).toBe('1.50 MB');
  });

  it('counts ASCII and multi-byte UTF-8 characters accurately', () => {
    expect(estimateStringStorageBytes('hello')).toBe(5);
    expect(estimateStringStorageBytes('中文')).toBe(6);
    expect(estimateStringStorageBytes('🚀')).toBe(4);
  });

  it('estimates base64 data URL size and decodes back consistently', () => {
    const raw = 3000;
    const predicted = estimateBase64DataUrlBytes(raw, 'image/jpeg');
    expect(predicted).toBe(4000 + 'image/jpeg'.length + 13);

    const sampleDataUrl = `data:image/jpeg;base64,${'A'.repeat(4000)}`;
    expect(estimateDataUrlDecodedBytes(sampleDataUrl)).toBe(3000);
  });

  it('breaks down resources, embedded control media, code, and other slots', () => {
    const resDataUrl = `data:image/png;base64,${'A'.repeat(100_000)}`;
    const embDataUrl = `data:audio/mpeg;base64,${'B'.repeat(50_000)}`;
    const project = makeProject({
      resources: [
        {
          id: 'res_1',
          name: 'hero.png',
          mimeType: 'image/png',
          size: 75_000,
          dataUrl: resDataUrl,
        },
      ],
      forms: [
        {
          id: 'form_1',
          name: 'main_form',
          title: 'Main',
          width: 560,
          height: 400,
          bgColor: '#ffffff',
          controls: [
            {
              id: 'ctrl_1',
              type: 'Sound',
              name: 'snd_bgm',
              x: 0,
              y: 0,
              width: 0,
              height: 0,
              zIndex: 1,
              props: { src: embDataUrl, volume: 0.7, loop: true },
            },
          ],
          code: 'from vp import form\n',
        },
      ],
    });

    const b = calculateStorageBreakdown(project, null, {
      limitBytes: 1_000_000,
      overrideOtherSlotsBytes: 200_000,
      overrideOtherBrowserDataBytes: 84,
    });

    expect(b.resourcesBytes).toBeGreaterThan(100_000);
    expect(b.embeddedMediaBytes).toBe(embDataUrl.length);
    expect(b.otherSlotsBytes).toBe(200_000);
    expect(b.otherBrowserDataBytes).toBe(84);
    expect(b.projectCodeBytes).toBeGreaterThan(0);
    expect(b.totalUsedBytes).toBe(
      b.resourcesBytes +
        b.embeddedMediaBytes +
        b.projectCodeBytes +
        b.otherSlotsBytes +
        b.otherBrowserDataBytes
    );
    expect(b.isFull).toBe(false);
    expect(b.status).toBe('ok');
  });

  it('marks status as warning, danger, and full at proper thresholds', () => {
    const project = makeProject();
    const limit = 1_000_000;

    const warn = calculateStorageBreakdown(project, null, {
      limitBytes: limit,
      overrideOtherSlotsBytes: 750_000,
    });
    expect(warn.status).toBe('warning');
    expect(warn.isFull).toBe(false);

    const danger = calculateStorageBreakdown(project, null, {
      limitBytes: limit,
      overrideOtherSlotsBytes: 920_000,
    });
    expect(danger.status).toBe('danger');
    expect(danger.isFull).toBe(false);

    const full = calculateStorageBreakdown(project, null, {
      limitBytes: limit,
      overrideOtherSlotsBytes: 1_000_000,
    });
    expect(full.status).toBe('full');
    expect(full.isFull).toBe(true);
    expect(full.remainingBytes).toBe(0);
  });

  it('evaluates fit checks including replacing an existing embedded media prop', () => {
    const project = makeProject();
    const breakdown = calculateStorageBreakdown(project, null, {
      limitBytes: BROWSER_STORAGE_LIMIT_BYTES,
      overrideOtherSlotsBytes: BROWSER_STORAGE_LIMIT_BYTES - 500_000,
    });

    const fitsSmall = canFitInStorage(breakdown, 200_000);
    expect(fitsSmall.fits).toBe(true);
    expect(fitsSmall.overageBytes).toBe(0);

    const overflows = canFitInStorage(breakdown, 800_000);
    expect(overflows.fits).toBe(false);
    expect(overflows.overageBytes).toBeGreaterThan(0);

    // Replacing a 500 KB existing embedded image frees its space first
    const fitsWithReplace = canFitInStorage(breakdown, 800_000, 500_000);
    expect(fitsWithReplace.fits).toBe(true);
  });

  it('lists, classifies, and safely deletes non-slot browser storage keys', () => {
    const store = new Map<string, string>([
      [SLOTS_STORAGE_KEY, '[]'],
      ['vp_app_pet_score', '120'],
      ['other_site_pref', '{"theme":"dark"}'],
    ]);
    const mockStorage = {
      get length() {
        return store.size;
      },
      key(i: number) {
        return Array.from(store.keys())[i] ?? null;
      },
      getItem(k: string) {
        return store.get(k) ?? null;
      },
      removeItem(k: string) {
        store.delete(k);
      },
    };
    (globalThis as any).localStorage = mockStorage;

    try {
      const entries = listOtherBrowserStorageEntries();
      expect(entries.map((e) => e.key).sort()).toEqual(['other_site_pref', 'vp_app_pet_score']);
      expect(entries.find((e) => e.key === 'vp_app_pet_score')?.category).toBe('vp-app');
      expect(entries.find((e) => e.key === 'other_site_pref')?.category).toBe('other-site');

      // Guard: refuses to delete saved slots key via generic key remover
      expect(deleteBrowserStorageKey(SLOTS_STORAGE_KEY)).toBe(false);
      expect(store.has(SLOTS_STORAGE_KEY)).toBe(true);

      // Clears only vp_app_* keys
      expect(clearVpAppStorageKeys()).toBe(1);
      expect(store.has('vp_app_pet_score')).toBe(false);
      expect(store.has('other_site_pref')).toBe(true);

      // Deletes individual other-site key when requested
      expect(deleteBrowserStorageKey('other_site_pref')).toBe(true);
      expect(store.has('other_site_pref')).toBe(false);
    } finally {
      delete (globalThis as any).localStorage;
    }
  });
});
