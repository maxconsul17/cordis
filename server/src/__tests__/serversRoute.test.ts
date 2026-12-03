import { afterAll, describe, expect, it } from 'vitest';
import { io as createClient } from 'socket.io-client';
import { buildApp, type SupabaseAdminLike } from '../app.js';

describe('Server Join, Members & Profile Repair Routes', () => {
  const apps: Array<{ close: () => Promise<void> }> = [];

  afterAll(async () => {
    await Promise.all(apps.map((a) => a.close()));
  });

  it('POST /api/servers/join returns 401 when Authorization header is missing', async () => {
    const app = await buildApp({ env: { PORT: 0 } });
    apps.push(app);

    const res = await app.fastify.inject({
      method: 'POST',
      url: '/api/servers/join',
      payload: { inviteCode: 'ABC12345' },
    });

    expect(res.statusCode).toBe(401);
  });

  it('POST /api/servers/join emits server:members-updated and welcome message when a new member joins', async () => {
    const mockAdmin: SupabaseAdminLike = {
      getUserByToken: async (token) => {
        if (token !== 'valid-jwt') return null;
        return {
          id: 'user-friend-1',
          email: 'friend@example.com',
          displayName: 'Friend',
        };
      },
      ensureProfile: async (user) => ({
        id: user.id,
        username: `friend_${user.id.slice(0, 4)}`,
        displayName: user.displayName,
        status: 'online',
      }),
      joinServerByInviteCode: async (inviteCode, userId) => {
        if (inviteCode !== 'CORDIS99' || userId !== 'user-friend-1') return null;
        return {
          alreadyMember: false,
          server: {
            id: 'srv-1',
            name: 'Max Squad',
            accentColor: '#6366f1',
            ownerId: 'owner-1',
            inviteCode: 'CORDIS99',
            createdAt: '2026-12-03T00:00:00Z',
          },
          channels: [
            { id: 'ch-1', serverId: 'srv-1', name: 'general', type: 'text', position: 0 },
            { id: 'ch-2', serverId: 'srv-1', name: 'Meet Stage', type: 'video', position: 1 },
          ],
        };
      },
      listServerMembers: async () => [],
      insertWelcomeMessage: async (channelId, content) => ({
        id: 'welcome-1',
        channelId,
        authorId: 'cordis-bot',
        authorName: 'Cordis Bot',
        isBot: true,
        content,
        reactions: [],
        createdAt: '2026-12-03T00:00:00Z',
      }),
    };

    const app = await buildApp({
      env: { PORT: 0 },
      supabaseAdmin: mockAdmin,
    });
    apps.push(app);
    const baseUrl = await app.fastify.listen({ port: 0, host: '127.0.0.1' });

    const ownerSocket = createClient(baseUrl, { transports: ['websocket'] });
    await new Promise<void>((resolve) => ownerSocket.once('connect', () => resolve()));
    await new Promise<void>((resolve) => {
      ownerSocket.emit('channel:subscribe', 'ch-1', () => resolve());
    });

    const membersUpdatedP = new Promise<{ serverId: string }>((resolve) => {
      ownerSocket.once('server:members-updated', resolve);
    });
    const chatWelcomeP = new Promise<{ content: string }>((resolve) => {
      ownerSocket.once('chat:message', resolve);
    });

    const res = await app.fastify.inject({
      method: 'POST',
      url: '/api/servers/join',
      headers: { authorization: 'Bearer valid-jwt' },
      payload: { inviteCode: 'cordis99' },
    });

    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({
      server: { id: 'srv-1', name: 'Max Squad', inviteCode: 'CORDIS99' },
      channels: [
        { id: 'ch-1', name: 'general' },
        { id: 'ch-2', name: 'Meet Stage' },
      ],
    });

    expect(await membersUpdatedP).toEqual({ serverId: 'srv-1' });
    const welcomeMsg = await chatWelcomeP;
    expect(welcomeMsg.content).toContain('Friend');

    ownerSocket.disconnect();
  });

  it('GET /api/servers/:serverId/members returns members list for authenticated user', async () => {
    const mockAdmin: SupabaseAdminLike = {
      getUserByToken: async (token) =>
        token === 'valid-jwt'
          ? { id: 'user-1', email: 'u1@example.com', displayName: 'Max' }
          : null,
      ensureProfile: async (user) => ({
        id: user.id,
        username: 'max_user',
        displayName: user.displayName,
        status: 'online',
      }),
      joinServerByInviteCode: async () => null,
      listServerMembers: async (serverId) =>
        serverId === 'srv-1'
          ? [
              {
                userId: 'user-1',
                username: 'max_user',
                displayName: 'Max',
                role: 'owner',
              },
              {
                userId: 'user-friend-1',
                username: 'friend_user',
                displayName: 'Friend',
                role: 'member',
              },
            ]
          : [],
    };

    const app = await buildApp({
      env: { PORT: 0 },
      supabaseAdmin: mockAdmin,
    });
    apps.push(app);

    const res = await app.fastify.inject({
      method: 'GET',
      url: '/api/servers/srv-1/members',
      headers: { authorization: 'Bearer valid-jwt' },
    });

    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({
      members: [
        { userId: 'user-1', username: 'max_user', displayName: 'Max', role: 'owner' },
        { userId: 'user-friend-1', username: 'friend_user', displayName: 'Friend', role: 'member' },
      ],
    });
  });

  it('POST /api/servers/ensure-profile returns profile for valid bearer token', async () => {
    const mockAdmin: SupabaseAdminLike = {
      getUserByToken: async (token) =>
        token === 'valid-jwt'
          ? { id: 'user-1', email: 'u1@example.com', displayName: 'Max' }
          : null,
      ensureProfile: async (user) => ({
        id: user.id,
        username: 'max_user',
        displayName: user.displayName,
        status: 'online',
      }),
      joinServerByInviteCode: async () => null,
      listServerMembers: async () => [],
    };

    const app = await buildApp({
      env: { PORT: 0 },
      supabaseAdmin: mockAdmin,
    });
    apps.push(app);

    const res = await app.fastify.inject({
      method: 'POST',
      url: '/api/servers/ensure-profile',
      headers: { authorization: 'Bearer valid-jwt' },
    });

    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({
      profile: {
        id: 'user-1',
        username: 'max_user',
        displayName: 'Max',
        status: 'online',
      },
    });
  });
});
