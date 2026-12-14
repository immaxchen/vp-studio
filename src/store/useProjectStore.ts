import { create } from 'zustand';
import { CONTROL_REGISTRY } from '../controls/registry';
import {
  ConsoleEntry,
  ControlDef,
  ControlType,
  DebugPauseState,
  FormDef,
  ModuleDef,
  ResourceDef,
  VPProject,
} from '../types/project';
import {
  createStarterFormCode,
  ensureEventHandler,
  renameControlInCode,
  renameCrossFormControlInCode,
  renameFormInCode,
  renameModuleInCode,
  renameResourceInCode,
} from '../utils/codeGen';
import { generateId } from './storageService';

export type ActiveDocument =
  | { kind: 'form'; id: string }
  | { kind: 'module'; id: string };

export interface PendingPlacement {
  type: ControlType;
  x: number;
  y: number;
  parentId?: string | null;
  tabIndex?: number;
}

export interface EditorJumpTarget {
  fileName: string;
  lineNumber: number;
  seq: number;
}

export function createBlankProject(name = 'Untitled Project'): VPProject {
  const formId = generateId('form');
  return {
    schemaVersion: 1,
    id: generateId('proj'),
    name,
    startupFormId: formId,
    forms: [
      {
        id: formId,
        name: 'main_form',
        title: 'My Python App',
        width: 560,
        height: 400,
        bgColor: '#f8fafc',
        controls: [],
        code: createStarterFormCode('main_form'),
      },
    ],
    modules: [],
    packages: [],
    resources: [],
    updatedAt: new Date().toISOString(),
  };
}

interface ProjectStoreState {
  project: VPProject;
  currentSlotId: string | null;
  isDirty: boolean;
  activeDocument: ActiveDocument;
  selectedControlIds: string[];
  clipboardControls: ControlDef[];

  historyPast: VPProject[];
  historyFuture: VPProject[];

  // Editor & Designer UI state
  activeTool: ControlType | 'Pointer';
  pendingPlacement: PendingPlacement | null;
  viewMode: 'split' | 'designer' | 'code';
  theme: 'light' | 'dark';
  showGrid: boolean;
  snapToGrid: boolean;
  zoom: number;
  editorJumpTarget: EditorJumpTarget | null;

  // Runtime & Debugger state
  pyodideStatus: 'idle' | 'loading' | 'ready' | 'error';
  packageLoadStatus: { loading: string[]; loaded: string[]; error: string | null };
  isRunning: boolean;
  isDebugging: boolean;
  debugPause: DebugPauseState | null;
  breakpoints: Record<string, number[]>;
  consoleEntries: ConsoleEntry[];
  bottomPanelTab: 'console' | 'debug';

  // Modals
  showStartModal: boolean;
  showExportModal: boolean;
  showHelpModal: boolean;
  showPackageModal: boolean;
  showResourceModal: boolean;
  selectedResourceId: string | null;
  showBrowserStorageModal: boolean;
  browserStorageTab: 'slots' | 'data';
  storageRevision: number;

  // Helpers
  getActiveForm: () => FormDef | null;
  getActiveModule: () => ModuleDef | null;

  // Project lifecycle
  loadProject: (project: VPProject, slotId?: string | null) => void;
  markSaved: (slotId: string, name?: string) => void;
  syncRenamedSlotName: (slotId: string, newName: string) => void;

  // History
  pushHistory: () => void;
  undo: () => void;
  redo: () => void;

  // Navigation & selection
  setActiveDocument: (doc: ActiveDocument) => void;
  setSelectedControlIds: (ids: string[]) => void;
  setActiveTool: (tool: ControlType | 'Pointer') => void;
  setPendingPlacement: (placement: PendingPlacement | null) => void;

  // Form operations
  addForm: (name: string, title?: string) => void;
  renameForm: (formId: string, newName: string) => { updatedRefs: number };
  deleteForm: (formId: string) => void;
  setStartupForm: (formId: string) => void;
  updateFormProps: (formId: string, patch: Partial<Pick<FormDef, 'title' | 'width' | 'height' | 'bgColor'>>) => void;
  updateFormCode: (formId: string, code: string) => void;

  // Module operations
  addModule: (name: string) => void;
  renameModule: (moduleId: string, newName: string) => { updatedRefs: number };
  deleteModule: (moduleId: string) => void;
  updateModuleCode: (moduleId: string, code: string) => void;

  // Package dependencies
  setProjectPackages: (packages: string[]) => void;
  removeProjectPackage: (pkgName: string) => void;
  setPackageLoadStatus: (status: { loading: string[]; loaded: string[]; error: string | null }) => void;

  // Project resources
  addResource: (resource: Omit<ResourceDef, 'id'>) => ResourceDef;
  renameResource: (resourceId: string, newName: string) => { updatedProps: number; updatedCode: number };
  deleteResource: (resourceId: string) => void;

  // Control operations
  addControl: (
    type: ControlType,
    name: string,
    x: number,
    y: number,
    initialCaption?: string,
    parentId?: string | null,
    tabIndex?: number
  ) => void;
  updateControl: (controlId: string, patch: Partial<ControlDef>, recordHistory?: boolean) => void;
  updateControlProp: (controlId: string, key: string, value: any, recordHistory?: boolean) => void;
  moveOrResizeControls: (
    updates: Array<{
      id: string;
      x?: number;
      y?: number;
      width?: number;
      height?: number;
      parentId?: string | null;
      tabIndex?: number;
    }>
  ) => void;
  renameControl: (controlId: string, newName: string) => { renamedCount: number };
  deleteControls: (controlIds: string[]) => void;
  copySelectedControls: () => void;
  pasteControls: () => void;
  bringToFront: (controlId: string) => void;
  sendToBack: (controlId: string) => void;

  // Code generation & jumping
  openOrCreateEventHandler: (
    target: { kind: 'form' } | { kind: 'control'; controlId: string },
    eventName: string
  ) => void;
  jumpToFileLine: (fileName: string, lineNumber: number) => void;

  // View & UI
  setViewMode: (mode: 'split' | 'designer' | 'code') => void;
  toggleTheme: () => void;
  setShowGrid: (v: boolean) => void;
  setSnapToGrid: (v: boolean) => void;
  setZoom: (z: number) => void;
  setBottomPanelTab: (tab: 'console' | 'debug') => void;
  setShowStartModal: (v: boolean) => void;
  setShowExportModal: (v: boolean) => void;
  setShowHelpModal: (v: boolean) => void;
  setShowPackageModal: (v: boolean) => void;
  setShowResourceModal: (v: boolean, focusResourceId?: string | null) => void;
  setShowBrowserStorageModal: (v: boolean, initialTab?: 'slots' | 'data') => void;
  bumpStorageRevision: () => void;

  // Runtime & Debug
  setPyodideStatus: (status: 'idle' | 'loading' | 'ready' | 'error') => void;
  setRunState: (isRunning: boolean, isDebugging?: boolean) => void;
  setDebugPause: (pause: DebugPauseState | null) => void;
  toggleBreakpoint: (fileName: string, lineNumber: number) => void;
  clearBreakpoints: () => void;
  appendConsole: (entry: Omit<ConsoleEntry, 'id' | 'timestamp'>) => void;
  clearConsole: () => void;
}

const MAX_HISTORY = 60;

const initialBlank = createBlankProject('Untitled Project');

export const useProjectStore = create<ProjectStoreState>((set, get) => ({
  project: initialBlank,
  currentSlotId: null,
  isDirty: false,
  activeDocument: { kind: 'form', id: initialBlank.forms[0].id },
  selectedControlIds: [],
  clipboardControls: [],

  historyPast: [],
  historyFuture: [],

  activeTool: 'Pointer',
  pendingPlacement: null,
  viewMode: 'split',
  theme: 'light',
  showGrid: true,
  snapToGrid: true,
  zoom: 1,
  editorJumpTarget: null,

  pyodideStatus: 'idle',
  packageLoadStatus: { loading: [], loaded: [], error: null },
  isRunning: false,
  isDebugging: false,
  debugPause: null,
  breakpoints: {},
  consoleEntries: [],
  bottomPanelTab: 'console',

  showStartModal: true,
  showExportModal: false,
  showHelpModal: false,
  showPackageModal: false,
  showResourceModal: false,
  selectedResourceId: null,
  showBrowserStorageModal: false,
  browserStorageTab: 'slots',
  storageRevision: 0,

  getActiveForm: () => {
    const { project, activeDocument } = get();
    if (activeDocument.kind !== 'form') return null;
    return project.forms.find((f) => f.id === activeDocument.id) ?? project.forms[0] ?? null;
  },

  getActiveModule: () => {
    const { project, activeDocument } = get();
    if (activeDocument.kind !== 'module') return null;
    return project.modules.find((m) => m.id === activeDocument.id) ?? null;
  },

  loadProject: (project, slotId = null) => {
    const cloned = structuredClone(project);
    const firstForm = cloned.forms.find((f) => f.id === cloned.startupFormId) ?? cloned.forms[0];
    set({
      project: cloned,
      currentSlotId: slotId,
      isDirty: false,
      activeDocument: { kind: 'form', id: firstForm.id },
      selectedControlIds: [],
      historyPast: [],
      historyFuture: [],
      breakpoints: {},
      debugPause: null,
      isRunning: false,
      isDebugging: false,
      pendingPlacement: null,
      activeTool: 'Pointer',
    });
  },

  markSaved: (slotId, name) => {
    set((s) => ({
      currentSlotId: slotId,
      isDirty: false,
      project: {
        ...s.project,
        name: name ?? s.project.name,
        updatedAt: new Date().toISOString(),
      },
    }));
  },

  syncRenamedSlotName: (slotId, newName) => {
    set((s) => {
      if (s.currentSlotId !== slotId) return s;
      return {
        project: {
          ...s.project,
          name: newName,
          updatedAt: new Date().toISOString(),
        },
      };
    });
  },

  pushHistory: () => {
    set((s) => ({
      historyPast: [...s.historyPast.slice(-(MAX_HISTORY - 1)), structuredClone(s.project)],
      historyFuture: [],
    }));
  },

  undo: () => {
    const { historyPast, project, historyFuture } = get();
    if (historyPast.length === 0) return;
    const previous = historyPast[historyPast.length - 1];
    const nextPast = historyPast.slice(0, -1);
    const currentFormExists = previous.forms.some(
      (f) => get().activeDocument.kind === 'form' && f.id === get().activeDocument.id
    );
    const currentModExists = previous.modules.some(
      (m) => get().activeDocument.kind === 'module' && m.id === get().activeDocument.id
    );
    set({
      project: previous,
      historyPast: nextPast,
      historyFuture: [structuredClone(project), ...historyFuture.slice(0, MAX_HISTORY - 1)],
      isDirty: true,
      selectedControlIds: [],
      activeDocument:
        currentFormExists || currentModExists
          ? get().activeDocument
          : { kind: 'form', id: previous.forms[0].id },
    });
  },

  redo: () => {
    const { historyFuture, project, historyPast } = get();
    if (historyFuture.length === 0) return;
    const next = historyFuture[0];
    const restFuture = historyFuture.slice(1);
    set({
      project: next,
      historyPast: [...historyPast.slice(-(MAX_HISTORY - 1)), structuredClone(project)],
      historyFuture: restFuture,
      isDirty: true,
      selectedControlIds: [],
    });
  },

  setActiveDocument: (doc) => set({ activeDocument: doc, selectedControlIds: [] }),
  setSelectedControlIds: (ids) => set({ selectedControlIds: ids }),
  setActiveTool: (tool) => set({ activeTool: tool }),
  setPendingPlacement: (placement) => set({ pendingPlacement: placement }),

  addForm: (name, title) => {
    get().pushHistory();
    const id = generateId('form');
    const newForm: FormDef = {
      id,
      name,
      title: title || name,
      width: 560,
      height: 400,
      bgColor: '#f8fafc',
      controls: [],
      code: createStarterFormCode(name),
    };
    set((s) => ({
      project: {
        ...s.project,
        forms: [...s.project.forms, newForm],
        updatedAt: new Date().toISOString(),
      },
      activeDocument: { kind: 'form', id },
      selectedControlIds: [],
      isDirty: true,
    }));
  },

  renameForm: (formId, newName) => {
    const target = get().project.forms.find((f) => f.id === formId);
    const trimmed = newName.trim();
    if (!target || !trimmed || target.name === trimmed) return { updatedRefs: 0 };

    get().pushHistory();
    const oldName = target.name;
    let updatedRefs = 0;

    set((s) => {
      const nextForms = s.project.forms.map((f) => {
        const res = renameFormInCode(f.code, oldName, trimmed);
        updatedRefs += res.count;
        return {
          ...f,
          name: f.id === formId ? trimmed : f.name,
          code: res.code,
        };
      });
      const nextModules = s.project.modules.map((m) => {
        const res = renameFormInCode(m.code, oldName, trimmed);
        updatedRefs += res.count;
        return { ...m, code: res.code };
      });
      const oldBpKey = `${oldName}.py`;
      const newBpKey = `${trimmed}.py`;
      let nextBreakpoints = s.breakpoints;
      if (s.breakpoints[oldBpKey]) {
        const { [oldBpKey]: lines, ...rest } = s.breakpoints;
        nextBreakpoints = { ...rest, [newBpKey]: lines };
      }

      return {
        project: {
          ...s.project,
          forms: nextForms,
          modules: nextModules,
          updatedAt: new Date().toISOString(),
        },
        breakpoints: nextBreakpoints,
        isDirty: true,
      };
    });

    return { updatedRefs };
  },

  deleteForm: (formId) => {
    const { project } = get();
    if (project.forms.length <= 1) return;
    get().pushHistory();
    const remaining = project.forms.filter((f) => f.id !== formId);
    const nextStartup = project.startupFormId === formId ? remaining[0].id : project.startupFormId;
    set((s) => ({
      project: {
        ...s.project,
        forms: remaining,
        startupFormId: nextStartup,
        updatedAt: new Date().toISOString(),
      },
      activeDocument:
        s.activeDocument.kind === 'form' && s.activeDocument.id === formId
          ? { kind: 'form', id: remaining[0].id }
          : s.activeDocument,
      selectedControlIds: [],
      isDirty: true,
    }));
  },

  setStartupForm: (formId) => {
    get().pushHistory();
    set((s) => ({
      project: { ...s.project, startupFormId: formId, updatedAt: new Date().toISOString() },
      isDirty: true,
    }));
  },

  updateFormProps: (formId, patch) => {
    get().pushHistory();
    set((s) => ({
      project: {
        ...s.project,
        forms: s.project.forms.map((f) => (f.id === formId ? { ...f, ...patch } : f)),
        updatedAt: new Date().toISOString(),
      },
      isDirty: true,
    }));
  },

  updateFormCode: (formId, code) => {
    set((s) => ({
      project: {
        ...s.project,
        forms: s.project.forms.map((f) => (f.id === formId ? { ...f, code } : f)),
        updatedAt: new Date().toISOString(),
      },
      isDirty: true,
    }));
  },

  addModule: (rawName) => {
    get().pushHistory();
    const name = rawName.endsWith('.py') ? rawName : `${rawName}.py`;
    const id = generateId('mod');
    const mod: ModuleDef = {
      id,
      name,
      code: `# Shared Python module: ${name}\n\ndef greet(name):\n    return f"Hello, {name}!"\n`,
    };
    set((s) => ({
      project: {
        ...s.project,
        modules: [...s.project.modules, mod],
        updatedAt: new Date().toISOString(),
      },
      activeDocument: { kind: 'module', id },
      selectedControlIds: [],
      isDirty: true,
    }));
  },

  renameModule: (moduleId, rawName) => {
    const target = get().project.modules.find((m) => m.id === moduleId);
    const trimmed = rawName.trim();
    if (!target || !trimmed) return { updatedRefs: 0 };
    const name = trimmed.endsWith('.py') ? trimmed : `${trimmed}.py`;
    if (target.name === name) return { updatedRefs: 0 };

    get().pushHistory();
    const oldName = target.name;
    let updatedRefs = 0;

    set((s) => {
      const nextForms = s.project.forms.map((f) => {
        const res = renameModuleInCode(f.code, oldName, name);
        updatedRefs += res.count;
        return { ...f, code: res.code };
      });
      const nextModules = s.project.modules.map((m) => {
        const res = renameModuleInCode(m.code, oldName, name);
        updatedRefs += res.count;
        return {
          ...m,
          name: m.id === moduleId ? name : m.name,
          code: res.code,
        };
      });
      let nextBreakpoints = s.breakpoints;
      if (s.breakpoints[oldName]) {
        const { [oldName]: lines, ...rest } = s.breakpoints;
        nextBreakpoints = { ...rest, [name]: lines };
      }

      return {
        project: {
          ...s.project,
          forms: nextForms,
          modules: nextModules,
          updatedAt: new Date().toISOString(),
        },
        breakpoints: nextBreakpoints,
        isDirty: true,
      };
    });

    return { updatedRefs };
  },

  deleteModule: (moduleId) => {
    get().pushHistory();
    set((s) => ({
      project: {
        ...s.project,
        modules: s.project.modules.filter((m) => m.id !== moduleId),
        updatedAt: new Date().toISOString(),
      },
      activeDocument:
        s.activeDocument.kind === 'module' && s.activeDocument.id === moduleId
          ? { kind: 'form', id: s.project.forms[0].id }
          : s.activeDocument,
      isDirty: true,
    }));
  },

  updateModuleCode: (moduleId, code) => {
    set((s) => ({
      project: {
        ...s.project,
        modules: s.project.modules.map((m) => (m.id === moduleId ? { ...m, code } : m)),
        updatedAt: new Date().toISOString(),
      },
      isDirty: true,
    }));
  },

  setProjectPackages: (packages) => {
    get().pushHistory();
    set((s) => ({
      project: {
        ...s.project,
        packages: Array.from(new Set(packages)),
        updatedAt: new Date().toISOString(),
      },
      isDirty: true,
    }));
  },

  removeProjectPackage: (pkgName) => {
    get().pushHistory();
    set((s) => ({
      project: {
        ...s.project,
        packages: (s.project.packages ?? []).filter((p) => p !== pkgName),
        updatedAt: new Date().toISOString(),
      },
      isDirty: true,
    }));
  },

  setPackageLoadStatus: (packageLoadStatus) => set({ packageLoadStatus }),

  addResource: (resource) => {
    get().pushHistory();
    const existing = get().project.resources ?? [];
    const existingNames = new Set(existing.map((r) => r.name));
    let finalName = resource.name.trim() || 'resource.bin';
    if (existingNames.has(finalName)) {
      const dot = finalName.lastIndexOf('.');
      const stem = dot > 0 ? finalName.slice(0, dot) : finalName;
      const ext = dot > 0 ? finalName.slice(dot) : '';
      let n = 2;
      while (existingNames.has(`${stem}_${n}${ext}`)) n++;
      finalName = `${stem}_${n}${ext}`;
    }
    const created: ResourceDef = {
      ...resource,
      id: generateId('res'),
      name: finalName,
    };
    set((s) => ({
      project: {
        ...s.project,
        resources: [...(s.project.resources ?? []), created],
        updatedAt: new Date().toISOString(),
      },
      isDirty: true,
    }));
    return created;
  },

  renameResource: (resourceId, newName) => {
    const target = (get().project.resources ?? []).find((r) => r.id === resourceId);
    const trimmed = newName.trim();
    if (!target || !trimmed || target.name === trimmed) {
      return { updatedProps: 0, updatedCode: 0 };
    }

    get().pushHistory();
    const oldName = target.name;
    const oldPath = `/vp_resources/${oldName}`;
    const newPath = `/vp_resources/${trimmed}`;
    let updatedProps = 0;
    let updatedCode = 0;

    set((s) => {
      const nextForms = s.project.forms.map((f) => {
        const codeRes = renameResourceInCode(f.code, oldName, trimmed);
        updatedCode += codeRes.count;

        const nextControls = f.controls.map((c) => {
          if (!c.props) return c;
          let propChanged = false;
          const nextProps = { ...c.props };
          for (const [k, v] of Object.entries(nextProps)) {
            if (typeof v !== 'string') continue;
            const trimmedVal = v.trim();
            if (trimmedVal === oldPath || (k === 'src' && trimmedVal === oldName)) {
              nextProps[k] = newPath;
              propChanged = true;
              updatedProps++;
            }
          }
          return propChanged ? { ...c, props: nextProps } : c;
        });

        return { ...f, controls: nextControls, code: codeRes.code };
      });

      const nextModules = s.project.modules.map((m) => {
        const codeRes = renameResourceInCode(m.code, oldName, trimmed);
        updatedCode += codeRes.count;
        return { ...m, code: codeRes.code };
      });

      return {
        project: {
          ...s.project,
          forms: nextForms,
          modules: nextModules,
          resources: (s.project.resources ?? []).map((r) =>
            r.id === resourceId ? { ...r, name: trimmed } : r
          ),
          updatedAt: new Date().toISOString(),
        },
        isDirty: true,
      };
    });

    return { updatedProps, updatedCode };
  },

  deleteResource: (resourceId) => {
    get().pushHistory();
    set((s) => ({
      project: {
        ...s.project,
        resources: (s.project.resources ?? []).filter((r) => r.id !== resourceId),
        updatedAt: new Date().toISOString(),
      },
      selectedResourceId: s.selectedResourceId === resourceId ? null : s.selectedResourceId,
      isDirty: true,
    }));
  },

  addControl: (type, name, x, y, initialCaption, parentId = null, tabIndex) => {
    const activeForm = get().getActiveForm();
    if (!activeForm) return;
    get().pushHistory();

    const def = CONTROL_REGISTRY[type];
    const maxZ = activeForm.controls.reduce((acc, c) => Math.max(acc, c.zIndex), 0);
    const props = structuredClone(def.defaultProps);
    if (initialCaption !== undefined && initialCaption.trim() !== '' && def.captionProp) {
      props[def.captionProp] = initialCaption;
    }

    const parentCtrl = parentId ? activeForm.controls.find((c) => c.id === parentId) : null;
    const maxW = parentCtrl ? Math.max(40, parentCtrl.width - def.defaultWidth) : Math.max(0, activeForm.width - def.defaultWidth);
    const maxH = parentCtrl ? Math.max(40, parentCtrl.height - def.defaultHeight) : Math.max(0, activeForm.height - def.defaultHeight);
    const clampedX = Math.max(0, Math.min(Math.round(x), maxW));
    const clampedY = Math.max(0, Math.min(Math.round(y), maxH));

    const newControl: ControlDef = {
      id: generateId('ctrl'),
      type,
      name,
      parentId: def.isNonVisual ? null : parentId ?? null,
      tabIndex: parentCtrl?.type === 'TabControl' ? (tabIndex ?? Number(parentCtrl.props.selected_index ?? 0)) : undefined,
      x: def.isNonVisual ? 0 : clampedX,
      y: def.isNonVisual ? 0 : clampedY,
      width: def.defaultWidth,
      height: def.defaultHeight,
      zIndex: maxZ + 1,
      props,
    };

    set((s) => ({
      project: {
        ...s.project,
        forms: s.project.forms.map((f) =>
          f.id === activeForm.id ? { ...f, controls: [...f.controls, newControl] } : f
        ),
        updatedAt: new Date().toISOString(),
      },
      selectedControlIds: [newControl.id],
      activeTool: 'Pointer',
      pendingPlacement: null,
      isDirty: true,
    }));
  },

  updateControl: (controlId, patch, recordHistory = true) => {
    const activeForm = get().getActiveForm();
    if (!activeForm) return;
    if (recordHistory) get().pushHistory();
    set((s) => ({
      project: {
        ...s.project,
        forms: s.project.forms.map((f) =>
          f.id === activeForm.id
            ? {
                ...f,
                controls: f.controls.map((c) => (c.id === controlId ? { ...c, ...patch } : c)),
              }
            : f
        ),
        updatedAt: new Date().toISOString(),
      },
      isDirty: true,
    }));
  },

  updateControlProp: (controlId, key, value, recordHistory = true) => {
    const activeForm = get().getActiveForm();
    if (!activeForm) return;
    if (recordHistory) get().pushHistory();
    set((s) => ({
      project: {
        ...s.project,
        forms: s.project.forms.map((f) =>
          f.id === activeForm.id
            ? {
                ...f,
                controls: f.controls.map((c) =>
                  c.id === controlId ? { ...c, props: { ...c.props, [key]: value } } : c
                ),
              }
            : f
        ),
        updatedAt: new Date().toISOString(),
      },
      isDirty: true,
    }));
  },

  moveOrResizeControls: (updates) => {
    const activeForm = get().getActiveForm();
    if (!activeForm || updates.length === 0) return;
    const map = new Map(updates.map((u) => [u.id, u]));
    set((s) => ({
      project: {
        ...s.project,
        forms: s.project.forms.map((f) =>
          f.id === activeForm.id
            ? {
                ...f,
                controls: f.controls.map((c) => {
                  const u = map.get(c.id);
                  if (!u) return c;
                  return {
                    ...c,
                    x: u.x !== undefined ? Math.round(u.x) : c.x,
                    y: u.y !== undefined ? Math.round(u.y) : c.y,
                    width: u.width !== undefined ? Math.max(20, Math.round(u.width)) : c.width,
                    height: u.height !== undefined ? Math.max(18, Math.round(u.height)) : c.height,
                    parentId: u.parentId !== undefined ? u.parentId : c.parentId,
                    tabIndex: u.parentId !== undefined ? u.tabIndex : u.tabIndex !== undefined ? u.tabIndex : c.tabIndex,
                  };
                }),
              }
            : f
        ),
        updatedAt: new Date().toISOString(),
      },
      isDirty: true,
    }));
  },

  renameControl: (controlId, newName) => {
    const activeForm = get().getActiveForm();
    if (!activeForm) return { renamedCount: 0 };
    const ctrl = activeForm.controls.find((c) => c.id === controlId);
    if (!ctrl || ctrl.name === newName) return { renamedCount: 0 };

    get().pushHistory();
    const oldName = ctrl.name;
    const updatedActiveCode = renameControlInCode(activeForm.code, oldName, newName);

    // Count how many direct `form.<name>` references changed on the active form
    const refRegex = new RegExp(`(?<![A-Za-z0-9_])form\\s*\\.\\s*${newName}(?![A-Za-z0-9_])`, 'g');
    const oldMatches = (activeForm.code.match(new RegExp(`(?<![A-Za-z0-9_])form\\s*\\.\\s*${oldName}(?![A-Za-z0-9_])`, 'g')) ?? []).length;
    const newMatches = (updatedActiveCode.match(refRegex) ?? []).length;
    let renamedCount = Math.max(0, Math.min(oldMatches, newMatches));

    set((s) => {
      const nextForms = s.project.forms.map((f) => {
        if (f.id === activeForm.id) {
          const cross = renameCrossFormControlInCode(updatedActiveCode, activeForm.name, oldName, newName);
          renamedCount += cross.count;
          return {
            ...f,
            code: cross.code,
            controls: f.controls.map((c) => (c.id === controlId ? { ...c, name: newName } : c)),
          };
        }
        const cross = renameCrossFormControlInCode(f.code, activeForm.name, oldName, newName);
        renamedCount += cross.count;
        return cross.count > 0 ? { ...f, code: cross.code } : f;
      });

      const nextModules = s.project.modules.map((m) => {
        const cross = renameCrossFormControlInCode(m.code, activeForm.name, oldName, newName);
        renamedCount += cross.count;
        return cross.count > 0 ? { ...m, code: cross.code } : m;
      });

      return {
        project: {
          ...s.project,
          forms: nextForms,
          modules: nextModules,
          updatedAt: new Date().toISOString(),
        },
        isDirty: true,
      };
    });

    return { renamedCount };
  },

  deleteControls: (controlIds) => {
    const activeForm = get().getActiveForm();
    if (!activeForm || controlIds.length === 0) return;
    get().pushHistory();
    // Cascade delete any children nested inside deleted containers
    const toDelete = new Set(controlIds);
    let expanded = true;
    while (expanded) {
      expanded = false;
      for (const c of activeForm.controls) {
        if (c.parentId && toDelete.has(c.parentId) && !toDelete.has(c.id)) {
          toDelete.add(c.id);
          expanded = true;
        }
      }
    }
    set((s) => ({
      project: {
        ...s.project,
        forms: s.project.forms.map((f) =>
          f.id === activeForm.id
            ? { ...f, controls: f.controls.filter((c) => !toDelete.has(c.id)) }
            : f
        ),
        updatedAt: new Date().toISOString(),
      },
      selectedControlIds: s.selectedControlIds.filter((id) => !toDelete.has(id)),
      isDirty: true,
    }));
  },

  copySelectedControls: () => {
    const activeForm = get().getActiveForm();
    if (!activeForm) return;
    const selected = activeForm.controls.filter((c) => get().selectedControlIds.includes(c.id));
    if (selected.length > 0) {
      set({ clipboardControls: structuredClone(selected) });
    }
  },

  pasteControls: () => {
    const activeForm = get().getActiveForm();
    const { clipboardControls } = get();
    if (!activeForm || clipboardControls.length === 0) return;
    get().pushHistory();

    const existingNames = new Set(activeForm.controls.map((c) => c.name));
    let maxZ = activeForm.controls.reduce((acc, c) => Math.max(acc, c.zIndex), 0);
    const pasted: ControlDef[] = clipboardControls.map((orig) => {
      let base = `${orig.name}_copy`;
      let candidate = base;
      let idx = 2;
      while (existingNames.has(candidate)) {
        candidate = `${base}_${idx++}`;
      }
      existingNames.add(candidate);
      maxZ += 1;
      return {
        ...structuredClone(orig),
        id: generateId('ctrl'),
        name: candidate,
        x: orig.x + 16,
        y: orig.y + 16,
        zIndex: maxZ,
      };
    });

    set((s) => ({
      project: {
        ...s.project,
        forms: s.project.forms.map((f) =>
          f.id === activeForm.id ? { ...f, controls: [...f.controls, ...pasted] } : f
        ),
        updatedAt: new Date().toISOString(),
      },
      selectedControlIds: pasted.map((c) => c.id),
      isDirty: true,
    }));
  },

  bringToFront: (controlId) => {
    const activeForm = get().getActiveForm();
    if (!activeForm) return;
    const maxZ = activeForm.controls.reduce((acc, c) => Math.max(acc, c.zIndex), 0);
    get().updateControl(controlId, { zIndex: maxZ + 1 }, true);
  },

  sendToBack: (controlId) => {
    const activeForm = get().getActiveForm();
    if (!activeForm) return;
    const minZ = activeForm.controls.reduce((acc, c) => Math.min(acc, c.zIndex), 1);
    get().updateControl(controlId, { zIndex: Math.max(0, minZ - 1) }, true);
  },

  openOrCreateEventHandler: (target, eventName) => {
    const activeForm = get().getActiveForm();
    if (!activeForm) return;

    let res: { code: string; lineNumber: number; created: boolean };
    if (target.kind === 'form') {
      res = ensureEventHandler(activeForm.code, { kind: 'form' }, eventName);
    } else {
      const ctrl = activeForm.controls.find((c) => c.id === target.controlId);
      if (!ctrl) return;
      res = ensureEventHandler(
        activeForm.code,
        { kind: 'control', name: ctrl.name, type: ctrl.type },
        eventName
      );
    }

    if (res.created) {
      get().pushHistory();
      get().updateFormCode(activeForm.id, res.code);
    }

    // Ensure code editor is visible
    if (get().viewMode === 'designer') {
      set({ viewMode: 'split' });
    }
    get().jumpToFileLine(`${activeForm.name}.py`, res.lineNumber);
  },

  jumpToFileLine: (fileName, lineNumber) => {
    const { project } = get();
    const formMatch = project.forms.find((f) => `${f.name}.py` === fileName || f.name === fileName);
    if (formMatch) {
      set((s) => ({
        activeDocument: { kind: 'form', id: formMatch.id },
        viewMode: s.viewMode === 'designer' ? 'split' : s.viewMode,
        editorJumpTarget: { fileName: `${formMatch.name}.py`, lineNumber, seq: Date.now() },
      }));
      return;
    }
    const modMatch = project.modules.find((m) => m.name === fileName || m.name === `${fileName}.py`);
    if (modMatch) {
      set((s) => ({
        activeDocument: { kind: 'module', id: modMatch.id },
        editorJumpTarget: { fileName: modMatch.name, lineNumber, seq: Date.now() },
      }));
    }
  },

  setViewMode: (mode) => set({ viewMode: mode }),
  toggleTheme: () =>
    set((s) => {
      const next = s.theme === 'light' ? 'dark' : 'light';
      if (typeof document !== 'undefined') {
        document.documentElement.classList.toggle('dark', next === 'dark');
      }
      return { theme: next };
    }),
  setShowGrid: (v) => set({ showGrid: v }),
  setSnapToGrid: (v) => set({ snapToGrid: v }),
  setZoom: (z) => set({ zoom: Math.max(0.5, Math.min(1.5, z)) }),
  setBottomPanelTab: (tab) => set({ bottomPanelTab: tab }),
  setShowStartModal: (v) => set({ showStartModal: v }),
  setShowExportModal: (v) => set({ showExportModal: v }),
  setShowHelpModal: (v) => set({ showHelpModal: v }),
  setShowPackageModal: (v) => set({ showPackageModal: v }),
  setShowResourceModal: (v, focusResourceId = null) =>
    set({ showResourceModal: v, selectedResourceId: v ? focusResourceId : null }),
  setShowBrowserStorageModal: (v, initialTab) =>
    set((s) => ({
      showBrowserStorageModal: v,
      browserStorageTab: initialTab ?? s.browserStorageTab,
    })),
  bumpStorageRevision: () => set((s) => ({ storageRevision: s.storageRevision + 1 })),

  setPyodideStatus: (status) => set({ pyodideStatus: status }),
  setRunState: (isRunning, isDebugging = false) =>
    set({
      isRunning,
      isDebugging: isRunning ? isDebugging : false,
      debugPause: isRunning ? get().debugPause : null,
    }),
  setDebugPause: (pause) =>
    set((s) => ({
      debugPause: pause,
      bottomPanelTab: pause ? 'debug' : s.bottomPanelTab,
    })),

  toggleBreakpoint: (fileName, lineNumber) => {
    set((s) => {
      const current = s.breakpoints[fileName] ?? [];
      const exists = current.includes(lineNumber);
      const updated = exists
        ? current.filter((l) => l !== lineNumber)
        : [...current, lineNumber].sort((a, b) => a - b);
      return {
        breakpoints: {
          ...s.breakpoints,
          [fileName]: updated,
        },
      };
    });
  },

  clearBreakpoints: () => set({ breakpoints: {} }),

  appendConsole: (entry) => {
    const now = new Date();
    const ts = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}:${String(now.getSeconds()).padStart(2, '0')}`;
    set((s) => ({
      consoleEntries: [
        ...s.consoleEntries.slice(-499),
        { ...entry, id: generateId('log'), timestamp: ts },
      ],
    }));
  },

  clearConsole: () => set({ consoleEntries: [] }),
}));
