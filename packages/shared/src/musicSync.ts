import type { MusicQueueState } from './types.js';

const AUTO_DUCK_FACTOR = 0.58;

/**
 * Computes the authoritative playback position in milliseconds for a synchronized music queue.
 */
export function computeSyncedPositionMs(state: MusicQueueState, nowMs = Date.now()): number {
  if (!state.currentTrack) {
    return 0;
  }

  const duration = Math.max(0, state.currentTrack.durationMs);
  const basePos = Math.max(0, state.positionMs);

  if (!state.isPlaying) {
    return duration > 0 ? Math.min(basePos, duration) : basePos;
  }

  const elapsed = Math.max(0, nowMs - state.updatedAtMs);
  const nextPos = basePos + elapsed;
  return duration > 0 ? Math.min(nextPos, duration) : nextPos;
}

/**
 * Computes normalized WebAudio gain [0..1] for the music bot, smoothly ducking when people speak.
 */
export function computeDuckedMusicGain(
  baseVolumePercent: number,
  activeSpeakerCount: number,
  autoDuckEnabled: boolean
): number {
  const clampedPercent = Math.max(0, Math.min(100, baseVolumePercent));
  const normalized = clampedPercent / 100;

  if (autoDuckEnabled && activeSpeakerCount > 0) {
    return Number((normalized * AUTO_DUCK_FACTOR).toFixed(4));
  }

  return normalized;
}
