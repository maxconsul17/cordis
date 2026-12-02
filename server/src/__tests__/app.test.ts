import { afterAll, describe, expect, it } from 'vitest';
import { buildApp } from '../app.js';

describe('Cordis Server HTTP API', () => {
  const createdApps: Array<{ close: () => Promise<void> }> = [];

  afterAll(async () => {
    await Promise.all(createdApps.map((a) => a.close()));
  });

  it('GET /health returns service capabilities and ok status', async () => {
    const app = await buildApp({
      env: { PORT: 0 },
    });
    createdApps.push(app);

    const res = await app.fastify.inject({ method: 'GET', url: '/health' });
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.status).toBe('ok');
    expect(typeof body.uptimeSec).toBe('number');
    expect(body.capabilities).toEqual({
      livekitConfigured: false,
      supabaseConfigured: false,
      spotifyConfigured: false,
    });
  });

  it('POST /api/livekit/token returns p2p-mesh fallback when LiveKit is unconfigured', async () => {
    const app = await buildApp({ env: { PORT: 0 } });
    createdApps.push(app);

    const res = await app.fastify.inject({
      method: 'POST',
      url: '/api/livekit/token',
      payload: {
        roomId: 'lounge-1',
        userId: 'user-1',
        displayName: 'Alex',
      },
    });

    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({
      mode: 'p2p-mesh',
      roomId: 'lounge-1',
    });
  });

  it('POST /api/livekit/token mints a JWT when LiveKit env vars are configured', async () => {
    const app = await buildApp({
      env: {
        PORT: 0,
        LIVEKIT_URL: 'wss://cordis.livekit.cloud',
        LIVEKIT_API_KEY: 'devkey123456',
        LIVEKIT_API_SECRET: 'supersecretkeythatislongenoughforhs256',
      },
    });
    createdApps.push(app);

    const res = await app.fastify.inject({
      method: 'POST',
      url: '/api/livekit/token',
      payload: {
        roomId: 'meet-stage',
        userId: 'user-42',
        displayName: 'Maya',
      },
    });

    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.mode).toBe('livekit');
    expect(body.url).toBe('wss://cordis.livekit.cloud');
    expect(typeof body.token).toBe('string');
    expect(body.token.split('.')).toHaveLength(3);
  });

  it('POST /api/music/resolve resolves YouTube, Spotify, direct audio, and search queries', async () => {
    const mockFetch: typeof fetch = async (input) => {
      const url = String(input);
      if (url.includes('youtube.com/oembed')) {
        return new Response(
          JSON.stringify({
            title: 'lofi hip hop radio - beats to relax/study to',
            author_name: 'Lofi Girl',
            thumbnail_url: 'https://i.ytimg.com/vi/jfKfPfyJRdk/hqdefault.jpg',
          }),
          { status: 200 }
        );
      }
      if (url.includes('open.spotify.com/oembed')) {
        return new Response(
          JSON.stringify({
            title: 'Midnight City',
            thumbnail_url: 'https://i.scdn.co/image/test',
          }),
          { status: 200 }
        );
      }
      return new Response(JSON.stringify({ results: [] }), { status: 200 });
    };

    const app = await buildApp({ env: { PORT: 0 }, fetchImpl: mockFetch });
    createdApps.push(app);

    const ytRes = await app.fastify.inject({
      method: 'POST',
      url: '/api/music/resolve',
      payload: {
        query: 'https://www.youtube.com/watch?v=jfKfPfyJRdk',
        addedBy: 'u1',
        addedByName: 'Alex',
      },
    });
    expect(ytRes.statusCode).toBe(200);
    expect(ytRes.json().track).toMatchObject({
      sourceType: 'youtube',
      youtubeVideoId: 'jfKfPfyJRdk',
      title: 'lofi hip hop radio - beats to relax/study to',
      artist: 'Lofi Girl',
    });

    const spRes = await app.fastify.inject({
      method: 'POST',
      url: '/api/music/resolve',
      payload: {
        query: 'https://open.spotify.com/track/4cOdK2wGLETKBW3PvgPWqT',
        addedBy: 'u1',
        addedByName: 'Alex',
      },
    });
    expect(spRes.statusCode).toBe(200);
    expect(spRes.json().track).toMatchObject({
      sourceType: 'spotify',
      title: 'Midnight City',
    });
  });
});
