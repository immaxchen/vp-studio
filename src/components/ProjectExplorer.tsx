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
} from 'lucide-react';
import { useProjectStore } from '../store/useProjectStore';
import { validateModuleName, validatePythonIdentifier } from '../utils/codeGen';

export const ProjectExplorer: React.FC = () => {
  const project = useProjectStore((s) => s.project);
  const activeDocument = useProjectStore((s) => s.activeDocument);
  const selectedControlIds = useProjectStore((s) => s.selectedControlIds);
  const setActiveDocument = useProjectStore((s) => s.setActiveDocument);
  const setSelectedControlIds = useProjectStore((s) => s.setSelectedControlIds);
  const addForm = useProjectStore((s) => s.addForm);
  const renameForm = useProjectStore((s) => s.renameForm);
  const deleteForm = useProjectStore((s) => s.deleteForm);
  const setStartupForm = useProjectStore((s) => s.setStartupForm);
  const addModule = useProjectStore((s) => s.addModule);
  const deleteModule = useProjectStore((s) => s.deleteModule);
  const setShowPackageModal = useProjectStore((s) => s.setShowPackageModal);
  const packageLoadStatus = useProjectStore((s) => s.packageLoadStatus);

  const [expandedForms, setExpandedForms] = useState<Record<string, boolean>>({});
  const [addingKind, setAddingKind] = useState<'form' | 'module' | null>(null);
  const [newName, setNewName] = useState('');
  const [addError, setAddError] = useState<string | null>(null);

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
    renameForm(formId, input.trim());
  };

  return (
    <div className="flex flex-col h-[38%] min-h-[160px] border-b overflow-hidden" style={{ borderColor: 'var(--ide-border)' }}>
      {/* Header */}
      <div
        className="px-2.5 py-1.5 text-[11px] font-semibold uppercase tracking-wide border-b flex items-center justify-between flex-shrink-0"
        style={{
          backgroundColor: 'var(--ide-surface-alt)',
          borderColor: 'var(--ide-border-subtle)',
          color: 'var(--ide-text-muted)',
        }}
      >
        <span className="truncate">Project — {project.name}</span>
        <div className="flex items-center gap-1">
          <button
            title="Add New Form"
            onClick={() => {
              setAddingKind('form');
              setNewName('');
              setAddError(null);
            }}
            className="p-0.5 rounded hover:bg-blue-500/15 hover:text-blue-600"
          >
            <Plus className="w-3.5 h-3.5" />
          </button>
          <button
            title="Add Shared Python Module (.py)"
            onClick={() => {
              setAddingKind('module');
              setNewName('');
              setAddError(null);
            }}
            className="p-0.5 rounded hover:bg-blue-500/15 hover:text-blue-600"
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
        </div>
      </div>

      {/* Inline Add Form/Module box */}
      {addingKind && (
        <form
          onSubmit={handleConfirmAdd}
          className="p-2 border-b space-y-1.5"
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

      {/* Project Tree */}
      <div className="flex-1 overflow-y-auto p-1.5 text-xs space-y-1">
        {/* Forms group */}
        <div>
          <div
            className="flex items-center gap-1.5 px-1 py-0.5 font-semibold text-[11px]"
            style={{ color: 'var(--ide-text-muted)' }}
          >
            <FolderOpen className="w-3.5 h-3.5 text-amber-500" />
            <span>Forms ({project.forms.length})</span>
          </div>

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
                        {isExpanded ? (
                          <ChevronDown className="w-3 h-3" />
                        ) : (
                          <ChevronRight className="w-3 h-3" />
                        )}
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

                  {/* Controls child list */}
                  {isExpanded && form.controls.length > 0 && (
                    <div className="pl-5 mt-0.5 space-y-0.5">
                      {form.controls.map((ctrl) => {
                        const ctrlSelected = isActive && selectedControlIds.includes(ctrl.id);
                        return (
                          <button
                            key={ctrl.id}
                            onClick={() => {
                              if (!isActive) setActiveDocument({ kind: 'form', id: form.id });
                              setSelectedControlIds([ctrl.id]);
                            }}
                            className={`w-full flex items-center justify-between px-1.5 py-0.5 rounded text-left text-[11px] ${
                              ctrlSelected
                                ? 'bg-blue-500/20 text-blue-700 dark:text-blue-300 font-medium'
                                : 'hover:bg-black/5 dark:hover:bg-white/5'
                            }`}
                          >
                            <span className="flex items-center gap-1 truncate font-mono">
                              <Component className="w-3 h-3 opacity-60 flex-shrink-0" />
                              <span className="truncate">{ctrl.name}</span>
                            </span>
                            <span className="text-[10px] opacity-55 ml-1">{ctrl.type}</span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* Modules group */}
        <div className="pt-1">
          <div
            className="flex items-center gap-1.5 px-1 py-0.5 font-semibold text-[11px]"
            style={{ color: 'var(--ide-text-muted)' }}
          >
            <FolderOpen className="w-3.5 h-3.5 text-emerald-500" />
            <span>Modules ({project.modules.length})</span>
          </div>

          <div className="pl-2 space-y-0.5 mt-0.5">
            {project.modules.length === 0 ? (
              <div className="px-2 py-1 text-[11px] italic opacity-55">
                No shared .py modules yet
              </div>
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
                    <button
                      title="Delete Module"
                      onClick={(e) => {
                        e.stopPropagation();
                        if (window.confirm(`Delete module "${mod.name}"?`)) {
                          deleteModule(mod.id);
                        }
                      }}
                      className="p-0.5 rounded opacity-0 group-hover:opacity-100 hover:bg-red-500 hover:text-white"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                );
              })
            )}
          </div>
        </div>
        {/* Packages group */}
        <div className="pt-1">
          <div
            className="flex items-center justify-between px-1 py-0.5 font-semibold text-[11px]"
            style={{ color: 'var(--ide-text-muted)' }}
          >
            <span className="flex items-center gap-1.5">
              <Package className="w-3.5 h-3.5 text-purple-500" />
              <span>Packages ({(project.packages ?? []).length})</span>
            </span>
            <button
              onClick={() => setShowPackageModal(true)}
              className="text-[10px] px-1.5 py-0.2 rounded border hover:bg-purple-500/10 text-purple-700 dark:text-purple-300 font-medium"
              style={{ borderColor: 'var(--ide-border)' }}
            >
              Manage
            </button>
          </div>

          <div className="pl-2 space-y-0.5 mt-0.5">
            {(project.packages ?? []).length === 0 ? (
              <button
                onClick={() => setShowPackageModal(true)}
                className="w-full text-left px-2 py-1 text-[11px] italic opacity-60 hover:opacity-100 hover:underline"
              >
                + Add packages (pandas, numpy...)
              </button>
            ) : (
              (project.packages ?? []).map((pkg) => {
                const isLoading = packageLoadStatus.loading.includes(pkg);
                const isLoaded = packageLoadStatus.loaded.includes(pkg);
                return (
                  <div
                    key={pkg}
                    onClick={() => setShowPackageModal(true)}
                    className="flex items-center justify-between px-1.5 py-0.5 rounded cursor-pointer hover:bg-black/5 dark:hover:bg-white/10 font-mono text-[11px]"
                  >
                    <span className="truncate">{pkg}</span>
                    {isLoading ? (
                      <Loader2 className="w-3 h-3 animate-spin text-amber-500 flex-shrink-0" />
                    ) : isLoaded ? (
                      <Check className="w-3 h-3 text-emerald-500 flex-shrink-0" />
                    ) : (
                      <span className="w-2 h-2 rounded-full bg-slate-400 flex-shrink-0" />
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
