import React, { useEffect, useState } from 'react';
import { FileCode, Download, X, Monitor, LayoutTemplate } from 'lucide-react';
import { downloadStandaloneHtml } from '../runtime/htmlExporter';
import { useProjectStore } from '../store/useProjectStore';
import { ExportHtmlOptions } from '../types/project';

export const ExportHtmlModal: React.FC = () => {
  const showExportModal = useProjectStore((s) => s.showExportModal);
  const setShowExportModal = useProjectStore((s) => s.setShowExportModal);
  const project = useProjectStore((s) => s.project);
  const appendConsole = useProjectStore((s) => s.appendConsole);

  const [title, setTitle] = useState(project.name);
  const [windowStyle, setWindowStyle] = useState<'desktop' | 'card'>('desktop');
  const [consoleMode, setConsoleMode] = useState<'auto' | 'always' | 'hidden'>('auto');

  useEffect(() => {
    if (showExportModal) {
      setTitle(project.name || 'My Python App');
    }
  }, [showExportModal, project.name]);

  if (!showExportModal) return null;

  const handleExport = (e: React.FormEvent) => {
    e.preventDefault();
    const opts: ExportHtmlOptions = {
      title: title.trim() || project.name,
      windowStyle,
      consoleMode,
    };
    downloadStandaloneHtml(project, opts);
    setShowExportModal(false);
    appendConsole({
      level: 'info',
      text: `Exported standalone HTML app "${opts.title}.html" — double-click it to run in any browser!`,
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-[1px] p-4"
      onKeyDown={(e) => {
        if (e.key === 'Escape') setShowExportModal(false);
      }}
    >
      <div
        className="w-full max-w-md rounded-xl shadow-2xl border overflow-hidden"
        style={{
          backgroundColor: 'var(--ide-surface)',
          borderColor: 'var(--ide-border)',
          color: 'var(--ide-text)',
        }}
      >
        <div
          className="px-4 py-3 border-b flex items-center justify-between"
          style={{
            backgroundColor: 'var(--ide-surface-alt)',
            borderColor: 'var(--ide-border-subtle)',
          }}
        >
          <div className="flex items-center gap-2">
            <FileCode className="w-4 h-4 text-indigo-600" />
            <h3 className="font-semibold text-sm">Export Standalone HTML App</h3>
          </div>
          <button
            onClick={() => setShowExportModal(false)}
            className="p-1 rounded hover:bg-black/10 dark:hover:bg-white/10"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleExport} className="p-4 space-y-4 text-xs">
          <p className="leading-relaxed" style={{ color: 'var(--ide-text-muted)' }}>
            Creates a single self-contained <code className="font-mono">.html</code> file containing all your forms, controls, images, and Python code. Double-click it to run in any browser (uses Pyodide CDN).
          </p>

          <div>
            <label className="block font-medium mb-1">App Title / Filename</label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full px-2.5 py-1.5 rounded-md border text-sm outline-none focus:ring-2 focus:ring-blue-500"
              style={{
                backgroundColor: 'var(--ide-surface-alt)',
                borderColor: 'var(--ide-border)',
                color: 'var(--ide-text)',
              }}
            />
          </div>

          <div>
            <label className="block font-medium mb-1.5">Window Presentation</label>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setWindowStyle('desktop')}
                className={`p-2.5 rounded-lg border text-left transition-colors ${
                  windowStyle === 'desktop'
                    ? 'border-blue-600 bg-blue-500/10'
                    : 'hover:bg-black/5 dark:hover:bg-white/5'
                }`}
                style={windowStyle === 'desktop' ? undefined : { borderColor: 'var(--ide-border)' }}
              >
                <Monitor className="w-4 h-4 text-blue-600 mb-1" />
                <div className="font-semibold">Desktop Window</div>
                <div className="text-[10px] opacity-70 mt-0.5">Centered window with title bar</div>
              </button>

              <button
                type="button"
                onClick={() => setWindowStyle('card')}
                className={`p-2.5 rounded-lg border text-left transition-colors ${
                  windowStyle === 'card'
                    ? 'border-blue-600 bg-blue-500/10'
                    : 'hover:bg-black/5 dark:hover:bg-white/5'
                }`}
                style={windowStyle === 'card' ? undefined : { borderColor: 'var(--ide-border)' }}
              >
                <LayoutTemplate className="w-4 h-4 text-indigo-600 mb-1" />
                <div className="font-semibold">Borderless Card</div>
                <div className="text-[10px] opacity-70 mt-0.5">Clean modern web app card</div>
              </button>
            </div>
          </div>

          <div>
            <label className="block font-medium mb-1">Python Output Console Drawer</label>
            <select
              value={consoleMode}
              onChange={(e) => setConsoleMode(e.target.value as any)}
              className="w-full px-2.5 py-1.5 rounded-md border text-xs outline-none"
              style={{
                backgroundColor: 'var(--ide-surface-alt)',
                borderColor: 'var(--ide-border)',
                color: 'var(--ide-text)',
              }}
            >
              <option value="auto">Auto (hidden initially, opens automatically on error)</option>
              <option value="always">Always Open (starts expanded, can be minimized & reopened)</option>
              <option value="hidden">Hidden (never auto-opens; toggleable via corner button)</option>
            </select>
          </div>

          <div className="flex items-center justify-end gap-2 pt-2 border-t" style={{ borderColor: 'var(--ide-border-subtle)' }}>
            <button
              type="button"
              onClick={() => setShowExportModal(false)}
              className="px-3 py-1.5 rounded-md border font-medium hover:bg-black/5 dark:hover:bg-white/5"
              style={{ borderColor: 'var(--ide-border)' }}
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-1.5 rounded-md bg-indigo-600 hover:bg-indigo-700 text-white font-semibold flex items-center gap-1.5"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Download .html</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
