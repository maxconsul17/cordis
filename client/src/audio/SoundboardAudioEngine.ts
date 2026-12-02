import type { SoundboardClip } from '@cordis/shared';

export interface SoundboardPresetSeed {
  presetKey: string;
  name: string;
  emoji: string;
  category: string;
  durationMs: number;
  hotkey: string;
}

export const DEFAULT_SOUNDBOARD_PRESETS: SoundboardPresetSeed[] = [
  { presetKey: 'airhorn', name: 'Airhorn', emoji: '📯', category: 'Hype', durationMs: 1200, hotkey: '1' },
  { presetKey: 'badumtss', name: 'Ba-Dum-Tss', emoji: '🥁', category: 'Comedy', durationMs: 1100, hotkey: '2' },
  { presetKey: 'fanfare', name: 'Victory', emoji: '🏆', category: 'Hype', durationMs: 1500, hotkey: '3' },
  { presetKey: 'bassdrop', name: 'Bass Drop', emoji: '💥', category: 'FX', durationMs: 1400, hotkey: '4' },
  { presetKey: 'laser', name: 'Laser Pew', emoji: '🔫', category: 'FX', durationMs: 650, hotkey: '5' },
  { presetKey: 'sadtrombone', name: 'Sad Horn', emoji: '🎺', category: 'Comedy', durationMs: 1600, hotkey: '6' },
  { presetKey: 'chime', name: 'Sparkle', emoji: '✨', category: 'UI', durationMs: 900, hotkey: '7' },
  { presetKey: 'coin', name: '8-Bit Coin', emoji: '🪙', category: 'Gaming', durationMs: 550, hotkey: '8' },
];

export function createSeedSoundboardClips(): SoundboardClip[] {
  const now = new Date().toISOString();
  return DEFAULT_SOUNDBOARD_PRESETS.map((p) => ({
    id: `preset-${p.presetKey}`,
    serverId: null,
    name: p.name,
    emoji: p.emoji,
    category: p.category,
    storagePath: `presets/${p.presetKey}.wav`,
    durationMs: p.durationMs,
    volume: 0.85,
    hotkey: p.hotkey,
    uploadedBy: 'system',
    presetKey: p.presetKey,
    createdAt: now,
  }));
}

function encodeWavFromFloat32(samples: Float32Array, sampleRate: number): Blob {
  const buffer = new ArrayBuffer(44 + samples.length * 2);
  const view = new DataView(buffer);
  const writeString = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };
  writeString(0, 'RIFF');
  view.setUint32(4, 36 + samples.length * 2, true);
  writeString(8, 'WAVE');
  writeString(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeString(36, 'data');
  view.setUint32(40, samples.length * 2, true);

  let offset = 44;
  for (let i = 0; i < samples.length; i++) {
    const clamped = Math.max(-1, Math.min(1, samples[i]));
    view.setInt16(offset, clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff, true);
    offset += 2;
  }
  return new Blob([buffer], { type: 'audio/wav' });
}

function synthesizePresetSamples(presetKey: string, sampleRate = 44100): Float32Array<ArrayBuffer> {
  const preset = DEFAULT_SOUNDBOARD_PRESETS.find((p) => p.presetKey === presetKey);
  const durationSec = (preset?.durationMs ?? 900) / 1000;
  const total = Math.floor(sampleRate * durationSec);
  const out = new Float32Array(total);

  for (let i = 0; i < total; i++) {
    const t = i / sampleRate;
    const progress = t / durationSec;
    const env = Math.min(1, t / 0.015) * Math.pow(Math.max(0, 1 - progress), 1.4);

    switch (presetKey) {
      case 'airhorn': {
        const pulse = (t > 0.14 && t < 0.22) || (t > 0.34 && t < 0.42) ? 0.15 : 1;
        const f1 = Math.sin(2 * Math.PI * 392 * t);
        const f2 = Math.sin(2 * Math.PI * 493.88 * t);
        const f3 = Math.sin(2 * Math.PI * 587.33 * t);
        out[i] = Math.tanh((f1 + f2 + f3) * 0.55) * 0.45 * env * pulse;
        break;
      }
      case 'badumtss': {
        if (t < 0.2) {
          const f = 140 * Math.exp(-t * 10);
          out[i] = Math.sin(2 * Math.PI * f * t) * Math.exp(-t * 14) * 0.7;
        } else if (t >= 0.24 && t < 0.44) {
          const lt = t - 0.24;
          out[i] = Math.sin(2 * Math.PI * 190 * lt) * Math.exp(-lt * 16) * 0.7;
        } else if (t >= 0.48) {
          const ct = t - 0.48;
          out[i] = (Math.random() * 2 - 1) * Math.exp(-ct * 6) * 0.4;
        }
        break;
      }
      case 'fanfare': {
        const notes = [523.25, 659.25, 783.99, 1046.5];
        const idx = Math.min(notes.length - 1, Math.floor(progress * notes.length));
        const freq = notes[idx];
        out[i] =
          (Math.sin(2 * Math.PI * freq * t) * 0.6 +
            Math.sin(2 * Math.PI * freq * 1.5 * t) * 0.25) *
          0.45 *
          env;
        break;
      }
      case 'bassdrop': {
        const freq = 140 * Math.pow(0.22, progress);
        out[i] = Math.tanh(Math.sin(2 * Math.PI * freq * t) * 2.1) * 0.55 * env;
        break;
      }
      case 'laser': {
        const freq = 1400 * Math.pow(0.14, progress);
        out[i] = Math.sin(2 * Math.PI * freq * t) * 0.45 * env;
        break;
      }
      case 'sadtrombone': {
        const notes = [311.13, 293.66, 277.18, 261.63];
        const idx = Math.min(3, Math.floor(progress * 4));
        const vibrato = idx === 3 ? Math.sin(2 * Math.PI * 6 * t) * 8 : 0;
        const freq = notes[idx] + vibrato;
        out[i] = Math.tanh(Math.sin(2 * Math.PI * freq * t) * 1.8) * 0.4 * env;
        break;
      }
      case 'coin': {
        const freq = progress < 0.3 ? 987.77 : 1318.51;
        out[i] = Math.sign(Math.sin(2 * Math.PI * freq * t)) * 0.25 * env;
        break;
      }
      case 'chime':
      default: {
        const notes = [880, 1174.66, 1396.91];
        const sum = notes.reduce((acc, f) => acc + Math.sin(2 * Math.PI * f * t), 0);
        out[i] = (sum / notes.length) * 0.45 * env;
        break;
      }
    }
  }
  return out;
}

class SoundboardAudioEngine {
  private ctx: AudioContext | null = null;
  private presetUrlCache = new Map<string, string>();
  private activeAudioElements = new Set<HTMLAudioElement>();

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx?.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  getPresetBlobUrl(presetKey: string): string | null {
    if (typeof URL === 'undefined' || typeof Blob === 'undefined') return null;
    const cached = this.presetUrlCache.get(presetKey);
    if (cached) return cached;
    const samples = synthesizePresetSamples(presetKey);
    const wavBlob = encodeWavFromFloat32(samples, 44100);
    const url = URL.createObjectURL(wavBlob);
    this.presetUrlCache.set(presetKey, url);
    return url;
  }

  async playClip(params: {
    publicUrl?: string;
    presetKey?: string;
    volume?: number;
    masterVolume?: number;
  }): Promise<void> {
    const finalVolume = Math.max(
      0,
      Math.min(1, (params.volume ?? 0.85) * ((params.masterVolume ?? 85) / 100))
    );
    if (finalVolume <= 0) return;

    const srcUrl =
      params.publicUrl || (params.presetKey ? this.getPresetBlobUrl(params.presetKey) : null);

    if (srcUrl && typeof Audio !== 'undefined') {
      try {
        const audio = new Audio(srcUrl);
        audio.volume = finalVolume;
        this.activeAudioElements.add(audio);
        audio.onended = () => this.activeAudioElements.delete(audio);
        audio.onerror = () => this.activeAudioElements.delete(audio);
        await audio.play();
        return;
      } catch {
        // Fallback to WebAudio buffer synthesis below
      }
    }

    const ctx = this.ensureContext();
    if (!ctx || !params.presetKey) return;
    const samples = synthesizePresetSamples(params.presetKey, ctx.sampleRate);
    const buffer = ctx.createBuffer(1, samples.length, ctx.sampleRate);
    buffer.copyToChannel(samples, 0);
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    const gain = ctx.createGain();
    gain.gain.value = finalVolume;
    source.connect(gain).connect(ctx.destination);
    source.start();
  }

  stopAll(): void {
    for (const audio of this.activeAudioElements) {
      audio.pause();
      audio.currentTime = 0;
    }
    this.activeAudioElements.clear();
  }
}

export const soundboardAudioEngine = new SoundboardAudioEngine();

export async function measureAudioDurationMs(fileOrBlob: Blob): Promise<number> {
  if (typeof URL === 'undefined' || typeof Audio === 'undefined') return 2000;
  return new Promise((resolve) => {
    const url = URL.createObjectURL(fileOrBlob);
    const audio = new Audio();
    const cleanup = () => URL.revokeObjectURL(url);
    audio.preload = 'metadata';
    audio.onloadedmetadata = () => {
      const ms = Number.isFinite(audio.duration) ? Math.round(audio.duration * 1000) : 2000;
      cleanup();
      resolve(Math.max(200, ms));
    };
    audio.onerror = () => {
      cleanup();
      resolve(2000);
    };
    audio.src = url;
  });
}
