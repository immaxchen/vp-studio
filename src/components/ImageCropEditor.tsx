import React, { useRef } from 'react';
import { RotateCcw } from 'lucide-react';
import {
  clampCropRect,
  computeCropPixels,
  FULL_CROP,
  ImageCropRect,
  isCropped,
} from '../utils/mediaOptimizer';

interface ImageCropEditorProps {
  src: string;
  origWidth: number;
  origHeight: number;
  crop: ImageCropRect;
  onChange: (next: ImageCropRect) => void;
}

type DragHandle = 'move' | 'nw' | 'ne' | 'sw' | 'se';

export const ImageCropEditor: React.FC<ImageCropEditorProps> = ({
  src,
  origWidth,
  origHeight,
  crop,
  onChange,
}) => {
  const frameRef = useRef<HTMLDivElement>(null);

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
    const minFrac = 0.08;

    const onMove = (ev: PointerEvent) => {
      const dx = (ev.clientX - startClientX) / rect.width;
      const dy = (ev.clientY - startClientY) / rect.height;

      if (handle === 'move') {
        const nx = Math.max(0, Math.min(1 - initial.width, initial.x + dx));
        const ny = Math.max(0, Math.min(1 - initial.height, initial.y + dy));
        onChange({ ...initial, x: nx, y: ny });
        return;
      }

      let left = initial.x;
      let top = initial.y;
      let right = initial.x + initial.width;
      let bottom = initial.y + initial.height;

      if (handle === 'nw' || handle === 'sw') {
        left = Math.max(0, Math.min(right - minFrac, initial.x + dx));
      }
      if (handle === 'ne' || handle === 'se') {
        right = Math.min(1, Math.max(left + minFrac, initial.x + initial.width + dx));
      }
      if (handle === 'nw' || handle === 'ne') {
        top = Math.max(0, Math.min(bottom - minFrac, initial.y + dy));
      }
      if (handle === 'sw' || handle === 'se') {
        bottom = Math.min(1, Math.max(top + minFrac, initial.y + initial.height + dy));
      }

      onChange(
        clampCropRect({
          x: left,
          y: top,
          width: right - left,
          height: bottom - top,
        })
      );
    };

    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  const applyAspectPreset = (aspectRatio: number | null) => {
    if (!aspectRatio || origWidth <= 0 || origHeight <= 0) {
      onChange({ ...FULL_CROP });
      return;
    }
    const imgAspect = origWidth / origHeight;
    let w = 1;
    let h = 1;
    if (imgAspect > aspectRatio) {
      // Image is wider than target aspect -> trim left/right
      w = aspectRatio / imgAspect;
      h = 1;
    } else {
      // Image is taller -> trim top/bottom
      w = 1;
      h = imgAspect / aspectRatio;
    }
    onChange(
      clampCropRect({
        x: (1 - w) / 2,
        y: (1 - h) / 2,
        width: w,
        height: h,
      })
    );
  };

  const cropPx = computeCropPixels(origWidth, origHeight, crop);
  const cropped = isCropped(crop);

  return (
    <div className="space-y-2">
      {/* Quick aspect ratio & reset controls */}
      <div className="flex items-center justify-between gap-2 flex-wrap text-[11px]">
        <div className="flex items-center gap-1">
          <span className="text-[10px] font-medium mr-1" style={{ color: 'var(--ide-text-muted)' }}>
            Crop Preset:
          </span>
          {[
            { label: 'Full', ratio: null },
            { label: '1:1', ratio: 1 },
            { label: '4:3', ratio: 4 / 3 },
            { label: '16:9', ratio: 16 / 9 },
          ].map((preset) => (
            <button
              key={preset.label}
              type="button"
              onClick={() => applyAspectPreset(preset.ratio)}
              className="px-2 py-0.5 rounded border text-[10px] font-medium hover:bg-blue-500/10 cursor-pointer"
              style={{ borderColor: 'var(--ide-border)' }}
            >
              {preset.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <span className="font-mono text-[10px]" style={{ color: 'var(--ide-text-muted)' }}>
            Selection: {cropPx.sw} × {cropPx.sh} px
          </span>
          {cropped && (
            <button
              type="button"
              onClick={() => onChange({ ...FULL_CROP })}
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
        className="rounded-lg border p-2 flex items-center justify-center overflow-hidden select-none"
        style={{
          backgroundColor: 'var(--ide-surface-alt)',
          borderColor: 'var(--ide-border)',
          minHeight: '180px',
        }}
      >
        <div ref={frameRef} className="relative inline-block leading-none touch-none">
          <img
            src={src}
            alt="Crop source"
            draggable={false}
            className="block max-w-full max-h-[220px] object-contain pointer-events-none select-none"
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
        Drag the blue corner handles to crop, or drag inside the box to reposition.
      </p>
    </div>
  );
};
