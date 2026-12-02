export type DetectedSource =
  | { sourceType: 'youtube'; youtubeVideoId: string; normalizedInput: string }
  | {
      sourceType: 'spotify';
      spotifyId: string;
      spotifyKind: 'track' | 'album' | 'playlist';
      normalizedInput: string;
    }
  | { sourceType: 'direct_audio'; normalizedInput: string }
  | { sourceType: 'search'; normalizedInput: string };

const YOUTUBE_ID_RE =
  /(?:youtube\.com\/(?:watch\?(?:.*&)?v=|embed\/|shorts\/|live\/)|youtu\.be\/)([A-Za-z0-9_-]{11})/;

const SPOTIFY_RE =
  /open\.spotify\.com\/(?:intl-[a-z]+\/)?(track|album|playlist)\/([A-Za-z0-9]+)/i;

const DIRECT_AUDIO_RE = /^https?:\/\/.+\.(mp3|wav|ogg|m4a|aac|flac)(\?.*)?$/i;

/**
 * Detects whether a user music query is a YouTube link, Spotify link, direct audio URL, or search phrase.
 */
export function detectTrackSource(rawInput: string): DetectedSource {
  const normalizedInput = rawInput.trim();

  const ytMatch = normalizedInput.match(YOUTUBE_ID_RE);
  if (ytMatch?.[1]) {
    return {
      sourceType: 'youtube',
      youtubeVideoId: ytMatch[1],
      normalizedInput,
    };
  }

  const spMatch = normalizedInput.match(SPOTIFY_RE);
  if (spMatch?.[1] && spMatch[2]) {
    return {
      sourceType: 'spotify',
      spotifyKind: spMatch[1].toLowerCase() as 'track' | 'album' | 'playlist',
      spotifyId: spMatch[2],
      normalizedInput,
    };
  }

  if (DIRECT_AUDIO_RE.test(normalizedInput)) {
    return {
      sourceType: 'direct_audio',
      normalizedInput,
    };
  }

  return {
    sourceType: 'search',
    normalizedInput,
  };
}

export interface SoundClipValidationInput {
  name: string;
  durationMs: number;
  byteLength: number;
  mimeType: string;
}

export function validateSoundClipMeta(
  input: SoundClipValidationInput
): { ok: true } | { ok: false; reason: string } {
  if (!input.name.trim()) {
    return { ok: false, reason: 'Sound name is required.' };
  }
  if (input.durationMs <= 0 || input.durationMs > 15_000) {
    return { ok: false, reason: 'Soundboard clips must be between 0.1s and 15s.' };
  }
  if (input.byteLength <= 0 || input.byteLength > 3 * 1024 * 1024) {
    return { ok: false, reason: 'Soundboard clip file must be under 3 MB.' };
  }
  if (!input.mimeType.toLowerCase().startsWith('audio/')) {
    return { ok: false, reason: 'File must be an audio format (MP3, WAV, OGG, or WebM).' };
  }
  return { ok: true };
}

const INVITE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

/**
 * Generates an 8-character uppercase invite code avoiding ambiguous characters.
 */
export function generateInviteCode(length = 8): string {
  let code = '';
  for (let i = 0; i < length; i++) {
    code += INVITE_ALPHABET[Math.floor(Math.random() * INVITE_ALPHABET.length)];
  }
  return code;
}
