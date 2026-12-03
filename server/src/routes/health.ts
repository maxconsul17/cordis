import type { FastifyInstance } from 'fastify';
import type { ServerEnv } from '../app.js';

export function registerHealthRoutes(fastify: FastifyInstance, env: ServerEnv): void {
  fastify.get('/', async () => {
    return {
      service: 'cordis-api',
      status: 'ok',
      health: '/health',
    };
  });

  fastify.get('/health', async () => {
    return {
      status: 'ok',
      uptimeSec: Math.round(process.uptime()),
      capabilities: {
        livekitConfigured: Boolean(env.LIVEKIT_URL && env.LIVEKIT_API_KEY && env.LIVEKIT_API_SECRET),
        supabaseConfigured: Boolean(env.SUPABASE_URL && env.SUPABASE_SERVICE_ROLE_KEY),
        spotifyConfigured: Boolean(env.SPOTIFY_CLIENT_ID && env.SPOTIFY_CLIENT_SECRET),
      },
    };
  });
}
