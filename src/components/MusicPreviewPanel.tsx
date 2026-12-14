import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Music,
  Play,
  Copy,
  Check,
  X,
  Delete,
  Trash2,
  Piano,
} from 'lucide-react';

type MusicMethod = 'play_note' | 'play_melody' | 'play_beep' | 'play_effect';
type SoundEffectName = 'click' | 'coin' | 'win' | 'lose';

interface MusicPreviewPanelProps {
  controlName: string;
  volume: number;
  waveform: string;
}

const WHITE_KEYS = ['C', 'D', 'E', 'F', 'G', 'A', 'B'] as const;
// Black keys positioned between white keys: after C(0), D(1), F(3), G(4), A(5)
const BLACK_KEYS: Array<{ note: string; afterWhiteIndex: number }> = [
  { note: 'C#', afterWhiteIndex: 0 },
  { note: 'D#', afterWhiteIndex: 1 },
  { note: 'F#', afterWhiteIndex: 3 },
  { note: 'G#', afterWhiteIndex: 4 },
  { note: 'A#', afterWhiteIndex: 5 },
];

const MELODY_PRESETS: Array<{ label: string; notes: string[]; tempo: number }> = [
  { label: 'C-E-G-C', notes: ['C4', 'E4', 'G4', 'C5'], tempo: 140 },
  { label: 'Twinkle', notes: ['C4', 'C4', 'G4', 'G4', 'A4', 'A4', 'G4', '-'], tempo: 130 },
  { label: 'Fanfare', notes: ['C4', 'E4', 'G4', 'E4', 'G4', 'C5'], tempo: 180 },
];

function noteToFreq(note: string): number {
  const m = String(note || 'C4').trim().match(/^([A-Ga-g])([#b]?)(-?\d)$/);
  if (!m) return 440;
  const semitones: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
  let semi = semitones[m[1].toUpperCase()];
  if (m[2] === '#') semi += 1;
  if (m[2] === 'b') semi -= 1;
  const octave = parseInt(m[3], 10);
  const midi = (octave + 1) * 12 + semi;
  return 440 * Math.pow(2, (midi - 69) / 12);
}

function parseMelodyInput(raw: string): string[] {
  return raw
    .split(/[\s,]+/)
    .map((t) => t.trim())
    .filter(Boolean);
}

export const MusicPreviewPanel: React.FC<MusicPreviewPanelProps> = ({
  controlName,
  volume,
  waveform,
}) => {
  const ctxRef = useRef<AudioContext | null>(null);

  const [method, setMethod] = useState<MusicMethod>('play_note');

  // Method parameter states
  const [singleNote, setSingleNote] = useState('C4');
  const [noteDurationMs, setNoteDurationMs] = useState(200);

  const [melodyNotes, setMelodyNotes] = useState<string[]>(['C4', 'E4', 'G4', 'C5']);
  const [melodyText, setMelodyText] = useState('C4, E4, G4, C5');
  const [tempo, setTempo] = useState(140);

  const [beepFreq, setBeepFreq] = useState(440);
  const [beepDurationMs, setBeepDurationMs] = useState(150);

  const [effectName, setEffectName] = useState<SoundEffectName>('coin');

  // Piano modal & copy feedback
  const [showPiano, setShowPiano] = useState(false);
  const [pianoOctave, setPianoOctave] = useState<3 | 4 | 5>(4);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    return () => {
      if (ctxRef.current) {
        ctxRef.current.close().catch(() => {});
        ctxRef.current = null;
      }
    };
  }, []);

  const safeWave: OscillatorType =
    waveform === 'sine' || waveform === 'square' || waveform === 'sawtooth' || waveform === 'triangle'
      ? waveform
      : 'triangle';

  const getCtx = (): AudioContext | null => {
    if (typeof window === 'undefined') return null;
    if (!ctxRef.current) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) ctxRef.current = new AudioCtx();
    }
    if (ctxRef.current && ctxRef.current.state === 'suspended') {
      ctxRef.current.resume().catch(() => {});
    }
    return ctxRef.current;
  };

  const playTone = (
    freq: number,
    durationMs: number,
    vol: number,
    wave: OscillatorType,
    delaySec = 0
  ) => {
    const audio = getCtx();
    if (!audio) return;
    const now = audio.currentTime + delaySec;
    const osc = audio.createOscillator();
    const gain = audio.createGain();
    osc.type = wave;
    osc.frequency.setValueAtTime(Math.max(40, Number(freq) || 440), now);
    const safeVol = Math.max(0.01, Math.min(1, Number.isFinite(vol) ? vol : 0.5)) * 0.3;
    gain.gain.setValueAtTime(safeVol, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + Math.max(0.03, durationMs / 1000));
    osc.connect(gain);
    gain.connect(audio.destination);
    osc.start(now);
    osc.stop(now + Math.max(0.04, durationMs / 1000) + 0.01);
  };

  const playMelodyList = (notes: string[], bpm: number) => {
    const beatMs = Math.max(80, Math.round(60000 / Math.max(30, bpm || 120)));
    notes.forEach((raw, idx) => {
      const token = raw.trim();
      if (!token || token === '-' || token.toUpperCase() === 'R') return;
      playTone(
        noteToFreq(token),
        Math.round(beatMs * 0.85),
        volume,
        safeWave,
        (idx * beatMs) / 1000
      );
    });
  };

  const playEffectByName = (name: SoundEffectName) => {
    switch (name) {
      case 'coin':
        playTone(988, 90, volume, 'square', 0);
        playTone(1319, 220, volume, 'square', 0.08);
        break;
      case 'win':
        playTone(523.25, 110, volume, 'triangle', 0);
        playTone(659.25, 110, volume, 'triangle', 0.11);
        playTone(783.99, 110, volume, 'triangle', 0.22);
        playTone(1046.5, 280, volume, 'triangle', 0.33);
        break;
      case 'lose':
        playTone(392, 160, volume, 'sawtooth', 0);
        playTone(311, 160, volume, 'sawtooth', 0.16);
        playTone(261.6, 320, volume, 'sawtooth', 0.32);
        break;
      default:
        playTone(700, 50, volume, 'triangle', 0);
        break;
    }
  };

  const handlePlayPreview = () => {
    if (method === 'play_note') {
      playTone(noteToFreq(singleNote), noteDurationMs, volume, safeWave, 0);
    } else if (method === 'play_melody') {
      const list = melodyNotes.length > 0 ? melodyNotes : ['C4'];
      playMelodyList(list, tempo);
    } else if (method === 'play_beep') {
      playTone(beepFreq, beepDurationMs, volume, safeWave, 0);
    } else {
      playEffectByName(effectName);
    }
  };

  const syncMelodyNotes = (next: string[]) => {
    setMelodyNotes(next);
    setMelodyText(next.join(', '));
  };

  const handlePianoKeyClick = (noteLabel: string) => {
    playTone(noteToFreq(noteLabel), 220, volume, safeWave, 0);
    if (method === 'play_note') {
      setSingleNote(noteLabel);
    } else if (method === 'play_melody') {
      syncMelodyNotes([...melodyNotes, noteLabel]);
    }
  };

  // Live copyable Python code snippet
  const pythonSnippet = useMemo(() => {
    const prefix = `form.${controlName}`;
    if (method === 'play_note') {
      const cleanNote = singleNote.trim() || 'C4';
      const dur = Math.max(30, Math.round(noteDurationMs || 200));
      return dur === 200
        ? `${prefix}.play_note("${cleanNote}")`
        : `${prefix}.play_note("${cleanNote}", ${dur})`;
    }
    if (method === 'play_melody') {
      const list = melodyNotes.length > 0 ? melodyNotes : ['C4'];
      const formatted = `[${list.map((n) => `"${n}"`).join(', ')}]`;
      const bpm = Math.max(30, Math.round(tempo || 120));
      return bpm === 120
        ? `${prefix}.play_melody(${formatted})`
        : `${prefix}.play_melody(${formatted}, tempo=${bpm})`;
    }
    if (method === 'play_beep') {
      const f = Math.max(40, Math.round(beepFreq || 440));
      const dur = Math.max(30, Math.round(beepDurationMs || 150));
      return `${prefix}.play_beep(${f}, ${dur})`;
    }
    return `${prefix}.play_effect("${effectName}")`;
  }, [
    controlName,
    method,
    singleNote,
    noteDurationMs,
    melodyNotes,
    tempo,
    beepFreq,
    beepDurationMs,
    effectName,
  ]);

  const handleCopySnippet = () => {
    navigator.clipboard?.writeText(pythonSnippet).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 1600);
  };

  // Piano keyboard keys: C..B of pianoOctave + top C of pianoOctave+1 (8 white keys total)
  const pianoWhiteKeys = [
    ...WHITE_KEYS.map((k) => `${k}${pianoOctave}`),
    `C${pianoOctave + 1}`,
  ];

  return (
    <div
      className="pt-2 border-t space-y-2"
      style={{ borderColor: 'var(--ide-border-subtle)' }}
    >
      {/* Section header */}
      <div className="flex items-center justify-between">
        <span
          className="text-[10px] font-semibold uppercase flex items-center gap-1"
          style={{ color: 'var(--ide-text-muted)' }}
        >
          <Music className="w-3 h-3 text-purple-500" />
          <span>Music Preview</span>
        </span>
        <span className="text-[10px] font-mono" style={{ color: 'var(--ide-text-muted)' }}>
          {safeWave} • {Math.round(Math.max(0, Math.min(1, volume)) * 100)}%
        </span>
      </div>

      {/* Method Selector Dropdown */}
      <select
        value={method}
        onChange={(e) => setMethod(e.target.value as MusicMethod)}
        className="w-full px-2 py-1 text-xs font-mono rounded border outline-none cursor-pointer"
        style={{
          backgroundColor: 'var(--ide-surface)',
          borderColor: 'var(--ide-border)',
          color: 'var(--ide-text)',
        }}
      >
        <option value="play_note">play_note(note, duration_ms)</option>
        <option value="play_melody">play_melody(notes, tempo)</option>
        <option value="play_beep">play_beep(freq, duration_ms)</option>
        <option value="play_effect">play_effect(name)</option>
      </select>

      {/* Parameter Editor Box (shows only the active method's params) */}
      <div
        className="p-2 rounded-md border space-y-2"
        style={{
          backgroundColor: 'var(--ide-surface-alt)',
          borderColor: 'var(--ide-border-subtle)',
        }}
      >
        {method === 'play_note' && (
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-1.5">
              <span className="text-[11px] font-mono w-16 flex-shrink-0" style={{ color: 'var(--ide-text-muted)' }}>
                note
              </span>
              <input
                type="text"
                value={singleNote}
                onChange={(e) => setSingleNote(e.target.value)}
                placeholder="C4"
                className="flex-1 min-w-0 px-1.5 py-0.5 text-xs font-mono rounded border outline-none"
                style={{
                  backgroundColor: 'var(--ide-surface)',
                  borderColor: 'var(--ide-border)',
                  color: 'var(--ide-text)',
                }}
              />
              <button
                type="button"
                onClick={() => setShowPiano(true)}
                title="Open Piano Note Picker"
                className="px-2 py-0.5 rounded border text-[11px] font-medium flex items-center gap-1 hover:bg-purple-500/10 flex-shrink-0 cursor-pointer"
                style={{ borderColor: 'var(--ide-border)' }}
              >
                <Piano className="w-3 h-3 text-purple-500" />
                <span>Piano</span>
              </button>
            </div>

            <div className="flex items-center justify-between gap-1.5">
              <span className="text-[11px] font-mono w-16 flex-shrink-0" style={{ color: 'var(--ide-text-muted)' }}>
                duration
              </span>
              <input
                type="number"
                min={30}
                max={3000}
                step={50}
                value={noteDurationMs}
                onChange={(e) => setNoteDurationMs(Math.max(30, Number(e.target.value) || 200))}
                className="flex-1 min-w-0 px-1.5 py-0.5 text-xs font-mono rounded border outline-none"
                style={{
                  backgroundColor: 'var(--ide-surface)',
                  borderColor: 'var(--ide-border)',
                  color: 'var(--ide-text)',
                }}
              />
              <span className="text-[10px] font-mono" style={{ color: 'var(--ide-text-muted)' }}>
                ms
              </span>
            </div>
          </div>
        )}

        {method === 'play_melody' && (
          <div className="space-y-2">
            <div className="space-y-1">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-mono" style={{ color: 'var(--ide-text-muted)' }}>
                  notes (use - for rest)
                </span>
                <button
                  type="button"
                  onClick={() => setShowPiano(true)}
                  className="px-2 py-0.5 rounded border text-[11px] font-medium flex items-center gap-1 hover:bg-purple-500/10 cursor-pointer"
                  style={{ borderColor: 'var(--ide-border)' }}
                >
                  <Piano className="w-3 h-3 text-purple-500" />
                  <span>Piano</span>
                </button>
              </div>
              <input
                type="text"
                value={melodyText}
                onChange={(e) => {
                  setMelodyText(e.target.value);
                  setMelodyNotes(parseMelodyInput(e.target.value));
                }}
                placeholder="C4, E4, G4, C5"
                className="w-full px-1.5 py-1 text-[11px] font-mono rounded border outline-none"
                style={{
                  backgroundColor: 'var(--ide-surface)',
                  borderColor: 'var(--ide-border)',
                  color: 'var(--ide-text)',
                }}
              />
            </div>

            <div className="space-y-1">
              <div className="flex items-center justify-between text-[11px]">
                <span className="font-mono" style={{ color: 'var(--ide-text-muted)' }}>
                  tempo
                </span>
                <span className="font-mono font-semibold">{tempo} BPM</span>
              </div>
              <input
                type="range"
                min={60}
                max={240}
                step={5}
                value={tempo}
                onChange={(e) => setTempo(Number(e.target.value))}
                className="w-full accent-purple-600 cursor-pointer"
              />
            </div>
          </div>
        )}

        {method === 'play_beep' && (
          <div className="space-y-2">
            <div className="space-y-1">
              <div className="flex items-center justify-between text-[11px]">
                <span className="font-mono" style={{ color: 'var(--ide-text-muted)' }}>
                  freq (Hz)
                </span>
                <input
                  type="number"
                  min={40}
                  max={2400}
                  step={10}
                  value={beepFreq}
                  onChange={(e) => setBeepFreq(Math.max(40, Math.min(2400, Number(e.target.value) || 440)))}
                  className="w-16 px-1 py-0.5 text-[11px] font-mono rounded border outline-none text-right"
                  style={{
                    backgroundColor: 'var(--ide-surface)',
                    borderColor: 'var(--ide-border)',
                    color: 'var(--ide-text)',
                  }}
                />
              </div>
              <input
                type="range"
                min={80}
                max={2000}
                step={10}
                value={Math.min(2000, Math.max(80, beepFreq))}
                onChange={(e) => setBeepFreq(Number(e.target.value))}
                className="w-full accent-purple-600 cursor-pointer"
              />
            </div>

            <div className="flex items-center justify-between gap-1.5">
              <span className="text-[11px] font-mono w-16 flex-shrink-0" style={{ color: 'var(--ide-text-muted)' }}>
                duration
              </span>
              <input
                type="number"
                min={30}
                max={3000}
                step={50}
                value={beepDurationMs}
                onChange={(e) => setBeepDurationMs(Math.max(30, Number(e.target.value) || 150))}
                className="flex-1 min-w-0 px-1.5 py-0.5 text-xs font-mono rounded border outline-none"
                style={{
                  backgroundColor: 'var(--ide-surface)',
                  borderColor: 'var(--ide-border)',
                  color: 'var(--ide-text)',
                }}
              />
              <span className="text-[10px] font-mono" style={{ color: 'var(--ide-text-muted)' }}>
                ms
              </span>
            </div>
          </div>
        )}

        {method === 'play_effect' && (
          <div className="grid grid-cols-4 gap-1">
            {(['click', 'coin', 'win', 'lose'] as const).map((fx) => {
              const active = effectName === fx;
              return (
                <button
                  key={fx}
                  type="button"
                  onClick={() => {
                    setEffectName(fx);
                    playEffectByName(fx);
                  }}
                  className={`py-1 px-1 rounded border text-[11px] font-mono font-medium cursor-pointer transition-colors ${
                    active
                      ? 'bg-purple-600 text-white border-purple-600'
                      : 'hover:bg-purple-500/10'
                  }`}
                  style={!active ? { borderColor: 'var(--ide-border)' } : undefined}
                >
                  {fx}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Play Preview Button */}
      <button
        type="button"
        onClick={handlePlayPreview}
        className="w-full py-1.5 px-2.5 rounded-md bg-purple-600 hover:bg-purple-700 text-white text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
      >
        <Play className="w-3 h-3 fill-current" />
        <span>Play Preview</span>
      </button>

      {/* Copyable Python Snippet (just like Resource Manager) */}
      <div
        className="p-2 rounded-md border space-y-1"
        style={{
          backgroundColor: 'var(--ide-surface-alt)',
          borderColor: 'var(--ide-border-subtle)',
        }}
      >
        <div className="flex items-center justify-between gap-1">
          <span className="text-[9px] font-semibold uppercase" style={{ color: 'var(--ide-text-muted)' }}>
            Use in Python
          </span>
          <button
            type="button"
            onClick={handleCopySnippet}
            className="px-1.5 py-0.5 rounded border text-[10px] flex items-center gap-1 hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
            style={{ borderColor: 'var(--ide-border)' }}
          >
            {copied ? (
              <>
                <Check className="w-2.5 h-2.5 text-emerald-500" />
                <span>Copied</span>
              </>
            ) : (
              <>
                <Copy className="w-2.5 h-2.5" />
                <span>Copy</span>
              </>
            )}
          </button>
        </div>
        <code className="block font-mono text-[10px] text-purple-700 dark:text-purple-300 break-all select-text">
          {pythonSnippet}
        </code>
      </div>

      {/* Mini Piano Keyboard Picker Modal */}
      {showPiano && (
        <div
          className="fixed inset-0 z-[65] flex items-center justify-center bg-black/50 backdrop-blur-[1px] p-4"
          onKeyDown={(e) => {
            if (e.key === 'Escape') setShowPiano(false);
          }}
        >
          <div
            className="w-full max-w-md rounded-xl shadow-2xl border flex flex-col overflow-hidden"
            style={{
              backgroundColor: 'var(--ide-surface)',
              borderColor: 'var(--ide-border)',
              color: 'var(--ide-text)',
            }}
          >
            {/* Piano Header */}
            <div
              className="px-4 py-2.5 border-b flex items-center justify-between gap-2"
              style={{
                backgroundColor: 'var(--ide-surface-alt)',
                borderColor: 'var(--ide-border-subtle)',
              }}
            >
              <div className="flex items-center gap-2">
                <Piano className="w-4 h-4 text-purple-500" />
                <div>
                  <h4 className="font-semibold text-sm">
                    {method === 'play_melody' ? 'Piano Melody Composer' : 'Piano Note Picker'}
                  </h4>
                  <p className="text-[11px]" style={{ color: 'var(--ide-text-muted)' }}>
                    {method === 'play_melody'
                      ? 'Click keys to hear and add notes to your melody.'
                      : 'Click any key to hear and pick a note.'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowPiano(false)}
                className="p-1 rounded hover:bg-black/10 dark:hover:bg-white/10 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 space-y-3">
              {/* Melody Composer Bar (only in play_melody mode) */}
              {method === 'play_melody' && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <div className="flex items-center gap-1">
                      <span className="text-[10px]" style={{ color: 'var(--ide-text-muted)' }}>
                        Presets:
                      </span>
                      {MELODY_PRESETS.map((p) => (
                        <button
                          key={p.label}
                          type="button"
                          onClick={() => {
                            syncMelodyNotes(p.notes);
                            setTempo(p.tempo);
                            playMelodyList(p.notes, p.tempo);
                          }}
                          className="px-2 py-0.5 rounded-full border text-[10px] font-medium hover:bg-purple-500/10 cursor-pointer"
                          style={{ borderColor: 'var(--ide-border)' }}
                        >
                          {p.label}
                        </button>
                      ))}
                    </div>

                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => syncMelodyNotes([...melodyNotes, '-'])}
                        title="Add a rest beat (-)"
                        className="px-2 py-0.5 rounded border text-[10px] font-mono hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
                        style={{ borderColor: 'var(--ide-border)' }}
                      >
                        + Rest (-)
                      </button>
                      <button
                        type="button"
                        disabled={melodyNotes.length === 0}
                        onClick={() => syncMelodyNotes(melodyNotes.slice(0, -1))}
                        title="Remove last note"
                        className="p-1 rounded border hover:bg-black/5 dark:hover:bg-white/10 disabled:opacity-35 cursor-pointer"
                        style={{ borderColor: 'var(--ide-border)' }}
                      >
                        <Delete className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        disabled={melodyNotes.length === 0}
                        onClick={() => syncMelodyNotes([])}
                        title="Clear melody"
                        className="p-1 rounded border hover:bg-red-500/10 hover:text-red-600 disabled:opacity-35 cursor-pointer"
                        style={{ borderColor: 'var(--ide-border)' }}
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  </div>

                  {/* Composed note chips */}
                  <div
                    className="min-h-[40px] max-h-[84px] overflow-y-auto p-2 rounded-lg border flex items-center flex-wrap gap-1"
                    style={{
                      backgroundColor: 'var(--ide-surface-alt)',
                      borderColor: 'var(--ide-border)',
                    }}
                  >
                    {melodyNotes.length === 0 ? (
                      <span className="text-[11px] italic" style={{ color: 'var(--ide-text-muted)' }}>
                        Click piano keys below to build your melody...
                      </span>
                    ) : (
                      melodyNotes.map((n, idx) => (
                        <button
                          key={`${n}-${idx}`}
                          type="button"
                          title="Click to remove note"
                          onClick={() =>
                            syncMelodyNotes(melodyNotes.filter((_, i) => i !== idx))
                          }
                          className={`px-1.5 py-0.5 rounded font-mono text-[11px] font-semibold cursor-pointer ${
                            n === '-'
                              ? 'bg-slate-200 text-slate-600 dark:bg-slate-700 dark:text-slate-300'
                              : 'bg-purple-500/15 text-purple-700 dark:text-purple-300 hover:bg-red-500/20 hover:text-red-600'
                          }`}
                        >
                          {n}
                        </button>
                      ))
                    )}
                  </div>
                </div>
              )}

              {/* Octave Selector */}
              <div className="flex items-center justify-between text-[11px]">
                <span className="font-medium" style={{ color: 'var(--ide-text-muted)' }}>
                  Octave:
                </span>
                <div className="flex items-center gap-1">
                  {([3, 4, 5] as const).map((oct) => (
                    <button
                      key={oct}
                      type="button"
                      onClick={() => setPianoOctave(oct)}
                      className={`px-2.5 py-0.5 rounded-full border text-[11px] font-medium cursor-pointer ${
                        pianoOctave === oct
                          ? 'bg-purple-600 text-white border-purple-600'
                          : 'hover:bg-purple-500/10'
                      }`}
                      style={pianoOctave !== oct ? { borderColor: 'var(--ide-border)' } : undefined}
                    >
                      {oct === 3 ? 'Low (3)' : oct === 4 ? 'Mid (4)' : 'High (5)'}
                    </button>
                  ))}
                </div>
              </div>

              {/* Tactile Piano Keyboard (8 white keys + 5 black keys) */}
              <div className="relative h-36 select-none">
                {/* White Keys */}
                <div className="grid grid-cols-8 h-full gap-[2px]">
                  {pianoWhiteKeys.map((noteLabel) => {
                    const isSelected = method === 'play_note' && singleNote.toUpperCase() === noteLabel;
                    return (
                      <button
                        key={noteLabel}
                        type="button"
                        onClick={() => handlePianoKeyClick(noteLabel)}
                        className={`h-full rounded-b-lg border flex flex-col justify-end items-center pb-2 font-mono text-[11px] font-semibold transition-colors cursor-pointer active:translate-y-[1px] ${
                          isSelected
                            ? 'bg-purple-200 border-purple-500 text-purple-900 dark:bg-purple-500/40 dark:text-white'
                            : 'bg-white text-slate-800 border-slate-300 hover:bg-purple-50 active:bg-purple-100'
                        }`}
                      >
                        <span>{noteLabel}</span>
                      </button>
                    );
                  })}
                </div>

                {/* Black Keys Overlay */}
                {BLACK_KEYS.map(({ note, afterWhiteIndex }) => {
                  const noteLabel = `${note}${pianoOctave}`;
                  const isSelected = method === 'play_note' && singleNote.toUpperCase() === noteLabel;
                  const leftPct = ((afterWhiteIndex + 1) / 8) * 100;
                  return (
                    <button
                      key={noteLabel}
                      type="button"
                      onClick={() => handlePianoKeyClick(noteLabel)}
                      style={{ left: `${leftPct}%`, width: '8.5%' }}
                      className={`absolute top-0 -translate-x-1/2 h-[60%] rounded-b-md border flex flex-col justify-end items-center pb-1.5 font-mono text-[9px] font-semibold shadow-md cursor-pointer active:translate-y-[1px] ${
                        isSelected
                          ? 'bg-purple-600 border-purple-400 text-white'
                          : 'bg-slate-900 text-slate-200 border-slate-700 hover:bg-slate-700 active:bg-purple-700'
                      }`}
                    >
                      <span>{note}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Piano Footer */}
            <div
              className="px-4 py-2.5 border-t flex items-center justify-between gap-2"
              style={{
                backgroundColor: 'var(--ide-surface-alt)',
                borderColor: 'var(--ide-border-subtle)',
              }}
            >
              {method === 'play_melody' ? (
                <button
                  type="button"
                  disabled={melodyNotes.length === 0}
                  onClick={() => playMelodyList(melodyNotes, tempo)}
                  className="px-3 py-1.5 rounded-md bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold flex items-center gap-1.5 disabled:opacity-40 cursor-pointer"
                >
                  <Play className="w-3 h-3 fill-current" />
                  <span>Play Melody</span>
                </button>
              ) : (
                <span className="text-xs font-mono" style={{ color: 'var(--ide-text-muted)' }}>
                  Selected: <strong className="text-purple-600 dark:text-purple-400">{singleNote}</strong>
                </span>
              )}

              <button
                type="button"
                onClick={() => setShowPiano(false)}
                className="px-4 py-1.5 rounded-md bg-purple-600 hover:bg-purple-700 text-white text-xs font-semibold cursor-pointer"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
