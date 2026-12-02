import type { FastifyInstance } from 'fastify';
import { AccessToken } from 'livekit-server-sdk';
import { z } from 'zod';
import type { ServerEnv } from '../app.js';

const tokenBodySchema = z.object({
  roomId: z.string().min(1),
  userId: z.string().min(1),
  displayName: z.string().min(1),
});

export function registerLiveKitRoutes(fastify: FastifyInstance, env: ServerEnv): void {
  fastify.post('/api/livekit/token', async (request, reply) => {
    const parsed = tokenBodySchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: 'Invalid token payload', issues: parsed.error.issues });
    }

    const { roomId, userId, displayName } = parsed.data;

    if (!env.LIVEKIT_URL || !env.LIVEKIT_API_KEY || !env.LIVEKIT_API_SECRET) {
      return {
        mode: 'p2p-mesh',
        roomId,
      };
    }

    const token = new AccessToken(env.LIVEKIT_API_KEY, env.LIVEKIT_API_SECRET, {
      identity: userId,
      name: displayName,
      ttl: '6h',
    });

    token.addGrant({
      room: roomId,
      roomJoin: true,
      canPublish: true,
      canSubscribe: true,
      canPublishData: true,
    });

    const jwt = await token.toJwt();
    return {
      mode: 'livekit',
      roomId,
      url: env.LIVEKIT_URL,
      token: jwt,
    };
  });
}
