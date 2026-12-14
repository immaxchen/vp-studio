import React, { useRef, useState } from 'react';
import {
  Play,
  Bug,
  Square,
  Save,
  FolderOpen,
  Download,
  Upload,
  FileCode,
  Undo2,
  Redo2,
  Sun,
  Moon,
  HelpCircle,
  Columns2,
  Code2,
  AppWindow,
  StepForward,
  ArrowDownToLine,
  ArrowUpFromLine,
  FastForward,
  Github,
} from 'lucide-react';
import { useProjectStore } from '../store/useProjectStore';
import {
  downloadProjectFile,
  findSavedSlotByName,
  parseProjectFile,
  saveProjectToSlot,
} from '../store/storageService';

interface MenuBarProps {
  onRun: (debugMode: boolean) => void;
  onStop: () => void;
  onDebugAction: (action: 'continue' | 'step_over' | 'step_into' | 'step_out') => void;
}

export const MenuBar: React.FC<MenuBarProps> = ({ onRun, onStop, onDebugAction }) => {
  const project = useProjectStore((s) => s.project);
  const currentSlotId = useProjectStore((s) => s.currentSlotId);
  const isDirty = useProjectStore((s) => s.isDirty);
  const markSaved = useProjectStore((s) => s.markSaved);
  const loadProject = useProjectStore((s) => s.loadProject);
  const setShowStartModal = useProjectStore((s) => s.setShowStartModal);
  const setShowExportModal = useProjectStore((s) => s.setShowExportModal);
  const setShowHelpModal = useProjectStore((s) => s.setShowHelpModal);
  const undo = useProjectStore((s) => s.undo);
  const redo = useProjectStore((s) => s.redo);
  const canUndo = useProjectStore((s) => s.historyPast.length > 0);
  const canRedo = useProjectStore((s) => s.historyFuture.length > 0);
  const isRunning = useProjectStore((s) => s.isRunning);
  const isDebugging = useProjectStore((s) => s.isDebugging);
  const debugPause = useProjectStore((s) => s.debugPause);
  const pyodideStatus = useProjectStore((s) => s.pyodideStatus);
  const viewMode = useProjectStore((s) => s.viewMode);
  const setViewMode = useProjectStore((s) => s.setViewMode);
  const theme = useProjectStore((s) => s.theme);
  const toggleTheme = useProjectStore((s) => s.toggleTheme);
  const appendConsole = useProjectStore((s) => s.appendConsole);

  const [saveToast, setSaveToast] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const flashSaved = (msg: string) => {
    setSaveToast(msg);
    setTimeout(() => setSaveToast(null), 2400);
  };

  const handleSave = () => {
    if (currentSlotId) {
      try {
        const slot = saveProjectToSlot(project, currentSlotId, project.name);
        markSaved(slot.id, slot.name);
        flashSaved(`Saved "${slot.name}"`);
      } catch (err: any) {
        const msg = err?.message || 'Could not save to Browser Storage (storage full).';
        appendConsole({ level: 'error', text: msg });
        window.alert(msg);
      }
      return;
    }
    handleSaveAs();
  };

  const handleSaveAs = () => {
    const input = window.prompt('Save project to Browser Storage as:', project.name || 'My Python App');
    if (!input || !input.trim()) return;
    const trimmed = input.trim();
    const existing = findSavedSlotByName(trimmed, null);
    try {
      if (existing) {
        const ok = window.confirm(
          `A saved project named "${existing.name}" already exists in Browser Storage.\n\nClick OK to overwrite it, or Cancel to choose a different name.`
        );
        if (!ok) return;
        const slot = saveProjectToSlot(project, existing.id, trimmed);
        markSaved(slot.id, slot.name);
        flashSaved(`Overwrote "${slot.name}"`);
        return;
      }
      const slot = saveProjectToSlot(project, null, trimmed);
      markSaved(slot.id, slot.name);
      flashSaved(`Saved slot "${slot.name}"`);
    } catch (err: any) {
      const msg = err?.message || 'Could not save to Browser Storage (storage full).';
      appendConsole({ level: 'error', text: msg });
      window.alert(msg);
    }
  };

  const handleImportFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (isDirty) {
      const ok = window.confirm('You have unsaved changes. Discard them and import this project file?');
      if (!ok) {
        e.target.value = '';
        return;
      }
    }
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = parseProjectFile(String(reader.result || ''));
        loadProject(parsed, null);
        appendConsole({ level: 'info', text: `Imported project "${parsed.name}" from ${file.name}` });
      } catch (err: any) {
        window.alert(`Could not open project file: ${err?.message || err}`);
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  return (
    <header
      className="h-10 px-2.5 border-b flex items-center justify-between gap-2 flex-shrink-0"
      style={{
        backgroundColor: 'var(--ide-surface)',
        borderColor: 'var(--ide-border)',
      }}
    >
      {/* Left: Brand & File Actions */}
      <div className="flex items-center gap-1.5 min-w-0">
        <div className="flex items-center gap-1.5 pr-2 border-r" style={{ borderColor: 'var(--ide-border)' }}>
          <span className="w-6 h-6 rounded-md bg-blue-600 text-white font-extrabold text-[11px] flex items-center justify-center shadow-xs">
            VP
          </span>
          <div className="leading-tight hidden sm:block">
            <div className="font-bold text-xs tracking-tight">VP Studio</div>
            <div className="text-[10px] truncate max-w-[140px]" style={{ color: 'var(--ide-text-muted)' }}>
              {project.name}
              {isDirty ? ' *' : ''}
            </div>
          </div>
        </div>

        <button
          onClick={() => setShowStartModal(true)}
          title="Start Window (Saved Projects & Templates)"
          className="px-2 py-1 rounded text-xs flex items-center gap-1 hover:bg-black/5 dark:hover:bg-white/10"
        >
          <FolderOpen className="w-3.5 h-3.5 text-amber-500" />
          <span className="hidden md:inline">Projects</span>
        </button>

        <button
          onClick={handleSave}
          title="Save to Browser Storage (Ctrl+S)"
          className="px-2 py-1 rounded text-xs flex items-center gap-1 hover:bg-black/5 dark:hover:bg-white/10"
        >
          <Save className="w-3.5 h-3.5 text-blue-600" />
          <span className="hidden md:inline">Save</span>
        </button>

        <button
          onClick={handleSaveAs}
          title="Save As New Browser Slot"
          className="px-1.5 py-1 rounded text-[11px] hover:bg-black/5 dark:hover:bg-white/10 hidden lg:inline"
          style={{ color: 'var(--ide-text-muted)' }}
        >
          Save As...
        </button>

        <div className="w-px h-4 mx-0.5" style={{ backgroundColor: 'var(--ide-border)' }} />

        <button
          onClick={() => downloadProjectFile(project)}
          title="Download .vpproj Save File"
          className="p-1.5 rounded hover:bg-black/5 dark:hover:bg-white/10"
        >
          <Download className="w-3.5 h-3.5" />
        </button>

        <button
          onClick={() => fileInputRef.current?.click()}
          title="Upload .vpproj Save File"
          className="p-1.5 rounded hover:bg-black/5 dark:hover:bg-white/10"
        >
          <Upload className="w-3.5 h-3.5" />
        </button>
        <input
          ref={fileInputRef}
          type="file"
          accept=".vpproj,.json"
          className="hidden"
          onChange={handleImportFile}
        />

        <button
          onClick={() => setShowExportModal(true)}
          title="Export Standalone Double-Clickable HTML File"
          className="px-2 py-1 rounded text-xs flex items-center gap-1 bg-indigo-100 text-indigo-800 border border-indigo-300 hover:bg-indigo-200 dark:bg-indigo-500/20 dark:text-indigo-200 dark:border-indigo-400/40 dark:hover:bg-indigo-500/30 font-semibold transition-colors"
        >
          <FileCode className="w-3.5 h-3.5" />
          <span className="hidden lg:inline">Export HTML</span>
        </button>

        <div className="w-px h-4 mx-0.5" style={{ backgroundColor: 'var(--ide-border)' }} />

        <button
          onClick={undo}
          disabled={!canUndo}
          title="Undo (Ctrl+Z)"
          className="p-1.5 rounded hover:bg-black/5 dark:hover:bg-white/10 disabled:opacity-30"
        >
          <Undo2 className="w-3.5 h-3.5" />
        </button>
        <button
          onClick={redo}
          disabled={!canRedo}
          title="Redo (Ctrl+Y)"
          className="p-1.5 rounded hover:bg-black/5 dark:hover:bg-white/10 disabled:opacity-30"
        >
          <Redo2 className="w-3.5 h-3.5" />
        </button>

        {saveToast && (
          <span className="ml-1 px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 text-[11px] font-medium">
            {saveToast}
          </span>
        )}
      </div>

      {/* Center: Run / Debug / Step Toolbar */}
      <div className="flex items-center gap-1.5">
        {!isRunning ? (
          <>
            <button
              onClick={() => onRun(false)}
              title="Run Python App (F5)"
              className="px-3 py-1 rounded-md bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold flex items-center gap-1.5 shadow-xs cursor-pointer"
            >
              <Play className="w-3.5 h-3.5 fill-current" />
              <span>Run</span>
            </button>
            <button
              onClick={() => onRun(true)}
              title="Debug with Breakpoints & Step Execution (Shift+F5)"
              className="px-2.5 py-1 rounded-md bg-amber-500 hover:bg-amber-600 text-white text-xs font-semibold flex items-center gap-1.5 shadow-xs cursor-pointer"
            >
              <Bug className="w-3.5 h-3.5" />
              <span>Debug</span>
            </button>
          </>
        ) : (
          <div className="flex items-center gap-1 px-1.5 py-0.5 rounded-md border bg-amber-500/10 border-amber-500/30">
            {isDebugging && (
              <>
                <button
                  onClick={() => onDebugAction('continue')}
                  disabled={!debugPause}
                  title="Continue (F5)"
                  className="px-2 py-0.5 rounded text-xs font-medium flex items-center gap-1 bg-emerald-600 text-white hover:bg-emerald-700 disabled:opacity-35"
                >
                  <FastForward className="w-3 h-3" />
                  <span className="hidden sm:inline">Continue</span>
                </button>
                <button
                  onClick={() => onDebugAction('step_over')}
                  disabled={!debugPause}
                  title="Step Over (F10)"
                  className="p-1 rounded hover:bg-black/10 dark:hover:bg-white/10 disabled:opacity-35"
                >
                  <StepForward className="w-3.5 h-3.5" />
                </button>
                <button
                  onClick={() => onDebugAction('step_into')}
                  disabled={!debugPause}
                  title="Step Into (F11)"
                  className="p-1 rounded hover:bg-black/10 dark:hover:bg-white/10 disabled:opacity-35"
                >
                  <ArrowDownToLine className="w-3.5 h-3.5" />
                </button>
                <button
                  onClick={() => onDebugAction('step_out')}
                  disabled={!debugPause}
                  title="Step Out (Shift+F11)"
                  className="p-1 rounded hover:bg-black/10 dark:hover:bg-white/10 disabled:opacity-35"
                >
                  <ArrowUpFromLine className="w-3.5 h-3.5" />
                </button>
                <div className="w-px h-4 mx-0.5" style={{ backgroundColor: 'var(--ide-border)' }} />
              </>
            )}
            <button
              onClick={onStop}
              title="Stop Running App"
              className="px-2.5 py-0.5 rounded bg-red-600 hover:bg-red-700 text-white text-xs font-semibold flex items-center gap-1"
            >
              <Square className="w-3 h-3 fill-current" />
              <span>Stop</span>
            </button>
          </div>
        )}
      </div>

      {/* Right: View Mode, Runtime Status, Theme & Help */}
      <div className="flex items-center gap-1.5">
        <div
          className="flex items-center rounded border p-0.5 text-[11px]"
          style={{ borderColor: 'var(--ide-border)', backgroundColor: 'var(--ide-surface-alt)' }}
        >
          <button
            onClick={() => setViewMode('code')}
            title="Code Only"
            className={`px-1.5 py-0.5 rounded flex items-center gap-1 ${
              viewMode === 'code' ? 'bg-blue-600 text-white' : ''
            }`}
          >
            <Code2 className="w-3 h-3" />
            <span className="hidden xl:inline">Code</span>
          </button>
          <button
            onClick={() => setViewMode('split')}
            title="Split Code + Designer"
            className={`px-1.5 py-0.5 rounded flex items-center gap-1 ${
              viewMode === 'split' ? 'bg-blue-600 text-white' : ''
            }`}
          >
            <Columns2 className="w-3 h-3" />
            <span className="hidden xl:inline">Split</span>
          </button>
          <button
            onClick={() => setViewMode('designer')}
            title="Designer Only"
            className={`px-1.5 py-0.5 rounded flex items-center gap-1 ${
              viewMode === 'designer' ? 'bg-blue-600 text-white' : ''
            }`}
          >
            <AppWindow className="w-3 h-3" />
            <span className="hidden xl:inline">Design</span>
          </button>
        </div>

        {/* Pyodide Status pill */}
        <span
          title={
            pyodideStatus === 'ready'
              ? 'Python 3.12 (Pyodide) ready'
              : pyodideStatus === 'loading'
                ? 'Loading Python runtime from CDN...'
                : 'Python runtime will load on first Run'
          }
          className="hidden md:inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-medium border"
          style={{ borderColor: 'var(--ide-border)' }}
        >
          <span
            className={`w-2 h-2 rounded-full ${
              pyodideStatus === 'ready'
                ? 'bg-emerald-500'
                : pyodideStatus === 'loading'
                  ? 'bg-amber-400 animate-pulse'
                  : pyodideStatus === 'error'
                    ? 'bg-red-500'
                    : 'bg-slate-400'
            }`}
          />
          <span>Python 3</span>
        </span>

        <button
          onClick={toggleTheme}
          title="Toggle Light / Dark Theme"
          className="p-1.5 rounded hover:bg-black/5 dark:hover:bg-white/10"
        >
          {theme === 'dark' ? <Sun className="w-3.5 h-3.5 text-amber-400" /> : <Moon className="w-3.5 h-3.5" />}
        </button>

        <button
          onClick={() => setShowHelpModal(true)}
          title="Pythonic Quick Reference"
          className="p-1.5 rounded hover:bg-black/5 dark:hover:bg-white/10"
        >
          <HelpCircle className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
        </button>

        <a
          href="https://github.com/immaxchen/vp-studio"
          target="_blank"
          rel="noopener noreferrer"
          title="View VP Studio on GitHub"
          className="p-1.5 rounded hover:bg-black/5 dark:hover:bg-white/10 flex items-center justify-center"
          style={{ color: 'var(--ide-text)' }}
        >
          <Github className="w-3.5 h-3.5" />
        </a>
      </div>
    </header>
  );
};
