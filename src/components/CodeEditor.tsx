import React, { useEffect, useRef, useState } from 'react';
import { Code2, Sparkles, CircleDot, AlignLeft } from 'lucide-react';
import { CONTROL_REGISTRY, FORM_EVENTS } from '../controls/registry';
import { useProjectStore } from '../store/useProjectStore';
import { ensureVpImports } from '../utils/codeGen';
import { loadMonacoFromCdn } from '../utils/monacoConfig';
import { formatPythonCode } from '../utils/pythonFormatter';

interface CodeEditorProps {
  onBreakpointsChanged?: (bpMap: Record<string, number[]>) => void;
}

export const CodeEditor: React.FC<CodeEditorProps> = ({ onBreakpointsChanged }) => {
  const activeDocument = useProjectStore((s) => s.activeDocument);
  const activeForm = useProjectStore((s) => s.getActiveForm());
  const activeModule = useProjectStore((s) => s.getActiveModule());
  const updateFormCode = useProjectStore((s) => s.updateFormCode);
  const updateModuleCode = useProjectStore((s) => s.updateModuleCode);
  const openOrCreateEventHandler = useProjectStore((s) => s.openOrCreateEventHandler);
  const editorJumpTarget = useProjectStore((s) => s.editorJumpTarget);
  const theme = useProjectStore((s) => s.theme);
  const breakpoints = useProjectStore((s) => s.breakpoints);
  const toggleBreakpoint = useProjectStore((s) => s.toggleBreakpoint);
  const debugPause = useProjectStore((s) => s.debugPause);

  const containerRef = useRef<HTMLDivElement>(null);
  const editorRef = useRef<any>(null);
  const monacoRef = useRef<any>(null);
  const decorationsRef = useRef<string[]>([]);
  const suppressChangeRef = useRef(false);

  const [monacoReady, setMonacoReady] = useState(false);
  const [monacoFailed, setMonacoFailed] = useState(false);
  const [selectedObjectId, setSelectedObjectId] = useState<string>('__form__');

  const currentFileName =
    activeDocument.kind === 'form' && activeForm
      ? `${activeForm.name}.py`
      : activeModule
        ? activeModule.name
        : 'main.py';

  const currentCode =
    activeDocument.kind === 'form' && activeForm
      ? activeForm.code
      : activeModule
        ? activeModule.code
        : '';

  // Keep latest fileName in ref for Monaco mouse event listener
  const fileNameRef = useRef(currentFileName);
  fileNameRef.current = currentFileName;
  const activeDocRef = useRef(activeDocument);
  activeDocRef.current = activeDocument;
  const onBpRef = useRef(onBreakpointsChanged);
  onBpRef.current = onBreakpointsChanged;

  // Initialize Monaco from CDN
  useEffect(() => {
    let cancelled = false;
    loadMonacoFromCdn()
      .then((monaco) => {
        if (cancelled || !containerRef.current) return;
        monacoRef.current = monaco;
        const editor = monaco.editor.create(containerRef.current, {
          value: currentCode,
          language: 'python',
          theme: theme === 'dark' ? 'vs-dark' : 'vs',
          automaticLayout: true,
          glyphMargin: true,
          minimap: { enabled: false },
          fontSize: 13,
          fontFamily: 'Consolas, "Cascadia Code", "Fira Code", monospace',
          tabSize: 4,
          insertSpaces: true,
          scrollBeyondLastLine: false,
          padding: { top: 8, bottom: 8 },
          quickSuggestions: { other: true, strings: true, comments: false },
          wordBasedSuggestions: 'currentDocument',
        });
        editorRef.current = editor;

        editor.onDidChangeModelContent(() => {
          if (suppressChangeRef.current) return;
          const val = editor.getValue();
          const doc = activeDocRef.current;
          if (doc.kind === 'form') {
            updateFormCode(doc.id, val);
          } else {
            updateModuleCode(doc.id, val);
          }
        });

        // Click in gutter to toggle breakpoints
        editor.onMouseDown((e: any) => {
          const targetType = e.target?.type;
          const GUTTER_GLYPH = monaco.editor.MouseTargetType.GUTTER_GLYPH_MARGIN;
          const GUTTER_LINE = monaco.editor.MouseTargetType.GUTTER_LINE_NUMBERS;
          if (targetType === GUTTER_GLYPH || targetType === GUTTER_LINE) {
            const line = e.target?.position?.lineNumber;
            if (line) {
              toggleBreakpoint(fileNameRef.current, line);
              const nextMap = useProjectStore.getState().breakpoints;
              onBpRef.current?.(nextMap);
            }
          }
        });

        setMonacoReady(true);
      })
      .catch(() => {
        if (!cancelled) setMonacoFailed(true);
      });

    return () => {
      cancelled = true;
      if (editorRef.current) {
        editorRef.current.dispose();
        editorRef.current = null;
      }
    };
  }, []);

  // Sync external code changes (switching forms, undo/redo, rename refactor, event scaffold)
  useEffect(() => {
    const editor = editorRef.current;
    if (!editor) return;
    if (editor.getValue() !== currentCode) {
      const pos = editor.getPosition();
      suppressChangeRef.current = true;
      editor.setValue(currentCode);
      if (pos) editor.setPosition(pos);
      suppressChangeRef.current = false;
    }
  }, [currentCode, activeDocument.id]);

  // Sync theme
  useEffect(() => {
    if (monacoRef.current) {
      monacoRef.current.editor.setTheme(theme === 'dark' ? 'vs-dark' : 'vs');
    }
  }, [theme]);

  // Sync Breakpoint & Active Debug Line decorations
  useEffect(() => {
    const editor = editorRef.current;
    const monaco = monacoRef.current;
    if (!editor || !monaco) return;

    const decs: any[] = [];
    const fileBps = breakpoints[currentFileName] ?? [];
    for (const line of fileBps) {
      decs.push({
        range: new monaco.Range(line, 1, line, 1),
        options: {
          isWholeLine: false,
          glyphMarginClassName: 'vp-breakpoint-glyph',
          glyphMarginHoverMessage: { value: `Breakpoint at line ${line} (click to remove)` },
        },
      });
    }

    if (debugPause && debugPause.fileName === currentFileName) {
      decs.push({
        range: new monaco.Range(debugPause.lineNumber, 1, debugPause.lineNumber, 1),
        options: {
          isWholeLine: true,
          className: 'vp-debug-active-line',
          glyphMarginClassName: 'vp-debug-active-glyph',
        },
      });
      editor.revealLineInCenter(debugPause.lineNumber);
    }

    decorationsRef.current = editor.deltaDecorations(decorationsRef.current, decs);
  }, [breakpoints, debugPause, currentFileName, monacoReady]);

  // Jump to line on double-click control or console traceback click
  useEffect(() => {
    const editor = editorRef.current;
    if (!editor || !editorJumpTarget) return;
    if (editorJumpTarget.fileName !== currentFileName) return;
    const line = Math.max(1, editorJumpTarget.lineNumber);
    setTimeout(() => {
      editor.revealLineInCenter(line);
      editor.setPosition({ lineNumber: line, column: 5 });
      editor.focus();
    }, 30);
  }, [editorJumpTarget, currentFileName]);

  // Reset control selector when switching forms
  useEffect(() => {
    setSelectedObjectId('__form__');
  }, [activeForm?.id]);

  const handleAutoImport = () => {
    if (activeDocument.kind !== 'form' || !activeForm) return;
    const needed = ['form'];
    if (/\bapp\./.test(activeForm.code)) needed.push('app');
    if (/\bresources\./.test(activeForm.code)) needed.push('resources');
    if (/\balert\s*\(/.test(activeForm.code)) needed.push('alert');
    if (/\bconfirm\s*\(/.test(activeForm.code)) needed.push('confirm');
    if (/\bprompt\s*\(/.test(activeForm.code)) needed.push('prompt');
    if (/\bsleep\s*\(/.test(activeForm.code)) needed.push('sleep');
    if (/\bupload_file\s*\(/.test(activeForm.code)) needed.push('upload_file');
    if (/\bdownload_file\s*\(/.test(activeForm.code)) needed.push('download_file');
    const updated = ensureVpImports(activeForm.code, needed);
    if (updated !== activeForm.code) {
      updateFormCode(activeForm.id, updated);
    }
  };

  const handleFormatDocument = () => {
    const editor = editorRef.current;
    if (editor) {
      editor.getAction('editor.action.formatDocument')?.run();
      return;
    }
    const formatted = formatPythonCode(currentCode);
    if (formatted !== currentCode) {
      if (activeDocument.kind === 'form' && activeForm) {
        updateFormCode(activeForm.id, formatted);
      } else if (activeModule) {
        updateModuleCode(activeModule.id, formatted);
      }
    }
  };

  const selectedCtrlObj =
    activeForm && selectedObjectId !== '__form__'
      ? activeForm.controls.find((c) => c.id === selectedObjectId) ?? null
      : null;

  const availableEvents = selectedCtrlObj
    ? CONTROL_REGISTRY[selectedCtrlObj.type].events
    : FORM_EVENTS;

  const bpCount = (breakpoints[currentFileName] ?? []).length;

  return (
    <div className="flex flex-col h-full w-full overflow-hidden">
      {/* Top Visual Studio style Object / Event Jump Bar */}
      <div
        className="h-8 px-2 border-b flex items-center justify-between gap-2 text-xs flex-shrink-0"
        style={{
          backgroundColor: 'var(--ide-surface-alt)',
          borderColor: 'var(--ide-border-subtle)',
        }}
      >
        <div className="flex items-center gap-1.5 min-w-0">
          <Code2 className="w-3.5 h-3.5 text-blue-600 flex-shrink-0" />
          <span className="font-mono font-semibold text-[11px] truncate">{currentFileName}</span>
          {bpCount > 0 && (
            <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full bg-red-500/15 text-red-600 dark:text-red-400 text-[10px] font-medium">
              <CircleDot className="w-2.5 h-2.5" />
              {bpCount}
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          {activeDocument.kind === 'form' && activeForm && (
            <>
              <select
                value={selectedObjectId}
                onChange={(e) => setSelectedObjectId(e.target.value)}
                title="Select Form or Control"
                className="px-1.5 py-0.5 text-[11px] font-mono rounded border outline-none max-w-[125px]"
                style={{
                  backgroundColor: 'var(--ide-surface)',
                  borderColor: 'var(--ide-border)',
                  color: 'var(--ide-text)',
                }}
              >
                <option value="__form__">(form)</option>
                {activeForm.controls.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>

              <select
                value=""
                onChange={(e) => {
                  const evName = e.target.value;
                  if (!evName) return;
                  openOrCreateEventHandler(
                    selectedCtrlObj
                      ? { kind: 'control', controlId: selectedCtrlObj.id }
                      : { kind: 'form' },
                    evName
                  );
                }}
                title="Jump to or generate event handler"
                className="px-1.5 py-0.5 text-[11px] font-mono rounded border outline-none max-w-[110px]"
                style={{
                  backgroundColor: 'var(--ide-surface)',
                  borderColor: 'var(--ide-border)',
                  color: 'var(--ide-text)',
                }}
              >
                <option value="">(Events)</option>
                {availableEvents.map((ev) => (
                  <option key={ev.name} value={ev.name}>
                    {ev.name}
                  </option>
                ))}
              </select>

              <button
                onClick={handleAutoImport}
                title="Auto-fix missing `from vp import ...` statements"
                className="px-1.5 py-0.5 rounded border text-[11px] flex items-center gap-1 whitespace-nowrap flex-shrink-0 hover:bg-blue-500/10 text-blue-700 dark:text-blue-400"
                style={{ borderColor: 'var(--ide-border)' }}
              >
                <Sparkles className="w-3 h-3 flex-shrink-0" />
                <span className="hidden 2xl:inline">Fix Imports</span>
              </button>
            </>
          )}

          <button
            onClick={handleFormatDocument}
            title="Format Python Document (Shift+Alt+F)"
            className="px-1.5 py-0.5 rounded border text-[11px] flex items-center gap-1 whitespace-nowrap flex-shrink-0 hover:bg-blue-500/10 text-slate-700 dark:text-slate-200"
            style={{ borderColor: 'var(--ide-border)' }}
          >
            <AlignLeft className="w-3 h-3 flex-shrink-0" />
            <span className="hidden xl:inline">Format</span>
          </button>
        </div>
      </div>

      {/* Editor surface */}
      <div className="flex-1 relative overflow-hidden">
        {monacoFailed ? (
          <textarea
            value={currentCode}
            onChange={(e) => {
              if (activeDocument.kind === 'form') updateFormCode(activeDocument.id, e.target.value);
              else updateModuleCode(activeDocument.id, e.target.value);
            }}
            spellCheck={false}
            className="w-full h-full p-3 font-mono text-xs resize-none outline-none"
            style={{
              backgroundColor: 'var(--ide-surface)',
              color: 'var(--ide-text)',
            }}
          />
        ) : (
          <>
            {!monacoReady && (
              <div
                className="absolute inset-0 flex items-center justify-center text-xs z-10"
                style={{ backgroundColor: 'var(--ide-surface)', color: 'var(--ide-text-muted)' }}
              >
                Loading Python Editor (Monaco)...
              </div>
            )}
            <div ref={containerRef} className="w-full h-full" />
          </>
        )}
      </div>
    </div>
  );
};
