import { loadRnnoise, RnnoiseWorkletNode } from '@sapphi-red/web-noise-suppressor';
import rnnoiseWorkletUrl from '@sapphi-red/web-noise-suppressor/rnnoiseWorklet.js?url';
import rnnoiseWasmUrl from '@sapphi-red/web-noise-suppressor/rnnoise.wasm?url';
import rnnoiseSimdWasmUrl from '@sapphi-red/web-noise-suppressor/rnnoise_simd.wasm?url';

export interface NoisePipelineCallbacks {
  onLevel?: (level0to100: number, isSpeaking: boolean) => void;
}

export class NoiseCancellationPipeline {
  private ctx: AudioContext | null = null;
  private rawStream: MediaStream | null = null;
  private destination: MediaStreamAudioDestinationNode | null = null;
  private sourceNode: MediaStreamAudioSourceNode | null = null;
  private highPassNode: BiquadFilterNode | null = null;
  private rnnoiseNode: RnnoiseWorkletNode | null = null;
  private analyserNode: AnalyserNode | null = null;
  private fallbackGainNode: GainNode | null = null;
  private meterRafId: number | null = null;
  private enabled = true;
  private muted = false;
  private rnnoiseActive = false;
  private speaking = false;
  private lastVoiceMs = 0;

  get isRnnoiseActive(): boolean {
    return this.rnnoiseActive;
  }

  get processedStream(): MediaStream | null {
    return this.destination?.stream ?? this.rawStream;
  }

  async attach(
    inputStream: MediaStream,
    rnnoiseEnabled: boolean,
    callbacks: NoisePipelineCallbacks = {}
  ): Promise<MediaStream> {
    this.dispose();
    this.rawStream = inputStream;
    this.enabled = rnnoiseEnabled;

    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;

    if (!AudioCtx || inputStream.getAudioTracks().length === 0) {
      return inputStream;
    }

    const ctx = new AudioCtx({ sampleRate: 48000 });
    this.ctx = ctx;
    if (ctx.state === 'suspended') {
      await ctx.resume().catch(() => {});
    }

    const source = ctx.createMediaStreamSource(inputStream);
    this.sourceNode = source;

    const highPass = ctx.createBiquadFilter();
    highPass.type = 'highpass';
    highPass.frequency.value = 85;
    this.highPassNode = highPass;

    const analyser = ctx.createAnalyser();
    analyser.fftSize = 512;
    this.analyserNode = analyser;

    const dest = ctx.createMediaStreamDestination();
    this.destination = dest;

    const outGain = ctx.createGain();
    outGain.gain.value = this.muted ? 0 : 1;
    this.fallbackGainNode = outGain;

    source.connect(highPass);

    try {
      await ctx.audioWorklet.addModule(rnnoiseWorkletUrl);
      const wasmBinary = await loadRnnoise({
        url: rnnoiseWasmUrl,
        simdUrl: rnnoiseSimdWasmUrl,
      });
      const rnnoise = new RnnoiseWorkletNode(ctx, {
        maxChannels: 1,
        wasmBinary,
      });
      this.rnnoiseNode = rnnoise;
      this.rnnoiseActive = true;
    } catch (err) {
      console.warn('[Cordis Audio] RNNoise WASM unavailable, using WebAudio filter fallback:', err);
      this.rnnoiseNode = null;
      this.rnnoiseActive = false;
    }

    this.rewireGraph();
    this.startMeterLoop(callbacks);

    return dest.stream;
  }

  private rewireGraph(): void {
    if (!this.highPassNode || !this.analyserNode || !this.fallbackGainNode || !this.destination) {
      return;
    }
    try {
      this.highPassNode.disconnect();
      this.rnnoiseNode?.disconnect();
      this.analyserNode.disconnect();
      this.fallbackGainNode.disconnect();
    } catch {
      // Ignore disconnect errors on unlinked nodes
    }

    if (this.enabled && this.rnnoiseNode) {
      this.highPassNode.connect(this.rnnoiseNode);
      this.rnnoiseNode.connect(this.analyserNode);
    } else {
      this.highPassNode.connect(this.analyserNode);
    }

    this.analyserNode.connect(this.fallbackGainNode);
    this.fallbackGainNode.connect(this.destination);
  }

  setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    this.rewireGraph();
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.fallbackGainNode && this.ctx) {
      this.fallbackGainNode.gain.setTargetAtTime(muted ? 0 : 1, this.ctx.currentTime, 0.015);
    }
    if (this.rawStream) {
      for (const track of this.rawStream.getAudioTracks()) {
        track.enabled = !muted;
      }
    }
  }

  private startMeterLoop(callbacks: NoisePipelineCallbacks): void {
    if (!this.analyserNode) return;
    const data = new Uint8Array(this.analyserNode.fftSize);

    const tick = () => {
      if (!this.analyserNode) return;
      this.analyserNode.getByteTimeDomainData(data);
      let sum = 0;
      for (let i = 0; i < data.length; i++) {
        const normalized = (data[i] - 128) / 128;
        sum += normalized * normalized;
      }
      const rms = Math.sqrt(sum / data.length);
      const level = this.muted ? 0 : Math.min(100, Math.round(rms * 380));

      const now = performance.now();
      if (!this.muted && level > 10) {
        this.lastVoiceMs = now;
        this.speaking = true;
      } else if (this.muted || now - this.lastVoiceMs > 320) {
        this.speaking = false;
      }

      callbacks.onLevel?.(level, this.speaking);
      this.meterRafId = requestAnimationFrame(tick);
    };

    this.meterRafId = requestAnimationFrame(tick);
  }

  dispose(): void {
    if (this.meterRafId !== null) {
      cancelAnimationFrame(this.meterRafId);
      this.meterRafId = null;
    }
    try {
      this.rnnoiseNode?.destroy();
    } catch {
      // Ignore cleanup errors
    }
    this.rnnoiseNode = null;
    this.sourceNode = null;
    this.highPassNode = null;
    this.analyserNode = null;
    this.fallbackGainNode = null;
    this.destination = null;
    if (this.ctx) {
      void this.ctx.close().catch(() => {});
      this.ctx = null;
    }
    this.rnnoiseActive = false;
    this.speaking = false;
  }
}
