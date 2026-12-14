import {
  estimateBase64DataUrlBytes,
  estimateDataUrlDecodedBytes,
  estimateResourceStorageBytes,
} from './storageQuota';

/** Default optimization settings for images and audio. */
export const DEFAULT_IMAGE_QUALITY = 0.65; // Space-saving default quality (65%)
export const MIN_IMAGE_DIMENSION = 64;
const DEFAULT_FALLBACK_FORM_MAX_DIM = 640;
export const MIN_AUDIO_CLIP_SECONDS = 0.2;

/** Minimum savings to consider optimization recommended when original already fits in storage. */
const MIN_SAVINGS_RATIO = 0.1;
const MIN_SAVINGS_BYTES = 5 * 1024;

export interface FormDimensionHint {
  width: number;
  height: number;
  name?: string;
  controlWidth?: number;
  controlHeight?: number;
}

export interface MediaAssetPayload {
  name: string;
  mimeType: string;
  size: number;
  storageBytes: number;
  dataUrl: string;
  width?: number;
  height?: number;
  durationSec?: number;
  formatInfo?: string;
}

/** Normalized crop rectangle in [0, 1] relative to the original image dimensions. */
export interface ImageCropRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export type ImageOutputFormat = 'image/jpeg' | 'image/webp' | 'image/png';

export interface ImageOptimizeOptions {
  maxDimension: number;
  quality: number; // 0.30 .. 0.95
  format: ImageOutputFormat;
  crop: ImageCropRect;
}

export type AudioQualityPresetId = '32k' | '48k' | '64k' | '96k';

export interface AudioQualityPreset {
  id: AudioQualityPresetId;
  label: string;
  shortLabel: string;
  description: string;
  sampleRate: 44100 | 32000 | 22050;
  channels: 1 | 2;
  kbps: 32 | 48 | 64 | 96;
}

export const AUDIO_QUALITY_PRESETS: Record<AudioQualityPresetId, AudioQualityPreset> = {
  '32k': {
    id: '32k',
    label: '32 kbps (Tiny)',
    shortLabel: '32 kbps',
    description: 'Smallest file — great for voice & short SFX (22 kHz mono)',
    sampleRate: 22050,
    channels: 1,
    kbps: 32,
  },
  '48k': {
    id: '48k',
    label: '48 kbps (Recommended)',
    shortLabel: '48 kbps',
    description: 'Space-saver default — compact & clear (22 kHz mono)',
    sampleRate: 22050,
    channels: 1,
    kbps: 48,
  },
  '64k': {
    id: '64k',
    label: '64 kbps (Balanced)',
    shortLabel: '64 kbps',
    description: 'Clearer music & sound effects (32 kHz mono)',
    sampleRate: 32000,
    channels: 1,
    kbps: 64,
  },
  '96k': {
    id: '96k',
    label: '96 kbps (High)',
    shortLabel: '96 kbps',
    description: 'High quality stereo music (44 kHz)',
    sampleRate: 44100,
    channels: 2,
    kbps: 96,
  },
};

export const AUDIO_QUALITY_LIST: AudioQualityPreset[] = [
  AUDIO_QUALITY_PRESETS['32k'],
  AUDIO_QUALITY_PRESETS['48k'],
  AUDIO_QUALITY_PRESETS['64k'],
  AUDIO_QUALITY_PRESETS['96k'],
];

export interface AudioOptimizeOptions {
  qualityId: AudioQualityPresetId;
  startSec: number;
  endSec: number;
}

export interface ImageSourceHandle {
  img: HTMLImageElement;
  origWidth: number;
  origHeight: number;
  hasAlpha: boolean;
  supportsWebp: boolean;
  original: MediaAssetPayload;
  formHint?: FormDimensionHint;
  recommendedMaxDim: number;
}

export interface AudioSourceHandle {
  buffer: AudioBuffer;
  durationSec: number;
  peaks: number[]; // Normalized 0..1 waveform bars
  original: MediaAssetPayload;
}

export interface OptimizedMediaResult extends MediaAssetPayload {
  summary: string;
}

export interface OptimizationCandidate {
  kind: 'image' | 'audio';
  /** True when auto-optimization meaningfully shrinks the file or is needed to fit storage. */
  needsOptimization: boolean;
  original: MediaAssetPayload;
  optimized: OptimizedMediaResult;
  savedBytes: number;
  savedPercent: number;
  imageSession?: {
    source: ImageSourceHandle;
    initialOptions: ImageOptimizeOptions;
  };
  audioSession?: {
    source: AudioSourceHandle;
    initialOptions: AudioOptimizeOptions;
  };
}

export type PreparedUploadResult =
  | { kind: 'direct'; file: MediaAssetPayload }
  | { kind: 'optimize-prompt'; candidate: OptimizationCandidate };

export const FULL_CROP: ImageCropRect = { x: 0, y: 0, width: 1, height: 1 };

export function replaceFileExtension(filename: string, newExtWithDot: string): string {
  const trimmed = filename.trim() || 'file';
  const dot = trimmed.lastIndexOf('.');
  if (dot <= 0) return `${trimmed}${newExtWithDot}`;
  return `${trimmed.slice(0, dot)}${newExtWithDot}`;
}

export function isOptimizableImage(file: { name: string; type: string }): boolean {
  const mime = (file.type || '').toLowerCase();
  const name = (file.name || '').toLowerCase();
  // Never rasterize SVG vectors or potentially animated GIFs
  if (mime === 'image/svg+xml' || name.endsWith('.svg')) return false;
  if (mime === 'image/gif' || name.endsWith('.gif')) return false;
  return (
    mime.startsWith('image/') ||
    /\.(png|jpe?g|webp|bmp|avif|tiff?)$/i.test(name)
  );
}

export function isOptimizableAudio(file: { name: string; type: string }): boolean {
  const mime = (file.type || '').toLowerCase();
  const name = (file.name || '').toLowerCase();
  return (
    mime.startsWith('audio/') ||
    /\.(wav|mp3|ogg|m4a|aac|flac|webm|opus)$/i.test(name)
  );
}

export function clampCropRect(crop: ImageCropRect): ImageCropRect {
  const minFrac = 0.05;
  const x = Math.max(0, Math.min(1 - minFrac, crop.x));
  const y = Math.max(0, Math.min(1 - minFrac, crop.y));
  const width = Math.max(minFrac, Math.min(1 - x, crop.width));
  const height = Math.max(minFrac, Math.min(1 - y, crop.height));
  return { x, y, width, height };
}

export function isCropped(crop: ImageCropRect): boolean {
  return (
    crop.x > 0.005 ||
    crop.y > 0.005 ||
    crop.width < 0.995 ||
    crop.height < 0.995
  );
}

export function computeCropPixels(
  origWidth: number,
  origHeight: number,
  crop: ImageCropRect
): { sx: number; sy: number; sw: number; sh: number } {
  const safe = clampCropRect(crop);
  const sx = Math.max(0, Math.min(origWidth - 1, Math.round(safe.x * origWidth)));
  const sy = Math.max(0, Math.min(origHeight - 1, Math.round(safe.y * origHeight)));
  const sw = Math.max(1, Math.min(origWidth - sx, Math.round(safe.width * origWidth)));
  const sh = Math.max(1, Math.min(origHeight - sy, Math.round(safe.height * origHeight)));
  return { sx, sy, sw, sh };
}

/**
 * Computes a centered normalized crop rectangle matching `targetPixelAspect` (width / height)
 * inside an image of `origWidth × origHeight`.
 */
export function computeAspectCropRect(
  origWidth: number,
  origHeight: number,
  targetPixelAspect: number
): ImageCropRect {
  if (origWidth <= 0 || origHeight <= 0 || targetPixelAspect <= 0) {
    return { ...FULL_CROP };
  }
  const imgAspect = origWidth / origHeight;
  let w = 1;
  let h = 1;
  if (imgAspect > targetPixelAspect) {
    w = targetPixelAspect / imgAspect;
    h = 1;
  } else {
    w = 1;
    h = imgAspect / targetPixelAspect;
  }
  return clampCropRect({
    x: (1 - w) / 2,
    y: (1 - h) / 2,
    width: w,
    height: h,
  });
}

export type CropCornerHandle = 'nw' | 'ne' | 'sw' | 'se';

/**
 * Resizes a normalized crop rect when dragging a corner handle.
 * When `lockedPixelAspect` is provided, keeps `(width * origWidth) / (height * origHeight)`
 * strictly equal to `lockedPixelAspect` while anchoring the opposite corner within `[0, 1]`.
 */
export function resizeCropRect(
  initial: ImageCropRect,
  handle: CropCornerHandle,
  dx: number,
  dy: number,
  origWidth: number,
  origHeight: number,
  lockedPixelAspect: number | null,
  preferHorizontal?: boolean
): ImageCropRect {
  const minFrac = 0.08;

  if (!lockedPixelAspect || lockedPixelAspect <= 0 || origWidth <= 0 || origHeight <= 0) {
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

    return clampCropRect({
      x: left,
      y: top,
      width: right - left,
      height: bottom - top,
    });
  }

  // Normalized ratio: w / h = lockedPixelAspect / (origWidth / origHeight)
  const imgAspect = origWidth / origHeight;
  const normRatio = lockedPixelAspect / imgAspect;

  // Anchor opposite corner
  const anchorX = handle === 'nw' || handle === 'sw' ? initial.x + initial.width : initial.x;
  const anchorY = handle === 'nw' || handle === 'ne' ? initial.y + initial.height : initial.y;

  const maxW = handle === 'nw' || handle === 'sw' ? anchorX : 1 - anchorX;
  const maxH = handle === 'nw' || handle === 'ne' ? anchorY : 1 - anchorY;
  const limitW = Math.min(maxW, maxH * normRatio);

  const minW = Math.min(limitW, Math.max(minFrac, minFrac * normRatio));

  const rawW =
    handle === 'nw' || handle === 'sw' ? initial.width - dx : initial.width + dx;
  const rawH =
    handle === 'nw' || handle === 'ne' ? initial.height - dy : initial.height + dy;

  const useH =
    preferHorizontal !== undefined
      ? !preferHorizontal
      : Math.abs(dy) > Math.abs(dx);

  let nextW = useH ? rawH * normRatio : rawW;
  nextW = Math.max(minW, Math.min(limitW, nextW));
  const nextH = nextW / normRatio;

  const nextX = handle === 'nw' || handle === 'sw' ? anchorX - nextW : anchorX;
  const nextY = handle === 'nw' || handle === 'ne' ? anchorY - nextH : anchorY;

  return {
    x: Math.max(0, Math.min(1 - nextW, nextX)),
    y: Math.max(0, Math.min(1 - nextH, nextY)),
    width: nextW,
    height: nextH,
  };
}

export function computeTargetDimensions(
  width: number,
  height: number,
  maxDim: number
): { width: number; height: number; resized: boolean } {
  if (width <= 0 || height <= 0) return { width, height, resized: false };
  const clampedMax = Math.max(MIN_IMAGE_DIMENSION, Math.round(maxDim));
  const longest = Math.max(width, height);
  if (longest <= clampedMax) {
    return { width, height, resized: false };
  }
  const scale = clampedMax / longest;
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
    resized: true,
  };
}

/**
 * Computes the recommended max dimension for an image based on the current Form size,
 * clamped safely so it never upscales past the original image.
 */
export function computeRecommendedImageMaxDim(
  origWidth: number,
  origHeight: number,
  formHint?: FormDimensionHint
): number {
  const origLongest = Math.max(1, origWidth, origHeight);
  const formLongest =
    formHint && formHint.width > 0 && formHint.height > 0
      ? Math.max(formHint.width, formHint.height)
      : DEFAULT_FALLBACK_FORM_MAX_DIM;
  const targetFromForm = Math.max(240, Math.min(1200, Math.round(formLongest)));
  return Math.min(origLongest, targetFromForm);
}

/**
 * Picks a space-saving default MP3 quality preset immediately (48 kbps mono by default,
 * stepping down to 32 kbps if needed to fit remaining storage).
 */
export function chooseRecommendedAudioQuality(
  durationSec: number,
  remainingStorageBytes: number
): AudioQualityPresetId {
  const safeDuration = Math.max(1, durationSec);
  const defaultPreset = AUDIO_QUALITY_PRESETS['48k'];
  if (remainingStorageBytes > 0) {
    const approxRaw48k = (safeDuration * defaultPreset.kbps * 1000) / 8;
    const approxStorage48k = estimateBase64DataUrlBytes(approxRaw48k, 'audio/mpeg') + 128;
    if (approxStorage48k > remainingStorageBytes) {
      return '32k';
    }
  }
  return '48k';
}

export function formatDuration(seconds: number, showTenths = false): string {
  const safe = Math.max(0, seconds);
  if (showTenths) {
    const mins = Math.floor(safe / 60);
    const secs = safe - mins * 60;
    const secStr = secs.toFixed(1).padStart(4, '0');
    return `${mins}:${secStr}`;
  }
  const total = Math.round(safe);
  const mins = Math.floor(total / 60);
  const secs = total % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

export function computeSavingsStats(originalBytes: number, optimizedBytes: number): {
  savedBytes: number;
  savedPercent: number;
} {
  const savedBytes = originalBytes - optimizedBytes;
  const savedPercent = originalBytes > 0 ? Math.round((savedBytes / originalBytes) * 100) : 0;
  return { savedBytes, savedPercent };
}

// Standard IJG Annex K luminance quantization table (used to estimate JPEG quality %)
const IJG_LUMA_QUANT = [
  16, 11, 10, 16, 24, 40, 51, 61, 12, 12, 14, 19, 26, 58, 60, 55,
  14, 13, 16, 24, 40, 57, 69, 56, 14, 17, 22, 29, 51, 87, 80, 62,
  18, 22, 37, 56, 68, 109, 103, 77, 24, 35, 55, 64, 81, 104, 113, 92,
  49, 64, 78, 87, 103, 121, 120, 101, 72, 92, 95, 98, 112, 100, 103, 99,
];

/**
 * Estimates JPEG compression quality (1..100) from the luminance DQT table if present.
 */
export function estimateJpegQualityFromBytes(bytes: Uint8Array): number | null {
  if (bytes.length < 4 || bytes[0] !== 0xff || bytes[1] !== 0xd8) return null;
  let pos = 2;
  const limit = Math.min(bytes.length, 65536);
  while (pos + 4 < limit) {
    if (bytes[pos] !== 0xff) {
      pos++;
      continue;
    }
    const marker = bytes[pos + 1];
    pos += 2;
    if (marker === 0xd9 || marker === 0xda) break; // EOI or SOS
    if (marker === 0x00 || (marker >= 0xd0 && marker <= 0xd8)) continue;
    if (pos + 2 > limit) break;
    const segLen = (bytes[pos] << 8) | bytes[pos + 1];
    if (segLen < 2 || pos + segLen > bytes.length) break;

    if (marker === 0xdb) {
      // DQT segment
      let qPos = pos + 2;
      const qEnd = pos + segLen;
      while (qPos < qEnd) {
        const pqTq = bytes[qPos++];
        const precision = pqTq >> 4;
        const tableId = pqTq & 0x0f;
        const tableBytes = precision === 0 ? 64 : 128;
        if (qPos + tableBytes > qEnd) break;
        if (tableId === 0 && precision === 0) {
          let ratioSum = 0;
          for (let i = 0; i < 64; i++) {
            ratioSum += (bytes[qPos + i] * 100) / IJG_LUMA_QUANT[i];
          }
          const avgScale = ratioSum / 64;
          const q = avgScale <= 100 ? Math.round(100 - avgScale / 2) : Math.round(5000 / avgScale);
          return Math.max(1, Math.min(100, q));
        }
        qPos += tableBytes;
      }
    }
    pos += segLen;
  }
  return null;
}

/**
 * Parses the first MP3 frame header to extract exact bitrate (kbps) and sample rate (Hz).
 */
export function parseMp3HeaderInfo(
  bytes: Uint8Array
): { bitrateKbps: number; sampleRateHz: number; channels: 1 | 2 } | null {
  let i = 0;
  // Skip ID3v2 tag if present
  if (bytes.length > 10 && bytes[0] === 0x49 && bytes[1] === 0x44 && bytes[2] === 0x33) {
    const tagSize =
      ((bytes[6] & 0x7f) << 21) |
      ((bytes[7] & 0x7f) << 14) |
      ((bytes[8] & 0x7f) << 7) |
      (bytes[9] & 0x7f);
    i = 10 + tagSize;
  }

  const brV1L3 = [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320, 0];
  const brV2L3 = [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160, 0];
  const srV1 = [44100, 48000, 32000, 0];
  const srV2 = [22050, 24000, 16000, 0];
  const srV25 = [11025, 12000, 8000, 0];

  const scanLimit = Math.min(bytes.length - 4, i + 65536);
  while (i < scanLimit) {
    if (bytes[i] === 0xff && (bytes[i + 1] & 0xe0) === 0xe0) {
      const b1 = bytes[i + 1];
      const b2 = bytes[i + 2];
      const b3 = bytes[i + 3];
      const ver = (b1 >> 3) & 3;
      const layer = (b1 >> 1) & 3;
      const brIdx = (b2 >> 4) & 0x0f;
      const srIdx = (b2 >> 2) & 3;
      const chMode = (b3 >> 6) & 3;
      if (ver !== 1 && layer === 1 && brIdx > 0 && brIdx < 15 && srIdx < 3) {
        const bitrateKbps = ver === 3 ? brV1L3[brIdx] : brV2L3[brIdx];
        const sampleRateHz = ver === 3 ? srV1[srIdx] : ver === 2 ? srV2[srIdx] : srV25[srIdx];
        if (bitrateKbps > 0 && sampleRateHz > 0) {
          return {
            bitrateKbps,
            sampleRateHz,
            channels: chMode === 3 ? 1 : 2,
          };
        }
      }
    }
    i++;
  }
  return null;
}

export function describeOriginalImageFormat(
  name: string,
  mimeType: string,
  hasAlpha: boolean,
  jpegQuality: number | null
): string {
  const mime = (mimeType || '').toLowerCase();
  const ext = (name.split('.').pop() || '').toLowerCase();
  if (mime.includes('jpeg') || ext === 'jpg' || ext === 'jpeg') {
    return jpegQuality !== null ? `JPG (~${jpegQuality}%)` : 'JPG (Lossy)';
  }
  if (mime.includes('png') || ext === 'png') {
    return hasAlpha ? 'PNG (Lossless, transparent)' : 'PNG (Lossless)';
  }
  if (mime.includes('webp') || ext === 'webp') {
    return hasAlpha ? 'WebP (transparent)' : 'WebP';
  }
  if (mime.includes('bmp') || ext === 'bmp') {
    return 'BMP (Uncompressed)';
  }
  if (mime.includes('avif') || ext === 'avif') {
    return 'AVIF';
  }
  return ext ? ext.toUpperCase() : 'Image';
}

export function describeOriginalAudioFormat(
  name: string,
  mimeType: string,
  fileSizeBytes: number,
  durationSec: number,
  channels: number,
  sampleRateHz: number,
  mp3Info?: { bitrateKbps: number; sampleRateHz: number; channels: 1 | 2 } | null
): string {
  const mime = (mimeType || '').toLowerCase();
  const ext = (name.split('.').pop() || '').toLowerCase();
  const chLabel = (mp3Info?.channels ?? channels) === 1 ? 'mono' : 'stereo';
  const srHz = mp3Info?.sampleRateHz ?? sampleRateHz;
  const srKhz = srHz > 0 ? `${Number((srHz / 1000).toFixed(1))} kHz` : '';

  const avgKbps =
    durationSec > 0 ? Math.max(8, Math.round((fileSizeBytes * 8) / (durationSec * 1000))) : 0;

  if (mime.includes('wav') || ext === 'wav') {
    return `WAV PCM ${chLabel}${srKhz ? ` • ${srKhz}` : ''}`;
  }
  if (mime.includes('mpeg') || ext === 'mp3') {
    const kbps = mp3Info?.bitrateKbps ?? avgKbps;
    return `MP3 ${kbps > 0 ? `${kbps} kbps ` : ''}${chLabel}${srKhz ? ` • ${srKhz}` : ''}`;
  }
  const fmt =
    mime.includes('ogg') || ext === 'ogg'
      ? 'OGG'
      : mime.includes('flac') || ext === 'flac'
        ? 'FLAC'
        : mime.includes('mp4') || ext === 'm4a'
          ? 'M4A'
          : ext
            ? ext.toUpperCase()
            : 'Audio';
  return `${fmt} ${avgKbps > 0 ? `~${avgKbps} kbps ` : ''}${chLabel}${srKhz ? ` • ${srKhz}` : ''}`;
}

function readBlobAsDataURL(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') resolve(reader.result);
      else reject(new Error('Failed to read file as Data URL.'));
    };
    reader.onerror = () => reject(reader.error || new Error('File read error.'));
    reader.readAsDataURL(blob);
  });
}

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Failed to decode image.'));
    img.src = src;
  });
}

function canvasHasTransparency(ctx: CanvasRenderingContext2D, width: number, height: number): boolean {
  try {
    const data = ctx.getImageData(0, 0, width, height).data;
    for (let i = 3; i < data.length; i += 4) {
      if (data[i] < 250) return true;
    }
    return false;
  } catch {
    return false;
  }
}

let cachedSupportsWebp: boolean | null = null;
function detectWebpEncodingSupport(): boolean {
  if (cachedSupportsWebp !== null) return cachedSupportsWebp;
  try {
    const c = document.createElement('canvas');
    c.width = 2;
    c.height = 2;
    cachedSupportsWebp = c.toDataURL('image/webp', 0.5).startsWith('data:image/webp');
  } catch {
    cachedSupportsWebp = false;
  }
  return cachedSupportsWebp;
}

function shouldOfferOptimization(
  originalBytes: number,
  optimizedBytes: number,
  originalStorageBytes: number,
  remainingStorageBytes: number
): boolean {
  if (optimizedBytes >= originalBytes) return false;
  const saved = originalBytes - optimizedBytes;
  const ratio = originalBytes > 0 ? saved / originalBytes : 0;
  if (originalStorageBytes > remainingStorageBytes) {
    return saved > 1024;
  }
  return ratio >= MIN_SAVINGS_RATIO && saved >= MIN_SAVINGS_BYTES;
}

/**
 * Re-renders an image synchronously from its cached HTMLImageElement handle using
 * user-selected crop, max dimension, quality, and output format.
 */
export function renderOptimizedImage(
  source: ImageSourceHandle,
  options: ImageOptimizeOptions
): OptimizedMediaResult {
  const { sx, sy, sw, sh } = computeCropPixels(source.origWidth, source.origHeight, options.crop);
  const target = computeTargetDimensions(sw, sh, options.maxDimension);

  const canvas = document.createElement('canvas');
  canvas.width = target.width;
  canvas.height = target.height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return { ...source.original, summary: 'Original image' };
  }

  let targetMime: ImageOutputFormat = options.format;
  if (targetMime === 'image/webp' && !source.supportsWebp) {
    targetMime = 'image/png';
  }

  if (targetMime === 'image/jpeg') {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, target.width, target.height);
  }
  ctx.drawImage(source.img, sx, sy, sw, sh, 0, 0, target.width, target.height);

  const clampedQuality = Math.max(0.25, Math.min(0.95, options.quality));
  const dataUrl =
    targetMime === 'image/png'
      ? canvas.toDataURL('image/png')
      : canvas.toDataURL(targetMime, clampedQuality);

  const decodedSize = estimateDataUrlDecodedBytes(dataUrl);
  const ext =
    targetMime === 'image/jpeg' ? '.jpg' : targetMime === 'image/webp' ? '.webp' : '.png';
  const nextName =
    targetMime === source.original.mimeType
      ? source.original.name
      : replaceFileExtension(source.original.name, ext);

  const storageBytes = estimateResourceStorageBytes({
    name: nextName,
    mimeType: targetMime,
    dataUrl,
  });

  const actions: string[] = [];
  if (isCropped(options.crop)) {
    actions.push(`cropped`);
  }
  if (target.width !== source.origWidth || target.height !== source.origHeight) {
    actions.push(`${target.width}×${target.height} px`);
  }
  const formatLabel =
    targetMime === 'image/jpeg'
      ? `JPG (${Math.round(clampedQuality * 100)}%)`
      : targetMime === 'image/webp'
        ? `WebP (${Math.round(clampedQuality * 100)}%)`
        : 'PNG';
  actions.push(formatLabel);

  return {
    name: nextName,
    mimeType: targetMime,
    size: decodedSize,
    storageBytes,
    dataUrl,
    width: target.width,
    height: target.height,
    summary: actions.join(' • ').replace(/^./, (c) => c.toUpperCase()),
  };
}

async function tryOptimizeImage(
  file: File,
  original: MediaAssetPayload,
  remainingStorageBytes: number,
  formHint?: FormDimensionHint
): Promise<OptimizationCandidate | null> {
  if (typeof document === 'undefined') return null;

  let img: HTMLImageElement;
  try {
    img = await loadImageElement(original.dataUrl);
  } catch {
    return null;
  }

  const origW = img.naturalWidth;
  const origH = img.naturalHeight;
  if (!origW || !origH) return null;

  original.width = origW;
  original.height = origH;

  const recommendedMaxDim = computeRecommendedImageMaxDim(origW, origH, formHint);

  // Probe alpha on a modest canvas size
  const probeDims = computeTargetDimensions(origW, origH, 384);
  const probeCanvas = document.createElement('canvas');
  probeCanvas.width = probeDims.width;
  probeCanvas.height = probeDims.height;
  const probeCtx = probeCanvas.getContext('2d', { willReadFrequently: true });
  if (!probeCtx) return null;
  probeCtx.drawImage(img, 0, 0, probeDims.width, probeDims.height);
  const hasAlpha =
    !/^image\/jpe?g$/i.test(original.mimeType) &&
    canvasHasTransparency(probeCtx, probeDims.width, probeDims.height);
  const supportsWebp = detectWebpEncodingSupport();

  let jpegQuality: number | null = null;
  if (/^image\/jpe?g$/i.test(original.mimeType) || /\.jpe?g$/i.test(original.name)) {
    try {
      const headBuf = await file.slice(0, 65536).arrayBuffer();
      jpegQuality = estimateJpegQualityFromBytes(new Uint8Array(headBuf));
    } catch {
      jpegQuality = null;
    }
  }
  original.formatInfo = `${origW}×${origH} px • ${describeOriginalImageFormat(
    original.name,
    original.mimeType,
    hasAlpha,
    jpegQuality
  )}`;

  const source: ImageSourceHandle = {
    img,
    origWidth: origW,
    origHeight: origH,
    hasAlpha,
    supportsWebp,
    original,
    formHint,
    recommendedMaxDim,
  };

  const defaultFormat: ImageOutputFormat = hasAlpha
    ? supportsWebp
      ? 'image/webp'
      : 'image/png'
    : 'image/jpeg';

  // Always start with space-saving quality (65%) & form-aware recommended dimension
  let chosenOptions: ImageOptimizeOptions = {
    maxDimension: recommendedMaxDim,
    quality: DEFAULT_IMAGE_QUALITY,
    format: defaultFormat,
    crop: { ...FULL_CROP },
  };

  let optimized = renderOptimizedImage(source, chosenOptions);

  // If even space-saving default still exceeds remaining space, step down gently so it fits
  if (remainingStorageBytes > 0 && optimized.storageBytes > remainingStorageBytes) {
    const fallbacks: Array<{ maxDim: number; quality: number }> = [
      { maxDim: Math.min(recommendedMaxDim, 480), quality: 0.55 },
      { maxDim: Math.min(recommendedMaxDim, 320), quality: 0.45 },
    ];
    for (const fb of fallbacks) {
      const nextOpts: ImageOptimizeOptions = {
        ...chosenOptions,
        maxDimension: fb.maxDim,
        quality: fb.quality,
      };
      const attempt = renderOptimizedImage(source, nextOpts);
      if (attempt.size < optimized.size) {
        chosenOptions = nextOpts;
        optimized = attempt;
      }
      if (optimized.storageBytes <= remainingStorageBytes) break;
    }
  }

  const needsOptimization = shouldOfferOptimization(
    original.size,
    optimized.size,
    original.storageBytes,
    remainingStorageBytes
  );

  if (!needsOptimization) {
    // Already compact: still open modal for preview/cropping, defaulting to no changes needed
    const origFmt: ImageOutputFormat =
      original.mimeType === 'image/png'
        ? 'image/png'
        : original.mimeType === 'image/webp' && supportsWebp
          ? 'image/webp'
          : 'image/jpeg';
    return {
      kind: 'image',
      needsOptimization: false,
      original,
      optimized: {
        ...original,
        summary: 'No changes needed (already compact)',
      },
      savedBytes: 0,
      savedPercent: 0,
      imageSession: {
        source,
        initialOptions: {
          maxDimension: Math.max(MIN_IMAGE_DIMENSION, origW, origH),
          quality: DEFAULT_IMAGE_QUALITY,
          format: origFmt,
          crop: { ...FULL_CROP },
        },
      },
    };
  }

  const { savedBytes, savedPercent } = computeSavingsStats(original.size, optimized.size);

  return {
    kind: 'image',
    needsOptimization: true,
    original,
    optimized,
    savedBytes,
    savedPercent,
    imageSession: {
      source,
      initialOptions: chosenOptions,
    },
  };
}

function float32ToInt16(channel: Float32Array): Int16Array {
  const out = new Int16Array(channel.length);
  for (let i = 0; i < channel.length; i++) {
    const clamped = Math.max(-1, Math.min(1, channel[i]));
    out[i] = clamped < 0 ? Math.round(clamped * 0x8000) : Math.round(clamped * 0x7fff);
  }
  return out;
}

export function extractWaveformPeaks(buffer: AudioBuffer, barCount = 96): number[] {
  const channel = buffer.getChannelData(0);
  if (channel.length === 0 || barCount <= 0) return [];
  const step = Math.max(1, Math.floor(channel.length / barCount));
  const raw: number[] = [];
  let maxPeak = 0.001;

  for (let b = 0; b < barCount; b++) {
    const start = b * step;
    const end = Math.min(channel.length, start + step);
    let peak = 0;
    // Sample stride keeps peak extraction instantaneous even on multi-minute tracks
    const stride = Math.max(1, Math.floor((end - start) / 64));
    for (let i = start; i < end; i += stride) {
      const abs = Math.abs(channel[i]);
      if (abs > peak) peak = abs;
    }
    raw.push(peak);
    if (peak > maxPeak) maxPeak = peak;
  }

  return raw.map((v) => Math.max(0.06, Math.min(1, v / maxPeak)));
}

/**
 * Re-encodes an audio file from its decoded AudioBuffer with user-selected
 * trim range [startSec, endSec] and MP3 quality preset.
 */
export async function renderOptimizedAudio(
  source: AudioSourceHandle,
  options: AudioOptimizeOptions,
  signal?: { cancelled: boolean }
): Promise<OptimizedMediaResult | null> {
  if (typeof window === 'undefined') return null;

  const OfflineCtx =
    window.OfflineAudioContext ||
    (window as unknown as { webkitOfflineAudioContext?: typeof OfflineAudioContext })
      .webkitOfflineAudioContext;
  if (!OfflineCtx) return null;

  const preset = AUDIO_QUALITY_PRESETS[options.qualityId] ?? AUDIO_QUALITY_PRESETS['48k'];
  const durationTotal = source.durationSec;
  const startSec = Math.max(0, Math.min(durationTotal - MIN_AUDIO_CLIP_SECONDS, options.startSec));
  const endSec = Math.max(
    startSec + MIN_AUDIO_CLIP_SECONDS,
    Math.min(durationTotal, options.endSec)
  );
  const clipDuration = Math.max(MIN_AUDIO_CLIP_SECONDS, endSec - startSec);
  const outChannels: 1 | 2 =
    preset.channels === 2 && source.buffer.numberOfChannels >= 2 ? 2 : 1;

  const frameCount = Math.max(1, Math.ceil(clipDuration * preset.sampleRate));
  const offline = new OfflineCtx(outChannels, frameCount, preset.sampleRate);
  const bufSource = offline.createBufferSource();
  bufSource.buffer = source.buffer;
  bufSource.connect(offline.destination);
  bufSource.start(0, startSec, clipDuration);

  let rendered: AudioBuffer;
  try {
    rendered = await offline.startRendering();
  } catch {
    return null;
  }
  if (signal?.cancelled) return null;

  const { Mp3Encoder } = await import('@breezystack/lamejs');
  if (signal?.cancelled) return null;

  const encoder = new Mp3Encoder(outChannels, preset.sampleRate, preset.kbps);
  const left = float32ToInt16(rendered.getChannelData(0));
  const right = outChannels === 2 ? float32ToInt16(rendered.getChannelData(1)) : undefined;

  const blockSize = 1152;
  const mp3Parts: Uint8Array<ArrayBuffer>[] = [];
  let blockIndex = 0;

  for (let i = 0; i < left.length; i += blockSize) {
    if (signal?.cancelled) return null;
    const leftChunk = left.subarray(i, i + blockSize);
    const encoded =
      outChannels === 2 && right
        ? encoder.encodeBuffer(leftChunk, right.subarray(i, i + blockSize))
        : encoder.encodeBuffer(leftChunk);
    if (encoded.length > 0) {
      mp3Parts.push(new Uint8Array(encoded));
    }
    blockIndex++;
    if (blockIndex % 120 === 0) {
      await new Promise((r) => setTimeout(r, 0));
    }
  }
  if (signal?.cancelled) return null;

  const flushed = encoder.flush();
  if (flushed.length > 0) {
    mp3Parts.push(new Uint8Array(flushed));
  }

  const mp3Blob = new Blob(mp3Parts, { type: 'audio/mpeg' });
  const mp3DataUrl = await readBlobAsDataURL(mp3Blob);
  if (signal?.cancelled) return null;

  const nextName = replaceFileExtension(source.original.name, '.mp3');
  const storageBytes = estimateResourceStorageBytes({
    name: nextName,
    mimeType: 'audio/mpeg',
    dataUrl: mp3DataUrl,
  });

  const isTrimmed = startSec > 0.05 || endSec < durationTotal - 0.05;
  const channelLabel = outChannels === 1 ? 'mono' : 'stereo';
  const parts: string[] = [`MP3 ${preset.kbps} kbps ${channelLabel}`];
  if (isTrimmed) {
    parts.push(`trimmed ${formatDuration(startSec, true)}–${formatDuration(endSec, true)}`);
  }

  return {
    name: nextName,
    mimeType: 'audio/mpeg',
    size: mp3Blob.size,
    storageBytes,
    dataUrl: mp3DataUrl,
    durationSec: clipDuration,
    summary: parts.join(' • '),
  };
}

async function tryOptimizeAudio(
  file: File,
  original: MediaAssetPayload,
  remainingStorageBytes: number
): Promise<OptimizationCandidate | null> {
  if (typeof window === 'undefined') return null;

  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return null;

  let decoded: AudioBuffer;
  let rawBytes: Uint8Array | null = null;
  const audioCtx = new AudioCtx();
  try {
    const arrayBuffer = await file.arrayBuffer();
    rawBytes = new Uint8Array(arrayBuffer.slice(0, Math.min(arrayBuffer.byteLength, 131072)));
    decoded = await audioCtx.decodeAudioData(arrayBuffer);
  } catch {
    return null;
  } finally {
    audioCtx.close().catch(() => {});
  }

  const durationSec = decoded.duration;
  if (!Number.isFinite(durationSec) || durationSec <= 0) return null;
  original.durationSec = durationSec;

  const isMp3 = original.mimeType.includes('mpeg') || /\.mp3$/i.test(original.name);
  const mp3Info = isMp3 && rawBytes ? parseMp3HeaderInfo(rawBytes) : null;
  original.formatInfo = describeOriginalAudioFormat(
    original.name,
    original.mimeType,
    file.size,
    durationSec,
    decoded.numberOfChannels,
    decoded.sampleRate,
    mp3Info
  );

  const source: AudioSourceHandle = {
    buffer: decoded,
    durationSec,
    peaks: extractWaveformPeaks(decoded, 96),
    original,
  };

  // Start immediately with space-saving preset (48k default, or 32k if needed for remaining space)
  const initialOptions: AudioOptimizeOptions = {
    qualityId: chooseRecommendedAudioQuality(durationSec, remainingStorageBytes),
    startSec: 0,
    endSec: durationSec,
  };

  const optimized = await renderOptimizedAudio(source, initialOptions);
  if (!optimized) return null;

  const needsOptimization = shouldOfferOptimization(
    original.size,
    optimized.size,
    original.storageBytes,
    remainingStorageBytes
  );

  if (!needsOptimization) {
    // Already compact: still open modal for waveform preview/trimming, defaulting to no changes needed
    return {
      kind: 'audio',
      needsOptimization: false,
      original,
      optimized: {
        ...original,
        summary: 'No changes needed (already compact)',
      },
      savedBytes: 0,
      savedPercent: 0,
      audioSession: {
        source,
        initialOptions,
      },
    };
  }

  const { savedBytes, savedPercent } = computeSavingsStats(original.size, optimized.size);

  return {
    kind: 'audio',
    needsOptimization: true,
    original,
    optimized,
    savedBytes,
    savedPercent,
    audioSession: {
      source,
      initialOptions,
    },
  };
}

/**
 * Reads an uploaded file for Project Resources and, if it's a raster image or audio file,
 * prepares an interactive optimization / crop / trim session with smart defaults.
 */
export async function inspectAndPrepareMediaUpload(
  file: File,
  options: {
    remainingStorageBytes: number;
    forceKind?: 'image' | 'audio';
    formHint?: FormDimensionHint;
  }
): Promise<PreparedUploadResult> {
  const dataUrl = await readBlobAsDataURL(file);
  const mimeType = file.type || 'application/octet-stream';
  const storageBytes = estimateResourceStorageBytes({ name: file.name, mimeType, dataUrl });

  const original: MediaAssetPayload = {
    name: file.name,
    mimeType,
    size: file.size,
    storageBytes,
    dataUrl,
  };

  if (options.forceKind === 'image' || (!options.forceKind && isOptimizableImage(file))) {
    if (isOptimizableImage(file)) {
      const candidate = await tryOptimizeImage(
        file,
        original,
        options.remainingStorageBytes,
        options.formHint
      );
      if (candidate) return { kind: 'optimize-prompt', candidate };
    }
    return { kind: 'direct', file: original };
  }

  if (options.forceKind === 'audio' || (!options.forceKind && isOptimizableAudio(file))) {
    if (isOptimizableAudio(file)) {
      const candidate = await tryOptimizeAudio(
        file,
        original,
        options.remainingStorageBytes
      );
      if (candidate) return { kind: 'optimize-prompt', candidate };
    }
    return { kind: 'direct', file: original };
  }

  return { kind: 'direct', file: original };
}
