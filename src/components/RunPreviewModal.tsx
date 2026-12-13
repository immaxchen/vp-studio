import React, { useEffect, useRef, useState } from 'react';
import { GripHorizontal, Square, Bug, Play } from 'lucide-react';
import { useProjectStore } from '../store/useProjectStore';

interface RunPreviewModalProps {
  mountRef: React.RefObject<HTMLDivElement | null>;
  onStop: () => void;
}

export const RunPreviewModal: React.FC<RunPreviewModalProps> = ({ mountRef, onStop }) => {
  const isRunning = useProjectStore((s) => s.isRunning);
  const isDebugging = useProjectStore((s) => s.isDebugging);
  const debugPause = useProjectStore((s) => s.debugPause);
  const pyodideStatus = useProjectStore((s) => s.pyodideStatus);
  const projectName = useProjectStore((s) => s.project.name);

  const [pos, setPos] = useState<{ x: number; y: number } | null>(null);
  const dragRef = useRef<{ startX: number; startY: number; origX: number; origY: number } | null>(null);
  const panelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isRunning) {
      setPos(null);
    }
  }, [isRunning]);

  useEffect(() => {
    const onMove = (e: MouseEvent) => {
      const d = dragRef.current;
      if (!d) return;
      setPos({
        x: Math.max(8, d.origX + (e.clientX - d.startX)),
        y: Math.max(44, d.origY + (e.clientY - d.startY)),
      });
    };
    const onUp = () => {
      dragRef.current = null;
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
    return () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
  }, []);

  if (!isRunning) return null;

  const startDrag = (e: React.MouseEvent) => {
    const rect = panelRef.current?.getBoundingClientRect();
    if (!rect) return;
    dragRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      origX: rect.left,
      origY: rect.top,
    };
  };

  // In Debug mode, dock toward top-right and allow interacting with Monaco + Debug toolbar underneath!
  const stylePos: React.CSSProperties = pos
    ? { position: 'fixed', left: pos.x, top: pos.y }
    : isDebugging
      ? { position: 'fixed', right: 28, top: 62 }
      : {};

  return (
    <div
      className={`fixed inset-0 z-40 ${
        isDebugging
          ? 'pointer-events-none'
          : 'bg-black/35 backdrop-blur-[1px] flex items-center justify-center'
      }`}
    >
      <div
        ref={panelRef}
        style={stylePos}
        className="pointer-events-auto rounded-xl shadow-2xl border border-slate-500/40 bg-slate-900/90 p-2 flex flex-col gap-1.5 max-w-[95vw] max-h-[88vh]"
      >
        {/* Draggable runner header */}
        <div
          onMouseDown={startDrag}
          className="flex items-center justify-between gap-4 px-2 py-1 rounded-md bg-slate-800 text-slate-200 text-xs cursor-move select-none"
        >
          <div className="flex items-center gap-1.5">
            <GripHorizontal className="w-3.5 h-3.5 opacity-60" />
            {isDebugging ? (
              <Bug className="w-3.5 h-3.5 text-amber-400" />
            ) : (
              <Play className="w-3.5 h-3.5 text-emerald-400" />
            )}
            <span className="font-semibold">
              {isDebugging ? 'Debug Runner' : 'Live Preview'} — {projectName}
            </span>
            {debugPause && (
              <span className="ml-1 px-1.5 py-0.5 rounded bg-yellow-400 text-slate-900 text-[10px] font-bold">
                Paused at {debugPause.fileName}:{debugPause.lineNumber}
              </span>
            )}
          </div>
          <button
            onClick={onStop}
            className="px-2 py-0.5 rounded bg-red-600 hover:bg-red-700 text-white text-[11px] font-medium flex items-center gap-1 cursor-pointer"
          >
            <Square className="w-2.5 h-2.5 fill-current" />
            <span>Stop</span>
          </button>
        </div>

        {/* Loading indicator if Pyodide is still warming up */}
        {pyodideStatus === 'loading' && (
          <div className="p-10 bg-white rounded-lg text-slate-700 text-sm flex flex-col items-center gap-3 min-w-[340px]">
            <div className="w-7 h-7 border-3 border-blue-200 border-t-blue-600 rounded-full animate-spin" />
            <div className="font-medium">Loading Python 3.12 (Pyodide)...</div>
            <div className="text-xs text-slate-500">First load takes ~3–5 seconds; cached afterwards.</div>
          </div>
        )}

        {/* Unified Runtime DOM mount container */}
        <div
          ref={mountRef}
          className="overflow-auto rounded-lg"
          style={{ display: pyodideStatus === 'loading' ? 'none' : 'block' }}
        />
      </div>
    </div>
  );
};
