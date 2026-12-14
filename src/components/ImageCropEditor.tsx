import React, { useMemo, useRef, useState } from 'react';
import { Lock, RotateCcw, Unlock } from 'lucide-react';
import {
  computeAspectCropRect,
  computeCropPixels,
  CropCornerHandle,
  FormDimensionHint,
  FULL_CROP,
  ImageCropRect,
  isCropped,
  resizeCropRect,
} from '../utils/mediaOptimizer';

interface ImageCropEditorProps {
  src: string;
  origWidth: number;
  origHeight: number;
  crop: ImageCropRect;
  formHint?: FormDimensionHint;
  onChange: (next: ImageCropRect) => void;
}

type DragHandle = 'move' | CropCornerHandle;

interface CropPreset {
  id: string;
  label: string;
  ratio: number | null;
  title?: string;
}

export const ImageCropEditor: React.FC<ImageCropEditorProps> = ({
  src,
  origWidth,
  origHeight,
  crop,
  formHint,
  onChange,
}) => {
  const frameRef = useRef<HTMLDivElement>(null);
  const [lockAspect, setLockAspect] = useState(false);
  const [lockedAspectValue, setLockedAspectValue] = useState<number | null>(null);

  const currentPixelAspect =
    origWidth > 0 && origHeight > 0 && crop.height > 0
      ? (crop.width * origWidth) / (crop.height * origHeight)
      : 1;

  const presets = useMemo<CropPreset[]>(() => {
    const list: CropPreset[] = [{ id: 'full', label: 'Full', ratio: null, title: 'Use full image' }];
    if (formHint && formHint.width > 0 && formHint.height > 0) {
      list.push({
        id: 'form',
        label: 'Form',
        ratio: formHint.width / formHint.height,
        title: `Match form aspect ratio (${formHint.width}×${formHint.height})`,
      });
    }
    if (formHint?.controlWidth && formHint?.controlHeight && formHint.controlWidth > 0 && formHint.controlHeight > 0) {
      list.push({
        id: 'control',
        label: 'Control',
        ratio: formHint.controlWidth / formHint.controlHeight,
        title: `Match Image control aspect ratio (${formHint.controlWidth}×${formHint.controlHeight})`,
      });
    }
    list.push(
      { id: '1:1', label: '1:1', ratio: 1, title: 'Square (1:1)' },
      { id: '4:3', label: '4:3', ratio: 4 / 3, title: 'Standard (4:3)' },
      { id: '16:9', label: '16:9', ratio: 16 / 9, title: 'Widescreen (16:9)' }
    );
    return list;
  }, [formHint]);

  const activeAspectForDrag = lockAspect ? (lockedAspectValue ?? currentPixelAspect) : null;

  const startDrag = (handle: DragHandle, e: React.PointerEvent) => {
    e.preventDefault();
    e.stopPropagation();
    const frame = frameRef.current;
    if (!frame) return;
    const rect = frame.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    const startClientX = e.clientX;
    const startClientY = e.clientY;
    const initial = { ...crop };
    const dragLockedAspect = activeAspectForDrag;

    const onMove = (ev: PointerEvent) => {
      const dxPx = ev.clientX - startClientX;
      const dyPx = ev.clientY - startClientY;
      const dx = dxPx / rect.width;
      const dy = dyPx / rect.height;

      if (handle === 'move') {
        const nx = Math.max(0, Math.min(1 - initial.width, initial.x + dx));
        const ny = Math.max(0, Math.min(1 - initial.height, initial.y + dy));
        onChange({ ...initial, x: nx, y: ny });
        return;
      }

      onChange(
        resizeCropRect(
          initial,
          handle,
          dx,
          dy,
          origWidth,
          origHeight,
          dragLockedAspect,
          Math.abs(dxPx) >= Math.abs(dyPx)
        )
      );
    };

    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  const applyAspectPreset = (preset: CropPreset) => {
    if (!preset.ratio) {
      onChange({ ...FULL_CROP });
      if (lockAspect && origWidth > 0 && origHeight > 0) {
        setLockedAspectValue(origWidth / origHeight);
      }
      return;
    }
    const nextCrop = computeAspectCropRect(origWidth, origHeight, preset.ratio);
    onChange(nextCrop);
    if (lockAspect) {
      setLockedAspectValue(preset.ratio);
    }
  };

  const handleToggleLock = (checked: boolean) => {
    setLockAspect(checked);
    setLockedAspectValue(checked ? currentPixelAspect : null);
  };

  const cropPx = computeCropPixels(origWidth, origHeight, crop);
  const cropped = isCropped(crop);

  return (
    <div className="space-y-2">
      {/* Quick aspect ratio presets + Lock Ratio toggle + selection readout */}
      <div className="flex items-center justify-between gap-2 flex-wrap text-[11px]">
        <div className="flex items-center gap-1 flex-wrap">
          <span className="text-[10px] font-medium mr-0.5" style={{ color: 'var(--ide-text-muted)' }}>
            Preset:
          </span>
          {presets.map((preset) => {
            const isFullActive = preset.ratio === null && !cropped;
            const isRatioActive =
              preset.ratio !== null &&
              Math.abs(currentPixelAspect - preset.ratio) / preset.ratio < 0.015 &&
              (cropped || Math.abs(origWidth / Math.max(1, origHeight) - preset.ratio) / preset.ratio < 0.015);
            const active = isFullActive || isRatioActive;
            return (
              <button
                key={preset.id}
                type="button"
                title={preset.title}
                onClick={() => applyAspectPreset(preset)}
                className={`px-2 py-0.5 rounded border text-[10px] font-medium cursor-pointer transition-colors ${
                  active
                    ? 'bg-blue-600 text-white border-blue-600'
                    : 'hover:bg-blue-500/10'
                }`}
                style={!active ? { borderColor: 'var(--ide-border)' } : undefined}
              >
                {preset.label}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2">
          <label
            className="inline-flex items-center gap-1 text-[10px] font-medium cursor-pointer select-none px-1.5 py-0.5 rounded border hover:bg-black/5 dark:hover:bg-white/10"
            style={{
              borderColor: lockAspect ? '#2563eb' : 'var(--ide-border)',
              color: lockAspect ? '#2563eb' : 'var(--ide-text-muted)',
            }}
            title="Keep aspect ratio locked while dragging corner handles"
          >
            <input
              type="checkbox"
              checked={lockAspect}
              onChange={(e) => handleToggleLock(e.target.checked)}
              className="accent-blue-600 cursor-pointer"
            />
            {lockAspect ? <Lock className="w-2.5 h-2.5" /> : <Unlock className="w-2.5 h-2.5" />}
            <span>Lock ratio</span>
          </label>

          <span className="font-mono text-[10px]" style={{ color: 'var(--ide-text-muted)' }}>
            {cropPx.sw} × {cropPx.sh} px
          </span>

          {cropped && (
            <button
              type="button"
              onClick={() => {
                onChange({ ...FULL_CROP });
                if (lockAspect && origWidth > 0 && origHeight > 0) {
                  setLockedAspectValue(origWidth / origHeight);
                }
              }}
              className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded border text-[10px] hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
              style={{ borderColor: 'var(--ide-border)' }}
            >
              <RotateCcw className="w-2.5 h-2.5" />
              <span>Reset</span>
            </button>
          )}
        </div>
      </div>

      {/* Interactive image frame */}
      <div
        className="h-[244px] rounded-lg border p-2 flex items-center justify-center overflow-hidden select-none"
        style={{
          backgroundColor: 'var(--ide-surface-alt)',
          borderColor: 'var(--ide-border)',
        }}
      >
        <div ref={frameRef} className="relative inline-block leading-none touch-none">
          <img
            src={src}
            alt="Crop source"
            draggable={false}
            className="block max-w-full max-h-[218px] object-contain pointer-events-none select-none"
          />

          {/* Dimmed exterior masks */}
          <div
            className="absolute left-0 right-0 top-0 bg-black/55 pointer-events-none"
            style={{ height: `${crop.y * 100}%` }}
          />
          <div
            className="absolute left-0 right-0 bottom-0 bg-black/55 pointer-events-none"
            style={{ height: `${Math.max(0, (1 - crop.y - crop.height) * 100)}%` }}
          />
          <div
            className="absolute left-0 bg-black/55 pointer-events-none"
            style={{
              top: `${crop.y * 100}%`,
              height: `${crop.height * 100}%`,
              width: `${crop.x * 100}%`,
            }}
          />
          <div
            className="absolute right-0 bg-black/55 pointer-events-none"
            style={{
              top: `${crop.y * 100}%`,
              height: `${crop.height * 100}%`,
              width: `${Math.max(0, (1 - crop.x - crop.width) * 100)}%`,
            }}
          />

          {/* Draggable crop selection box */}
          <div
            onPointerDown={(e) => startDrag('move', e)}
            className="absolute border-2 border-white shadow-[0_0_0_1px_rgba(0,0,0,0.45)] cursor-move"
            style={{
              left: `${crop.x * 100}%`,
              top: `${crop.y * 100}%`,
              width: `${crop.width * 100}%`,
              height: `${crop.height * 100}%`,
            }}
          >
            {/* Subtle rule-of-thirds grid */}
            <div className="absolute inset-0 pointer-events-none grid grid-cols-3 grid-rows-3">
              <div className="border-r border-b border-white/30" />
              <div className="border-r border-b border-white/30" />
              <div className="border-b border-white/30" />
              <div className="border-r border-b border-white/30" />
              <div className="border-r border-b border-white/30" />
              <div className="border-b border-white/30" />
              <div className="border-r border-white/30" />
              <div className="border-r border-white/30" />
              <div />
            </div>

            {/* 4 Corner Handles */}
            <button
              type="button"
              aria-label="Resize top-left"
              onPointerDown={(e) => startDrag('nw', e)}
              className="absolute -left-2 -top-2 w-4 h-4 rounded-full bg-blue-600 border-2 border-white shadow cursor-nwse-resize"
            />
            <button
              type="button"
              aria-label="Resize top-right"
              onPointerDown={(e) => startDrag('ne', e)}
              className="absolute -right-2 -top-2 w-4 h-4 rounded-full bg-blue-600 border-2 border-white shadow cursor-nesw-resize"
            />
            <button
              type="button"
              aria-label="Resize bottom-left"
              onPointerDown={(e) => startDrag('sw', e)}
              className="absolute -left-2 -bottom-2 w-4 h-4 rounded-full bg-blue-600 border-2 border-white shadow cursor-nesw-resize"
            />
            <button
              type="button"
              aria-label="Resize bottom-right"
              onPointerDown={(e) => startDrag('se', e)}
              className="absolute -right-2 -bottom-2 w-4 h-4 rounded-full bg-blue-600 border-2 border-white shadow cursor-nwse-resize"
            />
          </div>
        </div>
      </div>

      <p className="text-[10px] text-center" style={{ color: 'var(--ide-text-muted)' }}>
        {lockAspect
          ? 'Aspect ratio locked — drag blue corner handles to scale proportionally, or drag inside to move.'
          : 'Drag the blue corner handles to crop freely, or check Lock ratio to keep proportions fixed.'}
      </p>
    </div>
  );
};
