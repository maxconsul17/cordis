import {
  generateInviteCode,
  type Channel,
  type ChannelType,
  type ChatMessage,
  type Server,
  type ServerMemberProfile,
  type SoundboardClip,
  type UserProfile,
} from '@cordis/shared';
import { createSeedSoundboardClips } from '../audio/SoundboardAudioEngine';
import { API_BASE_URL } from './socketClient';
import { isSupabaseConfigured, supabase } from './supabaseClient';

interface LocalSnapshot {
  profile: UserProfile | null;
  servers: Server[];
  channels: Channel[];
  messages: Record<string, ChatMessage[]>;
  soundboardClips: SoundboardClip[];
}

const LOCAL_STORAGE_KEY = 'cordis.local.db.v1';
const DB_NAME = 'cordis-media-db';
const DB_STORE = 'blobs';

function randomId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `id-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

async function saveBlobToIndexedDb(key: string, blob: Blob): Promise<string> {
  if (typeof indexedDB === 'undefined') {
    return URL.createObjectURL(blob);
  }
  return new Promise((resolve) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      req.result.createObjectStore(DB_STORE);
    };
    req.onsuccess = () => {
      const db = req.result;
      const tx = db.transaction(DB_STORE, 'readwrite');
      tx.objectStore(DB_STORE).put(blob, key);
      tx.oncomplete = () => resolve(URL.createObjectURL(blob));
      tx.onerror = () => resolve(URL.createObjectURL(blob));
    };
    req.onerror = () => resolve(URL.createObjectURL(blob));
  });
}

async function loadBlobUrlFromIndexedDb(key: string): Promise<string | null> {
  if (typeof indexedDB === 'undefined') return null;
  return new Promise((resolve) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      req.result.createObjectStore(DB_STORE);
    };
    req.onsuccess = () => {
      const db = req.result;
      const tx = db.transaction(DB_STORE, 'readonly');
      const getReq = tx.objectStore(DB_STORE).get(key);
      getReq.onsuccess = () => {
        const blob = getReq.result as Blob | undefined;
        resolve(blob ? URL.createObjectURL(blob) : null);
      };
      getReq.onerror = () => resolve(null);
    };
    req.onerror = () => resolve(null);
  });
}

function createDefaultSeedSnapshot(): LocalSnapshot {
  const serverId = 'srv-cordis-hq';
  const chGeneral = 'ch-general';
  const chMusic = 'ch-music-bot';
  const chLounge = 'ch-lounge';
  const chMeet = 'ch-meet-stage';
  const now = Date.now();

  return {
    profile: null,
    servers: [
      {
        id: serverId,
        name: 'Cordis HQ',
        accentColor: '#6366f1',
        ownerId: 'system',
        inviteCode: 'CORDIS01',
        createdAt: new Date(now - 3600_000).toISOString(),
      },
    ],
    channels: [
      {
        id: chGeneral,
        serverId,
        name: 'general',
        topic: 'Hangout chat, voice notes, file drops & /play commands',
        type: 'text',
        position: 0,
      },
      {
        id: chMusic,
        serverId,
        name: 'music-bot',
        topic: 'Paste YouTube or Spotify links, or run /play lofi',
        type: 'text',
        position: 1,
      },
      {
        id: chLounge,
        serverId,
        name: 'Lounge',
        topic: 'Voice room with RNNoise AI & Soundboard',
        type: 'voice',
        position: 2,
      },
      {
        id: chMeet,
        serverId,
        name: 'Meet Stage',
        topic: 'HD Video Call, Screen Share & Auto-Ducked Music Bot',
        type: 'video',
        position: 3,
      },
    ],
    messages: {
      [chGeneral]: [
        {
          id: 'msg-welcome-1',
          channelId: chGeneral,
          authorId: 'cordis-bot',
          authorName: 'Cordis Bot',
          isBot: true,
          content:
            'Welcome to **Cordis HQ**! Join **Meet Stage** for Google Meet-style HD video, toggle **RNNoise AI** to kill keyboard/fan noise, trigger the **Soundcard**, or drop `/play <youtube or spotify link>` right here.',
          reactions: [{ emoji: '🔥', userIds: ['system'] }, { emoji: '🎧', userIds: ['system'] }],
          createdAt: new Date(now - 180_000).toISOString(),
        },
      ],
      [chMusic]: [
        {
          id: 'msg-music-1',
          channelId: chMusic,
          authorId: 'cordis-bot',
          authorName: 'Cordis Music Bot',
          isBot: true,
          content:
            'Try `/play https://www.youtube.com/watch?v=jfKfPfyJRdk` or `/play neon` to start synchronized playback with smart voice auto-ducking.',
          reactions: [],
          createdAt: new Date(now - 120_000).toISOString(),
        },
      ],
    },
    soundboardClips: createSeedSoundboardClips(),
  };
}

function readLocalSnapshot(): LocalSnapshot {
  try {
    const raw = localStorage.getItem(LOCAL_STORAGE_KEY);
    if (!raw) {
      const seed = createDefaultSeedSnapshot();
      localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(seed));
      return seed;
    }
    return JSON.parse(raw) as LocalSnapshot;
  } catch {
    return createDefaultSeedSnapshot();
  }
}

function writeLocalSnapshot(snapshot: LocalSnapshot): void {
  try {
    localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(snapshot));
  } catch {
    // Ignore storage quota warnings
  }
}

async function ensureSupabaseProfile(): Promise<UserProfile | null> {
  if (!isSupabaseConfigured || !supabase) return null;
  const { data: sessionData } = await supabase.auth.getSession();
  const session = sessionData.session;
  const user = session?.user;
  if (!user) return null;

  const { data: existing } = await supabase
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

  // Repair missing profile via authenticated server route (handles users created before triggers)
  if (session.access_token) {
    try {
      const res = await fetch(`${API_BASE_URL}/api/servers/ensure-profile`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${session.access_token}`,
        },
      });
      if (res.ok) {
        const body = (await res.json()) as { profile: UserProfile };
        return body.profile;
      }
    } catch {
      // Fall back to direct profile insert below
    }
  }

  const meta = (user.user_metadata ?? {}) as Record<string, unknown>;
  const displayName =
    (typeof meta.display_name === 'string' && meta.display_name) ||
    user.email?.split('@')[0] ||
    'Member';
  const username = `${displayName.toLowerCase().replace(/[^a-z0-9_]/g, '') || 'member'}_${user.id.slice(0, 6)}`;

  const { data: inserted } = await supabase
    .from('profiles')
    .insert({
      id: user.id,
      username,
      display_name: displayName,
    })
    .select()
    .maybeSingle();

  if (inserted) {
    return {
      id: inserted.id,
      username: inserted.username,
      displayName: inserted.display_name,
      avatarUrl: inserted.avatar_url ?? undefined,
      status: inserted.status,
      customStatus: inserted.custom_status ?? undefined,
    };
  }

  return {
    id: user.id,
    username,
    displayName,
    status: 'online',
  };
}

export const dataService = {
  async getCurrentProfile(): Promise<UserProfile | null> {
    if (isSupabaseConfigured && supabase) {
      return ensureSupabaseProfile();
    }

    return readLocalSnapshot().profile;
  },

  async signInLocalGuest(displayName: string): Promise<UserProfile> {
    const clean = displayName.trim() || 'Alex';
    const profile: UserProfile = {
      id: randomId(),
      username: clean.toLowerCase().replace(/[^a-z0-9]/g, '') || 'member',
      displayName: clean,
      status: 'online',
      customStatus: 'Ready to talk & vibe',
    };
    const snap = readLocalSnapshot();
    snap.profile = profile;
    writeLocalSnapshot(snap);
    return profile;
  },

  async signInWithSupabase(email: string, password: string): Promise<UserProfile> {
    if (!supabase) throw new Error('Supabase is not configured');
    const { data, error } = await supabase.auth.signInWithPassword({ email, password });
    if (error || !data.user) throw error ?? new Error('Sign in failed');
    const profile = await this.getCurrentProfile();
    if (!profile) {
      return {
        id: data.user.id,
        username: email.split('@')[0],
        displayName: email.split('@')[0],
        status: 'online',
      };
    }
    return profile;
  },

  async signUpWithSupabase(email: string, password: string, displayName: string): Promise<UserProfile> {
    if (!supabase) throw new Error('Supabase is not configured');
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        data: {
          display_name: displayName,
          username: displayName.toLowerCase().replace(/[^a-z0-9_]/g, ''),
        },
      },
    });
    if (error || !data.user) throw error ?? new Error('Sign up failed');
    if (!data.session) {
      throw new Error(
        'Account created! Please confirm your email (or disable Confirm Email in Supabase Auth), then sign in.'
      );
    }
    const profile = await ensureSupabaseProfile();
    return (
      profile ?? {
        id: data.user.id,
        username: displayName.toLowerCase(),
        displayName,
        status: 'online',
      }
    );
  },

  async signOut(): Promise<void> {
    if (isSupabaseConfigured && supabase) {
      await supabase.auth.signOut();
    } else {
      const snap = readLocalSnapshot();
      snap.profile = null;
      writeLocalSnapshot(snap);
    }
  },

  async fetchWorkspaceData(userId: string): Promise<{
    servers: Server[];
    channels: Channel[];
    soundboardClips: SoundboardClip[];
  }> {
    if (isSupabaseConfigured && supabase) {
      const { data: memberships } = await supabase
        .from('server_members')
        .select('server_id')
        .eq('user_id', userId);

      const serverIds = (memberships ?? []).map((m) => m.server_id);
      const serversRes =
        serverIds.length > 0
          ? await supabase.from('servers').select('*').in('id', serverIds)
          : { data: [] };
      const channelsRes =
        serverIds.length > 0
          ? await supabase.from('channels').select('*').in('server_id', serverIds).order('position')
          : { data: [] };
      const clipsRes = await supabase.from('soundboard_clips').select('*').order('created_at');

      const servers: Server[] = (serversRes.data ?? []).map((s) => ({
        id: s.id,
        name: s.name,
        iconUrl: s.icon_url ?? undefined,
        accentColor: s.accent_color,
        ownerId: s.owner_id,
        inviteCode: s.invite_code,
        createdAt: s.created_at,
      }));

      const channels: Channel[] = (channelsRes.data ?? []).map((c) => ({
        id: c.id,
        serverId: c.server_id,
        name: c.name,
        topic: c.topic ?? undefined,
        type: c.type,
        position: c.position,
      }));

      const dbClips: SoundboardClip[] = (clipsRes.data ?? []).map((cl) => ({
        id: cl.id,
        serverId: cl.server_id,
        name: cl.name,
        emoji: cl.emoji,
        category: cl.category,
        storagePath: cl.storage_path,
        publicUrl: cl.public_url ?? undefined,
        durationMs: cl.duration_ms,
        volume: cl.volume,
        hotkey: cl.hotkey ?? undefined,
        uploadedBy: cl.uploaded_by ?? 'system',
        createdAt: cl.created_at,
      }));

      return {
        servers,
        channels,
        soundboardClips: dbClips.length > 0 ? dbClips : createSeedSoundboardClips(),
      };
    }

    const snap = readLocalSnapshot();
    const hydratedClips = await Promise.all(
      snap.soundboardClips.map(async (clip) => {
        if (clip.storagePath.startsWith('idb:')) {
          const blobUrl = await loadBlobUrlFromIndexedDb(clip.storagePath);
          return { ...clip, publicUrl: blobUrl ?? clip.publicUrl };
        }
        return clip;
      })
    );
    return {
      servers: snap.servers,
      channels: snap.channels,
      soundboardClips: hydratedClips,
    };
  },

  async createServer(name: string, ownerId: string): Promise<{ server: Server; channels: Channel[] }> {
    const inviteCode = generateInviteCode();
    if (isSupabaseConfigured && supabase) {
      const { data, error } = await supabase
        .from('servers')
        .insert({ name: name.trim(), owner_id: ownerId, invite_code: inviteCode })
        .select()
        .single();
      if (error || !data) throw error ?? new Error('Failed to create server');
      const { data: chans } = await supabase
        .from('channels')
        .select('*')
        .eq('server_id', data.id)
        .order('position');
      return {
        server: {
          id: data.id,
          name: data.name,
          accentColor: data.accent_color,
          ownerId: data.owner_id,
          inviteCode: data.invite_code,
          createdAt: data.created_at,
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
    }

    const snap = readLocalSnapshot();
    const serverId = randomId();
    const server: Server = {
      id: serverId,
      name: name.trim(),
      accentColor: '#10b981',
      ownerId,
      inviteCode,
      createdAt: new Date().toISOString(),
    };
    const channels: Channel[] = [
      { id: randomId(), serverId, name: 'general', topic: 'Server chat', type: 'text', position: 0 },
      { id: randomId(), serverId, name: 'Lounge', topic: 'Voice hangout', type: 'voice', position: 1 },
      { id: randomId(), serverId, name: 'Meet Stage', topic: 'Live HD video call', type: 'video', position: 2 },
    ];
    snap.servers.push(server);
    snap.channels.push(...channels);
    writeLocalSnapshot(snap);
    return { server, channels };
  },

  async joinServerByInvite(
    inviteCode: string,
    userId: string
  ): Promise<{ server: Server; channels: Channel[] } | null> {
    const code = inviteCode.trim().toUpperCase();
    if (isSupabaseConfigured && supabase) {
      const { data: sessionData } = await supabase.auth.getSession();
      const accessToken = sessionData.session?.access_token;

      // Primary path: verified backend join (handles RLS cleanly and returns server + channels)
      if (accessToken) {
        try {
          const res = await fetch(`${API_BASE_URL}/api/servers/join`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${accessToken}`,
            },
            body: JSON.stringify({ inviteCode: code }),
          });
          if (res.status === 404) return null;
          if (res.ok) {
            return (await res.json()) as { server: Server; channels: Channel[] };
          }
          if (res.status !== 501) {
            const errBody = (await res.json().catch(() => ({}))) as { error?: string };
            throw new Error(errBody.error || 'Failed to join server');
          }
        } catch (err) {
          if (err instanceof Error && !err.message.includes('Failed to fetch')) {
            throw err;
          }
        }
      }

      // Direct Supabase fallback (uses INSERT instead of UPSERT to avoid missing UPDATE RLS policy)
      const { data: server, error: srvErr } = await supabase
        .from('servers')
        .select('*')
        .eq('invite_code', code)
        .maybeSingle();
      if (srvErr) throw new Error(srvErr.message);
      if (!server) return null;

      const { error: memberErr } = await supabase
        .from('server_members')
        .insert({ server_id: server.id, user_id: userId, role: 'member' });

      if (memberErr && memberErr.code !== '23505') {
        throw new Error(memberErr.message);
      }

      const { data: chans, error: chanErr } = await supabase
        .from('channels')
        .select('*')
        .eq('server_id', server.id)
        .order('position');

      if (chanErr) throw new Error(chanErr.message);

      return {
        server: {
          id: server.id,
          name: server.name,
          accentColor: server.accent_color,
          ownerId: server.owner_id,
          inviteCode: server.invite_code,
          createdAt: server.created_at,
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
    }

    const snap = readLocalSnapshot();
    const found = snap.servers.find((s) => s.inviteCode.toUpperCase() === code);
    if (!found) return null;
    return {
      server: found,
      channels: snap.channels.filter((c) => c.serverId === found.id),
    };
  },

  async createChannel(serverId: string, name: string, type: ChannelType): Promise<Channel> {
    const clean = name.trim().replace(/\s+/g, type === 'text' ? '-' : ' ');
    if (isSupabaseConfigured && supabase) {
      const { data, error } = await supabase
        .from('channels')
        .insert({ server_id: serverId, name: clean, type, position: 99 })
        .select()
        .single();
      if (error || !data) throw error ?? new Error('Failed to create channel');
      return {
        id: data.id,
        serverId: data.server_id,
        name: data.name,
        topic: data.topic ?? undefined,
        type: data.type,
        position: data.position,
      };
    }
    const snap = readLocalSnapshot();
    const ch: Channel = {
      id: randomId(),
      serverId,
      name: clean,
      type,
      position: snap.channels.filter((c) => c.serverId === serverId).length,
    };
    snap.channels.push(ch);
    writeLocalSnapshot(snap);
    return ch;
  },

  async fetchMessages(channelId: string): Promise<ChatMessage[]> {
    if (isSupabaseConfigured && supabase) {
      const { data } = await supabase
        .from('messages')
        .select('*')
        .eq('channel_id', channelId)
        .order('created_at', { ascending: true })
        .limit(100);
      return (data ?? []).map((m) => ({
        id: m.id,
        channelId: m.channel_id,
        authorId: m.author_id ?? 'system',
        authorName: m.author_name,
        authorAvatar: m.author_avatar ?? undefined,
        isBot: m.is_bot,
        content: m.content,
        attachmentUrl: m.attachment_url ?? undefined,
        attachmentName: m.attachment_name ?? undefined,
        attachmentType: m.attachment_type ?? undefined,
        voiceNoteUrl: m.voice_note_url ?? undefined,
        voiceNoteDurationMs: m.voice_note_duration_ms ?? undefined,
        replyToId: m.reply_to_id ?? undefined,
        reactions: [],
        createdAt: m.created_at,
      }));
    }
    const snap = readLocalSnapshot();
    return snap.messages[channelId] ?? [];
  },

  async sendMessage(msg: Omit<ChatMessage, 'id' | 'createdAt' | 'reactions'>): Promise<ChatMessage> {
    const fullMsg: ChatMessage = {
      ...msg,
      id: randomId(),
      reactions: [],
      createdAt: new Date().toISOString(),
    };

    if (isSupabaseConfigured && supabase) {
      const { data, error } = await supabase
        .from('messages')
        .insert({
          channel_id: msg.channelId,
          author_id: msg.isBot ? null : msg.authorId,
          author_name: msg.authorName,
          author_avatar: msg.authorAvatar ?? null,
          is_bot: Boolean(msg.isBot),
          content: msg.content,
          attachment_url: msg.attachmentUrl ?? null,
          attachment_name: msg.attachmentName ?? null,
          attachment_type: msg.attachmentType ?? null,
          voice_note_url: msg.voiceNoteUrl ?? null,
          voice_note_duration_ms: msg.voiceNoteDurationMs ?? null,
          reply_to_id: msg.replyToId ?? null,
        })
        .select()
        .single();
      if (error) throw new Error(error.message);
      if (data) {
        fullMsg.id = data.id;
        fullMsg.createdAt = data.created_at;
      }
      return fullMsg;
    }

    const snap = readLocalSnapshot();
    const list = snap.messages[msg.channelId] ?? [];
    list.push(fullMsg);
    snap.messages[msg.channelId] = list.slice(-200);
    writeLocalSnapshot(snap);
    return fullMsg;
  },

  async uploadMediaBlob(
    bucket: 'attachments' | 'soundboard' | 'voice-notes' | 'music-uploads',
    fileName: string,
    blob: Blob
  ): Promise<{ storagePath: string; publicUrl: string }> {
    const cleanName = `${Date.now()}-${fileName.replace(/[^a-zA-Z0-9._-]/g, '_')}`;
    if (isSupabaseConfigured && supabase) {
      const { data, error } = await supabase.storage.from(bucket).upload(cleanName, blob, {
        upsert: false,
      });
      if (error || !data) throw error ?? new Error('Upload failed');
      const { data: urlData } = supabase.storage.from(bucket).getPublicUrl(data.path);
      return { storagePath: data.path, publicUrl: urlData.publicUrl };
    }
    const idbKey = `idb:${bucket}:${cleanName}`;
    const publicUrl = await saveBlobToIndexedDb(idbKey, blob);
    return { storagePath: idbKey, publicUrl };
  },

  async createSoundboardClip(input: {
    serverId: string | null;
    name: string;
    emoji: string;
    category: string;
    durationMs: number;
    uploadedBy: string;
    blob: Blob;
    fileName: string;
    hotkey?: string;
  }): Promise<SoundboardClip> {
    const { storagePath, publicUrl } = await this.uploadMediaBlob(
      'soundboard',
      input.fileName,
      input.blob
    );

    const clip: SoundboardClip = {
      id: randomId(),
      serverId: input.serverId,
      name: input.name.trim(),
      emoji: input.emoji || '🔊',
      category: input.category || 'Custom',
      storagePath,
      publicUrl,
      durationMs: input.durationMs,
      volume: 0.9,
      hotkey: input.hotkey,
      uploadedBy: input.uploadedBy,
      createdAt: new Date().toISOString(),
    };

    if (isSupabaseConfigured && supabase) {
      const { data, error } = await supabase
        .from('soundboard_clips')
        .insert({
          server_id: clip.serverId,
          name: clip.name,
          emoji: clip.emoji,
          category: clip.category,
          storage_path: clip.storagePath,
          public_url: clip.publicUrl,
          duration_ms: clip.durationMs,
          volume: clip.volume,
          hotkey: clip.hotkey ?? null,
          uploaded_by: clip.uploadedBy,
        })
        .select()
        .single();
      if (error) throw new Error(error.message);
      if (data) {
        clip.id = data.id;
        clip.createdAt = data.created_at;
      }
      return clip;
    }

    const snap = readLocalSnapshot();
    snap.soundboardClips.push(clip);
    writeLocalSnapshot(snap);
    return clip;
  },

  async deleteSoundboardClip(clipId: string): Promise<void> {
    if (isSupabaseConfigured && supabase) {
      await supabase.from('soundboard_clips').delete().eq('id', clipId);
      return;
    }
    const snap = readLocalSnapshot();
    snap.soundboardClips = snap.soundboardClips.filter((c) => c.id !== clipId);
    writeLocalSnapshot(snap);
  },

  async fetchServerMembers(
    serverId: string,
    fallbackProfile: UserProfile | null
  ): Promise<ServerMemberProfile[]> {
    if (isSupabaseConfigured && supabase) {
      const { data: sessionData } = await supabase.auth.getSession();
      const token = sessionData.session?.access_token;
      if (token) {
        try {
          const res = await fetch(`${API_BASE_URL}/api/servers/${serverId}/members`, {
            headers: { Authorization: `Bearer ${token}` },
          });
          if (res.ok) {
            const body = (await res.json()) as { members: ServerMemberProfile[] };
            if (Array.isArray(body.members)) {
              return body.members;
            }
          }
        } catch {
          // Fall back to direct Supabase query below
        }
      }

      const { data } = await supabase
        .from('server_members')
        .select('role, joined_at, profiles(id, username, display_name, avatar_url)')
        .eq('server_id', serverId);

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
    }

    if (!fallbackProfile) return [];
    return [
      {
        userId: fallbackProfile.id,
        username: fallbackProfile.username,
        displayName: fallbackProfile.displayName,
        avatarUrl: fallbackProfile.avatarUrl,
        role: 'owner',
      },
    ];
  },
};
