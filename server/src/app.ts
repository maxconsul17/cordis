import Fastify, { type FastifyInstance } from 'fastify';
import cors from '@fastify/cors';
import { Server as SocketIOServer } from 'socket.io';
import { registerHealthRoutes } from './routes/health.js';
import { registerLiveKitRoutes } from './routes/livekit.js';
import { registerMusicRoutes } from './routes/music.js';
import {
  createSupabaseAdminService,
  registerServerRoutes,
  type SupabaseAdminLike,
} from './routes/servers.js';
import { attachSocketHub } from './socket/hub.js';

export type { SupabaseAdminLike } from './routes/servers.js';

export interface ServerEnv {
  PORT?: number;
  CLIENT_ORIGIN?: string;
  SUPABASE_URL?: string;
  SUPABASE_SERVICE_ROLE_KEY?: string;
  LIVEKIT_URL?: string;
  LIVEKIT_API_KEY?: string;
  LIVEKIT_API_SECRET?: string;
  SPOTIFY_CLIENT_ID?: string;
  SPOTIFY_CLIENT_SECRET?: string;
}

export interface BuildAppOptions {
  env?: ServerEnv;
  fetchImpl?: typeof fetch;
  supabaseAdmin?: SupabaseAdminLike | null;
}

export interface CordisApp {
  fastify: FastifyInstance;
  io: SocketIOServer;
  close: () => Promise<void>;
}

export async function buildApp(options: BuildAppOptions = {}): Promise<CordisApp> {
  const env: ServerEnv = options.env ?? {
    PORT: Number(process.env.PORT || 4000),
    CLIENT_ORIGIN: process.env.CLIENT_ORIGIN,
    SUPABASE_URL: process.env.SUPABASE_URL,
    SUPABASE_SERVICE_ROLE_KEY: process.env.SUPABASE_SERVICE_ROLE_KEY,
    LIVEKIT_URL: process.env.LIVEKIT_URL,
    LIVEKIT_API_KEY: process.env.LIVEKIT_API_KEY,
    LIVEKIT_API_SECRET: process.env.LIVEKIT_API_SECRET,
    SPOTIFY_CLIENT_ID: process.env.SPOTIFY_CLIENT_ID,
    SPOTIFY_CLIENT_SECRET: process.env.SPOTIFY_CLIENT_SECRET,
  };

  const fastify = Fastify({ logger: false });

  const allowedOrigins = env.CLIENT_ORIGIN
    ? env.CLIENT_ORIGIN.split(',').map((s) => s.trim())
    : true;

  await fastify.register(cors, {
    origin: allowedOrigins,
    credentials: true,
  });

  const supabaseAdmin =
    options.supabaseAdmin !== undefined
      ? options.supabaseAdmin
      : env.SUPABASE_URL && env.SUPABASE_SERVICE_ROLE_KEY
        ? createSupabaseAdminService(env.SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY)
        : null;

  registerHealthRoutes(fastify, env);
  registerLiveKitRoutes(fastify, env);
  registerMusicRoutes(fastify, env, options.fetchImpl ?? fetch);

  const io = new SocketIOServer(fastify.server, {
    cors: {
      origin: allowedOrigins,
      credentials: true,
    },
  });

  attachSocketHub(io);
  registerServerRoutes(fastify, supabaseAdmin, io);

  return {
    fastify,
    io,
    close: async () => {
      await io.close();
      await fastify.close();
    },
  };
}
