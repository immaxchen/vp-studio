import React, { useRef } from 'react';
import { RotateCcw, Scissors } from 'lucide-react';
import { formatDuration, MIN_AUDIO_CLIP_SECONDS } from '../utils/mediaOptimizer';

interface AudioTrimWaveformProps {
  peaks: number[];
  durationSec: number;
  startSec: number;
  endSec: number;
  onChange: (nextStart: number, nextEnd: number) => void;
}

export const AudioTrimWaveform: React.FC<AudioTrimWaveformProps> = ({
  peaks,
  durationSec,
  startSec,
  endSec,
  onChange,
}) => {
  const trackRef = useRef<HTMLDivElement>(null);

  const safeDuration = Math.max(MIN_AUDIO_CLIP_SECONDS, durationSec);
  const startPct = Math.max(0, Math.min(100, (startSec / safeDuration) * 100));
  const endPct = Math.max(startPct, Math.min(100, (endSec / safeDuration) * 100));
  const isTrimmed = startSec > 0.05 || endSec < safeDuration - 0.05;

  const startHandleDrag = (which: 'start' | 'end', e: React.PointerEvent) => {
    e.preventDefault();
    e.stopPropagation();
    const track = trackRef.current;
    if (!track) return;
    const rect = track.getBoundingClientRect();
    if (rect.width <= 0) return;

    const updateFromClientX = (clientX: number) => {
      const frac = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
      const sec = Math.round(frac * safeDuration * 10) / 10;
      if (which === 'start') {
        const clamped = Math.max(0, Math.min(endSec - MIN_AUDIO_CLIP_SECONDS, sec));
        onChange(clamped, endSec);
      } else {
        const clamped = Math.min(safeDuration, Math.max(startSec + MIN_AUDIO_CLIP_SECONDS, sec));
        onChange(startSec, clamped);
      }
    };

    const onMove = (ev: PointerEvent) => updateFromClientX(ev.clientX);
    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  const handleStartInput = (raw: string) => {
    const val = Number(raw);
    if (!Number.isFinite(val)) return;
    const clamped = Math.max(0, Math.min(endSec - MIN_AUDIO_CLIP_SECONDS, val));
    onChange(Math.round(clamped * 10) / 10, endSec);
  };

  const handleEndInput = (raw: string) => {
    const val = Number(raw);
    if (!Number.isFinite(val)) return;
    const clamped = Math.min(safeDuration, Math.max(startSec + MIN_AUDIO_CLIP_SECONDS, val));
    onChange(startSec, Math.round(clamped * 10) / 10);
  };

  return (
    <div className="space-y-2">
      {/* Header row */}
      <div className="flex items-center justify-between gap-2 text-[11px]">
        <span className="inline-flex items-center gap-1 font-semibold">
          <Scissors className="w-3.5 h-3.5 text-amber-500" />
          <span>Trim Audio Range</span>
        </span>
        <div className="flex items-center gap-2">
          <span className="font-mono text-[10px]" style={{ color: 'var(--ide-text-muted)' }}>
            Clip: <strong>{formatDuration(Math.max(0, endSec - startSec), true)}</strong> / {formatDuration(safeDuration, true)}
          </span>
          {isTrimmed && (
            <button
              type="button"
              onClick={() => onChange(0, safeDuration)}
              className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded border text-[10px] hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
              style={{ borderColor: 'var(--ide-border)' }}
            >
              <RotateCcw className="w-2.5 h-2.5" />
              <span>Full Clip</span>
            </button>
          )}
        </div>
      </div>

      {/* Interactive Waveform Track */}
      <div
        ref={trackRef}
        className="relative h-20 rounded-lg border overflow-hidden select-none touch-none flex items-center px-1"
        style={{
          backgroundColor: 'var(--ide-surface-alt)',
          borderColor: 'var(--ide-border)',
        }}
      >
        {/* Amplitude Bars */}
        <div className="w-full h-14 flex items-center gap-[1.5px] pointer-events-none">
          {(peaks.length > 0 ? peaks : Array.from({ length: 64 }, () => 0.35)).map((p, idx, arr) => {
            const barPct = ((idx + 0.5) / arr.length) * 100;
            const inRange = barPct >= startPct && barPct <= endPct;
            return (
              <div
                key={idx}
                className={`flex-1 rounded-full transition-colors ${
                  inRange ? 'bg-amber-500 dark:bg-amber-400' : 'bg-slate-300 dark:bg-slate-600/70'
                }`}
                style={{ height: `${Math.max(10, Math.round(p * 100))}%` }}
              />
            );
          })}
        </div>

        {/* Left trimmed-out dim region */}
        <div
          className="absolute left-0 top-0 bottom-0 bg-black/25 dark:bg-black/45 pointer-events-none"
          style={{ width: `${startPct}%` }}
        />
        {/* Right trimmed-out dim region */}
        <div
          className="absolute right-0 top-0 bottom-0 bg-black/25 dark:bg-black/45 pointer-events-none"
          style={{ width: `${Math.max(0, 100 - endPct)}%` }}
        />

        {/* Selected active border */}
        <div
          className="absolute top-0 bottom-0 border-y-2 border-amber-500 pointer-events-none"
          style={{
            left: `${startPct}%`,
            width: `${Math.max(0, endPct - startPct)}%`,
          }}
        />

        {/* Start Trim Handle */}
        <div
          role="slider"
          aria-label="Trim start time"
          aria-valuemin={0}
          aria-valuemax={safeDuration}
          aria-valuenow={startSec}
          onPointerDown={(e) => startHandleDrag('start', e)}
          className="absolute top-0 bottom-0 w-3.5 -ml-1.5 bg-amber-500 hover:bg-amber-600 cursor-ew-resize flex items-center justify-center shadow"
          style={{ left: `${startPct}%` }}
          title={`Start: ${formatDuration(startSec, true)}`}
        >
          <span className="w-0.5 h-5 rounded-full bg-white/90" />
        </div>

        {/* End Trim Handle */}
        <div
          role="slider"
          aria-label="Trim end time"
          aria-valuemin={0}
          aria-valuemax={safeDuration}
          aria-valuenow={endSec}
          onPointerDown={(e) => startHandleDrag('end', e)}
          className="absolute top-0 bottom-0 w-3.5 -ml-2 bg-amber-500 hover:bg-amber-600 cursor-ew-resize flex items-center justify-center shadow"
          style={{ left: `${endPct}%` }}
          title={`End: ${formatDuration(endSec, true)}`}
        >
          <span className="w-0.5 h-5 rounded-full bg-white/90" />
        </div>
      </div>

      {/* Precise Start / End Time Inputs */}
      <div className="grid grid-cols-2 gap-3">
        <label className="flex items-center justify-between gap-2 text-[11px]">
          <span style={{ color: 'var(--ide-text-muted)' }}>Start (sec)</span>
          <div className="flex items-center gap-1.5">
            <input
              type="number"
              min={0}
              max={Math.max(0, Number((endSec - MIN_AUDIO_CLIP_SECONDS).toFixed(1)))}
              step={0.1}
              value={Number(startSec.toFixed(1))}
              onChange={(e) => handleStartInput(e.target.value)}
              className="w-20 px-1.5 py-0.5 text-xs font-mono rounded border outline-none text-right"
              style={{
                backgroundColor: 'var(--ide-surface)',
                borderColor: 'var(--ide-border)',
                color: 'var(--ide-text)',
              }}
            />
            <span className="font-mono text-[10px] w-10" style={{ color: 'var(--ide-text-muted)' }}>
              {formatDuration(startSec, true)}
            </span>
          </div>
        </label>

        <label className="flex items-center justify-between gap-2 text-[11px]">
          <span style={{ color: 'var(--ide-text-muted)' }}>End (sec)</span>
          <div className="flex items-center gap-1.5">
            <input
              type="number"
              min={Number((startSec + MIN_AUDIO_CLIP_SECONDS).toFixed(1))}
              max={Number(safeDuration.toFixed(1))}
              step={0.1}
              value={Number(endSec.toFixed(1))}
              onChange={(e) => handleEndInput(e.target.value)}
              className="w-20 px-1.5 py-0.5 text-xs font-mono rounded border outline-none text-right"
              style={{
                backgroundColor: 'var(--ide-surface)',
                borderColor: 'var(--ide-border)',
                color: 'var(--ide-text)',
              }}
            />
            <span className="font-mono text-[10px] w-10" style={{ color: 'var(--ide-text-muted)' }}>
              {formatDuration(endSec, true)}
            </span>
          </div>
        </label>
      </div>
    </div>
  );
};
