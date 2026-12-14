import { describe, expect, it } from 'vitest';
import {
  chooseRecommendedAudioQuality,
  clampCropRect,
  computeAspectCropRect,
  computeCropPixels,
  computeRecommendedImageMaxDim,
  computeSavingsStats,
  computeTargetDimensions,
  DEFAULT_IMAGE_QUALITY,
  describeOriginalAudioFormat,
  describeOriginalImageFormat,
  formatDuration,
  FULL_CROP,
  isCropped,
  isOptimizableAudio,
  isOptimizableImage,
  replaceFileExtension,
  resizeCropRect,
} from './mediaOptimizer';

describe('mediaOptimizer helpers', () => {
  it('replaces file extensions cleanly', () => {
    expect(replaceFileExtension('photo.PNG', '.jpg')).toBe('photo.jpg');
    expect(replaceFileExtension('my.cool.song.wav', '.mp3')).toBe('my.cool.song.mp3');
    expect(replaceFileExtension('noext', '.jpg')).toBe('noext.jpg');
  });

  it('classifies optimizable images while preserving SVG and GIF', () => {
    expect(isOptimizableImage({ name: 'pic.png', type: 'image/png' })).toBe(true);
    expect(isOptimizableImage({ name: 'photo.jpeg', type: 'image/jpeg' })).toBe(true);
    expect(isOptimizableImage({ name: 'bitmap.bmp', type: 'image/bmp' })).toBe(true);
    expect(isOptimizableImage({ name: 'icon.svg', type: 'image/svg+xml' })).toBe(false);
    expect(isOptimizableImage({ name: 'dance.gif', type: 'image/gif' })).toBe(false);
    expect(isOptimizableImage({ name: 'data.csv', type: 'text/csv' })).toBe(false);
  });

  it('classifies optimizable audio files', () => {
    expect(isOptimizableAudio({ name: 'bgm.wav', type: 'audio/wav' })).toBe(true);
    expect(isOptimizableAudio({ name: 'clip.mp3', type: 'audio/mpeg' })).toBe(true);
    expect(isOptimizableAudio({ name: 'voice.m4a', type: '' })).toBe(true);
    expect(isOptimizableAudio({ name: 'notes.txt', type: 'text/plain' })).toBe(false);
  });

  it('downscales oversized dimensions proportionally without upscaling', () => {
    expect(computeTargetDimensions(4000, 3000, 560)).toEqual({
      width: 560,
      height: 420,
      resized: true,
    });
    expect(computeTargetDimensions(1000, 2000, 800)).toEqual({
      width: 400,
      height: 800,
      resized: true,
    });
    expect(computeTargetDimensions(480, 360, 560)).toEqual({
      width: 480,
      height: 360,
      resized: false,
    });
  });

  it('adapts recommended image size to the current form size and never upscales', () => {
    // Large photo on default 560x400 form -> recommends 560px
    expect(computeRecommendedImageMaxDim(4000, 3000, { width: 560, height: 400 })).toBe(560);
    // Large photo on larger 900x700 form -> recommends 900px
    expect(computeRecommendedImageMaxDim(4000, 3000, { width: 900, height: 700 })).toBe(900);
    // Small 300x200 image on 560x400 form -> never upscales past 300px
    expect(computeRecommendedImageMaxDim(300, 200, { width: 560, height: 400 })).toBe(300);
    // Default image quality is space-saving (< 0.75)
    expect(DEFAULT_IMAGE_QUALITY).toBeLessThanOrEqual(0.65);
  });

  it('defaults audio quality to space-saving 48k right away and steps down to 32k if needed', () => {
    // Even with plenty of remaining space, defaults straight to space-saving 48k
    expect(chooseRecommendedAudioQuality(20, 4_000_000)).toBe('48k');
    // When 48k would exceed remaining space, steps down to 32k
    expect(chooseRecommendedAudioQuality(60, 300_000)).toBe('32k');
  });

  it('clamps and converts normalized crop rectangles to pixel bounds', () => {
    expect(isCropped(FULL_CROP)).toBe(false);
    const half = { x: 0.25, y: 0.25, width: 0.5, height: 0.5 };
    expect(isCropped(half)).toBe(true);
    expect(computeCropPixels(1000, 800, half)).toEqual({
      sx: 250,
      sy: 200,
      sw: 500,
      sh: 400,
    });

    const outOfBounds = clampCropRect({ x: -0.5, y: 0.99, width: 2, height: 0.5 });
    expect(outOfBounds.x).toBeGreaterThanOrEqual(0);
    expect(outOfBounds.x + outOfBounds.width).toBeLessThanOrEqual(1);
    expect(outOfBounds.y + outOfBounds.height).toBeLessThanOrEqual(1);
  });

  it('computes centered aspect-ratio crop presets (Form, Control, 1:1) and locks ratio on all 4 corners', () => {
    // 1:1 crop inside 1600x800 image -> centered 800x800 square
    const sq = computeAspectCropRect(1600, 800, 1);
    const sqPx = computeCropPixels(1600, 800, sq);
    expect(sqPx.sw).toBe(800);
    expect(sqPx.sh).toBe(800);
    expect(sqPx.sx).toBe(400);

    // Form preset (560x400 -> 1.4 ratio) inside 1000x1000 square -> 1000x714
    const formCrop = computeAspectCropRect(1000, 1000, 560 / 400);
    const formPx = computeCropPixels(1000, 1000, formCrop);
    expect(formPx.sw).toBe(1000);
    expect(Math.abs(formPx.sw / formPx.sh - 560 / 400)).toBeLessThan(0.01);

    // Locked 1:1 corner drags on all 4 corners keep exact 1:1 pixel ratio within bounds
    const start = { x: 0.25, y: 0.2, width: 0.3, height: 0.6 }; // 480x480 inside 1600x800
    for (const handle of ['nw', 'ne', 'sw', 'se'] as const) {
      const resized = resizeCropRect(start, handle, 0.15, -0.1, 1600, 800, 1, true);
      expect(resized.x).toBeGreaterThanOrEqual(0);
      expect(resized.y).toBeGreaterThanOrEqual(0);
      expect(resized.x + resized.width).toBeLessThanOrEqual(1.0001);
      expect(resized.y + resized.height).toBeLessThanOrEqual(1.0001);
      const pxRatio = (resized.width * 1600) / (resized.height * 800);
      expect(pxRatio).toBeCloseTo(1, 5);
    }

    // Extreme drag past image edge still keeps exact locked aspect ratio
    const clamped = resizeCropRect(start, 'se', 5, 5, 1600, 800, 1, true);
    expect(clamped.x + clamped.width).toBeLessThanOrEqual(1.0001);
    expect(clamped.y + clamped.height).toBeLessThanOrEqual(1.0001);
    expect((clamped.width * 1600) / (clamped.height * 800)).toBeCloseTo(1, 5);
  });

  it('formats audio durations and computes savings stats', () => {
    expect(formatDuration(0)).toBe('0:00');
    expect(formatDuration(9)).toBe('0:09');
    expect(formatDuration(125)).toBe('2:05');
    expect(formatDuration(12.4, true)).toBe('0:12.4');
    expect(computeSavingsStats(1000, 250)).toEqual({ savedBytes: 750, savedPercent: 75 });
  });

  it('describes original image and audio formats with quality/bitrate info', () => {
    expect(describeOriginalImageFormat('pic.png', 'image/png', false, null)).toBe('PNG (Lossless)');
    expect(describeOriginalImageFormat('sprite.png', 'image/png', true, null)).toBe(
      'PNG (Lossless, transparent)'
    );
    expect(describeOriginalImageFormat('photo.jpg', 'image/jpeg', false, 88)).toBe('JPG (~88%)');
    expect(
      describeOriginalAudioFormat('speech.mp3', 'audio/mpeg', 84672, 5.29, 1, 16000, {
        bitrateKbps: 128,
        sampleRateHz: 16000,
        channels: 1,
      })
    ).toBe('MP3 128 kbps mono • 16 kHz');
    expect(describeOriginalAudioFormat('bgm.wav', 'audio/wav', 882000, 5, 2, 44100)).toBe(
      'WAV PCM stereo • 44.1 kHz'
    );
  });
});
