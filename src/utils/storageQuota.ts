import { ResourceDef, SavedProjectSlot, VPProject } from '../types/project';

/**
 * Safe browser localStorage budget (4.5 MB).
 * Most browsers cap localStorage at ~5 MB per origin; reserving ~500 KB headroom
 * prevents unexpected QuotaExceededError when saving JSON metadata & slots.
 */
export const BROWSER_STORAGE_LIMIT_BYTES = Math.round(4.5 * 1024 * 1024);

export const SLOTS_STORAGE_KEY = 'vp_studio_saved_slots_v1';

export type StorageStatus = 'ok' | 'warning' | 'danger' | 'full';

export interface StorageBreakdown {
  limitBytes: number;
  resourcesBytes: number;
  embeddedMediaBytes: number;
  projectCodeBytes: number;
  currentProjectBytes: number;
  otherSlotsBytes: number;
  otherBrowserDataBytes: number;
  totalUsedBytes: number;
  remainingBytes: number;
  usedPercent: number;
  isFull: boolean;
  status: StorageStatus;
}

export interface StorageFitResult {
  fits: boolean;
  projectedUsedBytes: number;
  projectedPercent: number;
  remainingAfterBytes: number;
  overageBytes: number;
}

export interface BrowserStorageEntry {
  key: string;
  category: 'vp-app' | 'other-site';
  sizeBytes: number;
  preview: string;
}

export function formatByteSize(bytes: number): string {
  const safe = Math.max(0, bytes);
  if (safe < 1024) return `${Math.round(safe)} B`;
  if (safe < 1024 * 1024) return `${(safe / 1024).toFixed(1)} KB`;
  return `${(safe / (1024 * 1024)).toFixed(2)} MB`;
}

/**
 * Zero-allocation UTF-8 byte length counter for measuring localStorage & JSON size.
 */
export function estimateStringStorageBytes(str: string): number {
  let bytes = 0;
  for (let i = 0; i < str.length; i++) {
    const code = str.charCodeAt(i);
    if (code < 0x80) {
      bytes += 1;
    } else if (code < 0x800) {
      bytes += 2;
    } else if (code >= 0xd800 && code <= 0xdbff) {
      // Surrogate pair (4 UTF-8 bytes)
      bytes += 4;
      i++;
    } else {
      bytes += 3;
    }
  }
  return bytes;
}

/**
 * Predicts how many bytes a raw binary file will consume once base64-encoded
 * as a data URL inside JSON/localStorage.
 */
export function estimateBase64DataUrlBytes(
  rawBytes: number,
  mimeType = 'application/octet-stream'
): number {
  const safeBytes = Math.max(0, rawBytes);
  const base64Len = Math.ceil(safeBytes / 3) * 4;
  return base64Len + mimeType.length + 13; // "data:<mime>;base64,"
}

/**
 * Estimates the decoded binary byte size of an existing data URL.
 */
export function estimateDataUrlDecodedBytes(dataUrl: string): number {
  const comma = dataUrl.indexOf(',');
  if (comma < 0) return estimateStringStorageBytes(dataUrl);
  const meta = dataUrl.slice(0, comma);
  const body = dataUrl.slice(comma + 1);
  if (meta.includes(';base64')) {
    let padding = 0;
    if (body.endsWith('==')) padding = 2;
    else if (body.endsWith('=')) padding = 1;
    return Math.max(0, Math.floor((body.length * 3) / 4) - padding);
  }
  try {
    return estimateStringStorageBytes(decodeURIComponent(body));
  } catch {
    return estimateStringStorageBytes(body);
  }
}

export function estimateResourceStorageBytes(
  res: Pick<ResourceDef, 'name' | 'mimeType' | 'dataUrl'>
): number {
  // Base64 data URLs are ASCII so .length === UTF-8 bytes; use full counter for name/mime.
  const dataBytes = res.dataUrl.length;
  const metaBytes =
    estimateStringStorageBytes(res.name) +
    estimateStringStorageBytes(res.mimeType) +
    96; // JSON keys, id, size field, punctuation
  return dataBytes + metaBytes;
}

export function estimateDataUrlStorageBytes(dataUrl: string): number {
  // Data URLs are ASCII/URI-encoded strings; add small overhead for JSON escaping if any.
  return dataUrl.length;
}

export function measureProjectResourcesBytes(project: VPProject): number {
  const resources = project.resources ?? [];
  let total = 0;
  for (const res of resources) {
    if (!res || typeof res.dataUrl !== 'string') continue;
    total += estimateResourceStorageBytes(res);
  }
  return total;
}

export function measureEmbeddedControlMediaBytes(project: VPProject): number {
  let total = 0;
  for (const form of project.forms) {
    for (const ctrl of form.controls) {
      if (!ctrl.props) continue;
      for (const val of Object.values(ctrl.props)) {
        if (typeof val === 'string' && val.startsWith('data:')) {
          total += estimateDataUrlStorageBytes(val);
        }
      }
    }
  }
  return total;
}

export function measureProjectCodeAndMetadataBytes(project: VPProject): number {
  let total = 240; // project envelope metadata
  total += estimateStringStorageBytes(project.name || '');
  for (const pkg of project.packages ?? []) {
    total += estimateStringStorageBytes(pkg) + 4;
  }
  for (const mod of project.modules) {
    total += estimateStringStorageBytes(mod.name) + estimateStringStorageBytes(mod.code) + 48;
  }
  for (const form of project.forms) {
    total +=
      estimateStringStorageBytes(form.name) +
      estimateStringStorageBytes(form.title) +
      estimateStringStorageBytes(form.code) +
      120;
    for (const ctrl of form.controls) {
      total += estimateStringStorageBytes(ctrl.name) + 96;
      if (ctrl.props) {
        for (const [k, v] of Object.entries(ctrl.props)) {
          total += k.length + 6;
          if (typeof v === 'string') {
            if (!v.startsWith('data:')) {
              total += estimateStringStorageBytes(v);
            }
          } else if (v !== undefined) {
            try {
              total += estimateStringStorageBytes(JSON.stringify(v));
            } catch {
              total += 16;
            }
          }
        }
      }
    }
  }
  return total;
}

/**
 * Measures bytes occupied in localStorage separated into:
 * - otherSlotsBytes: other saved VP Studio project slots (excluding currentSlotId)
 * - otherBrowserDataBytes: other localStorage keys on the same origin (e.g. vp_app_* Storage controls or sibling sites)
 */
export function measureOtherLocalStorageBreakdown(excludeSlotId: string | null): {
  otherSlotsBytes: number;
  otherBrowserDataBytes: number;
} {
  if (typeof localStorage === 'undefined') {
    return { otherSlotsBytes: 0, otherBrowserDataBytes: 0 };
  }
  let otherSlotsBytes = 0;
  let otherBrowserDataBytes = 0;
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (!key) continue;
      const val = localStorage.getItem(key) ?? '';
      if (key === SLOTS_STORAGE_KEY) {
        try {
          const parsed = JSON.parse(val);
          if (Array.isArray(parsed)) {
            for (const slot of parsed) {
              if (!slot || (excludeSlotId && slot.id === excludeSlotId)) continue;
              otherSlotsBytes += estimateStringStorageBytes(JSON.stringify(slot)) + 2;
            }
          } else {
            otherBrowserDataBytes += estimateStringStorageBytes(val);
          }
        } catch {
          otherBrowserDataBytes += estimateStringStorageBytes(val);
        }
      } else {
        otherBrowserDataBytes +=
          estimateStringStorageBytes(key) + estimateStringStorageBytes(val);
      }
    }
  } catch {
    return { otherSlotsBytes: 0, otherBrowserDataBytes: 0 };
  }
  return { otherSlotsBytes, otherBrowserDataBytes };
}

export function measureOtherLocalStorageBytes(excludeSlotId: string | null): number {
  const { otherSlotsBytes, otherBrowserDataBytes } =
    measureOtherLocalStorageBreakdown(excludeSlotId);
  return otherSlotsBytes + otherBrowserDataBytes;
}

export function estimateSavedSlotBytes(slot: SavedProjectSlot): number {
  try {
    return estimateStringStorageBytes(JSON.stringify(slot));
  } catch {
    return 0;
  }
}

/**
 * Lists all localStorage entries other than VP Studio's saved project slots,
 * classified into VP Studio app Storage control keys (`vp_app_*`) vs other keys
 * sharing the same browser domain.
 */
export function listOtherBrowserStorageEntries(): BrowserStorageEntry[] {
  if (typeof localStorage === 'undefined') return [];
  const entries: BrowserStorageEntry[] = [];
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (!key || key === SLOTS_STORAGE_KEY) continue;
      const val = localStorage.getItem(key) ?? '';
      const sizeBytes = estimateStringStorageBytes(key) + estimateStringStorageBytes(val);
      const compactVal = val.replace(/\s+/g, ' ').trim();
      const preview = compactVal.length > 120 ? `${compactVal.slice(0, 120)}…` : compactVal;
      entries.push({
        key,
        category: key.startsWith('vp_app_') ? 'vp-app' : 'other-site',
        sizeBytes,
        preview,
      });
    }
  } catch {
    return [];
  }
  return entries.sort((a, b) => b.sizeBytes - a.sizeBytes || a.key.localeCompare(b.key));
}

export function deleteBrowserStorageKey(key: string): boolean {
  if (typeof localStorage === 'undefined' || !key || key === SLOTS_STORAGE_KEY) return false;
  try {
    localStorage.removeItem(key);
    return true;
  } catch {
    return false;
  }
}

export function clearVpAppStorageKeys(): number {
  if (typeof localStorage === 'undefined') return 0;
  const toRemove: string[] = [];
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key && key.startsWith('vp_app_')) {
        toRemove.push(key);
      }
    }
    for (const key of toRemove) {
      localStorage.removeItem(key);
    }
  } catch {
    return 0;
  }
  return toRemove.length;
}

export function calculateStorageBreakdown(
  project: VPProject,
  currentSlotId: string | null,
  options?: {
    limitBytes?: number;
    overrideOtherSlotsBytes?: number;
    overrideOtherBrowserDataBytes?: number;
  }
): StorageBreakdown {
  const limitBytes = options?.limitBytes ?? BROWSER_STORAGE_LIMIT_BYTES;
  const resourcesBytes = measureProjectResourcesBytes(project);
  const embeddedMediaBytes = measureEmbeddedControlMediaBytes(project);
  const projectCodeBytes = measureProjectCodeAndMetadataBytes(project);
  const currentProjectBytes = resourcesBytes + embeddedMediaBytes + projectCodeBytes;

  const measuredOther =
    options?.overrideOtherSlotsBytes === undefined ||
    options?.overrideOtherBrowserDataBytes === undefined
      ? measureOtherLocalStorageBreakdown(currentSlotId)
      : { otherSlotsBytes: 0, otherBrowserDataBytes: 0 };

  const otherSlotsBytes =
    options?.overrideOtherSlotsBytes !== undefined
      ? Math.max(0, options.overrideOtherSlotsBytes)
      : measuredOther.otherSlotsBytes;
  const otherBrowserDataBytes =
    options?.overrideOtherBrowserDataBytes !== undefined
      ? Math.max(0, options.overrideOtherBrowserDataBytes)
      : options?.overrideOtherSlotsBytes !== undefined
        ? 0
        : measuredOther.otherBrowserDataBytes;

  const totalUsedBytes = currentProjectBytes + otherSlotsBytes + otherBrowserDataBytes;
  const remainingBytes = Math.max(0, limitBytes - totalUsedBytes);
  const usedPercent = limitBytes > 0 ? (totalUsedBytes / limitBytes) * 100 : 100;
  const isFull = totalUsedBytes >= limitBytes;

  let status: StorageStatus = 'ok';
  if (isFull) status = 'full';
  else if (usedPercent >= 90) status = 'danger';
  else if (usedPercent >= 70) status = 'warning';

  return {
    limitBytes,
    resourcesBytes,
    embeddedMediaBytes,
    projectCodeBytes,
    currentProjectBytes,
    otherSlotsBytes,
    otherBrowserDataBytes,
    totalUsedBytes,
    remainingBytes,
    usedPercent,
    isFull,
    status,
  };
}

export function canFitInStorage(
  breakdown: StorageBreakdown,
  incomingStorageBytes: number,
  replacedStorageBytes = 0
): StorageFitResult {
  const projectedUsedBytes = Math.max(
    0,
    breakdown.totalUsedBytes - replacedStorageBytes + incomingStorageBytes
  );
  const projectedPercent =
    breakdown.limitBytes > 0 ? (projectedUsedBytes / breakdown.limitBytes) * 100 : 100;
  const remainingAfterBytes = Math.max(0, breakdown.limitBytes - projectedUsedBytes);
  const overageBytes = Math.max(0, projectedUsedBytes - breakdown.limitBytes);

  return {
    fits: projectedUsedBytes <= breakdown.limitBytes,
    projectedUsedBytes,
    projectedPercent,
    remainingAfterBytes,
    overageBytes,
  };
}
