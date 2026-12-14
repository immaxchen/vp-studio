import { ResourceDef, VPProject } from '../types/project';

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
 * Measures bytes occupied in localStorage by other saved project slots
 * (excluding the currently opened slot so it isn't double-counted) plus any other keys.
 */
export function measureOtherLocalStorageBytes(excludeSlotId: string | null): number {
  if (typeof localStorage === 'undefined') return 0;
  let total = 0;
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
              total += estimateStringStorageBytes(JSON.stringify(slot)) + 2;
            }
          } else {
            total += estimateStringStorageBytes(val);
          }
        } catch {
          total += estimateStringStorageBytes(val);
        }
      } else {
        total += estimateStringStorageBytes(key) + estimateStringStorageBytes(val);
      }
    }
  } catch {
    return 0;
  }
  return total;
}

export function calculateStorageBreakdown(
  project: VPProject,
  currentSlotId: string | null,
  options?: { limitBytes?: number; overrideOtherSlotsBytes?: number }
): StorageBreakdown {
  const limitBytes = options?.limitBytes ?? BROWSER_STORAGE_LIMIT_BYTES;
  const resourcesBytes = measureProjectResourcesBytes(project);
  const embeddedMediaBytes = measureEmbeddedControlMediaBytes(project);
  const projectCodeBytes = measureProjectCodeAndMetadataBytes(project);
  const currentProjectBytes = resourcesBytes + embeddedMediaBytes + projectCodeBytes;
  const otherSlotsBytes =
    options?.overrideOtherSlotsBytes !== undefined
      ? Math.max(0, options.overrideOtherSlotsBytes)
      : measureOtherLocalStorageBytes(currentSlotId);

  const totalUsedBytes = currentProjectBytes + otherSlotsBytes;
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
