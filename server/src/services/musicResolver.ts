import { randomUUID } from 'node:crypto';
import { detectTrackSource, type MusicTrack } from '@cordis/shared';

export interface MusicResolverOptions {
  fetchImpl?: typeof fetch;
  spotifyClientId?: string;
  spotifyClientSecret?: string;
}

export const BUILTIN_PRESET_TRACKS: Array<Omit<MusicTrack, 'id' | 'addedBy' | 'addedByName'>> = [
  {
    title: 'Midnight Study Lofi',
    artist: 'Cordis Radio (Built-in Synth)',
    sourceType: 'synth_preset',
    streamUrl: 'synth:lofi-midnight',
    durationMs: 180_000,
    artworkUrl: 'https://images.unsplash.com/photo-1511671782779-c97d3d27a1d4?w=240&q=80',
  },
  {
    title: 'Neon Highway Synthwave',
    artist: 'Cordis Radio (Built-in Synth)',
    sourceType: 'synth_preset',
    streamUrl: 'synth:neon-highway',
    durationMs: 195_000,
    artworkUrl: 'https://images.unsplash.com/photo-1514525253161-7a46d19cd819?w=240&q=80',
  },
  {
    title: 'Deep Focus Ambient Pad',
    artist: 'Cordis Radio (Built-in Synth)',
    sourceType: 'synth_preset',
    streamUrl: 'synth:deep-focus',
    durationMs: 240_000,
    artworkUrl: 'https://images.unsplash.com/photo-1470225620780-dba8ba36b745?w=240&q=80',
  },
  {
    title: 'Arcade Chill Chiptune',
    artist: 'Cordis Radio (Built-in Synth)',
    sourceType: 'synth_preset',
    streamUrl: 'synth:arcade-chill',
    durationMs: 150_000,
    artworkUrl: 'https://images.unsplash.com/photo-1511379938547-c1f69419868d?w=240&q=80',
  },
];

async function safeFetchJson<T>(
  fetchFn: typeof fetch,
  url: string,
  init?: RequestInit
): Promise<T | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 4500);
  try {
    const res = await fetchFn(url, { ...init, signal: controller.signal });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function fetchSpotifyToken(
  fetchFn: typeof fetch,
  clientId: string,
  clientSecret: string
): Promise<string | null> {
  const auth = Buffer.from(`${clientId}:${clientSecret}`).toString('base64');
  const data = await safeFetchJson<{ access_token?: string }>(
    fetchFn,
    'https://accounts.spotify.com/api/token',
    {
      method: 'POST',
      headers: {
        Authorization: `Basic ${auth}`,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: 'grant_type=client_credentials',
    }
  );
  return data?.access_token ?? null;
}

async function searchItunesPreview(
  fetchFn: typeof fetch,
  term: string
): Promise<{
  title: string;
  artist: string;
  artworkUrl?: string;
  previewUrl?: string;
  durationMs: number;
} | null> {
  const url = `https://itunes.apple.com/search?term=${encodeURIComponent(term)}&entity=song&limit=1`;
  const data = await safeFetchJson<{
    results?: Array<{
      trackName?: string;
      artistName?: string;
      artworkUrl100?: string;
      previewUrl?: string;
      trackTimeMillis?: number;
    }>;
  }>(fetchFn, url);

  const hit = data?.results?.[0];
  if (!hit?.trackName) return null;
  return {
    title: hit.trackName,
    artist: hit.artistName ?? 'Unknown Artist',
    artworkUrl: hit.artworkUrl100?.replace('100x100bb', '300x300bb'),
    previewUrl: hit.previewUrl,
    durationMs: hit.previewUrl ? 30_000 : hit.trackTimeMillis ?? 180_000,
  };
}

export async function resolveMusicQuery(
  rawQuery: string,
  addedBy: string,
  addedByName: string,
  options: MusicResolverOptions = {}
): Promise<MusicTrack> {
  const fetchFn = options.fetchImpl ?? fetch;
  const detected = detectTrackSource(rawQuery);
  const id = randomUUID();

  if (detected.sourceType === 'youtube') {
    const watchUrl = `https://www.youtube.com/watch?v=${detected.youtubeVideoId}`;
    const oembed = await safeFetchJson<{
      title?: string;
      author_name?: string;
      thumbnail_url?: string;
    }>(fetchFn, `https://www.youtube.com/oembed?url=${encodeURIComponent(watchUrl)}&format=json`);

    return {
      id,
      title: oembed?.title ?? `YouTube Track (${detected.youtubeVideoId})`,
      artist: oembed?.author_name ?? 'YouTube',
      artworkUrl:
        oembed?.thumbnail_url ??
        `https://i.ytimg.com/vi/${detected.youtubeVideoId}/hqdefault.jpg`,
      sourceType: 'youtube',
      youtubeVideoId: detected.youtubeVideoId,
      externalUrl: watchUrl,
      durationMs: 240_000,
      addedBy,
      addedByName,
    };
  }

  if (detected.sourceType === 'spotify') {
    let title = `Spotify ${detected.spotifyKind}`;
    let artist = 'Spotify';
    let artworkUrl: string | undefined;
    let streamUrl: string | undefined;
    let durationMs = 180_000;

    if (options.spotifyClientId && options.spotifyClientSecret && detected.spotifyKind === 'track') {
      const token = await fetchSpotifyToken(
        fetchFn,
        options.spotifyClientId,
        options.spotifyClientSecret
      );
      if (token) {
        const spTrack = await safeFetchJson<{
          name?: string;
          duration_ms?: number;
          preview_url?: string | null;
          artists?: Array<{ name: string }>;
          album?: { images?: Array<{ url: string }> };
        }>(fetchFn, `https://api.spotify.com/v1/tracks/${detected.spotifyId}`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (spTrack?.name) {
          title = spTrack.name;
          artist = spTrack.artists?.map((a) => a.name).join(', ') || 'Spotify';
          artworkUrl = spTrack.album?.images?.[0]?.url;
          streamUrl = spTrack.preview_url ?? undefined;
          durationMs = spTrack.duration_ms ?? 180_000;
        }
      }
    }

    if (title.startsWith('Spotify ')) {
      const oembed = await safeFetchJson<{
        title?: string;
        thumbnail_url?: string;
      }>(
        fetchFn,
        `https://open.spotify.com/oembed?url=${encodeURIComponent(detected.normalizedInput)}`
      );
      if (oembed?.title) {
        title = oembed.title;
      }
      if (oembed?.thumbnail_url) {
        artworkUrl = oembed.thumbnail_url;
      }
    }

    if (!streamUrl && title && !title.startsWith('Spotify ')) {
      const matched = await searchItunesPreview(fetchFn, title);
      if (matched?.previewUrl) {
        streamUrl = matched.previewUrl;
        artist = artist === 'Spotify' ? matched.artist : artist;
        durationMs = matched.durationMs;
      }
    }

    return {
      id,
      title,
      artist,
      artworkUrl,
      sourceType: 'spotify',
      streamUrl: streamUrl ?? 'synth:lofi-midnight',
      externalUrl: detected.normalizedInput,
      durationMs,
      addedBy,
      addedByName,
    };
  }

  if (detected.sourceType === 'direct_audio') {
    const filename = detected.normalizedInput.split('/').pop()?.split('?')[0] || 'Audio Stream';
    return {
      id,
      title: decodeURIComponent(filename),
      artist: 'Direct Audio Stream',
      sourceType: 'direct_audio',
      streamUrl: detected.normalizedInput,
      externalUrl: detected.normalizedInput,
      durationMs: 210_000,
      addedBy,
      addedByName,
    };
  }

  // Search query: check built-in presets first
  const qLower = detected.normalizedInput.toLowerCase();
  const presetMatch = BUILTIN_PRESET_TRACKS.find(
    (p) =>
      p.title.toLowerCase().includes(qLower) ||
      (p.streamUrl && p.streamUrl.toLowerCase().includes(qLower))
  );
  if (presetMatch) {
    return {
      ...presetMatch,
      id,
      addedBy,
      addedByName,
    };
  }

  const itunesHit = await searchItunesPreview(fetchFn, detected.normalizedInput);
  if (itunesHit) {
    return {
      id,
      title: itunesHit.title,
      artist: itunesHit.artist,
      artworkUrl: itunesHit.artworkUrl,
      sourceType: itunesHit.previewUrl ? 'direct_audio' : 'synth_preset',
      streamUrl: itunesHit.previewUrl ?? 'synth:neon-highway',
      durationMs: itunesHit.durationMs,
      addedBy,
      addedByName,
    };
  }

  return {
    id,
    title: detected.normalizedInput,
    artist: 'Cordis Radio Synth',
    sourceType: 'synth_preset',
    streamUrl: 'synth:lofi-midnight',
    durationMs: 180_000,
    addedBy,
    addedByName,
  };
}
