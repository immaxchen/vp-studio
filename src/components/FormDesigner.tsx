import React, { useEffect, useRef, useState } from 'react';
import {
  Grid3X3,
  Magnet,
  ZoomIn,
  ZoomOut,
  Timer,
  Volume2,
  Music2,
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
const TAB_HEADER_HEIGHT = 32;

function getContainerInnerOffset(ctrl: ControlDef): { x: number; y: number } {
  if (ctrl.type === 'TabControl') {
    return { x: 0, y: TAB_HEADER_HEIGHT };
  }
  return { x: 0, y: 0 };
}

function getAbsoluteOrigin(ctrlId: string | null | undefined, all: ControlDef[]): { x: number; y: number } {
  let x = 0;
  let y = 0;
  let curId = ctrlId ?? null;
  const visited = new Set<string>();
  while (curId && !visited.has(curId)) {
    visited.add(curId);
    const parent = all.find((c) => c.id === curId);
    if (!parent) break;
    const off = getContainerInnerOffset(parent);
    x += parent.x + off.x;
    y += parent.y + off.y;
    curId = parent.parentId ?? null;
  }
  return { x, y };
}

function isControlVisibleInDesigner(ctrl: ControlDef, all: ControlDef[]): boolean {
  let cur: ControlDef | undefined = ctrl;
  const visited = new Set<string>();
  while (cur && cur.parentId && !visited.has(cur.id)) {
    visited.add(cur.id);
    const parent = all.find((c) => c.id === cur!.parentId);
    if (!parent) return true;
    if (parent.type === 'TabControl') {
      const activeTab = Number(parent.props.selected_index ?? 0);
      if ((cur.tabIndex ?? 0) !== activeTab) return false;
    }
    cur = parent;
  }
  return true;
}

function isDescendantOf(candidateId: string, ancestorId: string, all: ControlDef[]): boolean {
  let curId: string | null | undefined = candidateId;
  const visited = new Set<string>();
  while (curId && !visited.has(curId)) {
    if (curId === ancestorId) return true;
    visited.add(curId);
    const node = all.find((c) => c.id === curId);
    curId = node?.parentId ?? null;
  }
  return false;
}

function findDropContainer(
  absX: number,
  absY: number,
  all: ControlDef[],
  excludeIds: Set<string>
): { parentId: string | null; tabIndex?: number; originX: number; originY: number } {
  const candidates = all
    .filter((c) => {
      if (!CONTROL_REGISTRY[c.type]?.isContainer) return false;
      if (excludeIds.has(c.id)) return false;
      for (const ex of excludeIds) {
        if (isDescendantOf(c.id, ex, all)) return false;
      }
      return isControlVisibleInDesigner(c, all);
    })
    .map((c) => {
      const parentAbs = getAbsoluteOrigin(c.parentId, all);
      const off = getContainerInnerOffset(c);
      const left = parentAbs.x + c.x + off.x;
      const top = parentAbs.y + c.y + off.y;
      const right = parentAbs.x + c.x + c.width;
      const bottom = parentAbs.y + c.y + c.height;
      // Depth score so deeper nested containers win over outer containers
      let depth = 0;
      let p = c.parentId;
      while (p) {
        depth++;
        p = all.find((n) => n.id === p)?.parentId;
      }
      return { ctrl: c, left, top, right, bottom, depth };
    })
    .filter((b) => absX >= b.left && absX <= b.right && absY >= b.top && absY <= b.bottom)
    .sort((a, b) => b.depth - a.depth || b.ctrl.zIndex - a.ctrl.zIndex);

  if (candidates.length > 0) {
    const winner = candidates[0];
    return {
      parentId: winner.ctrl.id,
      tabIndex:
        winner.ctrl.type === 'TabControl'
          ? Number(winner.ctrl.props.selected_index ?? 0)
          : undefined,
      originX: winner.left,
      originY: winner.top,
    };
  }

  return { parentId: null, tabIndex: undefined, originX: 0, originY: 0 };
}

export const FormDesigner: React.FC = () => {
  const activeForm = useProjectStore((s) => s.getActiveForm());
  const selectedControlIds = useProjectStore((s) => s.selectedControlIds);
  const setSelectedControlIds = useProjectStore((s) => s.setSelectedControlIds);
  const activeTool = useProjectStore((s) => s.activeTool);
  const setPendingPlacement = useProjectStore((s) => s.setPendingPlacement);
  const moveOrResizeControls = useProjectStore((s) => s.moveOrResizeControls);
  const updateControlProp = useProjectStore((s) => s.updateControlProp);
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
  const [dropTargetId, setDropTargetId] = useState<string | null>(null);

  const dragRef = useRef<{
    kind: 'move' | 'resize' | 'form-resize';
    startX: number;
    startY: number;
    handle?: ResizeHandle;
    initialControls: Array<{
      id: string;
      x: number;
      y: number;
      width: number;
      height: number;
      parentId: string | null;
      tabIndex?: number;
      absOriginX: number;
      absOriginY: number;
    }>;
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

        if (drag.initialControls.length === 1) {
          const base = drag.initialControls[0];
          const rawAbsX = base.absOriginX + base.x + dx;
          const rawAbsY = base.absOriginY + base.y + dy;
          const centerAbsX = rawAbsX + base.width / 2;
          const centerAbsY = rawAbsY + base.height / 2;

          // Detect target container under pointer/center for live reparent highlight
          const target = findDropContainer(centerAbsX, centerAbsY, activeForm.controls, movingIds);
          setDropTargetId(target.parentId);

          let candLocalX = snap(rawAbsX - base.absOriginX);
          let candLocalY = snap(rawAbsY - base.absOriginY);

          // Alignment guides against siblings in same parent
          const siblings = activeForm.controls.filter(
            (c) =>
              !movingIds.has(c.id) &&
              !CONTROL_REGISTRY[c.type].isNonVisual &&
              (c.parentId ?? null) === base.parentId
          );
          const threshold = 5;
          for (const sib of siblings) {
            if (Math.abs(candLocalX - sib.x) <= threshold) {
              candLocalX = sib.x;
              nextGuides.push({ orientation: 'v', pos: base.absOriginX + sib.x });
            } else if (Math.abs(candLocalX + base.width - (sib.x + sib.width)) <= threshold) {
              candLocalX = sib.x + sib.width - base.width;
              nextGuides.push({ orientation: 'v', pos: base.absOriginX + sib.x + sib.width });
            }
            if (Math.abs(candLocalY - sib.y) <= threshold) {
              candLocalY = sib.y;
              nextGuides.push({ orientation: 'h', pos: base.absOriginY + sib.y });
            } else if (Math.abs(candLocalY + base.height - (sib.y + sib.height)) <= threshold) {
              candLocalY = sib.y + sib.height - base.height;
              nextGuides.push({ orientation: 'h', pos: base.absOriginY + sib.y + sib.height });
            }
          }

          setGuides(nextGuides);
          moveOrResizeControls([
            {
              id: base.id,
              x: candLocalX,
              y: candLocalY,
            },
          ]);
        } else {
          const adjDx = snap(dx);
          const adjDy = snap(dy);
          moveOrResizeControls(
            drag.initialControls.map((c) => ({
              id: c.id,
              x: Math.max(0, c.x + adjDx),
              y: Math.max(0, c.y + adjDy),
            }))
          );
        }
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
      const drag = dragRef.current;
      if (!drag) return;

      // On mouseup for single-control drag, finalize reparenting if dropped into/out of a container
      if (drag.kind === 'move' && drag.historyPushed && drag.initialControls.length === 1 && activeForm) {
        const base = drag.initialControls[0];
        const latestForm = useProjectStore.getState().getActiveForm();
        const liveCtrl = latestForm?.controls.find((c) => c.id === base.id);
        if (latestForm && liveCtrl) {
          const absX = base.absOriginX + liveCtrl.x;
          const absY = base.absOriginY + liveCtrl.y;
          const centerX = absX + liveCtrl.width / 2;
          const centerY = absY + liveCtrl.height / 2;
          const target = findDropContainer(centerX, centerY, latestForm.controls, new Set([liveCtrl.id]));

          const newLocalX = Math.max(0, Math.round(absX - target.originX));
          const newLocalY = Math.max(0, Math.round(absY - target.originY));

          if (target.parentId !== (liveCtrl.parentId ?? null) || target.tabIndex !== liveCtrl.tabIndex) {
            moveOrResizeControls([
              {
                id: liveCtrl.id,
                parentId: target.parentId,
                tabIndex: target.tabIndex,
                x: newLocalX,
                y: newLocalY,
              },
            ]);
          } else if (liveCtrl.x < 0 || liveCtrl.y < 0) {
            moveOrResizeControls([
              { id: liveCtrl.id, x: Math.max(0, liveCtrl.x), y: Math.max(0, liveCtrl.y) },
            ]);
          }
        }
      }

      dragRef.current = null;
      setGuides([]);
      setDropTargetId(null);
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

  const nonVisualControls = activeForm.controls.filter(
    (c) => CONTROL_REGISTRY[c.type].isNonVisual
  );

  const placeAtClientPoint = (type: ControlType, clientX: number, clientY: number) => {
    const def = CONTROL_REGISTRY[type];
    if (def.isNonVisual) {
      setPendingPlacement({ type, x: 0, y: 0 });
      return;
    }
    const rect = surfaceRef.current?.getBoundingClientRect();
    if (!rect) return;
    const absX = (clientX - rect.left) / zoom;
    const absY = (clientY - rect.top) / zoom;
    const drop = findDropContainer(absX, absY, activeForm.controls, new Set());
    let localX = absX - drop.originX - def.defaultWidth / 2;
    let localY = absY - drop.originY - def.defaultHeight / 2;
    if (snapToGrid) {
      localX = Math.round(localX / GRID_SIZE) * GRID_SIZE;
      localY = Math.round(localY / GRID_SIZE) * GRID_SIZE;
    }
    setPendingPlacement({
      type,
      x: Math.max(0, localX),
      y: Math.max(0, localY),
      parentId: drop.parentId,
      tabIndex: drop.tabIndex,
    });
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setDropTargetId(null);
    const type = e.dataTransfer.getData('application/x-vp-control') as ControlType;
    if (!type || !CONTROL_REGISTRY[type]) return;
    placeAtClientPoint(type, e.clientX, e.clientY);
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'copy';
    const rect = surfaceRef.current?.getBoundingClientRect();
    if (!rect) return;
    const absX = (e.clientX - rect.left) / zoom;
    const absY = (e.clientY - rect.top) / zoom;
    const drop = findDropContainer(absX, absY, activeForm.controls, new Set());
    setDropTargetId(drop.parentId);
  };

  const handleSurfaceClick = (e: React.MouseEvent) => {
    if (activeTool !== 'Pointer') {
      placeAtClientPoint(activeTool, e.clientX, e.clientY);
      return;
    }
    setSelectedControlIds([]);
  };

  const startControlDrag = (e: React.MouseEvent, ctrl: ControlDef) => {
    e.stopPropagation();
    if (activeTool !== 'Pointer') {
      placeAtClientPoint(activeTool, e.clientX, e.clientY);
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
      .map((c) => {
        const origin = getAbsoluteOrigin(c.parentId, activeForm.controls);
        return {
          id: c.id,
          x: c.x,
          y: c.y,
          width: c.width,
          height: c.height,
          parentId: c.parentId ?? null,
          tabIndex: c.tabIndex,
          absOriginX: origin.x,
          absOriginY: origin.y,
        };
      });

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
    const origin = getAbsoluteOrigin(ctrl.parentId, activeForm.controls);
    dragRef.current = {
      kind: 'resize',
      handle,
      startX: e.clientX,
      startY: e.clientY,
      initialControls: [
        {
          id: ctrl.id,
          x: ctrl.x,
          y: ctrl.y,
          width: ctrl.width,
          height: ctrl.height,
          parentId: ctrl.parentId ?? null,
          tabIndex: ctrl.tabIndex,
          absOriginX: origin.x,
          absOriginY: origin.y,
        },
      ],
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

  const renderControlNode = (ctrl: ControlDef): React.ReactNode => {
    const isSelected = selectedControlIds.includes(ctrl.id);
    const isDropTarget = dropTargetId === ctrl.id;
    const def = CONTROL_REGISTRY[ctrl.type];
    const isContainer = Boolean(def.isContainer);

    const activeTabIdx =
      ctrl.type === 'TabControl' ? Number(ctrl.props.selected_index ?? 0) : 0;

    const childControls = isContainer
      ? activeForm.controls
          .filter(
            (c) =>
              c.parentId === ctrl.id &&
              !CONTROL_REGISTRY[c.type].isNonVisual &&
              (ctrl.type !== 'TabControl' || (c.tabIndex ?? 0) === activeTabIdx)
          )
          .sort((a, b) => a.zIndex - b.zIndex)
      : [];

    const tabsList: string[] =
      ctrl.type === 'TabControl'
        ? Array.isArray(ctrl.props.tabs) && ctrl.props.tabs.length > 0
          ? ctrl.props.tabs
          : ['Tab 1', 'Tab 2']
        : [];

    return (
      <div
        key={ctrl.id}
        data-vp-ctrl-name={ctrl.name}
        data-vp-ctrl-type={ctrl.type}
        onMouseDown={(e) => startControlDrag(e, ctrl)}
        onClick={(e) => e.stopPropagation()}
        onDoubleClick={(e) => {
          e.stopPropagation();
          if (def.defaultEvent) {
            openOrCreateEventHandler({ kind: 'control', controlId: ctrl.id }, def.defaultEvent);
          }
        }}
        title={`${ctrl.name} (${ctrl.type}) — Double-click for ${def.defaultEvent || 'properties'}`}
        className={`absolute group ${
          isDropTarget
            ? 'ring-2 ring-sky-400 ring-offset-1'
            : isSelected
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

        {/* Interactive Tab Header Click Strip for TabControl in Designer */}
        {ctrl.type === 'TabControl' && (
          <div className="absolute top-0 left-0 right-0 h-8 flex items-end gap-0.5 px-1.5 pt-1 z-30">
            {tabsList.map((t, idx) => (
              <button
                key={idx}
                type="button"
                onMouseDown={(e) => e.stopPropagation()}
                onClick={(e) => {
                  e.stopPropagation();
                  setSelectedControlIds([ctrl.id]);
                  updateControlProp(ctrl.id, 'selected_index', idx, false);
                }}
                className={`px-2.5 py-1 text-[11px] rounded-t border border-b-0 cursor-pointer ${
                  idx === activeTabIdx
                    ? 'bg-white text-blue-700 font-semibold border-slate-300 -mb-px'
                    : 'text-slate-600 border-transparent hover:bg-white/60'
                }`}
              >
                {t}
              </button>
            ))}
          </div>
        )}

        {/* Nested Children Layer inside Containers */}
        {isContainer && (
          <div
            className="absolute inset-0"
            style={{
              top: ctrl.type === 'TabControl' ? TAB_HEADER_HEIGHT : 0,
              overflow: ctrl.type === 'Panel' && ctrl.props.auto_scroll ? 'auto' : 'visible',
            }}
          >
            {childControls.map((child) => renderControlNode(child))}
          </div>
        )}

        {/* Name badge on select */}
        {isSelected && (
          <div className="absolute -top-5 left-0 px-1.5 py-0.5 rounded bg-blue-600 text-white text-[10px] font-mono whitespace-nowrap shadow pointer-events-none z-50">
            {ctrl.name}
          </div>
        )}

        {/* 8-point Resize Handles */}
        {isSelected && selectedControlIds.length === 1 && (
          <>
            {(['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w'] as ResizeHandle[]).map((handle) => {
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
            })}
          </>
        )}
      </div>
    );
  };

  const rootVisualControls = activeForm.controls
    .filter((c) => !CONTROL_REGISTRY[c.type].isNonVisual && !c.parentId)
    .sort((a, b) => a.zIndex - b.zIndex);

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
                <span className="w-4 h-4 rounded bg-white/15 flex items-center justify-center text-[10px]">−</span>
                <span className="w-4 h-4 rounded bg-white/15 flex items-center justify-center text-[10px]">□</span>
                <span className="w-4 h-4 rounded bg-white/15 flex items-center justify-center text-[10px]">×</span>
              </div>
            </div>

            {/* Design Surface */}
            <div
              ref={surfaceRef}
              data-vp-designer-surface={activeForm.name}
              onDragOver={handleDragOver}
              onDragLeave={() => setDropTargetId(null)}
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
              {rootVisualControls.map((ctrl) => renderControlNode(ctrl))}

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
                {ctrl.type === 'Music' && <Music2 className="w-3.5 h-3.5" />}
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
