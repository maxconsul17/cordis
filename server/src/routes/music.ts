import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import type { ServerEnv } from '../app.js';
import { BUILTIN_PRESET_TRACKS, resolveMusicQuery } from '../services/musicResolver.js';

const resolveBodySchema = z.object({
  query: z.string().min(1),
  addedBy: z.string().min(1).default('anonymous'),
  addedByName: z.string().min(1).default('Member'),
});

export function registerMusicRoutes(
  fastify: FastifyInstance,
  env: ServerEnv,
  fetchImpl: typeof fetch
): void {
  fastify.get('/api/music/presets', async () => {
    return { presets: BUILTIN_PRESET_TRACKS };
  });

  fastify.post('/api/music/resolve', async (request, reply) => {
    const parsed = resolveBodySchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: 'Query is required' });
    }

    const track = await resolveMusicQuery(
      parsed.data.query,
      parsed.data.addedBy,
      parsed.data.addedByName,
      {
        fetchImpl,
        spotifyClientId: env.SPOTIFY_CLIENT_ID,
        spotifyClientSecret: env.SPOTIFY_CLIENT_SECRET,
      }
    );

    return { track };
  });
}
