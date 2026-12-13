import React, { useEffect, useRef, useState } from 'react';
import {
  Grid3X3,
  Magnet,
  ZoomIn,
  ZoomOut,
  Timer,
  Volume2,
  Database,
  Maximize2,
} from 'lucide-react';
import { CONTROL_REGISTRY } from '../controls/registry';
import { ControlDesignPreview } from '../controls/renderPreview';
import { useProjectStore } from '../store/useProjectStore';
import { ControlDef, ControlType } from '../types/project';

const SCREEN_PRESETS = [
  { label: 'Compact (560 × 400)', w: 560, h: 400 },
  { label: 'Standard (640 × 460)', w: 640, h: 460 },
  { label: 'Wide (800 × 520)', w: 800, h: 520 },
  { label: 'Mobile (360 × 580)', w: 360, h: 580 },
];

type ResizeHandle = 'nw' | 'n' | 'ne' | 'e' | 'se' | 's' | 'sw' | 'w';

interface SnapGuide {
  orientation: 'v' | 'h';
  pos: number;
}

const GRID_SIZE = 10;

export const FormDesigner: React.FC = () => {
  const activeForm = useProjectStore((s) => s.getActiveForm());
  const selectedControlIds = useProjectStore((s) => s.selectedControlIds);
  const setSelectedControlIds = useProjectStore((s) => s.setSelectedControlIds);
  const activeTool = useProjectStore((s) => s.activeTool);
  const setPendingPlacement = useProjectStore((s) => s.setPendingPlacement);
  const moveOrResizeControls = useProjectStore((s) => s.moveOrResizeControls);
  const pushHistory = useProjectStore((s) => s.pushHistory);
  const updateFormProps = useProjectStore((s) => s.updateFormProps);
  const openOrCreateEventHandler = useProjectStore((s) => s.openOrCreateEventHandler);
  const deleteControls = useProjectStore((s) => s.deleteControls);
  const copySelectedControls = useProjectStore((s) => s.copySelectedControls);
  const pasteControls = useProjectStore((s) => s.pasteControls);
  const showGrid = useProjectStore((s) => s.showGrid);
  const setShowGrid = useProjectStore((s) => s.setShowGrid);
  const snapToGrid = useProjectStore((s) => s.snapToGrid);
  const setSnapToGrid = useProjectStore((s) => s.setSnapToGrid);
  const zoom = useProjectStore((s) => s.zoom);
  const setZoom = useProjectStore((s) => s.setZoom);

  const surfaceRef = useRef<HTMLDivElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const [guides, setGuides] = useState<SnapGuide[]>([]);

  // Drag / Resize state held in ref to avoid re-registering listeners
  const dragRef = useRef<{
    kind: 'move' | 'resize' | 'form-resize';
    startX: number;
    startY: number;
    handle?: ResizeHandle;
    initialControls: Array<{ id: string; x: number; y: number; width: number; height: number }>;
    initialForm?: { width: number; height: number };
    historyPushed: boolean;
  } | null>(null);

  useEffect(() => {
    const handleMouseMove = (e: MouseEvent) => {
      const drag = dragRef.current;
      if (!drag || !activeForm) return;

      const dx = (e.clientX - drag.startX) / zoom;
      const dy = (e.clientY - drag.startY) / zoom;

      if (!drag.historyPushed && (Math.abs(dx) > 2 || Math.abs(dy) > 2)) {
        pushHistory();
        drag.historyPushed = true;
      }

      const snap = (v: number) => (snapToGrid ? Math.round(v / GRID_SIZE) * GRID_SIZE : Math.round(v));

      if (drag.kind === 'form-resize' && drag.initialForm) {
        const nextW = Math.max(260, Math.min(1200, snap(drag.initialForm.width + dx)));
        const nextH = Math.max(200, Math.min(900, snap(drag.initialForm.height + dy)));
        useProjectStore.setState((s) => ({
          project: {
            ...s.project,
            forms: s.project.forms.map((f) =>
              f.id === activeForm.id ? { ...f, width: nextW, height: nextH } : f
            ),
          },
          isDirty: true,
        }));
        return;
      }

      if (drag.kind === 'move') {
        const nextGuides: SnapGuide[] = [];
        const movingIds = new Set(drag.initialControls.map((c) => c.id));
        const siblings = activeForm.controls.filter(
          (c) => !movingIds.has(c.id) && !CONTROL_REGISTRY[c.type].isNonVisual
        );

        let adjDx = dx;
        let adjDy = dy;

        // Smart alignment guides for primary dragged control
        if (drag.initialControls.length === 1) {
          const base = drag.initialControls[0];
          let candX = snap(base.x + dx);
          let candY = snap(base.y + dy);
          const threshold = 5;

          for (const sib of siblings) {
            // Left / Right / Center X alignment
            if (Math.abs(candX - sib.x) <= threshold) {
              candX = sib.x;
              nextGuides.push({ orientation: 'v', pos: sib.x });
            } else if (Math.abs(candX + base.width - (sib.x + sib.width)) <= threshold) {
              candX = sib.x + sib.width - base.width;
              nextGuides.push({ orientation: 'v', pos: sib.x + sib.width });
            } else if (
              Math.abs(candX + base.width / 2 - (sib.x + sib.width / 2)) <= threshold
            ) {
              candX = Math.round(sib.x + sib.width / 2 - base.width / 2);
              nextGuides.push({ orientation: 'v', pos: Math.round(sib.x + sib.width / 2) });
            }

            // Top / Bottom / Center Y alignment
            if (Math.abs(candY - sib.y) <= threshold) {
              candY = sib.y;
              nextGuides.push({ orientation: 'h', pos: sib.y });
            } else if (Math.abs(candY + base.height - (sib.y + sib.height)) <= threshold) {
              candY = sib.y + sib.height - base.height;
              nextGuides.push({ orientation: 'h', pos: sib.y + sib.height });
            } else if (
              Math.abs(candY + base.height / 2 - (sib.y + sib.height / 2)) <= threshold
            ) {
              candY = Math.round(sib.y + sib.height / 2 - base.height / 2);
              nextGuides.push({ orientation: 'h', pos: Math.round(sib.y + sib.height / 2) });
            }
          }
          adjDx = candX - base.x;
          adjDy = candY - base.y;
        } else {
          adjDx = snap(dx);
          adjDy = snap(dy);
        }

        setGuides(nextGuides);
        moveOrResizeControls(
          drag.initialControls.map((c) => ({
            id: c.id,
            x: Math.max(0, c.x + adjDx),
            y: Math.max(0, c.y + adjDy),
          }))
        );
        return;
      }

      if (drag.kind === 'resize' && drag.handle && drag.initialControls.length === 1) {
        const init = drag.initialControls[0];
        let { x, y, width, height } = init;
        const h = drag.handle;

        if (h.includes('e')) width = Math.max(24, snap(init.width + dx));
        if (h.includes('s')) height = Math.max(20, snap(init.height + dy));
        if (h.includes('w')) {
          const nextX = Math.min(init.x + init.width - 24, snap(init.x + dx));
          width = init.width + (init.x - nextX);
          x = Math.max(0, nextX);
        }
        if (h.includes('n')) {
          const nextY = Math.min(init.y + init.height - 20, snap(init.y + dy));
          height = init.height + (init.y - nextY);
          y = Math.max(0, nextY);
        }
        moveOrResizeControls([{ id: init.id, x, y, width, height }]);
      }
    };

    const handleMouseUp = () => {
      if (dragRef.current) {
        dragRef.current = null;
        setGuides([]);
      }
    };

    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseup', handleMouseUp);
    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
    };
  }, [activeForm, zoom, snapToGrid, moveOrResizeControls, pushHistory]);

  if (!activeForm) {
    return (
      <div
        className="flex-1 flex items-center justify-center text-sm"
        style={{ backgroundColor: 'var(--ide-canvas-bg)', color: '#cbd5e1' }}
      >
        Select a Form in Project Explorer to design its layout.
      </div>
    );
  }

  const visualControls = activeForm.controls
    .filter((c) => !CONTROL_REGISTRY[c.type].isNonVisual)
    .sort((a, b) => a.zIndex - b.zIndex);

  const nonVisualControls = activeForm.controls.filter(
    (c) => CONTROL_REGISTRY[c.type].isNonVisual
  );

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    const type = e.dataTransfer.getData('application/x-vp-control') as ControlType;
    if (!type || !CONTROL_REGISTRY[type]) return;

    const def = CONTROL_REGISTRY[type];
    if (def.isNonVisual) {
      setPendingPlacement({ type, x: 0, y: 0 });
      return;
    }

    const rect = surfaceRef.current?.getBoundingClientRect();
    if (!rect) return;
    let x = (e.clientX - rect.left) / zoom - def.defaultWidth / 2;
    let y = (e.clientY - rect.top) / zoom - def.defaultHeight / 2;
    if (snapToGrid) {
      x = Math.round(x / GRID_SIZE) * GRID_SIZE;
      y = Math.round(y / GRID_SIZE) * GRID_SIZE;
    }
    setPendingPlacement({ type, x: Math.max(0, x), y: Math.max(0, y) });
  };

  const handleSurfaceClick = (e: React.MouseEvent) => {
    if (activeTool !== 'Pointer') {
      const def = CONTROL_REGISTRY[activeTool];
      const rect = surfaceRef.current?.getBoundingClientRect();
      if (!rect) return;
      let x = (e.clientX - rect.left) / zoom - def.defaultWidth / 2;
      let y = (e.clientY - rect.top) / zoom - def.defaultHeight / 2;
      if (snapToGrid) {
        x = Math.round(x / GRID_SIZE) * GRID_SIZE;
        y = Math.round(y / GRID_SIZE) * GRID_SIZE;
      }
      setPendingPlacement({ type: activeTool, x: Math.max(0, x), y: Math.max(0, y) });
      return;
    }
    setSelectedControlIds([]);
  };

  const startControlDrag = (e: React.MouseEvent, ctrl: ControlDef) => {
    e.stopPropagation();
    if (activeTool !== 'Pointer') {
      handleSurfaceClick(e);
      return;
    }

    let nextSelected = selectedControlIds;
    if (e.shiftKey) {
      nextSelected = selectedControlIds.includes(ctrl.id)
        ? selectedControlIds.filter((id) => id !== ctrl.id)
        : [...selectedControlIds, ctrl.id];
      setSelectedControlIds(nextSelected);
    } else if (!selectedControlIds.includes(ctrl.id)) {
      nextSelected = [ctrl.id];
      setSelectedControlIds(nextSelected);
    }

    const moving = activeForm.controls
      .filter((c) => nextSelected.includes(c.id))
      .map((c) => ({ id: c.id, x: c.x, y: c.y, width: c.width, height: c.height }));

    dragRef.current = {
      kind: 'move',
      startX: e.clientX,
      startY: e.clientY,
      initialControls: moving,
      historyPushed: false,
    };
  };

  const startControlResize = (e: React.MouseEvent, ctrl: ControlDef, handle: ResizeHandle) => {
    e.stopPropagation();
    dragRef.current = {
      kind: 'resize',
      handle,
      startX: e.clientX,
      startY: e.clientY,
      initialControls: [{ id: ctrl.id, x: ctrl.x, y: ctrl.y, width: ctrl.width, height: ctrl.height }],
      historyPushed: false,
    };
  };

  const handleDesignerKeyDown = (e: React.KeyboardEvent) => {
    if (selectedControlIds.length === 0) return;
    if (e.key === 'Delete' || e.key === 'Backspace') {
      e.preventDefault();
      deleteControls(selectedControlIds);
      return;
    }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'c') {
      e.preventDefault();
      copySelectedControls();
      return;
    }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'v') {
      e.preventDefault();
      pasteControls();
      return;
    }
    const step = e.shiftKey ? 1 : snapToGrid ? GRID_SIZE : 2;
    let dx = 0;
    let dy = 0;
    if (e.key === 'ArrowLeft') dx = -step;
    if (e.key === 'ArrowRight') dx = step;
    if (e.key === 'ArrowUp') dy = -step;
    if (e.key === 'ArrowDown') dy = step;
    if (dx !== 0 || dy !== 0) {
      e.preventDefault();
      pushHistory();
      const updates = activeForm.controls
        .filter((c) => selectedControlIds.includes(c.id))
        .map((c) => ({ id: c.id, x: Math.max(0, c.x + dx), y: Math.max(0, c.y + dy) }));
      moveOrResizeControls(updates);
    }
  };

  const handleFitZoom = () => {
    const el = containerRef.current;
    if (!el) return;
    const availW = el.clientWidth - 64;
    const availH = el.clientHeight - 90;
    const scale = Math.min(1, availW / activeForm.width, availH / activeForm.height);
    setZoom(Math.max(0.5, Math.round(scale * 20) / 20));
  };

  const currentPreset = SCREEN_PRESETS.find(
    (p) => p.w === activeForm.width && p.h === activeForm.height
  );

  return (
    <div className="flex flex-col h-full w-full overflow-hidden">
      {/* Designer sub-toolbar */}
      <div
        className="h-8 px-2.5 border-b flex items-center justify-between gap-2 text-xs flex-shrink-0"
        style={{
          backgroundColor: 'var(--ide-surface-alt)',
          borderColor: 'var(--ide-border-subtle)',
        }}
      >
        <div className="flex items-center gap-2">
          <span style={{ color: 'var(--ide-text-muted)' }}>Screen:</span>
          <select
            value={currentPreset ? `${currentPreset.w}x${currentPreset.h}` : 'custom'}
            onChange={(e) => {
              const val = e.target.value;
              if (val === 'custom') return;
              const [w, h] = val.split('x').map(Number);
              updateFormProps(activeForm.id, { width: w, height: h });
            }}
            className="px-1.5 py-0.5 rounded border text-xs outline-none"
            style={{
              backgroundColor: 'var(--ide-surface)',
              borderColor: 'var(--ide-border)',
              color: 'var(--ide-text)',
            }}
          >
            <option value="custom">Custom</option>
            {SCREEN_PRESETS.map((p) => (
              <option key={p.label} value={`${p.w}x${p.h}`}>
                {p.label}
              </option>
            ))}
          </select>
          <span className="font-mono text-[11px]" style={{ color: 'var(--ide-text-muted)' }}>
            {activeForm.width} × {activeForm.height} px
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            onClick={() => setShowGrid(!showGrid)}
            title="Toggle Grid"
            className={`p-1 rounded ${
              showGrid ? 'bg-blue-600/15 text-blue-600 dark:text-blue-400' : 'opacity-60 hover:opacity-100'
            }`}
          >
            <Grid3X3 className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={() => setSnapToGrid(!snapToGrid)}
            title="Snap to Grid (10px)"
            className={`p-1 rounded ${
              snapToGrid ? 'bg-blue-600/15 text-blue-600 dark:text-blue-400' : 'opacity-60 hover:opacity-100'
            }`}
          >
            <Magnet className="w-3.5 h-3.5" />
          </button>
          <div className="w-px h-4 mx-1" style={{ backgroundColor: 'var(--ide-border)' }} />
          <button
            onClick={() => setZoom(Math.round((zoom - 0.1) * 10) / 10)}
            title="Zoom Out"
            className="p-1 rounded hover:bg-black/10 dark:hover:bg-white/10"
          >
            <ZoomOut className="w-3.5 h-3.5" />
          </button>
          <span className="w-10 text-center font-mono text-[11px]">{Math.round(zoom * 100)}%</span>
          <button
            onClick={() => setZoom(Math.round((zoom + 0.1) * 10) / 10)}
            title="Zoom In"
            className="p-1 rounded hover:bg-black/10 dark:hover:bg-white/10"
          >
            <ZoomIn className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={handleFitZoom}
            title="Fit Form to View"
            className="px-1.5 py-0.5 rounded border text-[11px] hover:bg-black/5 dark:hover:bg-white/10"
            style={{ borderColor: 'var(--ide-border)' }}
          >
            <Maximize2 className="w-3 h-3 inline mr-0.5" />
            Fit
          </button>
        </div>
      </div>

      {/* Main scrollable designer canvas */}
      <div
        ref={containerRef}
        tabIndex={0}
        onKeyDown={handleDesignerKeyDown}
        onClick={() => setSelectedControlIds([])}
        className="flex-1 overflow-auto flex p-8 outline-none relative"
        style={{ backgroundColor: 'var(--ide-canvas-bg)' }}
      >
        <div
          className="m-auto"
          style={{
            transform: `scale(${zoom})`,
            transformOrigin: 'top left',
          }}
        >
          {/* Visual Form Window Frame */}
          <div
            className={`rounded-lg shadow-2xl overflow-visible relative ${
              selectedControlIds.length === 0 ? 'ring-2 ring-blue-400' : 'ring-1 ring-black/30'
            }`}
            style={{ width: activeForm.width }}
            onClick={(e) => e.stopPropagation()}
          >
            {/* Title Bar */}
            <div
              onClick={() => setSelectedControlIds([])}
              onDoubleClick={() => openOrCreateEventHandler({ kind: 'form' }, 'on_load')}
              title="Double-click to edit @form.on_load"
              className="h-8 bg-gradient-to-b from-blue-600 to-blue-700 text-white px-3 rounded-t-lg flex items-center justify-between text-xs font-semibold cursor-pointer select-none"
            >
              <span className="truncate">{activeForm.title || activeForm.name}</span>
              <div className="flex items-center gap-1 opacity-80">
                <span className="w-4 h-4 rounded bg-white/15 flex items-center justify-center text-[10px]">
                  −
                </span>
                <span className="w-4 h-4 rounded bg-white/15 flex items-center justify-center text-[10px]">
                  □
                </span>
                <span className="w-4 h-4 rounded bg-white/15 flex items-center justify-center text-[10px]">
                  ×
                </span>
              </div>
            </div>

            {/* Design Surface */}
            <div
              ref={surfaceRef}
              onDragOver={(e) => {
                e.preventDefault();
                e.dataTransfer.dropEffect = 'copy';
              }}
              onDrop={handleDrop}
              onClick={handleSurfaceClick}
              onDoubleClick={(e) => {
                if (e.target === surfaceRef.current) {
                  openOrCreateEventHandler({ kind: 'form' }, 'on_load');
                }
              }}
              className={`relative rounded-b-lg overflow-hidden ${showGrid ? 'vp-designer-grid' : ''}`}
              style={{
                width: activeForm.width,
                height: activeForm.height,
                backgroundColor: activeForm.bgColor || '#f8fafc',
                cursor: activeTool !== 'Pointer' ? 'crosshair' : 'default',
              }}
            >
              {/* Controls */}
              {visualControls.map((ctrl) => {
                const isSelected = selectedControlIds.includes(ctrl.id);
                const def = CONTROL_REGISTRY[ctrl.type];
                return (
                  <div
                    key={ctrl.id}
                    onMouseDown={(e) => startControlDrag(e, ctrl)}
                    onClick={(e) => e.stopPropagation()}
                    onDoubleClick={(e) => {
                      e.stopPropagation();
                      if (def.defaultEvent) {
                        openOrCreateEventHandler(
                          { kind: 'control', controlId: ctrl.id },
                          def.defaultEvent
                        );
                      }
                    }}
                    title={`${ctrl.name} (${ctrl.type}) — Double-click for ${def.defaultEvent || 'properties'}`}
                    className={`absolute group ${
                      isSelected
                        ? 'ring-2 ring-blue-500 ring-offset-0'
                        : 'hover:ring-1 hover:ring-blue-400/70'
                    }`}
                    style={{
                      left: ctrl.x,
                      top: ctrl.y,
                      width: ctrl.width,
                      height: ctrl.height,
                      zIndex: ctrl.zIndex,
                      cursor: activeTool === 'Pointer' ? 'move' : 'crosshair',
                    }}
                  >
                    <ControlDesignPreview control={ctrl} />

                    {/* Name badge on hover / select */}
                    {isSelected && (
                      <div className="absolute -top-5 left-0 px-1.5 py-0.5 rounded bg-blue-600 text-white text-[10px] font-mono whitespace-nowrap shadow pointer-events-none z-50">
                        {ctrl.name}
                      </div>
                    )}

                    {/* 8-point Resize Handles */}
                    {isSelected && selectedControlIds.length === 1 && (
                      <>
                        {(['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w'] as ResizeHandle[]).map(
                          (handle) => {
                            const posStyle: React.CSSProperties = {
                              position: 'absolute',
                              width: 7,
                              height: 7,
                              backgroundColor: '#ffffff',
                              border: '1.5px solid #2563eb',
                              borderRadius: 1,
                              zIndex: 60,
                            };
                            if (handle.includes('n')) posStyle.top = -4;
                            else if (handle.includes('s')) posStyle.bottom = -4;
                            else posStyle.top = 'calc(50% - 3.5px)';

                            if (handle.includes('w')) posStyle.left = -4;
                            else if (handle.includes('e')) posStyle.right = -4;
                            else posStyle.left = 'calc(50% - 3.5px)';

                            const cursorMap: Record<ResizeHandle, string> = {
                              nw: 'nwse-resize',
                              se: 'nwse-resize',
                              ne: 'nesw-resize',
                              sw: 'nesw-resize',
                              n: 'ns-resize',
                              s: 'ns-resize',
                              e: 'ew-resize',
                              w: 'ew-resize',
                            };
                            posStyle.cursor = cursorMap[handle];

                            return (
                              <div
                                key={handle}
                                style={posStyle}
                                onMouseDown={(e) => startControlResize(e, ctrl, handle)}
                              />
                            );
                          }
                        )}
                      </>
                    )}
                  </div>
                );
              })}

              {/* Smart alignment snap guides */}
              {guides.map((g, idx) =>
                g.orientation === 'v' ? (
                  <div
                    key={idx}
                    className="absolute top-0 bottom-0 w-px bg-pink-500 pointer-events-none z-50"
                    style={{ left: g.pos }}
                  />
                ) : (
                  <div
                    key={idx}
                    className="absolute left-0 right-0 h-px bg-pink-500 pointer-events-none z-50"
                    style={{ top: g.pos }}
                  />
                )
              )}
            </div>

            {/* Form bottom-right resize grip */}
            <div
              title="Drag to resize Form"
              onMouseDown={(e) => {
                e.stopPropagation();
                dragRef.current = {
                  kind: 'form-resize',
                  startX: e.clientX,
                  startY: e.clientY,
                  initialControls: [],
                  initialForm: { width: activeForm.width, height: activeForm.height },
                  historyPushed: false,
                };
              }}
              className="absolute -right-1.5 -bottom-1.5 w-3.5 h-3.5 bg-white border-2 border-blue-600 rounded-xs cursor-nwse-resize shadow z-40"
            />
          </div>
        </div>
      </div>

      {/* WinForms-style Non-Visual Component Tray */}
      {nonVisualControls.length > 0 && (
        <div
          className="px-3 py-1.5 border-t flex items-center gap-2 overflow-x-auto flex-shrink-0"
          style={{
            backgroundColor: 'var(--ide-surface-alt)',
            borderColor: 'var(--ide-border)',
          }}
        >
          <span
            className="text-[10px] font-semibold uppercase tracking-wide flex-shrink-0"
            style={{ color: 'var(--ide-text-muted)' }}
          >
            System Tray:
          </span>
          {nonVisualControls.map((ctrl) => {
            const isSelected = selectedControlIds.includes(ctrl.id);
            const def = CONTROL_REGISTRY[ctrl.type];
            return (
              <button
                key={ctrl.id}
                onClick={(e) => {
                  e.stopPropagation();
                  setSelectedControlIds([ctrl.id]);
                }}
                onDoubleClick={() => {
                  if (def.defaultEvent) {
                    openOrCreateEventHandler({ kind: 'control', controlId: ctrl.id }, def.defaultEvent);
                  }
                }}
                className={`flex items-center gap-1.5 px-2 py-1 rounded border text-xs font-mono transition-colors ${
                  isSelected
                    ? 'bg-blue-600 text-white border-blue-600'
                    : 'hover:border-blue-400'
                }`}
                style={
                  isSelected
                    ? undefined
                    : {
                        backgroundColor: 'var(--ide-surface)',
                        borderColor: 'var(--ide-border)',
                      }
                }
              >
                {ctrl.type === 'Timer' && <Timer className="w-3.5 h-3.5" />}
                {ctrl.type === 'Sound' && <Volume2 className="w-3.5 h-3.5" />}
                {ctrl.type === 'Storage' && <Database className="w-3.5 h-3.5" />}
                <span>{ctrl.name}</span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};
