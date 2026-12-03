import { createClient } from '@supabase/supabase-js';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import type { Channel, Server, UserProfile } from '@cordis/shared';

export interface VerifiedAuthUser {
  id: string;
  email?: string;
  displayName: string;
  avatarUrl?: string;
}

export interface SupabaseAdminLike {
  getUserByToken: (token: string) => Promise<VerifiedAuthUser | null>;
  ensureProfile: (user: VerifiedAuthUser) => Promise<UserProfile>;
  joinServerByInviteCode: (
    inviteCode: string,
    userId: string
  ) => Promise<{ server: Server; channels: Channel[] } | null>;
}

export function createSupabaseAdminService(
  supabaseUrl: string,
  serviceRoleKey: string
): SupabaseAdminLike {
  const admin = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  return {
    async getUserByToken(token: string): Promise<VerifiedAuthUser | null> {
      const { data, error } = await admin.auth.getUser(token);
      if (error || !data.user) return null;
      const meta = (data.user.user_metadata ?? {}) as Record<string, unknown>;
      const emailPrefix = data.user.email?.split('@')[0] ?? `user_${data.user.id.slice(0, 6)}`;
      return {
        id: data.user.id,
        email: data.user.email,
        displayName:
          (typeof meta.display_name === 'string' && meta.display_name) || emailPrefix,
        avatarUrl: typeof meta.avatar_url === 'string' ? meta.avatar_url : undefined,
      };
    },

    async ensureProfile(user: VerifiedAuthUser): Promise<UserProfile> {
      const { data: existing } = await admin
        .from('profiles')
        .select('*')
        .eq('id', user.id)
        .maybeSingle();

      if (existing) {
        return {
          id: existing.id,
          username: existing.username,
          displayName: existing.display_name,
          avatarUrl: existing.avatar_url ?? undefined,
          status: existing.status,
          customStatus: existing.custom_status ?? undefined,
        };
      }

      const base =
        user.displayName.toLowerCase().replace(/[^a-z0-9_]/g, '') || 'member';
      const username = `${base}_${user.id.slice(0, 6)}`;

      const { data: inserted, error } = await admin
        .from('profiles')
        .upsert(
          {
            id: user.id,
            username,
            display_name: user.displayName,
            avatar_url: user.avatarUrl ?? null,
          },
          { onConflict: 'id', ignoreDuplicates: true }
        )
        .select()
        .single();

      if (error || !inserted) {
        throw new Error(error?.message || 'Failed to ensure profile');
      }

      return {
        id: inserted.id,
        username: inserted.username,
        displayName: inserted.display_name,
        avatarUrl: inserted.avatar_url ?? undefined,
        status: inserted.status,
        customStatus: inserted.custom_status ?? undefined,
      };
    },

    async joinServerByInviteCode(inviteCode: string, userId: string) {
      const code = inviteCode.trim().toUpperCase();
      const { data: srv, error: srvErr } = await admin
        .from('servers')
        .select('*')
        .eq('invite_code', code)
        .maybeSingle();

      if (srvErr) throw new Error(srvErr.message);
      if (!srv) return null;

      const { error: memberErr } = await admin
        .from('server_members')
        .upsert(
          { server_id: srv.id, user_id: userId, role: 'member' },
          { onConflict: 'server_id,user_id', ignoreDuplicates: true }
        );

      if (memberErr) throw new Error(memberErr.message);

      const { data: chans, error: chanErr } = await admin
        .from('channels')
        .select('*')
        .eq('server_id', srv.id)
        .order('position');

      if (chanErr) throw new Error(chanErr.message);

      return {
        server: {
          id: srv.id,
          name: srv.name,
          iconUrl: srv.icon_url ?? undefined,
          accentColor: srv.accent_color,
          ownerId: srv.owner_id,
          inviteCode: srv.invite_code,
          createdAt: srv.created_at,
        },
        channels: (chans ?? []).map((c) => ({
          id: c.id,
          serverId: c.server_id,
          name: c.name,
          topic: c.topic ?? undefined,
          type: c.type,
          position: c.position,
        })),
      };
    },
  };
}

const joinBodySchema = z.object({
  inviteCode: z.string().min(1),
});

function extractBearerToken(headerValue?: string | string[]): string | null {
  if (!headerValue || Array.isArray(headerValue)) return null;
  const match = headerValue.match(/^Bearer\s+(.+)$/i);
  return match?.[1]?.trim() || null;
}

export function registerServerRoutes(
  fastify: FastifyInstance,
  supabaseAdmin: SupabaseAdminLike | null
): void {
  fastify.post('/api/servers/ensure-profile', async (request, reply) => {
    const token = extractBearerToken(request.headers.authorization);
    if (!token) {
      return reply.code(401).send({ error: 'Missing bearer token' });
    }
    if (!supabaseAdmin) {
      return reply.code(501).send({ error: 'Supabase admin is not configured on server' });
    }
    const user = await supabaseAdmin.getUserByToken(token);
    if (!user) {
      return reply.code(401).send({ error: 'Invalid or expired auth token' });
    }
    const profile = await supabaseAdmin.ensureProfile(user);
    return { profile };
  });

  fastify.post('/api/servers/join', async (request, reply) => {
    const token = extractBearerToken(request.headers.authorization);
    if (!token) {
      return reply.code(401).send({ error: 'Missing bearer token' });
    }
    if (!supabaseAdmin) {
      return reply.code(501).send({ error: 'Supabase admin is not configured on server' });
    }
    const parsed = joinBodySchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: 'Invite code is required' });
    }

    const user = await supabaseAdmin.getUserByToken(token);
    if (!user) {
      return reply.code(401).send({ error: 'Invalid or expired auth token' });
    }

    await supabaseAdmin.ensureProfile(user);
    const joined = await supabaseAdmin.joinServerByInviteCode(
      parsed.data.inviteCode.trim().toUpperCase(),
      user.id
    );
    if (!joined) {
      return reply.code(404).send({ error: 'Invite code not found' });
    }

    return joined;
  });
}
