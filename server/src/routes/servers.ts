import { createClient } from '@supabase/supabase-js';
import type { FastifyInstance } from 'fastify';
import type { Server as SocketIOServer } from 'socket.io';
import { z } from 'zod';
import type {
  Channel,
  ChatMessage,
  Server,
  ServerMemberProfile,
  UserProfile,
} from '@cordis/shared';

export interface VerifiedAuthUser {
  id: string;
  email?: string;
  displayName: string;
  avatarUrl?: string;
}

export interface JoinServerResult {
  alreadyMember?: boolean;
  server: Server;
  channels: Channel[];
}

export interface SupabaseAdminLike {
  getUserByToken: (token: string) => Promise<VerifiedAuthUser | null>;
  ensureProfile: (user: VerifiedAuthUser) => Promise<UserProfile>;
  joinServerByInviteCode: (inviteCode: string, userId: string) => Promise<JoinServerResult | null>;
  listServerMembers: (serverId: string) => Promise<ServerMemberProfile[]>;
  insertWelcomeMessage?: (channelId: string, content: string) => Promise<ChatMessage | null>;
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

      const { data: existingMember } = await admin
        .from('server_members')
        .select('user_id')
        .eq('server_id', srv.id)
        .eq('user_id', userId)
        .maybeSingle();

      if (!existingMember) {
        const { error: memberErr } = await admin
          .from('server_members')
          .upsert(
            { server_id: srv.id, user_id: userId, role: 'member' },
            { onConflict: 'server_id,user_id', ignoreDuplicates: true }
          );
        if (memberErr) throw new Error(memberErr.message);
      }

      const { data: chans, error: chanErr } = await admin
        .from('channels')
        .select('*')
        .eq('server_id', srv.id)
        .order('position');

      if (chanErr) throw new Error(chanErr.message);

      return {
        alreadyMember: Boolean(existingMember),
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

    async listServerMembers(serverId: string): Promise<ServerMemberProfile[]> {
      const { data, error } = await admin
        .from('server_members')
        .select('role, joined_at, profiles(id, username, display_name, avatar_url)')
        .eq('server_id', serverId);

      if (error) throw new Error(error.message);

      return (data ?? [])
        .map((row: Record<string, unknown>) => {
          const p = row.profiles as Record<string, unknown> | null;
          if (!p) return null;
          return {
            userId: String(p.id),
            username: String(p.username ?? ''),
            displayName: String(p.display_name ?? 'Member'),
            avatarUrl: p.avatar_url ? String(p.avatar_url) : undefined,
            role: (row.role as 'owner' | 'admin' | 'member') ?? 'member',
            joinedAt: row.joined_at ? String(row.joined_at) : undefined,
          };
        })
        .filter((x): x is NonNullable<typeof x> => x !== null);
    },

    async insertWelcomeMessage(channelId: string, content: string): Promise<ChatMessage | null> {
      const { data, error } = await admin
        .from('messages')
        .insert({
          channel_id: channelId,
          author_id: null,
          author_name: 'Cordis Bot',
          is_bot: true,
          content,
        })
        .select()
        .single();

      if (error || !data) return null;
      return {
        id: data.id,
        channelId: data.channel_id,
        authorId: 'cordis-bot',
        authorName: data.author_name,
        isBot: true,
        content: data.content,
        reactions: [],
        createdAt: data.created_at,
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
  supabaseAdmin: SupabaseAdminLike | null,
  io?: SocketIOServer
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

  fastify.get<{ Params: { serverId: string } }>(
    '/api/servers/:serverId/members',
    async (request, reply) => {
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
      const members = await supabaseAdmin.listServerMembers(request.params.serverId);
      return { members };
    }
  );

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

    const profile = await supabaseAdmin.ensureProfile(user);
    const joined = await supabaseAdmin.joinServerByInviteCode(
      parsed.data.inviteCode.trim().toUpperCase(),
      user.id
    );
    if (!joined) {
      return reply.code(404).send({ error: 'Invite code not found' });
    }

    if (!joined.alreadyMember) {
      io?.emit('server:members-updated', { serverId: joined.server.id });
      const generalChannel =
        joined.channels.find((c) => c.type === 'text' && c.name === 'general') ??
        joined.channels.find((c) => c.type === 'text');
      if (generalChannel && supabaseAdmin.insertWelcomeMessage) {
        const welcome = await supabaseAdmin.insertWelcomeMessage(
          generalChannel.id,
          `👋 **${profile.displayName}** joined **${joined.server.name}**!`
        );
        if (welcome) {
          io?.to(`text:${generalChannel.id}`).emit('chat:message', welcome);
        }
      }
    }

    return {
      server: joined.server,
      channels: joined.channels,
    };
  });
}
