import { SavedProjectSlot, VPProject } from '../types/project';
import { SLOTS_STORAGE_KEY } from '../utils/storageQuota';

export class StorageQuotaError extends Error {
  constructor(message?: string) {
    super(
      message ||
        'Browser storage is full! Delete unused resources or old saved projects, optimize large media, or download your project as a .vpproj file.'
    );
    this.name = 'StorageQuotaError';
  }
}

export function generateId(prefix = 'id'): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID().slice(0, 8)}`;
  }
  return `${prefix}_${Math.random().toString(36).slice(2, 10)}`;
}

export function listSavedSlots(): SavedProjectSlot[] {
  try {
    const raw = localStorage.getItem(SLOTS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((s) => s && s.id && s.project && Array.isArray(s.project.forms))
      .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());
  } catch {
    return [];
  }
}

function writeSlots(slots: SavedProjectSlot[]): void {
  try {
    localStorage.setItem(SLOTS_STORAGE_KEY, JSON.stringify(slots));
  } catch (err: any) {
    if (
      err?.name === 'QuotaExceededError' ||
      err?.name === 'NS_ERROR_DOM_QUOTA_REACHED' ||
      err?.code === 22 ||
      err?.code === 1014
    ) {
      throw new StorageQuotaError();
    }
    throw err;
  }
}

export function saveProjectToSlot(
  project: VPProject,
  slotId?: string | null,
  customName?: string
): SavedProjectSlot {
  const slots = listSavedSlots();
  const now = new Date().toISOString();
  const name = (customName ?? project.name).trim() || 'Untitled Project';
  const id = slotId || generateId('slot');

  const snapshot: VPProject = structuredClone({
    ...project,
    name,
    updatedAt: now,
  });

  const newSlot: SavedProjectSlot = {
    id,
    name,
    updatedAt: now,
    formCount: snapshot.forms.length,
    moduleCount: snapshot.modules.length,
    project: snapshot,
  };

  const idx = slots.findIndex((s) => s.id === id);
  if (idx >= 0) {
    slots[idx] = newSlot;
  } else {
    slots.unshift(newSlot);
  }
  writeSlots(slots);
  return newSlot;
}

export function findSavedSlotByName(
  name: string,
  excludeSlotId?: string | null
): SavedProjectSlot | undefined {
  const normalized = name.trim().toLowerCase();
  if (!normalized) return undefined;
  return listSavedSlots().find(
    (s) => s.id !== excludeSlotId && s.name.trim().toLowerCase() === normalized
  );
}

export function renameSavedSlot(slotId: string, newName: string): SavedProjectSlot[] {
  const trimmed = newName.trim();
  if (!trimmed) return listSavedSlots();
  const slots = listSavedSlots().map((s) =>
    s.id === slotId
      ? {
          ...s,
          name: trimmed,
          updatedAt: new Date().toISOString(),
          project: { ...s.project, name: trimmed, updatedAt: new Date().toISOString() },
        }
      : s
  );
  writeSlots(slots);
  return slots;
}

export function duplicateSavedSlot(slotId: string): SavedProjectSlot | null {
  const slots = listSavedSlots();
  const source = slots.find((s) => s.id === slotId);
  if (!source) return null;
  const copyName = `${source.name} (Copy)`;
  return saveProjectToSlot(
    {
      ...structuredClone(source.project),
      id: generateId('proj'),
      name: copyName,
    },
    null,
    copyName
  );
}

export function deleteSavedSlot(slotId: string): SavedProjectSlot[] {
  const slots = listSavedSlots().filter((s) => s.id !== slotId);
  writeSlots(slots);
  return slots;
}

export function downloadProjectFile(project: VPProject): void {
  const payload = JSON.stringify(project, null, 2);
  const blob = new Blob([payload], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  const safeName = project.name.replace(/[^a-zA-Z0-9_-]+/g, '_').replace(/^_+|_+$/g, '') || 'vp_project';
  a.href = url;
  a.download = `${safeName}.vpproj`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function parseProjectFile(jsonText: string): VPProject {
  const parsed = JSON.parse(jsonText);
  if (!parsed || typeof parsed !== 'object') {
    throw new Error('Invalid project file format.');
  }
  if (!Array.isArray(parsed.forms) || parsed.forms.length === 0) {
    throw new Error('Project file contains no forms.');
  }
  const forms = parsed.forms.map((f: any, idx: number) => ({
    id: typeof f.id === 'string' && f.id ? f.id : generateId('form'),
    name: typeof f.name === 'string' && f.name ? f.name : idx === 0 ? 'main_form' : `form_${idx + 1}`,
    title: typeof f.title === 'string' ? f.title : 'Form',
    width: typeof f.width === 'number' ? f.width : 600,
    height: typeof f.height === 'number' ? f.height : 420,
    bgColor: typeof f.bgColor === 'string' ? f.bgColor : '#f8fafc',
    controls: Array.isArray(f.controls) ? f.controls : [],
    code: typeof f.code === 'string' ? f.code : '',
  }));

  const modules = Array.isArray(parsed.modules)
    ? parsed.modules.map((m: any, idx: number) => ({
        id: typeof m.id === 'string' && m.id ? m.id : generateId('mod'),
        name: typeof m.name === 'string' && m.name ? m.name : `module_${idx + 1}.py`,
        code: typeof m.code === 'string' ? m.code : '',
      }))
    : [];

  const packages = Array.isArray(parsed.packages)
    ? parsed.packages.filter((p: any) => typeof p === 'string' && p.trim() !== '')
    : [];

  const resources = Array.isArray(parsed.resources)
    ? parsed.resources
        .filter((r: any) => r && typeof r.name === 'string' && typeof r.dataUrl === 'string')
        .map((r: any) => ({
          id: typeof r.id === 'string' && r.id ? r.id : generateId('res'),
          name: r.name,
          mimeType: typeof r.mimeType === 'string' ? r.mimeType : 'application/octet-stream',
          size: typeof r.size === 'number' ? r.size : 0,
          dataUrl: r.dataUrl,
        }))
    : [];

  const startupValid = forms.some((f: any) => f.id === parsed.startupFormId);
  return {
    schemaVersion: 1,
    id: typeof parsed.id === 'string' && parsed.id ? parsed.id : generateId('proj'),
    name: typeof parsed.name === 'string' && parsed.name ? parsed.name : 'Imported Project',
    startupFormId: startupValid ? parsed.startupFormId : forms[0].id,
    forms,
    modules,
    packages,
    resources,
    updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : new Date().toISOString(),
  };
}
