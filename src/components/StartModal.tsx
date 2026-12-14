import React, { useEffect, useRef, useState } from 'react';
import {
  X,
  FolderOpen,
  Sparkles,
  Trash2,
  Copy,
  Edit3,
  Download,
  Upload,
  Clock,
  FilePlus2,
  HardDrive,
} from 'lucide-react';
import {
  deleteSavedSlot,
  downloadProjectFile,
  duplicateSavedSlot,
  listSavedSlots,
  parseProjectFile,
  renameSavedSlot,
} from '../store/storageService';
import { useProjectStore } from '../store/useProjectStore';
import { STARTER_TEMPLATES } from '../templates';
import { SavedProjectSlot } from '../types/project';
import {
  calculateStorageBreakdown,
  estimateSavedSlotBytes,
  formatByteSize,
} from '../utils/storageQuota';

function formatRelativeTime(iso: string): string {
  try {
    const d = new Date(iso);
    return d.toLocaleString(undefined, {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '';
  }
}

export const StartModal: React.FC = () => {
  const showStartModal = useProjectStore((s) => s.showStartModal);
  const setShowStartModal = useProjectStore((s) => s.setShowStartModal);
  const setShowBrowserStorageModal = useProjectStore((s) => s.setShowBrowserStorageModal);
  const storageRevision = useProjectStore((s) => s.storageRevision);
  const bumpStorageRevision = useProjectStore((s) => s.bumpStorageRevision);
  const syncRenamedSlotName = useProjectStore((s) => s.syncRenamedSlotName);
  const project = useProjectStore((s) => s.project);
  const currentSlotId = useProjectStore((s) => s.currentSlotId);
  const loadProject = useProjectStore((s) => s.loadProject);
  const isDirty = useProjectStore((s) => s.isDirty);
  const currentProjectName = project.name;
  const appendConsole = useProjectStore((s) => s.appendConsole);

  const [slots, setSlots] = useState<SavedProjectSlot[]>([]);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (showStartModal) {
      setSlots(listSavedSlots());
    }
  }, [showStartModal, storageRevision]);

  if (!showStartModal) return null;

  const hasSaved = slots.length > 0;
  const storageBreakdown = calculateStorageBreakdown(project, currentSlotId);
  const storagePctLabel =
    storageBreakdown.usedPercent < 1 && storageBreakdown.totalUsedBytes > 0
      ? '< 1%'
      : `${Math.round(storageBreakdown.usedPercent)}%`;

  const confirmDiscardIfDirty = (targetLabel: string): boolean => {
    if (!isDirty) return true;
    return window.confirm(
      `You have unsaved changes in "${currentProjectName}".\n\nDiscard them and open "${targetLabel}"?`
    );
  };

  const handleOpenSlot = (slot: SavedProjectSlot) => {
    if (!confirmDiscardIfDirty(slot.name)) return;
    loadProject(slot.project, slot.id);
    setShowStartModal(false);
    appendConsole({ level: 'info', text: `Loaded saved project "${slot.name}"` });
  };

  const handleOpenTemplate = (tplId: string) => {
    const tpl = STARTER_TEMPLATES.find((t) => t.id === tplId);
    if (!tpl) return;
    if (!confirmDiscardIfDirty(tpl.title)) return;
    loadProject(tpl.build(), null);
    setShowStartModal(false);
    if (tpl.id !== 'blank') {
      appendConsole({ level: 'info', text: `Loaded template "${tpl.title}" — click Run (F5) to try it!` });
    }
  };

  const handleRenameSlot = (slot: SavedProjectSlot) => {
    const next = window.prompt('Rename saved project slot:', slot.name);
    if (!next || !next.trim()) return;
    const trimmed = next.trim();
    setSlots(renameSavedSlot(slot.id, trimmed));
    syncRenamedSlotName(slot.id, trimmed);
    bumpStorageRevision();
  };

  const handleDuplicateSlot = (slot: SavedProjectSlot) => {
    try {
      duplicateSavedSlot(slot.id);
      setSlots(listSavedSlots());
      bumpStorageRevision();
    } catch (err: any) {
      window.alert(err?.message || 'Browser storage is full! Delete old saved projects first.');
    }
  };

  const handleDeleteSlot = (slot: SavedProjectSlot) => {
    if (!window.confirm(`Delete saved project "${slot.name}" from browser storage?`)) return;
    setSlots(deleteSavedSlot(slot.id));
    bumpStorageRevision();
  };

  const handleUploadVpProj = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!confirmDiscardIfDirty(file.name)) {
      e.target.value = '';
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = parseProjectFile(String(reader.result || ''));
        loadProject(parsed, null);
        setShowStartModal(false);
        appendConsole({ level: 'info', text: `Opened "${parsed.name}" from ${file.name}` });
      } catch (err: any) {
        window.alert(`Invalid project file: ${err?.message || err}`);
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const savedSection = (
    <section className="space-y-2.5">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div className="flex items-center gap-2">
          <FolderOpen className="w-4 h-4 text-amber-500" />
          <h3 className="font-semibold text-sm">
            My Saved Projects ({slots.length})
          </h3>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            onClick={() =>
              setShowBrowserStorageModal(
                true,
                slots.length === 0 && storageBreakdown.otherBrowserDataBytes > 0 ? 'data' : 'slots'
              )
            }
            title="Manage Browser Storage (saved projects & hidden app/domain data)"
            className={`px-2.5 py-1 rounded-md border text-xs font-medium flex items-center gap-1.5 cursor-pointer ${
              storageBreakdown.isFull
                ? 'bg-red-500/15 border-red-400 text-red-600 dark:text-red-300'
                : storageBreakdown.status === 'warning' || storageBreakdown.status === 'danger'
                  ? 'bg-amber-500/15 border-amber-400 text-amber-800 dark:text-amber-300'
                  : 'hover:bg-black/5 dark:hover:bg-white/10'
            }`}
            style={
              storageBreakdown.status === 'ok'
                ? { borderColor: 'var(--ide-border)', color: 'var(--ide-text-muted)' }
                : undefined
            }
          >
            <HardDrive className="w-3.5 h-3.5" />
            <span>Browser Storage ({storagePctLabel})</span>
          </button>
          <button
            onClick={() => fileInputRef.current?.click()}
            className="px-2.5 py-1 rounded-md border text-xs font-medium flex items-center gap-1.5 hover:bg-blue-500/10 text-blue-600 dark:text-blue-400 cursor-pointer"
            style={{ borderColor: 'var(--ide-border)' }}
          >
            <Upload className="w-3.5 h-3.5" />
            <span>Import .vpproj File</span>
          </button>
        </div>
      </div>

      {slots.length === 0 ? (
        <div
          className="p-4 rounded-lg border border-dashed text-xs text-center"
          style={{ borderColor: 'var(--ide-border)', color: 'var(--ide-text-muted)' }}
        >
          No projects saved in this browser yet. Click <strong>Save</strong> anytime to create named save slots!
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
          {slots.map((slot) => (
            <div
              key={slot.id}
              onClick={() => handleOpenSlot(slot)}
              className="group p-3 rounded-lg border cursor-pointer transition-all hover:border-blue-500 hover:shadow-md flex flex-col justify-between gap-2"
              style={{
                backgroundColor: 'var(--ide-surface-alt)',
                borderColor: 'var(--ide-border)',
              }}
            >
              <div>
                <div className="font-semibold text-sm truncate group-hover:text-blue-600 dark:group-hover:text-blue-400">
                  {slot.name}
                </div>
                <div className="mt-1 flex items-center gap-2 text-[11px]" style={{ color: 'var(--ide-text-muted)' }}>
                  <span>{slot.formCount} form{slot.formCount > 1 ? 's' : ''}</span>
                  {slot.moduleCount > 0 && <span>• {slot.moduleCount} module(s)</span>}
                  <span>• {formatByteSize(estimateSavedSlotBytes(slot))}</span>
                </div>
              </div>

              <div className="flex items-center justify-between pt-1.5 border-t" style={{ borderColor: 'var(--ide-border-subtle)' }}>
                <span className="text-[10px] flex items-center gap-1" style={{ color: 'var(--ide-text-muted)' }}>
                  <Clock className="w-3 h-3" />
                  {formatRelativeTime(slot.updatedAt)}
                </span>
                <div
                  className="flex items-center gap-0.5"
                  onClick={(e) => e.stopPropagation()}
                >
                  <button
                    title="Rename Slot"
                    onClick={() => handleRenameSlot(slot)}
                    className="p-1 rounded hover:bg-black/10 dark:hover:bg-white/10"
                  >
                    <Edit3 className="w-3 h-3" />
                  </button>
                  <button
                    title="Duplicate Slot"
                    onClick={() => handleDuplicateSlot(slot)}
                    className="p-1 rounded hover:bg-black/10 dark:hover:bg-white/10"
                  >
                    <Copy className="w-3 h-3" />
                  </button>
                  <button
                    title="Download .vpproj"
                    onClick={() => downloadProjectFile(slot.project)}
                    className="p-1 rounded hover:bg-black/10 dark:hover:bg-white/10"
                  >
                    <Download className="w-3 h-3" />
                  </button>
                  <button
                    title="Delete Slot"
                    onClick={() => handleDeleteSlot(slot)}
                    className="p-1 rounded hover:bg-red-500 hover:text-white"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );

  const templatesSection = (
    <section className="space-y-2.5">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Sparkles className="w-4 h-4 text-blue-600" />
          <h3 className="font-semibold text-sm">Starter Templates</h3>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
        {STARTER_TEMPLATES.map((tpl) => (
          <button
            key={tpl.id}
            onClick={() => handleOpenTemplate(tpl.id)}
            className="group p-3 rounded-lg border text-left transition-all hover:border-blue-500 hover:shadow-md flex flex-col justify-between gap-2 cursor-pointer"
            style={{
              backgroundColor: 'var(--ide-surface-alt)',
              borderColor: 'var(--ide-border)',
            }}
          >
            <div>
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold text-sm group-hover:text-blue-600 dark:group-hover:text-blue-400">
                  {tpl.title}
                </span>
                <span
                  className="text-[10px] font-semibold px-1.5 py-0.5 rounded-full text-white flex-shrink-0"
                  style={{ backgroundColor: tpl.accent }}
                >
                  {tpl.badge}
                </span>
              </div>
              <p className="text-[11px] mt-1.5 leading-relaxed" style={{ color: 'var(--ide-text-muted)' }}>
                {tpl.subtitle}
              </p>
            </div>
          </button>
        ))}
      </div>
    </section>
  );

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-[2px] p-4"
      onKeyDown={(e) => {
        if (e.key === 'Escape') setShowStartModal(false);
      }}
    >
      <div
        className="w-full max-w-4xl max-h-[88vh] rounded-2xl shadow-2xl border flex flex-col overflow-hidden"
        style={{
          backgroundColor: 'var(--ide-surface)',
          borderColor: 'var(--ide-border)',
          color: 'var(--ide-text)',
        }}
      >
        {/* Header */}
        <div className="px-6 py-4 bg-gradient-to-r from-blue-600 to-indigo-600 text-white flex items-center justify-between">
          <div className="flex items-center gap-3">
            <span className="w-9 h-9 rounded-lg bg-white/15 font-black text-base flex items-center justify-center border border-white/25">
              VP
            </span>
            <div>
              <h2 className="text-lg font-bold tracking-tight">VP Studio — Visual Python Studio</h2>
              <p className="text-xs text-blue-100">
                Design visual apps with drag-and-drop, code in real Python 3 — zero install required.
              </p>
            </div>
          </div>
          <button
            onClick={() => setShowStartModal(false)}
            title="Close and start with Blank Project"
            className="p-1.5 rounded-lg hover:bg-white/15 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Stacked Body: Saved Projects on top when saves exist; Templates on top when fresh */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {hasSaved ? (
            <>
              {savedSection}
              <hr style={{ borderColor: 'var(--ide-border-subtle)' }} />
              {templatesSection}
            </>
          ) : (
            <>
              {templatesSection}
              <hr style={{ borderColor: 'var(--ide-border-subtle)' }} />
              {savedSection}
            </>
          )}
        </div>

        {/* Footer */}
        <div
          className="px-6 py-3 border-t flex items-center justify-between text-xs"
          style={{
            backgroundColor: 'var(--ide-surface-alt)',
            borderColor: 'var(--ide-border-subtle)',
          }}
        >
          <span style={{ color: 'var(--ide-text-muted)' }}>
            100% browser-based • Saved locally in your browser or exportable as .vpproj / standalone .html
          </span>
          <button
            onClick={() => setShowStartModal(false)}
            className="px-3 py-1.5 rounded-md border font-medium flex items-center gap-1.5 hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
            style={{ borderColor: 'var(--ide-border)' }}
          >
            <FilePlus2 className="w-3.5 h-3.5" />
            <span>Continue with Current Project</span>
          </button>
        </div>
      </div>

      <input
        ref={fileInputRef}
        type="file"
        accept=".vpproj,.json"
        className="hidden"
        onChange={handleUploadVpProj}
      />
    </div>
  );
};
