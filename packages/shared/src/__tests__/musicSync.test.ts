import { describe, expect, it } from 'vitest';
import { computeDuckedMusicGain, computeSyncedPositionMs } from '../musicSync.js';
import type { MusicQueueState } from '../types.js';

describe('computeSyncedPositionMs', () => {
  const baseTrack = {
    id: 't1',
    title: 'Midnight Drift',
    artist: 'Cordis Radio',
    sourceType: 'synth_preset' as const,
    durationMs: 180_000,
    addedBy: 'u1',
    addedByName: 'Alex',
  };

  it('returns 0 when there is no current track', () => {
    const state: MusicQueueState = {
      channelId: 'c1',
      isPlaying: false,
      currentTrack: null,
      queue: [],
      positionMs: 0,
      updatedAtMs: 1000,
      volume: 70,
      loopMode: 'off',
      autoDuck: true,
    };
    expect(computeSyncedPositionMs(state, 5000)).toBe(0);
  });

  it('returns fixed positionMs when paused', () => {
    const state: MusicQueueState = {
      channelId: 'c1',
      isPlaying: false,
      currentTrack: baseTrack,
      queue: [],
      positionMs: 42_000,
      updatedAtMs: 1000,
      volume: 70,
      loopMode: 'off',
      autoDuck: true,
    };
    expect(computeSyncedPositionMs(state, 99_000)).toBe(42_000);
  });

  it('advances elapsed time while playing and clamps to durationMs', () => {
    const state: MusicQueueState = {
      channelId: 'c1',
      isPlaying: true,
      currentTrack: baseTrack,
      queue: [],
      positionMs: 10_000,
      updatedAtMs: 1_000,
      volume: 70,
      loopMode: 'off',
      autoDuck: true,
    };
    expect(computeSyncedPositionMs(state, 6_000)).toBe(15_000);
    expect(computeSyncedPositionMs(state, 500_000)).toBe(180_000);
  });
});

describe('computeDuckedMusicGain', () => {
  it('ducks music gain to 58% when autoDuck is enabled and speakers are active', () => {
    expect(computeDuckedMusicGain(100, 1, true)).toBeCloseTo(0.58, 2);
    expect(computeDuckedMusicGain(50, 3, true)).toBeCloseTo(0.29, 2);
  });

  it('returns full normalized gain when nobody is speaking or autoDuck is disabled', () => {
    expect(computeDuckedMusicGain(100, 0, true)).toBeCloseTo(1, 2);
    expect(computeDuckedMusicGain(80, 2, false)).toBeCloseTo(0.8, 2);
    expect(computeDuckedMusicGain(150, 0, false)).toBe(1);
    expect(computeDuckedMusicGain(-20, 0, false)).toBe(0);
  });
});
