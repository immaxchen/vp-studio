import React, { useState } from 'react';
import {
  FolderOpen,
  AppWindow,
  FileCode2,
  Plus,
  Trash2,
  Star,
  ChevronRight,
  ChevronDown,
  Component,
  Edit3,
  Package,
  Loader2,
  Check,
  Paperclip,
  Image as ImageIcon,
  Volume2,
  FileText,
  File as FileIcon,
} from 'lucide-react';
import { CONTROL_REGISTRY } from '../controls/registry';
import { useProjectStore } from '../store/useProjectStore';
import { ControlDef, FormDef } from '../types/project';
import { validateModuleName, validatePythonIdentifier } from '../utils/codeGen';
import { calculateStorageBreakdown, formatByteSize } from '../utils/storageQuota';

type SectionKey = 'forms' | 'modules' | 'packages' | 'resources';

export const ProjectExplorer: React.FC = () => {
  const project = useProjectStore((s) => s.project);
  const currentSlotId = useProjectStore((s) => s.currentSlotId);
  useProjectStore((s) => s.storageRevision);
  const activeDocument = useProjectStore((s) => s.activeDocument);
  const selectedControlIds = useProjectStore((s) => s.selectedControlIds);
  const setActiveDocument = useProjectStore((s) => s.setActiveDocument);
  const setSelectedControlIds = useProjectStore((s) => s.setSelectedControlIds);
  const addForm = useProjectStore((s) => s.addForm);
  const renameForm = useProjectStore((s) => s.renameForm);
  const deleteForm = useProjectStore((s) => s.deleteForm);
  const setStartupForm = useProjectStore((s) => s.setStartupForm);
  const addModule = useProjectStore((s) => s.addModule);
  const renameModule = useProjectStore((s) => s.renameModule);
  const deleteModule = useProjectStore((s) => s.deleteModule);
  const removeProjectPackage = useProjectStore((s) => s.removeProjectPackage);
  const setShowPackageModal = useProjectStore((s) => s.setShowPackageModal);
  const packageLoadStatus = useProjectStore((s) => s.packageLoadStatus);
  const setShowResourceModal = useProjectStore((s) => s.setShowResourceModal);
  const renameResource = useProjectStore((s) => s.renameResource);
  const deleteResource = useProjectStore((s) => s.deleteResource);
  const updateControlProp = useProjectStore((s) => s.updateControlProp);
  const appendConsole = useProjectStore((s) => s.appendConsole);

  const [collapsedSections, setCollapsedSections] = useState<Record<SectionKey, boolean>>({
    forms: false,
    modules: false,
    packages: false,
    resources: false,
  });
  const [expandedForms, setExpandedForms] = useState<Record<string, boolean>>({});
  const [expandedContainers, setExpandedContainers] = useState<Record<string, boolean>>({});
  const [addingKind, setAddingKind] = useState<'form' | 'module' | null>(null);
  const [newName, setNewName] = useState('');
  const [addError, setAddError] = useState<string | null>(null);

  const toggleSection = (key: SectionKey) => {
    setCollapsedSections((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const openAddInline = (kind: 'form' | 'module') => {
    setCollapsedSections((prev) => ({ ...prev, [kind === 'form' ? 'forms' : 'modules']: false }));
    setAddingKind(kind);
    setNewName('');
    setAddError(null);
  };

  const handleConfirmAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (addingKind === 'form') {
      const existing = project.forms.map((f) => f.name);
      const res = validatePythonIdentifier(newName, existing, {
        allowReservedFormAttr: true,
        kindLabel: 'Form',
      });
      if (!res.valid) {
        setAddError(res.error || 'Invalid form name');
        return;
      }
      addForm(newName.trim());
    } else if (addingKind === 'module') {
      const existing = project.modules.map((m) => m.name);
      const res = validateModuleName(newName, existing);
      if (!res.valid) {
        setAddError(res.error || 'Invalid module name');
        return;
      }
      addModule(newName.trim());
    }
    setAddingKind(null);
    setNewName('');
    setAddError(null);
  };

  const handleRenameFormPrompt = (formId: string, currentName: string) => {
    const input = window.prompt('Rename form (snake_case):', currentName);
    if (!input || input.trim() === currentName) return;
    const existing = project.forms.filter((f) => f.id !== formId).map((f) => f.name);
    const res = validatePythonIdentifier(input, existing, {
      allowReservedFormAttr: true,
      kindLabel: 'Form',
    });
    if (!res.valid) {
      window.alert(res.error);
      return;
    }
    const trimmed = input.trim();
    const { updatedRefs } = renameForm(formId, trimmed);
    appendConsole({
      level: 'info',
      text:
        updatedRefs > 0
          ? `Renamed form "${currentName}" → "${trimmed}" (updated ${updatedRefs} code reference${updatedRefs > 1 ? 's' : ''}).`
          : `Renamed form "${currentName}" → "${trimmed}".`,
    });
  };

  const handleRenameModulePrompt = (modId: string, currentName: string) => {
    const input = window.prompt('Rename Python module (.py):', currentName);
    if (!input || input.trim() === currentName) return;
    const existing = project.modules.filter((m) => m.id !== modId).map((m) => m.name);
    const res = validateModuleName(input, existing);
    if (!res.valid) {
      window.alert(res.error);
      return;
    }
    const trimmed = input.trim();
    const finalName = trimmed.endsWith('.py') ? trimmed : `${trimmed}.py`;
    const { updatedRefs } = renameModule(modId, trimmed);
    appendConsole({
      level: 'info',
      text:
        updatedRefs > 0
          ? `Renamed module "${currentName}" → "${finalName}" (updated ${updatedRefs} code reference${updatedRefs > 1 ? 's' : ''}).`
          : `Renamed module "${currentName}" → "${finalName}".`,
    });
  };

  const handleRenameResourcePrompt = (resId: string, currentName: string) => {
    const input = window.prompt('Rename resource file:', currentName);
    if (!input || input.trim() === currentName) return;
    const trimmed = input.trim();
    if ((project.resources ?? []).some((r) => r.id !== resId && r.name === trimmed)) {
      window.alert(`A resource named "${trimmed}" already exists.`);
      return;
    }
    const { updatedProps, updatedCode } = renameResource(resId, trimmed);
    const total = updatedProps + updatedCode;
    appendConsole({
      level: 'info',
      text:
        total > 0
          ? `Renamed resource "${currentName}" → "${trimmed}" (updated ${total} control/code reference${total > 1 ? 's' : ''}).`
          : `Renamed resource "${currentName}" → "${trimmed}".`,
    });
  };

  const getResourceIcon = (mime: string, name: string) => {
    if (mime.startsWith('image/') || /\.(png|jpe?g|gif|svg|webp)$/i.test(name)) {
      return <ImageIcon className="w-3.5 h-3.5 text-pink-500 flex-shrink-0" />;
    }
    if (mime.startsWith('audio/') || /\.(mp3|wav|ogg|m4a)$/i.test(name)) {
      return <Volume2 className="w-3.5 h-3.5 text-amber-500 flex-shrink-0" />;
    }
    if (mime.startsWith('text/') || /\.(txt|csv|json|md|xml)$/i.test(name)) {
      return <FileText className="w-3.5 h-3.5 text-sky-500 flex-shrink-0" />;
    }
    return <FileIcon className="w-3.5 h-3.5 opacity-60 flex-shrink-0" />;
  };

  const packages = project.packages ?? [];
  const resources = project.resources ?? [];
  const totalResBytes = resources.reduce((acc, r) => acc + (r.size || 0), 0);
  const storageBreakdown = calculateStorageBreakdown(project, currentSlotId);

  const renderControlNodes = (form: FormDef, isFormActive: boolean, parentId: string | null, depth: number): React.ReactNode => {
    const children = form.controls.filter((c) => (c.parentId ?? null) === parentId);
    if (children.length === 0) return null;
    const parentCtrl = parentId ? form.controls.find((c) => c.id === parentId) : null;

    return (
      <div className={depth === 0 ? 'pl-5 mt-0.5 space-y-0.5' : 'pl-3.5 mt-0.5 space-y-0.5'}>
        {children.map((ctrl: ControlDef) => {
          const ctrlSelected = isFormActive && selectedControlIds.includes(ctrl.id);
          const isContainer = Boolean(CONTROL_REGISTRY[ctrl.type]?.isContainer);
          const childControls = isContainer ? form.controls.filter((c) => c.parentId === ctrl.id) : [];
          const hasChildren = childControls.length > 0;
          const isContainerOpen = expandedContainers[ctrl.id] ?? true;

          // Tab label hint when nested inside a TabControl
          const tabHint =
            parentCtrl?.type === 'TabControl' && Array.isArray(parentCtrl.props.tabs)
              ? parentCtrl.props.tabs[ctrl.tabIndex ?? 0]
              : null;

          return (
            <div key={ctrl.id}>
              <div
                onClick={() => {
                  if (!isFormActive) setActiveDocument({ kind: 'form', id: form.id });
                  setSelectedControlIds([ctrl.id]);
                  // If clicking a control inside an inactive TabControl page, activate that tab!
                  if (parentCtrl?.type === 'TabControl' && ctrl.tabIndex !== undefined) {
                    updateControlProp(parentCtrl.id, 'selected_index', ctrl.tabIndex, false);
                  }
                }}
                className={`w-full flex items-center justify-between px-1.5 py-0.5 rounded text-left text-[11px] cursor-pointer ${
                  ctrlSelected
                    ? 'bg-blue-500/20 text-blue-700 dark:text-blue-300 font-medium'
                    : 'hover:bg-black/5 dark:hover:bg-white/5'
                }`}
              >
                <span className="flex items-center gap-1 truncate font-mono min-w-0">
                  {hasChildren ? (
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        setExpandedContainers((prev) => ({ ...prev, [ctrl.id]: !isContainerOpen }));
                      }}
                      className="p-0.5 -ml-0.5 opacity-70 hover:opacity-100"
                    >
                      {isContainerOpen ? <ChevronDown className="w-2.5 h-2.5" /> : <ChevronRight className="w-2.5 h-2.5" />}
                    </button>
                  ) : (
                    <Component className="w-3 h-3 opacity-60 flex-shrink-0" />
                  )}
                  <span className="truncate">{ctrl.name}</span>
                  {tabHint && (
                    <span className="text-[9px] px-1 rounded bg-slate-200/70 dark:bg-slate-700 text-slate-600 dark:text-slate-300 font-sans flex-shrink-0">
                      {tabHint}
                    </span>
                  )}
                </span>
                <span className="text-[10px] opacity-55 ml-1 flex-shrink-0">{ctrl.type}</span>
              </div>
              {hasChildren && isContainerOpen && renderControlNodes(form, isFormActive, ctrl.id, depth + 1)}
            </div>
          );
        })}
      </div>
    );
  };

  return (
    <div className="flex flex-col h-[42%] min-h-[175px] border-b overflow-hidden" style={{ borderColor: 'var(--ide-border)' }}>
      {/* Header with unified 4 quick-add buttons */}
      <div
        className="px-2.5 py-1.5 text-[11px] font-semibold uppercase tracking-wide border-b flex items-center justify-between flex-shrink-0"
        style={{
          backgroundColor: 'var(--ide-surface-alt)',
          borderColor: 'var(--ide-border-subtle)',
          color: 'var(--ide-text-muted)',
        }}
      >
        <span className="truncate">Project — {project.name}</span>
        <div className="flex items-center gap-0.5 flex-shrink-0">
          <button
            title="Add New Form"
            onClick={() => openAddInline('form')}
            className="p-0.5 rounded hover:bg-blue-500/15 hover:text-blue-600"
          >
            <Plus className="w-3.5 h-3.5" />
          </button>
          <button
            title="Add Shared Python Module (.py)"
            onClick={() => openAddInline('module')}
            className="p-0.5 rounded hover:bg-emerald-500/15 hover:text-emerald-600"
          >
            <FileCode2 className="w-3.5 h-3.5" />
          </button>
          <button
            title="Manage Python Packages (pandas, numpy, etc.)"
            onClick={() => setShowPackageModal(true)}
            className="p-0.5 rounded hover:bg-purple-500/15 hover:text-purple-600"
          >
            <Package className="w-3.5 h-3.5" />
          </button>
          <button
            title="Add / Manage Project Resources (images, audio, data)"
            onClick={() => setShowResourceModal(true)}
            className="p-0.5 rounded hover:bg-rose-500/15 hover:text-rose-600"
          >
            <Paperclip className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Inline Add Form / Module box */}
      {addingKind && (
        <form
          onSubmit={handleConfirmAdd}
          className="p-2 border-b space-y-1.5 flex-shrink-0"
          style={{
            backgroundColor: 'var(--ide-accent-soft)',
            borderColor: 'var(--ide-border)',
          }}
        >
          <div className="text-[11px] font-semibold">
            {addingKind === 'form' ? 'New Form (snake_case)' : 'New Python Module (.py)'}
          </div>
          <div className="flex gap-1">
            <input
              autoFocus
              type="text"
              value={newName}
              onChange={(e) => {
                setNewName(e.target.value);
                setAddError(null);
              }}
              placeholder={addingKind === 'form' ? 'e.g. quiz_form' : 'e.g. helpers.py'}
              className="flex-1 px-1.5 py-1 text-xs font-mono rounded border outline-none"
              style={{
                backgroundColor: 'var(--ide-surface)',
                borderColor: addError ? '#ef4444' : 'var(--ide-border)',
                color: 'var(--ide-text)',
              }}
            />
            <button
              type="submit"
              className="px-2 py-1 text-xs rounded bg-blue-600 text-white font-medium hover:bg-blue-700"
            >
              Add
            </button>
            <button
              type="button"
              onClick={() => setAddingKind(null)}
              className="px-1.5 py-1 text-xs rounded border hover:bg-black/5"
              style={{ borderColor: 'var(--ide-border)' }}
            >
              ×
            </button>
          </div>
          {addError && <div className="text-[10px] text-red-500">{addError}</div>}
        </form>
      )}

      {/* Unified Collapsible Project Tree */}
      <div className="flex-1 overflow-y-auto p-1.5 text-xs space-y-1">
        {/* 1. Forms */}
        <div>
          <SectionHeader
            collapsed={collapsedSections.forms}
            onToggle={() => toggleSection('forms')}
            icon={<FolderOpen className="w-3.5 h-3.5 text-amber-500" />}
            label={`Forms (${project.forms.length})`}
          />
          {!collapsedSections.forms && (
            <div className="pl-2 space-y-0.5 mt-0.5">
              {project.forms.map((form) => {
                const isActive = activeDocument.kind === 'form' && activeDocument.id === form.id;
                const isStartup = project.startupFormId === form.id;
                const isExpanded = expandedForms[form.id] ?? isActive;

                return (
                  <div key={form.id}>
                    <div
                      onClick={() => setActiveDocument({ kind: 'form', id: form.id })}
                      className={`group flex items-center justify-between px-1.5 py-1 rounded cursor-pointer ${
                        isActive
                          ? 'bg-blue-600 text-white font-medium'
                          : 'hover:bg-black/5 dark:hover:bg-white/10'
                      }`}
                    >
                      <div className="flex items-center gap-1 min-w-0">
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            setExpandedForms((prev) => ({ ...prev, [form.id]: !isExpanded }));
                          }}
                          className="p-0.5 opacity-75 hover:opacity-100"
                        >
                          {isExpanded ? <ChevronDown className="w-3 h-3" /> : <ChevronRight className="w-3 h-3" />}
                        </button>
                        <AppWindow className="w-3.5 h-3.5 flex-shrink-0" />
                        <span className="truncate font-mono text-[11px]">{form.name}</span>
                        {isStartup && (
                          <span title="Startup Form">
                            <Star
                              className={`w-3 h-3 flex-shrink-0 ${
                                isActive ? 'text-yellow-300 fill-yellow-300' : 'text-amber-500 fill-amber-500'
                              }`}
                            />
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100">
                        {!isStartup && (
                          <button
                            title="Set as Startup Form"
                            onClick={(e) => {
                              e.stopPropagation();
                              setStartupForm(form.id);
                            }}
                            className="p-0.5 rounded hover:bg-black/15"
                          >
                            <Star className="w-3 h-3" />
                          </button>
                        )}
                        <button
                          title="Rename Form"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleRenameFormPrompt(form.id, form.name);
                          }}
                          className="p-0.5 rounded hover:bg-black/15"
                        >
                          <Edit3 className="w-3 h-3" />
                        </button>
                        {project.forms.length > 1 && (
                          <button
                            title="Delete Form"
                            onClick={(e) => {
                              e.stopPropagation();
                              if (window.confirm(`Delete form "${form.name}"?`)) {
                                deleteForm(form.id);
                              }
                            }}
                            className="p-0.5 rounded hover:bg-red-500 hover:text-white"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        )}
                      </div>
                    </div>

                    {isExpanded && form.controls.length > 0 && renderControlNodes(form, isActive, null, 0)}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* 2. Modules */}
        <div className="pt-0.5">
          <SectionHeader
            collapsed={collapsedSections.modules}
            onToggle={() => toggleSection('modules')}
            icon={<FolderOpen className="w-3.5 h-3.5 text-emerald-500" />}
            label={`Modules (${project.modules.length})`}
          />
          {!collapsedSections.modules && (
            <div className="pl-2 space-y-0.5 mt-0.5">
              {project.modules.length === 0 ? (
                <button
                  onClick={() => openAddInline('module')}
                  className="w-full text-left px-2 py-1 text-[11px] italic opacity-60 hover:opacity-100 hover:underline cursor-pointer"
                >
                  + Add Python module (.py)...
                </button>
              ) : (
                project.modules.map((mod) => {
                  const isActive = activeDocument.kind === 'module' && activeDocument.id === mod.id;
                  return (
                    <div
                      key={mod.id}
                      onClick={() => setActiveDocument({ kind: 'module', id: mod.id })}
                      className={`group flex items-center justify-between px-1.5 py-1 rounded cursor-pointer ${
                        isActive
                          ? 'bg-emerald-600 text-white font-medium'
                          : 'hover:bg-black/5 dark:hover:bg-white/10'
                      }`}
                    >
                      <span className="flex items-center gap-1.5 truncate font-mono text-[11px]">
                        <FileCode2 className="w-3.5 h-3.5 flex-shrink-0" />
                        <span className="truncate">{mod.name}</span>
                      </span>
                      <div className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 flex-shrink-0">
                        <button
                          title="Rename Module"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleRenameModulePrompt(mod.id, mod.name);
                          }}
                          className="p-0.5 rounded hover:bg-black/15"
                        >
                          <Edit3 className="w-3 h-3" />
                        </button>
                        <button
                          title="Delete Module"
                          onClick={(e) => {
                            e.stopPropagation();
                            if (window.confirm(`Delete module "${mod.name}"?`)) {
                              deleteModule(mod.id);
                            }
                          }}
                          className="p-0.5 rounded hover:bg-red-500 hover:text-white"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          )}
        </div>

        {/* 3. Packages */}
        <div className="pt-0.5">
          <SectionHeader
            collapsed={collapsedSections.packages}
            onToggle={() => toggleSection('packages')}
            icon={<Package className="w-3.5 h-3.5 text-purple-500" />}
            label={`Packages (${packages.length})`}
          />
          {!collapsedSections.packages && (
            <div className="pl-2 space-y-0.5 mt-0.5">
              {packages.length === 0 ? (
                <button
                  onClick={() => setShowPackageModal(true)}
                  className="w-full text-left px-2 py-1 text-[11px] italic opacity-60 hover:opacity-100 hover:underline cursor-pointer"
                >
                  + Add packages (pandas, numpy...)
                </button>
              ) : (
                packages.map((pkg) => {
                  const isLoading = packageLoadStatus.loading.includes(pkg);
                  const isLoaded = packageLoadStatus.loaded.includes(pkg);
                  return (
                    <div
                      key={pkg}
                      onClick={() => setShowPackageModal(true)}
                      className="group flex items-center justify-between px-1.5 py-1 rounded cursor-pointer hover:bg-black/5 dark:hover:bg-white/10"
                    >
                      <span className="flex items-center gap-1.5 truncate font-mono text-[11px]">
                        <Package className="w-3.5 h-3.5 text-purple-500 flex-shrink-0" />
                        <span className="truncate">{pkg}</span>
                      </span>
                      <div className="flex items-center gap-1 flex-shrink-0">
                        {isLoading ? (
                          <span title="Loading package...">
                            <Loader2 className="w-3 h-3 animate-spin text-amber-500" />
                          </span>
                        ) : isLoaded ? (
                          <span title="Loaded & ready">
                            <Check className="w-3 h-3 text-emerald-500" />
                          </span>
                        ) : (
                          <span title="Will load automatically" className="w-2 h-2 rounded-full bg-slate-400" />
                        )}
                        <button
                          title={`Remove package "${pkg}"`}
                          onClick={(e) => {
                            e.stopPropagation();
                            if (window.confirm(`Remove package "${pkg}" from this project?`)) {
                              removeProjectPackage(pkg);
                            }
                          }}
                          className="p-0.5 rounded opacity-0 group-hover:opacity-100 hover:bg-red-500 hover:text-white"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          )}
        </div>

        {/* 4. Resources */}
        <div className="pt-0.5">
          <SectionHeader
            collapsed={collapsedSections.resources}
            onToggle={() => toggleSection('resources')}
            icon={<Paperclip className="w-3.5 h-3.5 text-rose-500" />}
            label={`Resources (${resources.length})`}
            extra={
              storageBreakdown.isFull
                ? 'FULL'
                : storageBreakdown.usedPercent >= 70
                  ? `${Math.round(storageBreakdown.usedPercent)}%`
                  : resources.length > 0
                    ? formatByteSize(totalResBytes)
                    : undefined
            }
            extraTone={
              storageBreakdown.isFull
                ? 'danger'
                : storageBreakdown.usedPercent >= 70
                  ? 'warning'
                  : 'default'
            }
          />
          {!collapsedSections.resources && (
            <div className="pl-2 space-y-0.5 mt-0.5">
              {resources.length === 0 ? (
                <button
                  onClick={() => setShowResourceModal(true)}
                  className="w-full text-left px-2 py-1 text-[11px] italic opacity-60 hover:opacity-100 hover:underline cursor-pointer"
                >
                  + Add resources (images, audio, data...)
                </button>
              ) : (
                resources.map((res) => (
                  <div
                    key={res.id}
                    onClick={() => setShowResourceModal(true, res.id)}
                    className="group flex items-center justify-between px-1.5 py-1 rounded cursor-pointer hover:bg-black/5 dark:hover:bg-white/10"
                  >
                    <span className="flex items-center gap-1.5 truncate font-mono text-[11px]">
                      {getResourceIcon(res.mimeType, res.name)}
                      <span className="truncate">{res.name}</span>
                    </span>
                    <div className="flex items-center gap-0.5 flex-shrink-0">
                      <span className="text-[10px] opacity-55 mr-0.5 group-hover:hidden">
                        {formatByteSize(res.size)}
                      </span>
                      <button
                        title="Rename Resource"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleRenameResourcePrompt(res.id, res.name);
                        }}
                        className="p-0.5 rounded hidden group-hover:inline-flex hover:bg-black/15"
                      >
                        <Edit3 className="w-3 h-3" />
                      </button>
                      <button
                        title="Delete Resource"
                        onClick={(e) => {
                          e.stopPropagation();
                          if (window.confirm(`Delete resource "${res.name}"?`)) {
                            deleteResource(res.id);
                          }
                        }}
                        className="p-0.5 rounded hidden group-hover:inline-flex hover:bg-red-500 hover:text-white"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

const SectionHeader: React.FC<{
  collapsed: boolean;
  onToggle: () => void;
  icon: React.ReactNode;
  label: string;
  extra?: string;
  extraTone?: 'default' | 'warning' | 'danger';
}> = ({ collapsed, onToggle, icon, label, extra, extraTone = 'default' }) => (
  <button
    onClick={onToggle}
    className="w-full flex items-center justify-between px-1 py-0.5 rounded font-semibold text-[11px] hover:bg-black/5 dark:hover:bg-white/5 cursor-pointer"
    style={{ color: 'var(--ide-text-muted)' }}
  >
    <span className="flex items-center gap-1">
      {collapsed ? <ChevronRight className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
      {icon}
      <span>{label}</span>
    </span>
    {extra && (
      <span
        className={
          extraTone === 'danger'
            ? 'text-[9px] font-bold px-1.5 py-0.2 rounded-full bg-red-500 text-white'
            : extraTone === 'warning'
              ? 'text-[9px] font-bold px-1.5 py-0.2 rounded-full bg-amber-500/20 text-amber-700 dark:text-amber-300'
              : 'text-[10px] font-normal opacity-75'
        }
      >
        {extra}
      </span>
    )}
  </button>
);
