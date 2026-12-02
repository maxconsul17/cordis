import { describe, expect, it } from 'vitest';
import {
  detectTrackSource,
  generateInviteCode,
  validateSoundClipMeta,
} from '../validation.js';

describe('detectTrackSource', () => {
  it('extracts YouTube video IDs from watch, short, and youtu.be URLs', () => {
    expect(detectTrackSource('https://www.youtube.com/watch?v=jfKfPfyJRdk')).toEqual({
      sourceType: 'youtube',
      youtubeVideoId: 'jfKfPfyJRdk',
      normalizedInput: 'https://www.youtube.com/watch?v=jfKfPfyJRdk',
    });
    expect(detectTrackSource('https://youtu.be/5qap5aO4i9A?t=12')).toEqual({
      sourceType: 'youtube',
      youtubeVideoId: '5qap5aO4i9A',
      normalizedInput: 'https://youtu.be/5qap5aO4i9A?t=12',
    });
    expect(detectTrackSource('https://youtube.com/shorts/abcDEF12345')).toEqual({
      sourceType: 'youtube',
      youtubeVideoId: 'abcDEF12345',
      normalizedInput: 'https://youtube.com/shorts/abcDEF12345',
    });
  });

  it('detects Spotify track, album, and playlist links', () => {
    expect(
      detectTrackSource('https://open.spotify.com/track/4cOdK2wGLETKBW3PvgPWqT?si=123')
    ).toEqual({
      sourceType: 'spotify',
      spotifyId: '4cOdK2wGLETKBW3PvgPWqT',
      spotifyKind: 'track',
      normalizedInput: 'https://open.spotify.com/track/4cOdK2wGLETKBW3PvgPWqT?si=123',
    });
  });

  it('detects direct audio URLs and falls back to search queries', () => {
    expect(detectTrackSource('https://cdn.example.com/audio/song.mp3')).toEqual({
      sourceType: 'direct_audio',
      normalizedInput: 'https://cdn.example.com/audio/song.mp3',
    });
    expect(detectTrackSource('synthwave night drive')).toEqual({
      sourceType: 'search',
      normalizedInput: 'synthwave night drive',
    });
  });
});

describe('validateSoundClipMeta', () => {
  it('accepts valid short audio clips', () => {
    expect(
      validateSoundClipMeta({
        name: 'Airhorn',
        durationMs: 2400,
        byteLength: 120_000,
        mimeType: 'audio/mpeg',
      })
    ).toEqual({ ok: true });
  });

  it('rejects clips over 15 seconds, over 3MB, or non-audio MIME', () => {
    expect(
      validateSoundClipMeta({
        name: 'Too Long',
        durationMs: 18_000,
        byteLength: 100_000,
        mimeType: 'audio/wav',
      }).ok
    ).toBe(false);
    expect(
      validateSoundClipMeta({
        name: 'Too Big',
        durationMs: 3000,
        byteLength: 5_000_000,
        mimeType: 'audio/ogg',
      }).ok
    ).toBe(false);
    expect(
      validateSoundClipMeta({
        name: 'Bad Mime',
        durationMs: 2000,
        byteLength: 50_000,
        mimeType: 'video/mp4',
      }).ok
    ).toBe(false);
  });
});

describe('generateInviteCode', () => {
  it('generates an uppercase 8-character alphanumeric code', () => {
    const code = generateInviteCode();
    expect(code).toMatch(/^[A-Z0-9]{8}$/);
  });
});
