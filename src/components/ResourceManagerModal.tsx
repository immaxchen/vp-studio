import React, { useEffect, useRef, useState } from 'react';
import {
  Paperclip,
  X,
  Upload,
  Trash2,
  Edit3,
  Image as ImageIcon,
  Volume2,
  FileText,
  File as FileIcon,
  Copy,
  Check,
  AlertTriangle,
} from 'lucide-react';
import { useProjectStore } from '../store/useProjectStore';
import { ResourceDef } from '../types/project';

export function formatByteSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function decodeTextPreview(res: ResourceDef): string {
  try {
    const comma = res.dataUrl.indexOf(',');
    if (comma < 0) return '';
    const meta = res.dataUrl.slice(0, comma);
    const body = res.dataUrl.slice(comma + 1);
    if (meta.includes(';base64')) {
      const bin = atob(body);
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      return new TextDecoder('utf-8').decode(bytes).slice(0, 2000);
    }
    return decodeURIComponent(body).slice(0, 2000);
  } catch {
    return '(Unable to preview text)';
  }
}

export const ResourceManagerModal: React.FC = () => {
  const showResourceModal = useProjectStore((s) => s.showResourceModal);
  const selectedResourceId = useProjectStore((s) => s.selectedResourceId);
  const setShowResourceModal = useProjectStore((s) => s.setShowResourceModal);
  const resources = useProjectStore((s) => s.project.resources ?? []);
  const addResource = useProjectStore((s) => s.addResource);
  const renameResource = useProjectStore((s) => s.renameResource);
  const deleteResource = useProjectStore((s) => s.deleteResource);

  const [activeId, setActiveId] = useState<string | null>(null);
  const [copiedSnippet, setCopiedSnippet] = useState(false);
  const [warning, setWarning] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (showResourceModal) {
      setWarning(null);
      if (selectedResourceId && resources.some((r) => r.id === selectedResourceId)) {
        setActiveId(selectedResourceId);
      } else {
        setActiveId(resources[0]?.id ?? null);
      }
    }
  }, [showResourceModal, selectedResourceId]);

  if (!showResourceModal) return null;

  const totalBytes = resources.reduce((acc, r) => acc + (r.size || 0), 0);
  const activeRes = resources.find((r) => r.id === activeId) ?? resources[0] ?? null;

  const handleFilesSelected = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    if (files.length === 0) return;
    setWarning(null);

    let bigFileWarned = false;
    for (const file of files) {
      if (file.size > 500 * 1024) {
        bigFileWarned = true;
      }
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result !== 'string') return;
        const created = addResource({
          name: file.name,
          mimeType: file.type || 'application/octet-stream',
          size: file.size,
          dataUrl: reader.result,
        });
        setActiveId(created.id);
      };
      reader.readAsDataURL(file);
    }

    if (bigFileWarned) {
      setWarning('Note: Large files (> 500 KB) can fill up browser localStorage quickly. Prefer small icons/clips or .vpproj downloads.');
    }
    e.target.value = '';
  };

  const handleRename = (res: ResourceDef) => {
    const next = window.prompt('Rename resource file:', res.name);
    if (!next || next.trim() === res.name) return;
    const trimmed = next.trim();
    if (resources.some((r) => r.id !== res.id && r.name === trimmed)) {
      window.alert(`A resource named "${trimmed}" already exists.`);
      return;
    }
    renameResource(res.id, trimmed);
  };

  const getIcon = (mime: string, name: string) => {
    if (mime.startsWith('image/') || /\.(png|jpe?g|gif|svg|webp)$/i.test(name)) {
      return <ImageIcon className="w-3.5 h-3.5 text-pink-500 flex-shrink-0" />;
    }
    if (mime.startsWith('audio/') || /\.(mp3|wav|ogg|m4a)$/i.test(name)) {
      return <Volume2 className="w-3.5 h-3.5 text-amber-500 flex-shrink-0" />;
    }
    if (mime.startsWith('text/') || /\.(txt|csv|json|md|xml|yaml|yml)$/i.test(name)) {
      return <FileText className="w-3.5 h-3.5 text-sky-500 flex-shrink-0" />;
    }
    return <FileIcon className="w-3.5 h-3.5 opacity-60 flex-shrink-0" />;
  };

  const snippet = activeRes ? `resources.path("${activeRes.name}")` : '';
  const handleCopySnippet = () => {
    if (!snippet) return;
    navigator.clipboard?.writeText(snippet).catch(() => {});
    setCopiedSnippet(true);
    setTimeout(() => setCopiedSnippet(false), 1800);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-[1px] p-4"
      onKeyDown={(e) => {
        if (e.key === 'Escape') setShowResourceModal(false);
      }}
    >
      <div
        className="w-full max-w-3xl h-[76vh] max-h-[620px] rounded-xl shadow-2xl border flex flex-col overflow-hidden"
        style={{
          backgroundColor: 'var(--ide-surface)',
          borderColor: 'var(--ide-border)',
          color: 'var(--ide-text)',
        }}
      >
        {/* Header */}
        <div
          className="px-4 py-3 border-b flex items-center justify-between"
          style={{
            backgroundColor: 'var(--ide-surface-alt)',
            borderColor: 'var(--ide-border-subtle)',
          }}
        >
          <div className="flex items-center gap-2">
            <Paperclip className="w-4 h-4 text-rose-500" />
            <div>
              <h3 className="font-semibold text-sm">Project Resources</h3>
              <p className="text-[11px]" style={{ color: 'var(--ide-text-muted)' }}>
                Embed images, audio, CSV, JSON, or text files directly inside your project. Access them in Python via <code className="font-mono">resources.path("filename")</code>.
              </p>
            </div>
          </div>
          <button
            onClick={() => setShowResourceModal(false)}
            className="p-1 rounded hover:bg-black/10 dark:hover:bg-white/10"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {warning && (
          <div className="px-4 py-2 bg-amber-100 text-amber-900 dark:bg-amber-500/20 dark:text-amber-200 text-xs flex items-center gap-2 border-b border-amber-300 dark:border-amber-500/40">
            <AlertTriangle className="w-4 h-4 flex-shrink-0" />
            <span>{warning}</span>
          </div>
        )}

        {/* Main 2-column body */}
        <div className="flex-1 flex overflow-hidden min-h-0">
          {/* Left: Resource list + upload button */}
          <div className="w-[260px] border-r flex flex-col overflow-hidden" style={{ borderColor: 'var(--ide-border-subtle)' }}>
            <div className="p-2.5 border-b" style={{ borderColor: 'var(--ide-border-subtle)' }}>
              <button
                onClick={() => fileInputRef.current?.click()}
                className="w-full py-1.5 px-3 rounded-md bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>Add Resource Files...</span>
              </button>
              <input
                ref={fileInputRef}
                type="file"
                multiple
                className="hidden"
                onChange={handleFilesSelected}
              />
            </div>

            <div className="flex-1 overflow-y-auto p-1.5 space-y-0.5">
              {resources.length === 0 ? (
                <div className="p-4 text-center text-xs italic" style={{ color: 'var(--ide-text-muted)' }}>
                  No embedded resources yet. Upload images, sounds, or data files!
                </div>
              ) : (
                resources.map((res) => {
                  const isSel = activeRes?.id === res.id;
                  return (
                    <div
                      key={res.id}
                      onClick={() => setActiveId(res.id)}
                      className={`group flex items-center justify-between px-2 py-1.5 rounded cursor-pointer text-xs ${
                        isSel
                          ? 'bg-blue-600 text-white font-medium'
                          : 'hover:bg-black/5 dark:hover:bg-white/10'
                      }`}
                    >
                      <div className="flex items-center gap-1.5 min-w-0">
                        {getIcon(res.mimeType, res.name)}
                        <span className="truncate font-mono text-[11px]">{res.name}</span>
                      </div>
                      <div className="flex items-center gap-0.5 flex-shrink-0 ml-1">
                        <span className={`text-[10px] mr-1 ${isSel ? 'text-blue-100' : 'opacity-55'}`}>
                          {formatByteSize(res.size)}
                        </span>
                        <button
                          title="Rename"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleRename(res);
                          }}
                          className="p-0.5 rounded opacity-0 group-hover:opacity-100 hover:bg-black/15"
                        >
                          <Edit3 className="w-3 h-3" />
                        </button>
                        <button
                          title="Delete"
                          onClick={(e) => {
                            e.stopPropagation();
                            if (window.confirm(`Delete resource "${res.name}"?`)) {
                              deleteResource(res.id);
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
          </div>

          {/* Right: Preview & Python snippet */}
          <div className="flex-1 flex flex-col overflow-hidden p-4 gap-3">
            {!activeRes ? (
              <div className="flex-1 flex items-center justify-center text-xs" style={{ color: 'var(--ide-text-muted)' }}>
                Select or upload a resource to preview it here.
              </div>
            ) : (
              <>
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <div className="font-mono font-semibold text-sm">{activeRes.name}</div>
                    <div className="text-[11px]" style={{ color: 'var(--ide-text-muted)' }}>
                      {activeRes.mimeType} • {formatByteSize(activeRes.size)} • Mounted at{' '}
                      <code className="font-mono">/vp_resources/{activeRes.name}</code>
                    </div>
                  </div>
                </div>

                {/* Preview box */}
                <div
                  className="flex-1 rounded-lg border flex items-center justify-center overflow-auto p-3"
                  style={{
                    backgroundColor: 'var(--ide-surface-alt)',
                    borderColor: 'var(--ide-border)',
                  }}
                >
                  {activeRes.mimeType.startsWith('image/') ||
                  /\.(png|jpe?g|gif|svg|webp)$/i.test(activeRes.name) ? (
                    <img
                      src={activeRes.dataUrl}
                      alt={activeRes.name}
                      className="max-w-full max-h-full object-contain rounded"
                    />
                  ) : activeRes.mimeType.startsWith('audio/') ||
                    /\.(mp3|wav|ogg|m4a)$/i.test(activeRes.name) ? (
                    <audio controls src={activeRes.dataUrl} className="w-full max-w-sm" />
                  ) : activeRes.mimeType.startsWith('text/') ||
                    /\.(txt|csv|json|md|xml|yaml|yml)$/i.test(activeRes.name) ? (
                    <pre className="w-full h-full text-xs font-mono whitespace-pre-wrap overflow-auto select-text">
                      {decodeTextPreview(activeRes)}
                    </pre>
                  ) : (
                    <div className="text-xs text-center" style={{ color: 'var(--ide-text-muted)' }}>
                      Binary file ({formatByteSize(activeRes.size)}) — access via{' '}
                      <code className="font-mono">resources.bytes("{activeRes.name}")</code> or{' '}
                      <code className="font-mono">resources.path("{activeRes.name}")</code>.
                    </div>
                  )}
                </div>

                {/* Copyable Python usage snippet */}
                <div
                  className="p-2.5 rounded-lg border flex items-center justify-between gap-2 text-xs"
                  style={{
                    backgroundColor: 'var(--ide-surface-alt)',
                    borderColor: 'var(--ide-border-subtle)',
                  }}
                >
                  <div className="min-w-0">
                    <div className="text-[10px] font-semibold uppercase mb-0.5" style={{ color: 'var(--ide-text-muted)' }}>
                      Use in Python
                    </div>
                    <code className="font-mono text-xs text-blue-700 dark:text-blue-400 break-all">
                      {snippet}
                    </code>
                  </div>
                  <button
                    onClick={handleCopySnippet}
                    className="px-2.5 py-1 rounded border text-xs flex items-center gap-1 flex-shrink-0 hover:bg-black/5 dark:hover:bg-white/10"
                    style={{ borderColor: 'var(--ide-border)' }}
                  >
                    {copiedSnippet ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-emerald-500" />
                        <span>Copied</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        <span>Copy</span>
                      </>
                    )}
                  </button>
                </div>
              </>
            )}
          </div>
        </div>

        {/* Footer */}
        <div
          className="px-4 py-2.5 border-t flex items-center justify-between text-xs"
          style={{
            backgroundColor: 'var(--ide-surface-alt)',
            borderColor: 'var(--ide-border-subtle)',
          }}
        >
          <span style={{ color: 'var(--ide-text-muted)' }}>
            Total embedded resources: <strong>{resources.length}</strong> ({formatByteSize(totalBytes)})
          </span>
          <button
            onClick={() => setShowResourceModal(false)}
            className="px-4 py-1.5 rounded-md bg-blue-600 hover:bg-blue-700 text-white font-semibold"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
};
