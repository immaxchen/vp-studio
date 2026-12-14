import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Sparkles,
  AlertTriangle,
  ArrowRight,
  Image as ImageIcon,
  Volume2,
  Check,
  X,
  Ban,
  Crop,
  Eye,
  Loader2,
  RotateCcw,
  Sliders,
} from 'lucide-react';
import {
  AUDIO_QUALITY_LIST,
  AudioOptimizeOptions,
  AudioQualityPresetId,
  computeCropPixels,
  computeSavingsStats,
  formatDuration,
  ImageOptimizeOptions,
  ImageOutputFormat,
  isCropped,
  MIN_IMAGE_DIMENSION,
  OptimizationCandidate,
  OptimizedMediaResult,
  renderOptimizedAudio,
  renderOptimizedImage,
} from '../utils/mediaOptimizer';
import { canFitInStorage, formatByteSize, StorageBreakdown } from '../utils/storageQuota';
import { AudioTrimWaveform } from './AudioTrimWaveform';
import { ImageCropEditor } from './ImageCropEditor';

interface MediaOptimizeModalProps {
  candidate: OptimizationCandidate | null;
  storageBreakdown: StorageBreakdown;
  replacedStorageBytes?: number;
  targetLabel: string;
  queueInfo?: { current: number; total: number } | null;
  blockIfOverLimit?: boolean;
  onAcceptOptimized: (result: OptimizedMediaResult) => void;
  onKeepOriginal: () => void;
  onCancel: () => void;
}

export const MediaOptimizeModal: React.FC<MediaOptimizeModalProps> = ({
  candidate,
  storageBreakdown,
  replacedStorageBytes = 0,
  targetLabel,
  queueInfo,
  blockIfOverLimit = true,
  onAcceptOptimized,
  onKeepOriginal,
  onCancel,
}) => {
  const [confirmingDecline, setConfirmingDecline] = useState(false);

  // Live optimized result updated whenever user tweaks options
  const [liveOptimized, setLiveOptimized] = useState<OptimizedMediaResult | null>(null);
  const [isReencoding, setIsReencoding] = useState(false);
  const [hasUserEdited, setHasUserEdited] = useState(false);

  // Image editor state
  const [imageViewMode, setImageViewMode] = useState<'preview' | 'crop'>('preview');
  const [compareOriginalImage, setCompareOriginalImage] = useState(false);
  const [imageOpts, setImageOpts] = useState<ImageOptimizeOptions | null>(null);

  // Audio editor state
  const [audioOpts, setAudioOpts] = useState<AudioOptimizeOptions | null>(null);
  const [audioPreviewSource, setAudioPreviewSource] = useState<'optimized' | 'original'>('optimized');

  const encodeSeqRef = useRef(0);
  const initializedCandidateRef = useRef<OptimizationCandidate | null>(null);

  // Reset state whenever a new candidate arrives
  useEffect(() => {
    setConfirmingDecline(false);
    setCompareOriginalImage(false);
    setImageViewMode('preview');
    setAudioPreviewSource('optimized');
    setIsReencoding(false);
    setHasUserEdited(false);

    if (!candidate) {
      setLiveOptimized(null);
      setImageOpts(null);
      setAudioOpts(null);
      initializedCandidateRef.current = null;
      return;
    }

    initializedCandidateRef.current = candidate;
    setLiveOptimized(candidate.optimized);

    if (candidate.imageSession) {
      setImageOpts({
        ...candidate.imageSession.initialOptions,
        crop: { ...candidate.imageSession.initialOptions.crop },
      });
      setAudioOpts(null);
    } else if (candidate.audioSession) {
      setAudioOpts({ ...candidate.audioSession.initialOptions });
      setImageOpts(null);
    } else {
      setImageOpts(null);
      setAudioOpts(null);
    }
  }, [candidate]);

  // Debounced live re-render for Image options
  useEffect(() => {
    if (!candidate?.imageSession || !imageOpts) return;
    // Skip redundant encode right on initial mount when options equal initialOptions
    const init = candidate.imageSession.initialOptions;
    const isInitialMatch =
      initializedCandidateRef.current === candidate &&
      imageOpts.maxDimension === init.maxDimension &&
      imageOpts.quality === init.quality &&
      imageOpts.format === init.format &&
      imageOpts.crop.x === init.crop.x &&
      imageOpts.crop.y === init.crop.y &&
      imageOpts.crop.width === init.crop.width &&
      imageOpts.crop.height === init.crop.height;

    if (isInitialMatch) {
      setLiveOptimized(candidate.optimized);
      setHasUserEdited(false);
      return;
    }

    setHasUserEdited(true);
    const timer = window.setTimeout(() => {
      const next = renderOptimizedImage(candidate.imageSession!.source, imageOpts);
      setLiveOptimized(next);
    }, 90);

    return () => window.clearTimeout(timer);
  }, [candidate, imageOpts]);

  // Debounced live re-encode for Audio options (with cancellation guard)
  useEffect(() => {
    if (!candidate?.audioSession || !audioOpts) return;
    const init = candidate.audioSession.initialOptions;
    const isInitialMatch =
      initializedCandidateRef.current === candidate &&
      audioOpts.qualityId === init.qualityId &&
      Math.abs(audioOpts.startSec - init.startSec) < 0.01 &&
      Math.abs(audioOpts.endSec - init.endSec) < 0.01;

    if (isInitialMatch) {
      setLiveOptimized(candidate.optimized);
      setIsReencoding(false);
      setHasUserEdited(false);
      return;
    }

    setHasUserEdited(true);
    const seq = ++encodeSeqRef.current;
    const signal = { cancelled: false };
    setIsReencoding(true);

    const timer = window.setTimeout(async () => {
      try {
        const result = await renderOptimizedAudio(
          candidate.audioSession!.source,
          audioOpts,
          signal
        );
        if (!signal.cancelled && seq === encodeSeqRef.current) {
          if (result) setLiveOptimized(result);
          setIsReencoding(false);
        }
      } catch {
        if (!signal.cancelled && seq === encodeSeqRef.current) {
          setIsReencoding(false);
        }
      }
    }, 240);

    return () => {
      signal.cancelled = true;
      window.clearTimeout(timer);
    };
  }, [candidate, audioOpts]);

  // Build smart dimension presets for images
  const imagePresets = useMemo(() => {
    if (!candidate?.imageSession || !imageOpts) return [];
    const { source } = candidate.imageSession;
    const cropPx = computeCropPixels(source.origWidth, source.origHeight, imageOpts.crop);
    const croppedMax = Math.max(MIN_IMAGE_DIMENSION, cropPx.sw, cropPx.sh);

    const list: Array<{ label: string; value: number; isRecommended?: boolean; title?: string }> = [];
    const seen = new Set<number>();

    const addPreset = (label: string, rawVal: number, isRecommended = false, title?: string) => {
      const clamped = Math.max(MIN_IMAGE_DIMENSION, Math.min(croppedMax, Math.round(rawVal)));
      if (seen.has(clamped)) return;
      seen.add(clamped);
      list.push({ label, value: clamped, isRecommended, title });
    };

    const recDim = Math.min(croppedMax, source.recommendedMaxDim);
    const formHint = source.formHint;
    const formDesc = formHint
      ? `Recommended for form (${formHint.width}×${formHint.height})`
      : 'Recommended size';
    addPreset(`Form (${recDim}px)`, recDim, true, formDesc);

    if (formHint?.controlWidth && formHint?.controlHeight) {
      const ctrlDim = Math.max(formHint.controlWidth, formHint.controlHeight);
      if (ctrlDim >= MIN_IMAGE_DIMENSION && ctrlDim < recDim) {
        addPreset(
          `Control (${Math.round(ctrlDim)}px)`,
          ctrlDim,
          false,
          `Fits Image control (${formHint.controlWidth}×${formHint.controlHeight})`
        );
      }
    }

    if (croppedMax > 320) addPreset('Small (320px)', 320);
    if (croppedMax > 800 && Math.abs(800 - recDim) > 80) addPreset('Medium (800px)', 800);
    if (croppedMax > 1024 && Math.abs(1024 - recDim) > 80) addPreset('HD (1024px)', 1024);
    if (croppedMax > recDim) addPreset(`Original (${croppedMax}px)`, croppedMax);

    return list;
  }, [candidate, imageOpts]);

  if (!candidate || !liveOptimized) return null;

  const { savedBytes, savedPercent } = computeSavingsStats(
    candidate.original.size,
    liveOptimized.size
  );

  const origFit = canFitInStorage(
    storageBreakdown,
    candidate.original.storageBytes,
    replacedStorageBytes
  );
  const optFit = canFitInStorage(
    storageBreakdown,
    liveOptimized.storageBytes,
    replacedStorageBytes
  );

  const canKeepOriginal = !blockIfOverLimit || origFit.fits;
  const canUseOptimized = !isReencoding && (!blockIfOverLimit || optFit.fits);
  const isImage = candidate.kind === 'image';
  const isUsingAsIsDefault = !candidate.needsOptimization && !hasUserEdited;

  const imgSource = candidate.imageSession?.source;
  const croppedMaxDim =
    imgSource && imageOpts
      ? Math.max(
          MIN_IMAGE_DIMENSION,
          computeCropPixels(imgSource.origWidth, imgSource.origHeight, imageOpts.crop).sw,
          computeCropPixels(imgSource.origWidth, imgSource.origHeight, imageOpts.crop).sh
        )
      : 1024;

  const handleResetRecommended = () => {
    if (candidate.imageSession) {
      setImageOpts({
        ...candidate.imageSession.initialOptions,
        crop: { ...candidate.imageSession.initialOptions.crop },
      });
    } else if (candidate.audioSession) {
      setAudioOpts({ ...candidate.audioSession.initialOptions });
    }
  };

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center bg-black/60 backdrop-blur-[1px] p-3"
      onKeyDown={(e) => {
        if (e.key === 'Escape') onCancel();
      }}
    >
      <div
        className="w-full max-w-2xl max-h-[92vh] rounded-xl shadow-2xl border flex flex-col overflow-hidden"
        style={{
          backgroundColor: 'var(--ide-surface)',
          borderColor: 'var(--ide-border)',
          color: 'var(--ide-text)',
        }}
      >
        {/* Header */}
        <div
          className="px-4 py-2.5 border-b flex items-center justify-between gap-2 flex-shrink-0"
          style={{
            backgroundColor: 'var(--ide-surface-alt)',
            borderColor: 'var(--ide-border-subtle)',
          }}
        >
          <div className="flex items-center gap-2 min-w-0">
            <span className="w-7 h-7 rounded-lg bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 flex items-center justify-center flex-shrink-0">
              <Sparkles className="w-4 h-4" />
            </span>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h3 className="font-semibold text-sm truncate">
                  {candidate.needsOptimization
                    ? `Optimize ${isImage ? 'Image' : 'Audio'} to Save Space`
                    : `Prepare ${isImage ? 'Image' : 'Audio'} (Crop / Trim / Preview)`}
                </h3>
                {queueInfo && queueInfo.total > 1 && (
                  <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-blue-500/15 text-blue-600 dark:text-blue-400 font-semibold flex-shrink-0">
                    {queueInfo.current} / {queueInfo.total}
                  </span>
                )}
              </div>
              <p className="text-[11px]" style={{ color: 'var(--ide-text-muted)' }}>
                {candidate.needsOptimization
                  ? `${targetLabel} • Space-saving defaults pre-selected (${formatByteSize(storageBreakdown.limitBytes)} limit)`
                  : `${targetLabel} • Already compact — upload as-is or ${isImage ? 'crop / resize' : 'trim / compress'} below`}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={handleResetRecommended}
              title="Reset to recommended defaults"
              className="px-2 py-1 rounded border text-[11px] inline-flex items-center gap-1 hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
              style={{ borderColor: 'var(--ide-border)' }}
            >
              <RotateCcw className="w-3 h-3" />
              <span className="hidden sm:inline">Defaults</span>
            </button>
            <button
              type="button"
              onClick={onCancel}
              title="Cancel upload"
              className="p-1 rounded hover:bg-black/10 dark:hover:bg-white/10 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Scrollable Body */}
        <div className="p-4 space-y-3.5 text-xs overflow-y-auto flex-1 min-h-0">
          {/* Compact Before -> After comparison cards */}
          <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-stretch gap-2">
            {/* Original Card */}
            <div
              className={`min-w-0 overflow-hidden px-3 py-2 rounded-lg border space-y-1 ${
                !origFit.fits ? 'border-red-400 bg-red-50/50 dark:bg-red-500/10' : ''
              }`}
              style={
                origFit.fits
                  ? {
                      backgroundColor: 'var(--ide-surface-alt)',
                      borderColor: 'var(--ide-border)',
                    }
                  : undefined
              }
            >
              <div className="flex items-center justify-between gap-1 min-w-0">
                <span className="text-[10px] font-semibold uppercase tracking-wide flex-shrink-0" style={{ color: 'var(--ide-text-muted)' }}>
                  Original
                </span>
                {!origFit.fits ? (
                  <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-red-500 text-white flex-shrink-0">
                    Exceeds Limit
                  </span>
                ) : candidate.original.durationSec !== undefined ? (
                  <span className="font-mono text-[10px] flex-shrink-0" style={{ color: 'var(--ide-text-muted)' }}>
                    {formatDuration(candidate.original.durationSec, true)}
                  </span>
                ) : null}
              </div>

              <div className="flex items-baseline justify-between gap-2 min-w-0">
                <span className="text-sm font-bold whitespace-nowrap flex-shrink-0">
                  {formatByteSize(candidate.original.size)}
                </span>
                <span
                  className="font-mono text-[10px] truncate min-w-0"
                  title={candidate.original.name}
                  style={{ color: 'var(--ide-text-muted)' }}
                >
                  {candidate.original.name}
                </span>
              </div>

              <div className="text-[10px] flex items-center justify-between gap-2 min-w-0" style={{ color: 'var(--ide-text-muted)' }}>
                <span className="truncate min-w-0" title={candidate.original.formatInfo}>
                  {candidate.original.formatInfo ||
                    (candidate.original.width && candidate.original.height
                      ? `${candidate.original.width}×${candidate.original.height} px`
                      : candidate.original.mimeType)}
                </span>
                <span className="whitespace-nowrap flex-shrink-0">
                  Space: {Math.round(origFit.projectedPercent)}%
                </span>
              </div>
            </div>

            <div className="flex items-center justify-center flex-shrink-0">
              <ArrowRight className="w-4 h-4 text-emerald-500" />
            </div>

            {/* Optimized Card */}
            <div
              className={`min-w-0 overflow-hidden px-3 py-2 rounded-lg border-2 space-y-1 ${
                !optFit.fits
                  ? 'border-red-500/70 bg-red-500/5'
                  : isUsingAsIsDefault
                    ? 'border-blue-500/60 bg-blue-500/5'
                    : 'border-emerald-500/70 bg-emerald-500/5'
              }`}
            >
              <div className="flex items-center justify-between gap-1 min-w-0">
                <span
                  className={`text-[10px] font-semibold uppercase tracking-wide flex-shrink-0 ${
                    isUsingAsIsDefault
                      ? 'text-blue-700 dark:text-blue-400'
                      : 'text-emerald-700 dark:text-emerald-400'
                  }`}
                >
                  {isUsingAsIsDefault ? 'Ready As-Is' : 'Optimized Output'}
                </span>
                {isReencoding ? (
                  <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-blue-600 dark:text-blue-400 flex-shrink-0">
                    <Loader2 className="w-3 h-3 animate-spin" />
                    <span>Updating...</span>
                  </span>
                ) : isUsingAsIsDefault ? (
                  <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded-full bg-blue-600 text-white flex-shrink-0">
                    No Change Needed
                  </span>
                ) : savedBytes > 0 ? (
                  <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-emerald-600 text-white flex-shrink-0">
                    -{savedPercent}%
                  </span>
                ) : (
                  <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded-full bg-amber-500 text-white flex-shrink-0">
                    {savedBytes === 0 ? 'Same size' : `+${Math.abs(savedPercent)}%`}
                  </span>
                )}
              </div>

              <div className="flex items-baseline justify-between gap-2 min-w-0">
                <span
                  className={`text-sm font-bold whitespace-nowrap flex-shrink-0 ${
                    isUsingAsIsDefault
                      ? 'text-blue-700 dark:text-blue-400'
                      : 'text-emerald-700 dark:text-emerald-400'
                  }`}
                >
                  {formatByteSize(liveOptimized.size)}
                </span>
                <span
                  className="font-mono text-[10px] truncate min-w-0"
                  title={liveOptimized.name}
                  style={{ color: 'var(--ide-text-muted)' }}
                >
                  {liveOptimized.name}
                </span>
              </div>

              <div className="text-[10px] flex items-center justify-between gap-2 min-w-0" style={{ color: 'var(--ide-text-muted)' }}>
                <span className="truncate min-w-0" title={liveOptimized.summary}>
                  {liveOptimized.summary}
                </span>
                <span
                  className={`whitespace-nowrap flex-shrink-0 ${
                    !optFit.fits ? 'text-red-600 dark:text-red-400 font-semibold' : ''
                  }`}
                >
                  Space: {Math.round(optFit.projectedPercent)}%
                </span>
              </div>
            </div>
          </div>

          {/* ================= IMAGE INTERACTIVE EDITOR ================= */}
          {isImage && imgSource && imageOpts && (
            <div className="space-y-3">
              {/* Preview / Crop View Switcher */}
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div
                  className="inline-flex items-center rounded-md border p-0.5 text-[11px]"
                  style={{
                    borderColor: 'var(--ide-border)',
                    backgroundColor: 'var(--ide-surface-alt)',
                  }}
                >
                  <button
                    type="button"
                    onClick={() => setImageViewMode('preview')}
                    className={`px-2.5 py-1 rounded flex items-center gap-1 font-medium cursor-pointer ${
                      imageViewMode === 'preview' ? 'bg-blue-600 text-white' : ''
                    }`}
                  >
                    <Eye className="w-3.5 h-3.5" />
                    <span>Preview Output</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setImageViewMode('crop')}
                    className={`px-2.5 py-1 rounded flex items-center gap-1 font-medium cursor-pointer ${
                      imageViewMode === 'crop' ? 'bg-blue-600 text-white' : ''
                    }`}
                  >
                    <Crop className="w-3.5 h-3.5" />
                    <span>
                      Crop Image{isCropped(imageOpts.crop) ? ' •' : ''}
                    </span>
                  </button>
                </div>

                {imageViewMode === 'preview' && !isUsingAsIsDefault && (
                  <button
                    type="button"
                    onPointerDown={(e) => {
                      e.preventDefault();
                      try {
                        e.currentTarget.setPointerCapture(e.pointerId);
                      } catch {
                        // ignore if synthetic pointer
                      }
                      setCompareOriginalImage(true);
                    }}
                    onPointerUp={(e) => {
                      try {
                        if (e.currentTarget.hasPointerCapture(e.pointerId)) {
                          e.currentTarget.releasePointerCapture(e.pointerId);
                        }
                      } catch {
                        // ignore
                      }
                      setCompareOriginalImage(false);
                    }}
                    onPointerCancel={() => setCompareOriginalImage(false)}
                    onLostPointerCapture={() => setCompareOriginalImage(false)}
                    className={`min-w-[162px] text-center px-2.5 py-1 rounded border text-[11px] font-medium select-none cursor-pointer transition-colors ${
                      compareOriginalImage
                        ? 'bg-amber-500/15 border-amber-500 text-amber-800 dark:text-amber-300'
                        : 'hover:bg-black/5 dark:hover:bg-white/10'
                    }`}
                    style={
                      !compareOriginalImage
                        ? { borderColor: 'var(--ide-border)', color: 'var(--ide-text-muted)' }
                        : undefined
                    }
                  >
                    {compareOriginalImage ? 'Showing Original' : 'Hold to Compare Original'}
                  </button>
                )}
              </div>

              {/* Image Preview OR Interactive Crop Canvas */}
              {imageViewMode === 'preview' ? (
                <div
                  className="relative h-[244px] rounded-lg border p-3 flex items-center justify-center overflow-hidden"
                  style={{
                    borderColor: 'var(--ide-border)',
                    backgroundImage:
                      'linear-gradient(45deg, rgba(148,163,184,0.16) 25%, transparent 25%), linear-gradient(-45deg, rgba(148,163,184,0.16) 25%, transparent 25%), linear-gradient(45deg, transparent 75%, rgba(148,163,184,0.16) 75%), linear-gradient(-45deg, transparent 75%, rgba(148,163,184,0.16) 75%)',
                    backgroundSize: '16px 16px',
                    backgroundPosition: '0 0, 0 8px, 8px -8px, -8px 0px',
                  }}
                >
                  <img
                    src={compareOriginalImage ? candidate.original.dataUrl : liveOptimized.dataUrl}
                    alt="Image optimization preview"
                    className="max-w-full max-h-[218px] object-contain rounded shadow-xs"
                  />
                  <span className="absolute bottom-2 right-2 px-2 py-0.5 rounded bg-black/65 text-white font-mono text-[10px]">
                    {compareOriginalImage
                      ? `Original • ${candidate.original.width}×${candidate.original.height} • ${formatByteSize(candidate.original.size)}`
                      : `Preview • ${liveOptimized.width}×${liveOptimized.height} • ${formatByteSize(liveOptimized.size)}`}
                  </span>
                </div>
              ) : (
                <ImageCropEditor
                  src={candidate.original.dataUrl}
                  origWidth={imgSource.origWidth}
                  origHeight={imgSource.origHeight}
                  crop={imageOpts.crop}
                  onChange={(nextCrop) =>
                    setImageOpts((prev) => (prev ? { ...prev, crop: nextCrop } : prev))
                  }
                />
              )}

              {/* Image Settings Panel: Dimension, Quality, Format */}
              <div
                className="p-3 rounded-lg border space-y-3"
                style={{
                  backgroundColor: 'var(--ide-surface-alt)',
                  borderColor: 'var(--ide-border-subtle)',
                }}
              >
                <div className="flex items-center gap-1.5 text-[11px] font-semibold">
                  <Sliders className="w-3.5 h-3.5 text-blue-500" />
                  <span>Image Settings</span>
                </div>

                {/* 1. Image Dimension (Form-aware) */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2 text-[11px]">
                    <span className="font-medium">
                      Max Size{' '}
                      <span className="font-normal" style={{ color: 'var(--ide-text-muted)' }}>
                        (Output: {liveOptimized.width} × {liveOptimized.height} px)
                      </span>
                    </span>
                    <span className="font-mono font-semibold text-blue-600 dark:text-blue-400">
                      {Math.min(imageOpts.maxDimension, croppedMaxDim)} px
                    </span>
                  </div>
                  <input
                    type="range"
                    min={MIN_IMAGE_DIMENSION}
                    max={croppedMaxDim}
                    step={8}
                    value={Math.min(imageOpts.maxDimension, croppedMaxDim)}
                    onChange={(e) =>
                      setImageOpts((prev) =>
                        prev ? { ...prev, maxDimension: Number(e.target.value) } : prev
                      )
                    }
                    className="w-full accent-blue-600 cursor-pointer"
                  />
                  <div className="flex items-center gap-1.5 flex-wrap">
                    {imagePresets.map((p) => {
                      const active =
                        Math.abs(Math.min(imageOpts.maxDimension, croppedMaxDim) - p.value) <= 4;
                      return (
                        <button
                          key={p.label}
                          type="button"
                          title={p.title}
                          onClick={() =>
                            setImageOpts((prev) =>
                              prev ? { ...prev, maxDimension: p.value } : prev
                            )
                          }
                          className={`px-2 py-0.5 rounded-full text-[10px] font-medium border cursor-pointer transition-colors ${
                            active
                              ? 'bg-blue-600 text-white border-blue-600'
                              : 'hover:bg-blue-500/10'
                          }`}
                          style={!active ? { borderColor: 'var(--ide-border)' } : undefined}
                        >
                          {p.label}
                          {p.isRecommended ? ' ★' : ''}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* 2. Quality Slider + Format Picker */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t" style={{ borderColor: 'var(--ide-border-subtle)' }}>
                  {/* Compression Quality */}
                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="font-medium">Compression Quality</span>
                      <span className="font-mono font-semibold">
                        {imageOpts.format === 'image/png'
                          ? 'Lossless'
                          : `${Math.round(imageOpts.quality * 100)}%`}
                      </span>
                    </div>
                    <input
                      type="range"
                      min={30}
                      max={95}
                      step={5}
                      disabled={imageOpts.format === 'image/png'}
                      value={Math.round(imageOpts.quality * 100)}
                      onChange={(e) =>
                        setImageOpts((prev) =>
                          prev ? { ...prev, quality: Number(e.target.value) / 100 } : prev
                        )
                      }
                      className="w-full accent-emerald-600 cursor-pointer disabled:opacity-40"
                    />
                    <div className="flex justify-between text-[10px]" style={{ color: 'var(--ide-text-muted)' }}>
                      <span>Smaller file</span>
                      <span>Recommended (65%)</span>
                      <span>Sharper</span>
                    </div>
                  </div>

                  {/* Output Format */}
                  <div className="space-y-1">
                    <div className="text-[11px] font-medium">Output Format</div>
                    <div className="flex items-center gap-1.5">
                      {(
                        [
                          { id: 'image/jpeg', label: 'JPG', hint: 'Smallest for photos' },
                          ...(imgSource.supportsWebp
                            ? [{ id: 'image/webp', label: 'WebP', hint: 'Small + keeps transparency' }]
                            : []),
                          { id: 'image/png', label: 'PNG', hint: 'Lossless (larger)' },
                        ] as Array<{ id: ImageOutputFormat; label: string; hint: string }>
                      ).map((fmt) => {
                        const active = imageOpts.format === fmt.id;
                        return (
                          <button
                            key={fmt.id}
                            type="button"
                            title={fmt.hint}
                            onClick={() =>
                              setImageOpts((prev) => (prev ? { ...prev, format: fmt.id } : prev))
                            }
                            className={`flex-1 py-1 px-2 rounded border text-[11px] font-semibold cursor-pointer ${
                              active
                                ? 'bg-emerald-600 text-white border-emerald-600'
                                : 'hover:bg-black/5 dark:hover:bg-white/10'
                            }`}
                            style={!active ? { borderColor: 'var(--ide-border)' } : undefined}
                          >
                            {fmt.label}
                          </button>
                        );
                      })}
                    </div>
                    {imgSource.hasAlpha && imageOpts.format === 'image/jpeg' && (
                      <div className="text-[10px] text-amber-600 dark:text-amber-400">
                        Transparent background will be filled white in JPG (use WebP to keep transparency).
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* ================= AUDIO INTERACTIVE EDITOR ================= */}
          {!isImage && candidate.audioSession && audioOpts && (
            <div className="space-y-3">
              {/* Waveform & Start/End Trimmer */}
              <div
                className="p-3 rounded-lg border space-y-3"
                style={{
                  backgroundColor: 'var(--ide-surface-alt)',
                  borderColor: 'var(--ide-border-subtle)',
                }}
              >
                <AudioTrimWaveform
                  peaks={candidate.audioSession.source.peaks}
                  durationSec={candidate.audioSession.source.durationSec}
                  startSec={audioOpts.startSec}
                  endSec={audioOpts.endSec}
                  onChange={(nextStart, nextEnd) =>
                    setAudioOpts((prev) =>
                      prev ? { ...prev, startSec: nextStart, endSec: nextEnd } : prev
                    )
                  }
                />

                {/* MP3 Quality Preset Picker */}
                <div className="space-y-1.5 pt-2 border-t" style={{ borderColor: 'var(--ide-border-subtle)' }}>
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="font-semibold">MP3 Compression Quality</span>
                    <span className="text-[10px]" style={{ color: 'var(--ide-text-muted)' }}>
                      Lower bitrate = much smaller file
                    </span>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                    {AUDIO_QUALITY_LIST.map((preset) => {
                      const active = audioOpts.qualityId === preset.id;
                      const isRec = preset.id === '48k';
                      return (
                        <button
                          key={preset.id}
                          type="button"
                          title={preset.description}
                          onClick={() =>
                            setAudioOpts((prev) =>
                              prev ? { ...prev, qualityId: preset.id as AudioQualityPresetId } : prev
                            )
                          }
                          className={`p-2 rounded-lg border text-left transition-colors cursor-pointer ${
                            active
                              ? 'bg-emerald-600 text-white border-emerald-600'
                              : 'hover:bg-black/5 dark:hover:bg-white/10'
                          }`}
                          style={!active ? { borderColor: 'var(--ide-border)' } : undefined}
                        >
                          <div className="font-semibold text-[11px] flex items-center justify-between">
                            <span>{preset.shortLabel}</span>
                            {isRec && (
                              <span
                                className={`text-[9px] px-1 rounded ${
                                  active
                                    ? 'bg-white/20 text-white'
                                    : 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                                }`}
                              >
                                Rec
                              </span>
                            )}
                          </div>
                          <div
                            className={`text-[10px] mt-0.5 ${
                              active ? 'text-emerald-100' : 'opacity-65'
                            }`}
                          >
                            {preset.channels === 1 ? 'Mono' : 'Stereo'} • {preset.sampleRate / 1000} kHz
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Live Audio Preview Player */}
              <div
                className="p-3 rounded-lg border space-y-2"
                style={{
                  backgroundColor: 'var(--ide-surface-alt)',
                  borderColor: 'var(--ide-border-subtle)',
                }}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 font-semibold text-[11px]">
                    <Volume2 className="w-3.5 h-3.5 text-amber-500" />
                    <span>Audio Preview</span>
                    {isReencoding && (
                      <span className="inline-flex items-center gap-1 text-[10px] font-normal text-blue-600 dark:text-blue-400">
                        <Loader2 className="w-3 h-3 animate-spin" />
                        <span>Encoding MP3...</span>
                      </span>
                    )}
                  </div>

                  <div
                    className="inline-flex rounded border p-0.5 text-[10px]"
                    style={{ borderColor: 'var(--ide-border)' }}
                  >
                    <button
                      type="button"
                      onClick={() => setAudioPreviewSource('optimized')}
                      className={`px-2 py-0.5 rounded font-medium cursor-pointer ${
                        audioPreviewSource === 'optimized' ? 'bg-emerald-600 text-white' : ''
                      }`}
                    >
                      Optimized MP3
                    </button>
                    <button
                      type="button"
                      onClick={() => setAudioPreviewSource('original')}
                      className={`px-2 py-0.5 rounded font-medium cursor-pointer ${
                        audioPreviewSource === 'original' ? 'bg-slate-600 text-white' : ''
                      }`}
                    >
                      Original
                    </button>
                  </div>
                </div>

                <audio
                  key={
                    audioPreviewSource === 'optimized'
                      ? liveOptimized.dataUrl.slice(0, 80) + liveOptimized.size
                      : 'orig'
                  }
                  controls
                  src={
                    audioPreviewSource === 'optimized'
                      ? liveOptimized.dataUrl
                      : candidate.original.dataUrl
                  }
                  className="w-full h-9"
                />
              </div>
            </div>
          )}

          {/* Fallback preview if no interactive session attached */}
          {!candidate.imageSession && !candidate.audioSession && (
            <div
              className="p-2.5 rounded-lg border flex items-center gap-3"
              style={{
                backgroundColor: 'var(--ide-surface-alt)',
                borderColor: 'var(--ide-border-subtle)',
              }}
            >
              {isImage ? (
                <ImageIcon className="w-5 h-5 text-pink-500 flex-shrink-0" />
              ) : (
                <Volume2 className="w-5 h-5 text-amber-500 flex-shrink-0" />
              )}
              <span>{liveOptimized.summary}</span>
            </div>
          )}

          {/* Warnings / Status Banner */}
          {!isReencoding && !canUseOptimized ? (
            <div className="p-3 rounded-lg bg-red-50 text-red-800 border border-red-200 dark:bg-red-500/15 dark:text-red-200 dark:border-red-500/40 flex items-start gap-2">
              <Ban className="w-4 h-4 flex-shrink-0 mt-0.5 text-red-500" />
              <div>
                <strong>Still too large for remaining save space!</strong> Current output needs{' '}
                <strong>{formatByteSize(liveOptimized.storageBytes)}</strong> in storage, but only{' '}
                <strong>{formatByteSize(storageBreakdown.remainingBytes + replacedStorageBytes)}</strong> is available. Try lowering the quality,{' '}
                {isImage ? 'reducing the image size / cropping' : 'trimming the audio clip'}, or deleting unused resources.
              </div>
            </div>
          ) : !canKeepOriginal ? (
            <div className="p-2.5 rounded-lg bg-amber-50 text-amber-900 border border-amber-300 dark:bg-amber-500/15 dark:text-amber-200 dark:border-amber-500/40 flex items-start gap-2 text-[11px]">
              <AlertTriangle className="w-4 h-4 flex-shrink-0 mt-0.5 text-amber-500" />
              <div>
                <strong>Original file exceeds remaining save space!</strong> Original needs{' '}
                <strong>{formatByteSize(candidate.original.storageBytes)}</strong>, but only{' '}
                <strong>{formatByteSize(storageBreakdown.remainingBytes + replacedStorageBytes)}</strong> is left. Use <strong>Optimize &amp; Upload</strong> so your project can still be saved.
              </div>
            </div>
          ) : isUsingAsIsDefault ? (
            <div className="p-2.5 rounded-lg bg-blue-50 text-blue-900 border border-blue-200 dark:bg-blue-500/15 dark:text-blue-200 dark:border-blue-500/40 flex items-start gap-2 text-[11px]">
              <Check className="w-3.5 h-3.5 flex-shrink-0 mt-0.5 text-blue-500" />
              <span>
                <strong>Already compact — no optimization needed!</strong> Click <strong>Upload As-Is</strong> to keep the original untouched, or use the{' '}
                {isImage ? 'crop, size, and quality controls' : 'trim and quality controls'} above to customize it.
              </span>
            </div>
          ) : !candidate.needsOptimization ? null : confirmingDecline ? (
            <div className="p-3 rounded-lg bg-red-50 text-red-900 border border-red-300 dark:bg-red-500/15 dark:text-red-200 dark:border-red-500/40">
              <div className="flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 flex-shrink-0 mt-0.5 text-red-500" />
                <div>
                  <strong>Warning — Risk of Running Out of Space!</strong>
                  <p className="mt-0.5 leading-relaxed">
                    Keeping the original file ({formatByteSize(candidate.original.size)}) will bring your browser save space to{' '}
                    <strong>{Math.round(origFit.projectedPercent)}% full</strong>. Large unoptimized files can quickly fill up browser storage and prevent saving your project later.
                  </p>
                </div>
              </div>
            </div>
          ) : (
            <div className="p-2 rounded-lg bg-amber-50 text-amber-900 border border-amber-200 dark:bg-amber-500/15 dark:text-amber-200 dark:border-amber-500/40 flex items-start gap-2 text-[11px]">
              <AlertTriangle className="w-3.5 h-3.5 flex-shrink-0 mt-0.5 text-amber-500" />
              <span>
                Declining optimization keeps the larger original file, which uses more save space and may cause your project to run out of storage sooner.
              </span>
            </div>
          )}
        </div>

        {/* Footer Actions */}
        <div
          className="px-4 py-2.5 border-t flex items-center justify-between gap-2 flex-wrap flex-shrink-0"
          style={{
            backgroundColor: 'var(--ide-surface-alt)',
            borderColor: 'var(--ide-border-subtle)',
          }}
        >
          <button
            type="button"
            onClick={onCancel}
            className="px-3 py-1.5 rounded-md border text-xs font-medium hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
            style={{ borderColor: 'var(--ide-border)' }}
          >
            Cancel
          </button>

          <div className="flex items-center gap-2">
            {isUsingAsIsDefault ? (
              <button
                type="button"
                onClick={onKeepOriginal}
                disabled={!canKeepOriginal}
                className="px-3.5 py-1.5 rounded-md bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
              >
                <Check className="w-3.5 h-3.5" />
                <span>Upload As-Is ({formatByteSize(candidate.original.size)})</span>
              </button>
            ) : !candidate.needsOptimization ? (
              <>
                <button
                  type="button"
                  onClick={onKeepOriginal}
                  disabled={!canKeepOriginal}
                  className="px-3 py-1.5 rounded-md border text-xs font-medium hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                  style={{ borderColor: 'var(--ide-border)' }}
                >
                  Upload Original ({formatByteSize(candidate.original.size)})
                </button>
                <button
                  type="button"
                  onClick={() => onAcceptOptimized(liveOptimized)}
                  disabled={!canUseOptimized}
                  className="px-3.5 py-1.5 rounded-md bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  {isReencoding ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Check className="w-3.5 h-3.5" />
                  )}
                  <span>Apply &amp; Upload ({formatByteSize(liveOptimized.size)})</span>
                </button>
              </>
            ) : confirmingDecline ? (
              <>
                <button
                  type="button"
                  onClick={onKeepOriginal}
                  className="px-3 py-1.5 rounded-md border border-red-400 text-red-700 dark:text-red-300 hover:bg-red-500/10 text-xs font-semibold cursor-pointer"
                >
                  Yes, Keep Original Anyway
                </button>
                <button
                  type="button"
                  onClick={() => onAcceptOptimized(liveOptimized)}
                  disabled={!canUseOptimized}
                  className="px-3.5 py-1.5 rounded-md bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  <Check className="w-3.5 h-3.5" />
                  <span>Optimize Instead ({formatByteSize(liveOptimized.size)})</span>
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => setConfirmingDecline(true)}
                  disabled={!canKeepOriginal}
                  title={
                    canKeepOriginal
                      ? 'Keep original file without shrinking (uses more save space)'
                      : 'Original file exceeds remaining save space'
                  }
                  className="px-3 py-1.5 rounded-md border text-xs font-medium hover:bg-amber-500/10 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                  style={{ borderColor: 'var(--ide-border)' }}
                >
                  Keep Original ({formatByteSize(candidate.original.size)})
                </button>
                <button
                  type="button"
                  onClick={() => onAcceptOptimized(liveOptimized)}
                  disabled={!canUseOptimized}
                  className="px-3.5 py-1.5 rounded-md bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  {isReencoding ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Check className="w-3.5 h-3.5" />
                  )}
                  <span>Optimize &amp; Upload ({formatByteSize(liveOptimized.size)})</span>
                </button>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
