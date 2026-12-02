import { computeSyncedPositionMs, type MusicQueueState } from '@cordis/shared';
import { AutoDuckingController } from './AutoDuckingController';

type YTPlayerInstance = {
  loadVideoById: (videoId: string, startSeconds?: number) => void;
  playVideo: () => void;
  pauseVideo: () => void;
  seekTo: (seconds: number, allowSeekAhead: boolean) => void;
  setVolume: (volume: number) => void;
  stopVideo: () => void;
  destroy: () => void;
  getCurrentTime?: () => number;
};

declare global {
  interface Window {
    YT?: {
      Player: new (
        element: HTMLElement | string,
        opts: {
          height?: string | number;
          width?: string | number;
          videoId?: string;
          playerVars?: Record<string, string | number>;
          events?: {
            onReady?: () => void;
            onStateChange?: (e: { data: number }) => void;
          };
        }
      ) => YTPlayerInstance;
    };
    onYouTubeIframeAPIReady?: () => void;
  }
}

export class MusicPlayerEngine {
  private audioEl: HTMLAudioElement | null = null;
  private synthCtx: AudioContext | null = null;
  private synthGain: GainNode | null = null;
  private synthTimer: number | null = null;
  private synthTrackKey: string | null = null;

  private ytPlayer: YTPlayerInstance | null = null;
  private ytContainer: HTMLElement | null = null;
  private ytLoadedVideoId: string | null = null;
  private ytReady = false;
  private ytApiLoading = false;

  private duckingController = new AutoDuckingController();
  private lastTrackId: string | null = null;
  private lastState: MusicQueueState | null = null;
  private localVolume = 70;
  private deafened = false;
  private activeSpeakers = 0;

  get isDucking(): boolean {
    return this.duckingController.isDucking;
  }

  attachYouTubeContainer(el: HTMLElement | null): void {
    this.ytContainer = el;
    if (el && this.lastState?.currentTrack?.sourceType === 'youtube' && !this.ytPlayer) {
      void this.ensureYouTubePlayer(this.lastState.currentTrack.youtubeVideoId);
    }
  }

  setLocalAudioModifiers(params: {
    localVolumePercent?: number;
    deafened?: boolean;
    activeSpeakers?: number;
  }): void {
    if (params.localVolumePercent !== undefined) {
      this.localVolume = params.localVolumePercent;
    }
    if (params.deafened !== undefined) {
      this.deafened = params.deafened;
    }
    if (params.activeSpeakers !== undefined) {
      this.activeSpeakers = params.activeSpeakers;
    }
    this.applyEffectiveVolume();
  }

  private getEffectiveGain(): number {
    if (this.deafened || !this.lastState) return 0;
    const combinedVol = Math.round((this.lastState.volume * this.localVolume) / 100);
    return this.duckingController.computeEffectiveGain(
      combinedVol,
      this.activeSpeakers,
      this.lastState.autoDuck
    );
  }

  private applyEffectiveVolume(): void {
    const gain = this.getEffectiveGain();
    if (this.audioEl) {
      this.audioEl.volume = gain;
    }
    if (this.synthGain && this.synthCtx) {
      this.synthGain.gain.setTargetAtTime(gain * 0.25, this.synthCtx.currentTime, 0.12);
    }
    if (this.ytPlayer && this.ytReady) {
      try {
        this.ytPlayer.setVolume(Math.round(gain * 100));
      } catch {
        // Ignore YT API before mount
      }
    }
  }

  async syncState(state: MusicQueueState): Promise<void> {
    this.lastState = state;
    const track = state.currentTrack;

    if (!track) {
      this.stopAllEngines();
      this.lastTrackId = null;
      return;
    }

    const syncedMs = computeSyncedPositionMs(state, Date.now());
    const trackChanged = track.id !== this.lastTrackId;
    this.lastTrackId = track.id;

    if (track.sourceType === 'youtube' && track.youtubeVideoId) {
      this.stopHtmlAudio();
      this.stopSynth();
      await this.syncYouTube(track.youtubeVideoId, state.isPlaying, syncedMs, trackChanged);
    } else if (track.streamUrl?.startsWith('synth:')) {
      this.stopHtmlAudio();
      this.stopYouTube();
      this.syncSynth(track.streamUrl, state.isPlaying);
    } else if (track.streamUrl) {
      this.stopSynth();
      this.stopYouTube();
      this.syncHtmlAudio(track.streamUrl, state.isPlaying, syncedMs, trackChanged);
    }

    this.applyEffectiveVolume();
  }

  private syncHtmlAudio(url: string, isPlaying: boolean, posMs: number, trackChanged: boolean): void {
    if (typeof Audio === 'undefined') return;
    if (!this.audioEl) {
      this.audioEl = new Audio();
      this.audioEl.crossOrigin = 'anonymous';
    }
    if (trackChanged || this.audioEl.src !== url) {
      this.audioEl.src = url;
    }
    const targetSec = posMs / 1000;
    if (Math.abs(this.audioEl.currentTime - targetSec) > 2.2) {
      try {
        this.audioEl.currentTime = targetSec;
      } catch {
        // Ignore seek before metadata loaded
      }
    }
    if (isPlaying) {
      void this.audioEl.play().catch(() => {});
    } else {
      this.audioEl.pause();
    }
  }

  private syncSynth(presetUrl: string, isPlaying: boolean): void {
    if (typeof window === 'undefined') return;
    if (!isPlaying) {
      this.stopSynth();
      return;
    }
    if (this.synthTrackKey === presetUrl && this.synthTimer !== null) {
      return;
    }
    this.stopSynth();
    this.synthTrackKey = presetUrl;

    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    const ctx = new AudioCtx();
    this.synthCtx = ctx;
    if (ctx.state === 'suspended') {
      void ctx.resume().catch(() => {});
    }

    const masterGain = ctx.createGain();
    masterGain.gain.value = this.getEffectiveGain() * 0.22;
    masterGain.connect(ctx.destination);
    this.synthGain = masterGain;

    const chords =
      presetUrl.includes('neon')
        ? [
            [220, 261.63, 329.63],
            [174.61, 220, 261.63],
            [196, 246.94, 293.66],
            [164.81, 196, 246.94],
          ]
        : [
            [261.63, 329.63, 392, 493.88],
            [220, 261.63, 329.63, 392],
            [174.61, 220, 261.63, 349.23],
            [196, 246.94, 293.66, 392],
          ];

    let step = 0;
    const playChord = () => {
      if (!this.synthCtx || !this.synthGain) return;
      const chord = chords[step % chords.length];
      step++;
      const now = this.synthCtx.currentTime;
      for (const freq of chord) {
        const osc = this.synthCtx.createOscillator();
        const filter = this.synthCtx.createBiquadFilter();
        const env = this.synthCtx.createGain();
        osc.type = presetUrl.includes('arcade') ? 'triangle' : 'sine';
        osc.frequency.value = freq;
        filter.type = 'lowpass';
        filter.frequency.value = 1200;
        env.gain.setValueAtTime(0.001, now);
        env.gain.exponentialRampToValueAtTime(0.18, now + 0.25);
        env.gain.exponentialRampToValueAtTime(0.001, now + 2.3);
        osc.connect(filter).connect(env).connect(this.synthGain);
        osc.start(now);
        osc.stop(now + 2.35);
      }
    };

    playChord();
    this.synthTimer = window.setInterval(playChord, 2200);
  }

  private async ensureYouTubePlayer(videoId?: string): Promise<void> {
    if (typeof window === 'undefined' || !this.ytContainer) return;

    if (!window.YT?.Player) {
      if (!this.ytApiLoading) {
        this.ytApiLoading = true;
        const script = document.createElement('script');
        script.src = 'https://www.youtube.com/iframe_api';
        script.async = true;
        document.head.appendChild(script);
      }
      await new Promise<void>((resolve) => {
        const prev = window.onYouTubeIframeAPIReady;
        window.onYouTubeIframeAPIReady = () => {
          prev?.();
          resolve();
        };
        const poll = window.setInterval(() => {
          if (window.YT?.Player) {
            window.clearInterval(poll);
            resolve();
          }
        }, 150);
        window.setTimeout(() => {
          window.clearInterval(poll);
          resolve();
        }, 4000);
      });
    }

    if (!window.YT?.Player || !this.ytContainer || this.ytPlayer) return;

    this.ytLoadedVideoId = videoId ?? null;
    this.ytPlayer = new window.YT.Player(this.ytContainer, {
      height: '100%',
      width: '100%',
      videoId,
      playerVars: {
        autoplay: 1,
        controls: 1,
        modestbranding: 1,
        rel: 0,
      },
      events: {
        onReady: () => {
          this.ytReady = true;
          this.applyEffectiveVolume();
        },
      },
    });
  }

  private async syncYouTube(
    videoId: string,
    isPlaying: boolean,
    posMs: number,
    trackChanged: boolean
  ): Promise<void> {
    await this.ensureYouTubePlayer(videoId);
    if (!this.ytPlayer || !this.ytReady) return;
    try {
      if (trackChanged || this.ytLoadedVideoId !== videoId) {
        this.ytLoadedVideoId = videoId;
        this.ytPlayer.loadVideoById(videoId, Math.floor(posMs / 1000));
      } else {
        const current = this.ytPlayer.getCurrentTime?.() ?? posMs / 1000;
        if (Math.abs(current - posMs / 1000) > 2.5) {
          this.ytPlayer.seekTo(posMs / 1000, true);
        }
      }
      if (isPlaying) {
        this.ytPlayer.playVideo();
      } else {
        this.ytPlayer.pauseVideo();
      }
    } catch {
      // Ignore transient YT iframe API errors
    }
  }

  private stopHtmlAudio(): void {
    if (this.audioEl) {
      this.audioEl.pause();
    }
  }

  private stopSynth(): void {
    if (this.synthTimer !== null) {
      window.clearInterval(this.synthTimer);
      this.synthTimer = null;
    }
    this.synthTrackKey = null;
    if (this.synthCtx) {
      void this.synthCtx.close().catch(() => {});
      this.synthCtx = null;
      this.synthGain = null;
    }
  }

  private stopYouTube(): void {
    if (this.ytPlayer && this.ytReady) {
      try {
        this.ytPlayer.stopVideo();
      } catch {
        // Ignore
      }
    }
  }

  stopAllEngines(): void {
    this.stopHtmlAudio();
    this.stopSynth();
    this.stopYouTube();
  }
}

export const musicPlayerEngine = new MusicPlayerEngine();
