import React, { useCallback, useEffect, useRef, useState } from 'react';
import { BrowserStorageModal } from './components/BrowserStorageModal';
import { CodeEditor } from './components/CodeEditor';
import { ConsolePanel } from './components/ConsolePanel';
import { ExportHtmlModal } from './components/ExportHtmlModal';
import { FormDesigner } from './components/FormDesigner';
import { HelpModal } from './components/HelpModal';
import { MenuBar } from './components/MenuBar';
import { NameControlModal } from './components/NameControlModal';
import { PackageManagerModal } from './components/PackageManagerModal';
import { ProjectExplorer } from './components/ProjectExplorer';
import { PropertyInspector } from './components/PropertyInspector';
import { ResourceManagerModal } from './components/ResourceManagerModal';
import { RunPreviewModal } from './components/RunPreviewModal';
import { StartModal } from './components/StartModal';
import { Toolbox } from './components/Toolbox';
import { ensurePackagesLoaded, warmStdlibIntrospection } from './runtime/packageManager';
import { getPyodide } from './runtime/pyodideManager';
import { mountVpApp, VpAppInstance } from './runtime/runtimeEngine.js';
import vpDebuggerRaw from './runtime/vpDebugger.py?raw';
import vpSdkRaw from './runtime/vpSdk.py?raw';
import { findSavedSlotByName, saveProjectToSlot } from './store/storageService';
import { useProjectStore } from './store/useProjectStore';

export const App: React.FC = () => {
  const activeDocument = useProjectStore((s) => s.activeDocument);
  const activeForm = useProjectStore((s) => s.getActiveForm());
  const selectedControlIds = useProjectStore((s) => s.selectedControlIds);
  const viewMode = useProjectStore((s) => s.viewMode);
  const isRunning = useProjectStore((s) => s.isRunning);
  const isDebugging = useProjectStore((s) => s.isDebugging);
  const debugPause = useProjectStore((s) => s.debugPause);
  const pyodideStatus = useProjectStore((s) => s.pyodideStatus);
  const setPyodideStatus = useProjectStore((s) => s.setPyodideStatus);
  const setPackageLoadStatus = useProjectStore((s) => s.setPackageLoadStatus);
  const projectPackagesKey = (useProjectStore((s) => s.project.packages) ?? []).join(',');
  const setRunState = useProjectStore((s) => s.setRunState);
  const setDebugPause = useProjectStore((s) => s.setDebugPause);
  const appendConsole = useProjectStore((s) => s.appendConsole);
  const clearConsole = useProjectStore((s) => s.clearConsole);
  const setBottomPanelTab = useProjectStore((s) => s.setBottomPanelTab);
  const jumpToFileLine = useProjectStore((s) => s.jumpToFileLine);

  const runMountRef = useRef<HTMLDivElement | null>(null);
  const appInstanceRef = useRef<VpAppInstance | null>(null);

  const [splitPercent, setSplitPercent] = useState(42);
  const [consoleHeight, setConsoleHeight] = useState(150);
  const centerPaneRef = useRef<HTMLDivElement>(null);

  // Pre-warm Pyodide quietly in the background after initial paint
  useEffect(() => {
    const timer = setTimeout(() => {
      getPyodide((status, err) => setPyodideStatus(status, err ?? null))
        .then((py) => {
          warmStdlibIntrospection(py);
          const pkgs = useProjectStore.getState().project.packages ?? [];
          if (pkgs.length > 0) {
            ensurePackagesLoaded(pkgs, (st) => setPackageLoadStatus(st)).catch(() => {});
          }
        })
        .catch(() => {
          // Error will be surfaced cleanly if user tries to run
        });
    }, 1000);
    return () => clearTimeout(timer);
  }, [setPyodideStatus, setPackageLoadStatus]);

  // Whenever project switches to one with packages, pre-load them in background for autocomplete
  useEffect(() => {
    const pkgs = projectPackagesKey ? projectPackagesKey.split(',').filter(Boolean) : [];
    if (pkgs.length > 0 && pyodideStatus === 'ready') {
      ensurePackagesLoaded(pkgs, (st) => setPackageLoadStatus(st)).catch(() => {});
    }
  }, [projectPackagesKey, pyodideStatus, setPackageLoadStatus]);

  const handleStop = useCallback(() => {
    if (appInstanceRef.current) {
      appInstanceRef.current.destroy();
      appInstanceRef.current = null;
    }
    setDebugPause(null);
    setRunState(false, false);
  }, [setDebugPause, setRunState]);

  const handleRun = useCallback(
    async (debugMode: boolean) => {
      if (appInstanceRef.current) {
        appInstanceRef.current.destroy();
        appInstanceRef.current = null;
      }

      clearConsole();
      setDebugPause(null);
      setRunState(true, debugMode);
      setBottomPanelTab(debugMode ? 'debug' : 'console');

      const state = useProjectStore.getState();
      const snapshot = structuredClone(state.project);

      try {
        const pyodide = await getPyodide((status, err) => setPyodideStatus(status, err ?? null));
        warmStdlibIntrospection(pyodide);

        // Ensure project third-party packages (e.g. pandas, numpy) are loaded before running
        const pkgs = snapshot.packages ?? [];
        if (pkgs.length > 0) {
          appendConsole({
            level: 'info',
            text: `Ensuring Python packages are loaded: ${pkgs.join(', ')}...`,
          });
          await ensurePackagesLoaded(pkgs, (st) => setPackageLoadStatus(st));
        }

        // Wait a frame to guarantee RunPreviewModal's mount div exists
        await new Promise((r) => requestAnimationFrame(r));
        if (!useProjectStore.getState().isRunning || !runMountRef.current) return;

        appendConsole({
          level: 'info',
          text: debugMode
            ? `Debugging "${snapshot.name}" — breakpoints active.`
            : `Running "${snapshot.name}" (Python 3.12)...`,
        });

        const instance = await mountVpApp({
          mountEl: runMountRef.current,
          project: snapshot,
          pyodide,
          vpSdkSource: vpSdkRaw,
          vpDebuggerSource: debugMode ? vpDebuggerRaw : null,
          windowStyle: 'desktop',
          debugMode,
          breakpoints: state.breakpoints,
          onStdout: (msg) => appendConsole({ level: 'stdout', text: msg }),
          onError: (msg, fileName, lineNumber) => {
            appendConsole({ level: 'error', text: msg, fileName, lineNumber });
            setBottomPanelTab('console');
          },
          onClose: () => {
            appInstanceRef.current = null;
            setDebugPause(null);
            setRunState(false, false);
          },
          onDebugPause: (pause) => {
            setDebugPause(pause);
            jumpToFileLine(pause.fileName, pause.lineNumber);
          },
          onDebugResume: () => {
            setDebugPause(null);
          },
        });

        appInstanceRef.current = instance;
      } catch (err: any) {
        appendConsole({
          level: 'error',
          text: `Failed to start Python runtime: ${err?.message || String(err)}`,
        });
        setBottomPanelTab('console');
        setRunState(false, false);
      }
    },
    [appendConsole, clearConsole, jumpToFileLine, setBottomPanelTab, setDebugPause, setPyodideStatus, setRunState]
  );

  const handleDebugAction = useCallback(
    (action: 'continue' | 'step_over' | 'step_into' | 'step_out') => {
      appInstanceRef.current?.debugResume(action);
    },
    []
  );

  const handleBreakpointsChanged = useCallback((bpMap: Record<string, number[]>) => {
    appInstanceRef.current?.updateBreakpoints(bpMap);
  }, []);

  // Warn before closing/reloading browser tab when there are unsaved changes
  useEffect(() => {
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      if (useProjectStore.getState().isDirty) {
        e.preventDefault();
        e.returnValue = '';
      }
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, []);

  // Global IDE keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const state = useProjectStore.getState();

      // Ctrl+S: Quick Save
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        try {
          if (state.currentSlotId) {
            const slot = saveProjectToSlot(state.project, state.currentSlotId, state.project.name);
            state.markSaved(slot.id, slot.name);
            state.appendConsole({ level: 'info', text: `Saved "${slot.name}" to Browser Storage.` });
          } else {
            const name = window.prompt('Save project to Browser Storage as:', state.project.name);
            if (name && name.trim()) {
              const trimmed = name.trim();
              const existing = findSavedSlotByName(trimmed, null);
              if (existing) {
                const ok = window.confirm(
                  `A saved project named "${existing.name}" already exists in Browser Storage.\n\nClick OK to overwrite it, or Cancel to choose a different name.`
                );
                if (!ok) return;
                const slot = saveProjectToSlot(state.project, existing.id, trimmed);
                state.markSaved(slot.id, slot.name);
                state.appendConsole({ level: 'info', text: `Overwrote saved slot "${slot.name}".` });
              } else {
                const slot = saveProjectToSlot(state.project, null, trimmed);
                state.markSaved(slot.id, slot.name);
                state.appendConsole({ level: 'info', text: `Saved slot "${slot.name}".` });
              }
            }
          }
        } catch (err: any) {
          const msg = err?.message || 'Could not save to Browser Storage (storage full).';
          state.appendConsole({ level: 'error', text: msg });
          window.alert(msg);
        }
        return;
      }

      // F5: Run or Continue
      if (e.key === 'F5') {
        e.preventDefault();
        if (state.isRunning && state.isDebugging && state.debugPause) {
          handleDebugAction('continue');
        } else if (!state.isRunning) {
          handleRun(e.shiftKey);
        } else if (e.shiftKey) {
          handleStop();
        }
        return;
      }

      // Debug Stepping shortcuts
      if (state.isRunning && state.isDebugging && state.debugPause) {
        if (e.key === 'F10') {
          e.preventDefault();
          handleDebugAction('step_over');
          return;
        }
        if (e.key === 'F11') {
          e.preventDefault();
          handleDebugAction(e.shiftKey ? 'step_out' : 'step_into');
          return;
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleDebugAction, handleRun, handleStop]);

  // Drag vertical splitter between Code Editor & Form Designer
  const startSplitResize = (e: React.MouseEvent) => {
    e.preventDefault();
    const container = centerPaneRef.current;
    if (!container) return;
    const rect = container.getBoundingClientRect();
    const onMove = (ev: MouseEvent) => {
      const pct = ((ev.clientX - rect.left) / rect.width) * 100;
      setSplitPercent(Math.max(22, Math.min(78, pct)));
    };
    const onUp = () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  // Drag horizontal splitter above Console panel
  const startConsoleResize = (e: React.MouseEvent) => {
    e.preventDefault();
    const startY = e.clientY;
    const startH = consoleHeight;
    const onMove = (ev: MouseEvent) => {
      setConsoleHeight(Math.max(90, Math.min(380, startH + (startY - ev.clientY))));
    };
    const onUp = () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  const selectedCtrl =
    activeForm && selectedControlIds.length === 1
      ? activeForm.controls.find((c) => c.id === selectedControlIds[0]) ?? null
      : null;

  const isModuleActive = activeDocument.kind === 'module';

  return (
    <div
      className="h-screen w-screen flex flex-col overflow-hidden"
      style={{ backgroundColor: 'var(--ide-bg)', color: 'var(--ide-text)' }}
    >
      {/* Top Menu & Toolbar */}
      <MenuBar
        onRun={handleRun}
        onStop={handleStop}
        onDebugAction={handleDebugAction}
      />

      {/* Main 3-Column IDE Workspace */}
      <div className="flex-1 flex overflow-hidden min-h-0">
        {/* Left: Toolbox */}
        <Toolbox />

        {/* Center: Split Code + Form Designer & Bottom Console */}
        <div className="flex-1 flex flex-col overflow-hidden min-w-0">
          <div ref={centerPaneRef} className="flex-1 flex overflow-hidden min-h-0">
            {/* Code Editor Pane */}
            {(isModuleActive || viewMode === 'code' || viewMode === 'split') && (
              <div
                className="h-full overflow-hidden flex flex-col"
                style={{
                  width: isModuleActive || viewMode === 'code' ? '100%' : `${splitPercent}%`,
                }}
              >
                <CodeEditor onBreakpointsChanged={handleBreakpointsChanged} />
              </div>
            )}

            {/* Vertical Splitter */}
            {!isModuleActive && viewMode === 'split' && (
              <div
                onMouseDown={startSplitResize}
                className="w-1.5 cursor-col-resize hover:bg-blue-500/60 transition-colors flex-shrink-0"
                style={{ backgroundColor: 'var(--ide-border)' }}
              />
            )}

            {/* Visual Form Designer Pane */}
            {!isModuleActive && (viewMode === 'designer' || viewMode === 'split') && (
              <div className="flex-1 h-full overflow-hidden min-w-0">
                <FormDesigner />
              </div>
            )}
          </div>

          {/* Horizontal Splitter above Console */}
          <div
            onMouseDown={startConsoleResize}
            className="h-1 cursor-row-resize hover:bg-blue-500/60 transition-colors flex-shrink-0"
            style={{ backgroundColor: 'var(--ide-border)' }}
          />

          {/* Bottom Output Console & Debug Inspector */}
          <ConsolePanel height={consoleHeight} />
        </div>

        {/* Right: Project Explorer + Properties Inspector */}
        <aside
          className="w-[270px] flex-shrink-0 border-l flex flex-col overflow-hidden"
          style={{
            backgroundColor: 'var(--ide-surface)',
            borderColor: 'var(--ide-border)',
          }}
        >
          <ProjectExplorer />
          <PropertyInspector />
        </aside>
      </div>

      {/* Bottom Visual Studio Status Bar */}
      <footer
        className={`h-6 px-3 text-[11px] flex items-center justify-between flex-shrink-0 select-none ${
          isRunning
            ? isDebugging
              ? 'bg-amber-600 text-white'
              : 'bg-emerald-600 text-white'
            : 'bg-blue-600 text-white'
        }`}
      >
        <div className="flex items-center gap-3">
          <span className="font-semibold">
            {isRunning
              ? isDebugging
                ? debugPause
                  ? `Debug Paused — ${debugPause.fileName}:${debugPause.lineNumber}`
                  : 'Debug Mode'
                : 'Running'
              : 'Design Mode'}
          </span>
          <span className="opacity-85">Python 3.12 (Pyodide {pyodideStatus})</span>
        </div>

        <div className="flex items-center gap-3 font-mono text-[10px]">
          {selectedCtrl ? (
            <span>
              {selectedCtrl.name} ({selectedCtrl.x}, {selectedCtrl.y}) {selectedCtrl.width}×{selectedCtrl.height}
            </span>
          ) : activeForm ? (
            <span>
              {activeForm.name} ({activeForm.width}×{activeForm.height})
            </span>
          ) : null}
        </div>
      </footer>

      {/* Modals & Floating Runtime Window */}
      <RunPreviewModal mountRef={runMountRef} onStop={handleStop} />
      <NameControlModal />
      <StartModal />
      <ExportHtmlModal />
      <PackageManagerModal />
      <ResourceManagerModal />
      <BrowserStorageModal />
      <HelpModal />
    </div>
  );
};

export default App;
