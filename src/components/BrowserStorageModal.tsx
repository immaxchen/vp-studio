import React, { useEffect, useMemo, useState } from 'react';
import {
  HardDrive,
  X,
  Trash2,
  Download,
  FolderOpen,
  Database,
  Globe,
  AlertTriangle,
  CheckCircle2,
} from 'lucide-react';
import {
  deleteSavedSlot,
  downloadProjectFile,
  listSavedSlots,
} from '../store/storageService';
import { useProjectStore } from '../store/useProjectStore';
import { SavedProjectSlot } from '../types/project';
import {
  BrowserStorageEntry,
  calculateStorageBreakdown,
  clearVpAppStorageKeys,
  deleteBrowserStorageKey,
  estimateSavedSlotBytes,
  formatByteSize,
  listOtherBrowserStorageEntries,
} from '../utils/storageQuota';
import { StorageUsageBar } from './StorageUsageBar';

function formatDateTime(iso: string): string {
  try {
    return new Date(iso).toLocaleString(undefined, {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '';
  }
}

export const BrowserStorageModal: React.FC = () => {
  const show = useProjectStore((s) => s.showBrowserStorageModal);
  const initialTab = useProjectStore((s) => s.browserStorageTab);
  const setShow = useProjectStore((s) => s.setShowBrowserStorageModal);
  const project = useProjectStore((s) => s.project);
  const currentSlotId = useProjectStore((s) => s.currentSlotId);
  const storageRevision = useProjectStore((s) => s.storageRevision);
  const bumpStorageRevision = useProjectStore((s) => s.bumpStorageRevision);

  const [tab, setTab] = useState<'slots' | 'data'>('slots');
  const [slots, setSlots] = useState<SavedProjectSlot[]>([]);
  const [entries, setEntries] = useState<BrowserStorageEntry[]>([]);
  const [notice, setNotice] = useState<string | null>(null);

  const refreshData = () => {
    setSlots(listSavedSlots());
    setEntries(listOtherBrowserStorageEntries());
  };

  useEffect(() => {
    if (show) {
      const nextSlots = listSavedSlots();
      const nextEntries = listOtherBrowserStorageEntries();
      setSlots(nextSlots);
      setEntries(nextEntries);
      setNotice(null);
      if (initialTab) {
        setTab(initialTab);
      } else if (nextSlots.length === 0 && nextEntries.length > 0) {
        setTab('data');
      } else {
        setTab('slots');
      }
    }
  }, [show, initialTab]);

  useEffect(() => {
    if (show) {
      refreshData();
    }
  }, [storageRevision, show]);

  const breakdown = useMemo(
    () => (show ? calculateStorageBreakdown(project, currentSlotId) : null),
    [show, project, currentSlotId, storageRevision, slots.length, entries.length]
  );

  if (!show || !breakdown) return null;

  const vpAppEntries = entries.filter((e) => e.category === 'vp-app');
  const otherSiteEntries = entries.filter((e) => e.category === 'other-site');

  const slotsWithSize = slots
    .map((slot) => ({ slot, bytes: estimateSavedSlotBytes(slot) }))
    .sort((a, b) => b.bytes - a.bytes);

  const handleDeleteSlot = (slot: SavedProjectSlot) => {
    const isCurrent = slot.id === currentSlotId;
    const msg = isCurrent
      ? `Delete saved slot "${slot.name}" from Browser Storage?\n\nYour currently open project in the editor will stay open, and you can still Save again later.`
      : `Delete saved project "${slot.name}" from Browser Storage?\n\nTip: Download a .vpproj backup first if you want to keep a copy.`;
    if (!window.confirm(msg)) return;
    deleteSavedSlot(slot.id);
    if (isCurrent) {
      useProjectStore.setState({ currentSlotId: null, isDirty: true });
    }
    bumpStorageRevision();
    refreshData();
    setNotice(`Deleted saved project "${slot.name}".`);
  };

  const handleDeleteEntry = (entry: BrowserStorageEntry) => {
    const warning =
      entry.category === 'other-site'
        ? `Delete browser storage key "${entry.key}" (${formatByteSize(entry.sizeBytes)})?\n\nNote: This key was not created by VP Studio — it may belong to another web page hosted on the same domain.`
        : `Delete app storage key "${entry.key}" (${formatByteSize(entry.sizeBytes)})?`;
    if (!window.confirm(warning)) return;
    deleteBrowserStorageKey(entry.key);
    bumpStorageRevision();
    refreshData();
    setNotice(`Removed key "${entry.key}" (${formatByteSize(entry.sizeBytes)}).`);
  };

  const handleClearAllVpAppData = () => {
    if (vpAppEntries.length === 0) return;
    if (
      !window.confirm(
        `Clear all ${vpAppEntries.length} VP Studio App Storage item(s) (vp_app_*)?\n\nThis clears saved scores/notes from running VP Studio apps, but does NOT delete your saved projects.`
      )
    ) {
      return;
    }
    const count = clearVpAppStorageKeys();
    bumpStorageRevision();
    refreshData();
    setNotice(`Cleared ${count} VP Studio App Storage item${count === 1 ? '' : 's'}.`);
  };

  const vpAppTotalBytes = vpAppEntries.reduce((acc, e) => acc + e.sizeBytes, 0);
  const otherSiteTotalBytes = otherSiteEntries.reduce((acc, e) => acc + e.sizeBytes, 0);

  return (
    <div
      className="fixed inset-0 z-[65] flex items-center justify-center bg-black/55 backdrop-blur-[1px] p-4"
      onKeyDown={(e) => {
        if (e.key === 'Escape') setShow(false);
      }}
    >
      <div
        className="w-full max-w-2xl h-[80vh] max-h-[640px] rounded-xl shadow-2xl border flex flex-col overflow-hidden"
        style={{
          backgroundColor: 'var(--ide-surface)',
          borderColor: 'var(--ide-border)',
          color: 'var(--ide-text)',
        }}
      >
        {/* Header */}
        <div
          className="px-4 py-3 border-b flex items-center justify-between gap-2 flex-shrink-0"
          style={{
            backgroundColor: 'var(--ide-surface-alt)',
            borderColor: 'var(--ide-border-subtle)',
          }}
        >
          <div className="flex items-center gap-2 min-w-0">
            <HardDrive className="w-4 h-4 text-blue-500 flex-shrink-0" />
            <div className="min-w-0">
              <h3 className="font-semibold text-sm">Browser Storage Manager</h3>
              <p className="text-[11px]" style={{ color: 'var(--ide-text-muted)' }}>
                Browser-wide storage shared across all VP Studio projects and pages on this domain.
              </p>
            </div>
          </div>
          <button
            onClick={() => setShow(false)}
            className="p-1 rounded hover:bg-black/10 dark:hover:bg-white/10 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Live Storage Meter */}
        <StorageUsageBar breakdown={breakdown} />

        {/* Notice banner */}
        {notice && (
          <div className="px-4 py-2 bg-emerald-100 text-emerald-900 dark:bg-emerald-500/20 dark:text-emerald-200 border-b border-emerald-300 dark:border-emerald-500/40 text-xs flex items-center justify-between gap-2">
            <span className="flex items-center gap-1.5">
              <CheckCircle2 className="w-3.5 h-3.5 flex-shrink-0" />
              <span>{notice}</span>
            </span>
            <button
              onClick={() => setNotice(null)}
              className="p-0.5 rounded hover:bg-black/10 dark:hover:bg-white/10"
            >
              <X className="w-3 h-3" />
            </button>
          </div>
        )}

        {/* Tabs */}
        <div
          className="px-4 pt-2 border-b flex items-center gap-1.5 flex-shrink-0"
          style={{
            backgroundColor: 'var(--ide-surface-alt)',
            borderColor: 'var(--ide-border-subtle)',
          }}
        >
          <button
            type="button"
            onClick={() => setTab('slots')}
            className={`px-3 py-1.5 text-xs font-semibold rounded-t-md border border-b-0 flex items-center gap-1.5 cursor-pointer ${
              tab === 'slots'
                ? 'bg-[var(--ide-surface)] text-blue-600 dark:text-blue-400 -mb-px'
                : 'border-transparent opacity-70 hover:opacity-100'
            }`}
            style={tab === 'slots' ? { borderColor: 'var(--ide-border-subtle)' } : undefined}
          >
            <FolderOpen className="w-3.5 h-3.5 text-amber-500" />
            <span>Saved Projects ({slots.length})</span>
          </button>

          <button
            type="button"
            onClick={() => setTab('data')}
            className={`px-3 py-1.5 text-xs font-semibold rounded-t-md border border-b-0 flex items-center gap-1.5 cursor-pointer ${
              tab === 'data'
                ? 'bg-[var(--ide-surface)] text-blue-600 dark:text-blue-400 -mb-px'
                : 'border-transparent opacity-70 hover:opacity-100'
            }`}
            style={tab === 'data' ? { borderColor: 'var(--ide-border-subtle)' } : undefined}
          >
            <Database className="w-3.5 h-3.5 text-sky-500" />
            <span>Other Browser Data ({entries.length})</span>
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto p-4 space-y-4 text-xs min-h-0">
          {tab === 'slots' ? (
            slotsWithSize.length === 0 ? (
              <div
                className="p-6 rounded-lg border border-dashed text-center"
                style={{ borderColor: 'var(--ide-border)', color: 'var(--ide-text-muted)' }}
              >
                No projects saved in Browser Storage yet.
              </div>
            ) : (
              <div className="space-y-1.5">
                <div className="text-[11px]" style={{ color: 'var(--ide-text-muted)' }}>
                  Sorted by largest storage usage first. You can download a <code className="font-mono">.vpproj</code> copy before deleting any slot.
                </div>
                {slotsWithSize.map(({ slot, bytes }) => {
                  const isCurrent = slot.id === currentSlotId;
                  const resCount = slot.project.resources?.length ?? 0;
                  return (
                    <div
                      key={slot.id}
                      className="p-2.5 rounded-lg border flex items-center justify-between gap-3"
                      style={{
                        backgroundColor: 'var(--ide-surface-alt)',
                        borderColor: isCurrent ? '#3b82f6' : 'var(--ide-border-subtle)',
                      }}
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="font-semibold truncate">{slot.name}</span>
                          {isCurrent && (
                            <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-blue-500/15 text-blue-600 dark:text-blue-400 font-semibold flex-shrink-0">
                              Open Now
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] mt-0.5" style={{ color: 'var(--ide-text-muted)' }}>
                          {slot.formCount} form{slot.formCount > 1 ? 's' : ''}
                          {resCount > 0 ? ` • ${resCount} resource${resCount > 1 ? 's' : ''}` : ''}
                          {' • '}
                          Updated {formatDateTime(slot.updatedAt)}
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 flex-shrink-0">
                        <span className="font-mono font-semibold text-xs mr-1">
                          {formatByteSize(bytes)}
                        </span>
                        <button
                          type="button"
                          title="Download .vpproj backup"
                          onClick={() => downloadProjectFile(slot.project)}
                          className="p-1.5 rounded border hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
                          style={{ borderColor: 'var(--ide-border)' }}
                        >
                          <Download className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          title="Delete saved slot"
                          onClick={() => handleDeleteSlot(slot)}
                          className="p-1.5 rounded border border-red-300 dark:border-red-500/40 text-red-600 dark:text-red-400 hover:bg-red-500 hover:text-white cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )
          ) : (
            <div className="space-y-4">
              {entries.length === 0 ? (
                <div
                  className="p-6 rounded-lg border border-dashed text-center"
                  style={{ borderColor: 'var(--ide-border)', color: 'var(--ide-text-muted)' }}
                >
                  No other browser storage keys found on this domain!
                </div>
              ) : (
                <>
                  {/* Section A: VP Studio App Storage (vp_app_*) */}
                  <section className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 font-semibold">
                        <Database className="w-3.5 h-3.5 text-sky-500" />
                        <span>
                          VP Studio App Storage ({vpAppEntries.length}) — {formatByteSize(vpAppTotalBytes)}
                        </span>
                      </div>
                      {vpAppEntries.length > 0 && (
                        <button
                          type="button"
                          onClick={handleClearAllVpAppData}
                          className="px-2 py-1 rounded border border-red-300 dark:border-red-500/40 text-red-600 dark:text-red-400 hover:bg-red-500 hover:text-white text-[11px] font-medium cursor-pointer"
                        >
                          Clear All App Data
                        </button>
                      )}
                    </div>
                    <p className="text-[11px]" style={{ color: 'var(--ide-text-muted)' }}>
                      Data saved by running VP Studio apps that use the <code className="font-mono">Storage</code> control (keys starting with <code className="font-mono">vp_app_</code>).
                    </p>
                    {vpAppEntries.length === 0 ? (
                      <div
                        className="p-3 rounded-lg border border-dashed text-[11px] italic"
                        style={{ borderColor: 'var(--ide-border)', color: 'var(--ide-text-muted)' }}
                      >
                        No VP Studio App Storage data found.
                      </div>
                    ) : (
                      <div className="space-y-1.5">
                        {vpAppEntries.map((entry) => (
                          <EntryRow
                            key={entry.key}
                            entry={entry}
                            onDelete={() => handleDeleteEntry(entry)}
                          />
                        ))}
                      </div>
                    )}
                  </section>

                  {/* Section B: Other Domain Data */}
                  {otherSiteEntries.length > 0 && (
                    <section className="space-y-2 pt-2 border-t" style={{ borderColor: 'var(--ide-border-subtle)' }}>
                      <div className="flex items-center gap-1.5 font-semibold">
                        <Globe className="w-3.5 h-3.5 text-amber-500" />
                        <span>
                          Other Domain Data ({otherSiteEntries.length}) — {formatByteSize(otherSiteTotalBytes)}
                        </span>
                      </div>
                      <div className="p-2 rounded-lg bg-amber-50 text-amber-900 border border-amber-200 dark:bg-amber-500/15 dark:text-amber-200 dark:border-amber-500/40 text-[11px] flex items-start gap-2">
                        <AlertTriangle className="w-3.5 h-3.5 flex-shrink-0 mt-0.5 text-amber-500" />
                        <span>
                          These keys belong to other pages sharing this browser domain (for example, other apps hosted under the same GitHub Pages account). Only delete items you recognize and no longer need.
                        </span>
                      </div>
                      <div className="space-y-1.5">
                        {otherSiteEntries.map((entry) => (
                          <EntryRow
                            key={entry.key}
                            entry={entry}
                            onDelete={() => handleDeleteEntry(entry)}
                          />
                        ))}
                      </div>
                    </section>
                  )}
                </>
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        <div
          className="px-4 py-2.5 border-t flex items-center justify-between gap-2 text-xs flex-shrink-0"
          style={{
            backgroundColor: 'var(--ide-surface-alt)',
            borderColor: 'var(--ide-border-subtle)',
          }}
        >
          <span className="text-[11px]" style={{ color: 'var(--ide-text-muted)' }}>
            Tip: Download <code className="font-mono">.vpproj</code> files anytime to keep unlimited backups on your computer.
          </span>
          <button
            type="button"
            onClick={() => setShow(false)}
            className="px-4 py-1.5 rounded-md bg-blue-600 hover:bg-blue-700 text-white font-semibold cursor-pointer"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
};

const EntryRow: React.FC<{ entry: BrowserStorageEntry; onDelete: () => void }> = ({
  entry,
  onDelete,
}) => (
  <div
    className="p-2.5 rounded-lg border flex items-center justify-between gap-3"
    style={{
      backgroundColor: 'var(--ide-surface-alt)',
      borderColor: 'var(--ide-border-subtle)',
    }}
  >
    <div className="min-w-0 flex-1">
      <div className="font-mono text-[11px] font-semibold truncate" title={entry.key}>
        {entry.key}
      </div>
      <div
        className="font-mono text-[10px] truncate mt-0.5 opacity-75"
        title={entry.preview}
        style={{ color: 'var(--ide-text-muted)' }}
      >
        {entry.preview || '(empty)'}
      </div>
    </div>
    <div className="flex items-center gap-2 flex-shrink-0">
      <span className="font-mono text-[11px] font-medium">{formatByteSize(entry.sizeBytes)}</span>
      <button
        type="button"
        title={`Delete "${entry.key}"`}
        onClick={onDelete}
        className="p-1.5 rounded border border-red-300 dark:border-red-500/40 text-red-600 dark:text-red-400 hover:bg-red-500 hover:text-white cursor-pointer"
      >
        <Trash2 className="w-3.5 h-3.5" />
      </button>
    </div>
  </div>
);
