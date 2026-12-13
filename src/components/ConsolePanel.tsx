import React, { useEffect, useRef } from 'react';
import {
  Terminal,
  Bug,
  Trash2,
  CircleDot,
  Layers,
  Variable,
} from 'lucide-react';
import { useProjectStore } from '../store/useProjectStore';

export const ConsolePanel: React.FC<{ height: number }> = ({ height }) => {
  const consoleEntries = useProjectStore((s) => s.consoleEntries);
  const clearConsole = useProjectStore((s) => s.clearConsole);
  const bottomPanelTab = useProjectStore((s) => s.bottomPanelTab);
  const setBottomPanelTab = useProjectStore((s) => s.setBottomPanelTab);
  const debugPause = useProjectStore((s) => s.debugPause);
  const isDebugging = useProjectStore((s) => s.isDebugging);
  const breakpoints = useProjectStore((s) => s.breakpoints);
  const clearBreakpoints = useProjectStore((s) => s.clearBreakpoints);
  const jumpToFileLine = useProjectStore((s) => s.jumpToFileLine);

  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (scrollRef.current && bottomPanelTab === 'console') {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [consoleEntries, bottomPanelTab]);

  const allBreakpoints = Object.entries(breakpoints).flatMap(([file, lines]) =>
    lines.map((line) => ({ file, line }))
  );

  return (
    <div
      className="flex flex-col border-t flex-shrink-0 overflow-hidden"
      style={{
        height,
        backgroundColor: 'var(--ide-surface)',
        borderColor: 'var(--ide-border)',
      }}
    >
      {/* Tabs Header */}
      <div
        className="h-7 px-2 border-b flex items-center justify-between text-xs flex-shrink-0"
        style={{
          backgroundColor: 'var(--ide-surface-alt)',
          borderColor: 'var(--ide-border-subtle)',
        }}
      >
        <div className="flex items-center gap-1">
          <button
            onClick={() => setBottomPanelTab('console')}
            className={`px-2 py-0.5 rounded flex items-center gap-1.5 text-[11px] font-medium ${
              bottomPanelTab === 'console'
                ? 'bg-blue-600 text-white'
                : 'hover:bg-black/5 dark:hover:bg-white/10'
            }`}
          >
            <Terminal className="w-3 h-3" />
            <span>Output Console</span>
            {consoleEntries.length > 0 && (
              <span className="opacity-75 text-[10px]">({consoleEntries.length})</span>
            )}
          </button>

          <button
            onClick={() => setBottomPanelTab('debug')}
            className={`px-2 py-0.5 rounded flex items-center gap-1.5 text-[11px] font-medium ${
              bottomPanelTab === 'debug'
                ? 'bg-amber-600 text-white'
                : 'hover:bg-black/5 dark:hover:bg-white/10'
            }`}
          >
            <Bug className="w-3 h-3" />
            <span>Debug Inspector</span>
            {debugPause && (
              <span className="px-1 py-0 rounded bg-yellow-300 text-slate-900 text-[10px] font-bold">
                PAUSED
              </span>
            )}
          </button>
        </div>

        <div className="flex items-center gap-2">
          {bottomPanelTab === 'console' && (
            <button
              onClick={clearConsole}
              title="Clear Console"
              className="px-1.5 py-0.5 rounded text-[11px] flex items-center gap-1 hover:bg-black/10 dark:hover:bg-white/10"
              style={{ color: 'var(--ide-text-muted)' }}
            >
              <Trash2 className="w-3 h-3" />
              <span>Clear</span>
            </button>
          )}
          {bottomPanelTab === 'debug' && allBreakpoints.length > 0 && (
            <button
              onClick={clearBreakpoints}
              className="px-1.5 py-0.5 rounded text-[11px] hover:bg-red-500/15 text-red-500"
            >
              Clear Breakpoints
            </button>
          )}
        </div>
      </div>

      {/* Tab Body */}
      {bottomPanelTab === 'console' ? (
        <div
          ref={scrollRef}
          className="flex-1 overflow-y-auto p-2 font-mono text-xs space-y-1 select-text"
        >
          {consoleEntries.length === 0 ? (
            <div className="italic text-[11px]" style={{ color: 'var(--ide-text-muted)' }}>
              Python print() output and error messages will appear here. Click left of any line number in the editor to toggle a breakpoint.
            </div>
          ) : (
            consoleEntries.map((entry) => (
              <div
                key={entry.id}
                className={`whitespace-pre-wrap leading-relaxed ${
                  entry.level === 'error' || entry.level === 'stderr'
                    ? 'text-red-600 dark:text-red-400 bg-red-500/5 px-1.5 py-1 rounded border border-red-500/20'
                    : entry.level === 'info'
                      ? 'text-blue-600 dark:text-blue-400'
                      : ''
                }`}
              >
                <span className="opacity-45 mr-2 text-[10px]">[{entry.timestamp}]</span>
                <span>{entry.text}</span>
                {entry.fileName && entry.lineNumber ? (
                  <button
                    onClick={() => jumpToFileLine(entry.fileName!, entry.lineNumber!)}
                    className="ml-2 underline text-[11px] font-semibold text-blue-600 dark:text-blue-400 hover:opacity-80"
                  >
                    Jump to {entry.fileName}:{entry.lineNumber}
                  </button>
                ) : null}
              </div>
            ))
          )}
        </div>
      ) : (
        <div className="flex-1 grid grid-cols-3 divide-x overflow-hidden text-xs" style={{ borderColor: 'var(--ide-border-subtle)' }}>
          {/* Variables */}
          <div className="flex flex-col overflow-hidden">
            <div
              className="px-2 py-1 text-[10px] font-semibold uppercase flex items-center gap-1 border-b"
              style={{ backgroundColor: 'var(--ide-surface-alt)', borderColor: 'var(--ide-border-subtle)', color: 'var(--ide-text-muted)' }}
            >
              <Variable className="w-3 h-3" />
              <span>Local Variables</span>
            </div>
            <div className="flex-1 overflow-y-auto p-1.5 font-mono text-[11px]">
              {!debugPause ? (
                <div className="italic p-1" style={{ color: 'var(--ide-text-muted)' }}>
                  {isDebugging ? 'Running... hit a breakpoint to inspect variables.' : 'Click Debug (🐛) with a breakpoint to inspect variables.'}
                </div>
              ) : debugPause.variables.length === 0 ? (
                <div className="italic p-1" style={{ color: 'var(--ide-text-muted)' }}>
                  (No local variables in scope)
                </div>
              ) : (
                <table className="w-full border-collapse">
                  <tbody>
                    {debugPause.variables.map((v) => (
                      <tr key={v.name} className="border-b" style={{ borderColor: 'var(--ide-border-subtle)' }}>
                        <td className="py-0.5 pr-2 font-semibold text-blue-600 dark:text-blue-400">{v.name}</td>
                        <td className="py-0.5 pr-2 opacity-60">{v.type}</td>
                        <td className="py-0.5 break-all">{v.value}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </div>

          {/* Call Stack */}
          <div className="flex flex-col overflow-hidden" style={{ borderColor: 'var(--ide-border-subtle)' }}>
            <div
              className="px-2 py-1 text-[10px] font-semibold uppercase flex items-center gap-1 border-b"
              style={{ backgroundColor: 'var(--ide-surface-alt)', borderColor: 'var(--ide-border-subtle)', color: 'var(--ide-text-muted)' }}
            >
              <Layers className="w-3 h-3" />
              <span>Call Stack</span>
            </div>
            <div className="flex-1 overflow-y-auto p-1.5 font-mono text-[11px] space-y-0.5">
              {!debugPause ? (
                <div className="italic p-1" style={{ color: 'var(--ide-text-muted)' }}>
                  Not paused
                </div>
              ) : (
                debugPause.callStack.map((frame, idx) => (
                  <button
                    key={idx}
                    onClick={() => jumpToFileLine(frame.fileName, frame.lineNumber)}
                    className={`w-full text-left px-1.5 py-0.5 rounded flex items-center justify-between hover:bg-blue-500/10 ${
                      idx === 0 ? 'bg-yellow-500/20 font-semibold' : ''
                    }`}
                  >
                    <span className="truncate">{frame.funcName}()</span>
                    <span className="opacity-70 ml-2">
                      {frame.fileName}:{frame.lineNumber}
                    </span>
                  </button>
                ))
              )}
            </div>
          </div>

          {/* Breakpoints */}
          <div className="flex flex-col overflow-hidden" style={{ borderColor: 'var(--ide-border-subtle)' }}>
            <div
              className="px-2 py-1 text-[10px] font-semibold uppercase flex items-center gap-1 border-b"
              style={{ backgroundColor: 'var(--ide-surface-alt)', borderColor: 'var(--ide-border-subtle)', color: 'var(--ide-text-muted)' }}
            >
              <CircleDot className="w-3 h-3 text-red-500" />
              <span>Breakpoints ({allBreakpoints.length})</span>
            </div>
            <div className="flex-1 overflow-y-auto p-1.5 font-mono text-[11px] space-y-0.5">
              {allBreakpoints.length === 0 ? (
                <div className="italic p-1" style={{ color: 'var(--ide-text-muted)' }}>
                  Click left gutter in Code Editor to add breakpoints.
                </div>
              ) : (
                allBreakpoints.map((bp) => (
                  <button
                    key={`${bp.file}:${bp.line}`}
                    onClick={() => jumpToFileLine(bp.file, bp.line)}
                    className="w-full text-left px-1.5 py-0.5 rounded hover:bg-blue-500/10 flex items-center gap-1.5"
                  >
                    <span className="w-2 h-2 rounded-full bg-red-500 flex-shrink-0" />
                    <span>
                      {bp.file} : line {bp.line}
                    </span>
                  </button>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
