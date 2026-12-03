import { create } from 'zustand';
import {
  parseSlashCommand,
  type CallReactionEvent,
  type Channel,
  type ChannelType,
  type ChatMessage,
  type LoopMode,
  type MusicQueueState,
  type MusicTrack,
  type Server,
  type ServerMemberProfile,
  type SoundboardClip,
  type SoundboardTriggerEvent,
  type UserProfile,
  type VoiceParticipant,
} from '@cordis/shared';
import { toast } from 'sonner';
import { musicPlayerEngine } from '../audio/MusicPlayerEngine';
import { soundboardAudioEngine } from '../audio/SoundboardAudioEngine';
import { callManager } from '../rtc/CallManager';
import { dataService } from '../services/dataService';
import { API_BASE_URL, getSocket } from '../services/socketClient';
import { isSupabaseConfigured, supabase } from '../services/supabaseClient';

export type RightDrawerTab = 'none' | 'soundboard' | 'music' | 'members';
export type CallLayoutMode = 'grid' | 'spotlight';

interface CordisStore {
  initialized: boolean;
  profile: UserProfile | null;
  servers: Server[];
  channels: Channel[];
  serverMembers: ServerMemberProfile[];
  onlineUserIds: string[];
  activeServerId: string | null;
  activeChannelId: string | null;
  messagesByChannel: Record<string, ChatMessage[]>;
  typingUsers: Record<string, string>;
  replyingTo: ChatMessage | null;

  // Voice / Video Call
  activeVoiceChannelId: string | null;
  greenRoomChannelId: string | null;
  voiceOverview: Record<string, VoiceParticipant[]>;
  roomParticipants: VoiceParticipant[];
  callLayout: CallLayoutMode;
  pinnedParticipantId: string | null;
  muted: boolean;
  deafened: boolean;
  cameraOn: boolean;
  screenSharing: boolean;
  rnnoiseEnabled: boolean;
  floatingReactions: CallReactionEvent[];
  inCallSideChatOpen: boolean;

  // Soundboard & Music Bot
  soundboardClips: SoundboardClip[];
  soundboardVolume: number;
  lastTriggeredClipId: string | null;
  musicStateByChannel: Record<string, MusicQueueState>;
  localMusicVolume: number;
  watchYouTubeTogether: boolean;

  // UI overlays
  rightDrawer: RightDrawerTab;
  quickSwitcherOpen: boolean;
  cloudModalOpen: boolean;

  // Actions
  bootstrap: () => Promise<void>;
  signInGuest: (displayName: string) => Promise<void>;
  signInSupabase: (email: string, password: string) => Promise<void>;
  signUpSupabase: (email: string, password: string, displayName: string) => Promise<void>;
  signOut: () => Promise<void>;

  selectServer: (serverId: string) => void;
  selectChannel: (channelId: string) => Promise<void>;
  refreshServerMembers: (serverId?: string) => Promise<void>;
  createServer: (name: string) => Promise<void>;
  joinServerByCode: (code: string) => Promise<void>;
  createChannel: (name: string, type: ChannelType) => Promise<void>;

  sendMessage: (
    content: string,
    attachment?: { url: string; name: string; type: string },
    voiceNote?: { url: string; durationMs: number }
  ) => Promise<void>;
  toggleReaction: (channelId: string, messageId: string, emoji: string) => void;
  setReplyingTo: (msg: ChatMessage | null) => void;
  emitTyping: () => void;

  openGreenRoom: (channelId: string) => void;
  closeGreenRoom: () => void;
  joinVoiceCall: (opts: {
    channelId: string;
    muted: boolean;
    cameraOn: boolean;
    rnnoiseEnabled: boolean;
    micDeviceId?: string;
    camDeviceId?: string;
  }) => Promise<void>;
  leaveVoiceCall: () => Promise<void>;
  toggleMute: () => void;
  toggleDeafen: () => void;
  toggleCamera: () => Promise<void>;
  toggleScreenShare: () => Promise<void>;
  toggleRnnoise: () => void;
  setCallLayout: (layout: CallLayoutMode) => void;
  setPinnedParticipant: (id: string | null) => void;
  setInCallSideChatOpen: (open: boolean) => void;
  sendCallReaction: (emoji: string) => void;

  setRightDrawer: (tab: RightDrawerTab) => void;
  setQuickSwitcherOpen: (open: boolean) => void;
  setCloudModalOpen: (open: boolean) => void;

  // Soundboard
  setSoundboardVolume: (vol: number) => void;
  triggerSoundClip: (clip: SoundboardClip, mode: 'broadcast' | 'preview') => Promise<void>;
  addSoundClip: (input: {
    name: string;
    emoji: string;
    category: string;
    durationMs: number;
    blob: Blob;
    fileName: string;
    hotkey?: string;
    globalClip?: boolean;
  }) => Promise<void>;
  deleteSoundClip: (clipId: string) => Promise<void>;

  // Music Bot
  enqueueMusicQuery: (query: string, channelId?: string) => Promise<MusicTrack | null>;
  sendMusicCommand: (
    action: 'play' | 'pause' | 'skip' | 'clear' | 'volume' | 'loop' | 'autoDuck' | 'seek' | 'remove',
    extra?: { volume?: number; loopMode?: LoopMode; autoDuck?: boolean; positionMs?: number; trackId?: string }
  ) => void;
  setLocalMusicVolume: (vol: number) => void;
  setWatchYouTubeTogether: (open: boolean) => void;
}

let socketListenersAttached = false;
let supabaseRealtimeAttached = false;

function subscribeAllTextRooms(channels: Channel[]): void {
  const socket = getSocket();
  for (const ch of channels) {
    if (ch.type === 'text') {
      socket.emit('channel:subscribe', ch.id);
    }
  }
}

function makeEmptyMusicState(channelId: string): MusicQueueState {
  return {
    channelId,
    isPlaying: false,
    currentTrack: null,
    queue: [],
    positionMs: 0,
    updatedAtMs: Date.now(),
    volume: 70,
    loopMode: 'off',
    autoDuck: true,
  };
}

export const useCordisStore = create<CordisStore>((set, get) => ({
  initialized: false,
  profile: null,
  servers: [],
  channels: [],
  serverMembers: [],
  onlineUserIds: [],
  activeServerId: null,
  activeChannelId: null,
  messagesByChannel: {},
  typingUsers: {},
  replyingTo: null,

  activeVoiceChannelId: null,
  greenRoomChannelId: null,
  voiceOverview: {},
  roomParticipants: [],
  callLayout: 'grid',
  pinnedParticipantId: null,
  muted: false,
  deafened: false,
  cameraOn: false,
  screenSharing: false,
  rnnoiseEnabled: true,
  floatingReactions: [],
  inCallSideChatOpen: false,

  soundboardClips: [],
  soundboardVolume: 85,
  lastTriggeredClipId: null,
  musicStateByChannel: {},
  localMusicVolume: 75,
  watchYouTubeTogether: true,

  rightDrawer:
    typeof window !== 'undefined' && window.innerWidth >= 1100 ? 'members' : 'none',
  quickSwitcherOpen: false,
  cloudModalOpen: false,

  bootstrap: async () => {
    const socket = getSocket();
    if (!socketListenersAttached) {
      socketListenersAttached = true;

      socket.on('connect', () => {
        subscribeAllTextRooms(get().channels);
        const curProfile = get().profile;
        if (curProfile) {
          socket.emit('presence:identify', {
            userId: curProfile.id,
            displayName: curProfile.displayName,
          });
        }
      });

      socket.on('presence:online-users', (userIds: string[]) => {
        set({ onlineUserIds: userIds });
      });

      socket.on('server:members-updated', (payload: { serverId: string }) => {
        if (payload?.serverId && payload.serverId === get().activeServerId) {
          void get().refreshServerMembers(payload.serverId);
        }
      });

      socket.on('voice:overview', (overview: Record<string, VoiceParticipant[]>) => {
        set({ voiceOverview: overview });
        const activeVoiceId = get().activeVoiceChannelId;
        if (activeVoiceId) {
          const participants = overview[activeVoiceId] ?? [];
          const activeSpeakers = participants.filter((p) => p.speaking && !p.muted).length;
          musicPlayerEngine.setLocalAudioModifiers({ activeSpeakers });
        }
      });

      socket.on('voice:participants', (participants: VoiceParticipant[]) => {
        const activeSpeakers = participants.filter((p) => p.speaking && !p.muted).length;
        musicPlayerEngine.setLocalAudioModifiers({ activeSpeakers });
        set({ roomParticipants: participants });
      });

      socket.on('chat:message', (message: ChatMessage) => {
        set((s) => {
          const existing = s.messagesByChannel[message.channelId] ?? [];
          if (existing.some((m) => m.id === message.id)) return s;
          return {
            messagesByChannel: {
              ...s.messagesByChannel,
              [message.channelId]: [...existing, message],
            },
          };
        });
      });

      socket.on('chat:reaction', (payload: { channelId: string; messageId: string; emoji: string; userId: string }) => {
        set((s) => {
          const list = s.messagesByChannel[payload.channelId] ?? [];
          const updated = list.map((msg) => {
            if (msg.id !== payload.messageId) return msg;
            const existing = msg.reactions.find((r) => r.emoji === payload.emoji);
            if (!existing) {
              return { ...msg, reactions: [...msg.reactions, { emoji: payload.emoji, userIds: [payload.userId] }] };
            }
            const has = existing.userIds.includes(payload.userId);
            const nextUserIds = has
              ? existing.userIds.filter((id) => id !== payload.userId)
              : [...existing.userIds, payload.userId];
            return {
              ...msg,
              reactions: msg.reactions
                .map((r) => (r.emoji === payload.emoji ? { ...r, userIds: nextUserIds } : r))
                .filter((r) => r.userIds.length > 0),
            };
          });
          return { messagesByChannel: { ...s.messagesByChannel, [payload.channelId]: updated } };
        });
      });

      socket.on('chat:typing', (payload: { channelId: string; userId: string; displayName: string }) => {
        if (payload.userId === get().profile?.id) return;
        set((s) => ({
          typingUsers: { ...s.typingUsers, [payload.channelId]: payload.displayName },
        }));
        window.setTimeout(() => {
          set((s) => {
            if (s.typingUsers[payload.channelId] !== payload.displayName) return s;
            const copy = { ...s.typingUsers };
            delete copy[payload.channelId];
            return { typingUsers: copy };
          });
        }, 2400);
      });

      socket.on('soundboard:triggered', (evt: SoundboardTriggerEvent) => {
        const s = get();
        if (s.deafened) return;
        set({ lastTriggeredClipId: evt.clipId });
        window.setTimeout(() => {
          if (get().lastTriggeredClipId === evt.clipId) {
            set({ lastTriggeredClipId: null });
          }
        }, 900);
        void soundboardAudioEngine.playClip({
          publicUrl: evt.publicUrl,
          presetKey: evt.presetKey,
          volume: evt.volume,
          masterVolume: s.soundboardVolume,
        });
        toast(`${evt.emoji} ${evt.clipName}`, {
          description: `Played by ${evt.triggeredByName}`,
          duration: 1800,
        });
      });

      socket.on('soundboard:created', (clip: SoundboardClip) => {
        set((s) => {
          if (s.soundboardClips.some((c) => c.id === clip.id)) return s;
          return { soundboardClips: [...s.soundboardClips, clip] };
        });
      });

      socket.on('soundboard:deleted', (clipId: string) => {
        set((s) => ({
          soundboardClips: s.soundboardClips.filter((c) => c.id !== clipId),
        }));
      });

      socket.on('call:reaction', (evt: CallReactionEvent) => {
        set((s) => ({
          floatingReactions: [...s.floatingReactions.slice(-14), evt],
        }));
        window.setTimeout(() => {
          set((s) => ({
            floatingReactions: s.floatingReactions.filter((r) => r.id !== evt.id),
          }));
        }, 2200);
      });

      socket.on('music:state', (state: MusicQueueState) => {
        set((s) => ({
          musicStateByChannel: {
            ...s.musicStateByChannel,
            [state.channelId]: state,
          },
        }));
        const cur = get();
        const targetChannelId =
          cur.activeVoiceChannelId ??
          cur.channels.find(
            (c) => c.serverId === cur.activeServerId && (c.type === 'video' || c.type === 'voice')
          )?.id;
        if (targetChannelId && state.channelId === targetChannelId) {
          void musicPlayerEngine.syncState(state);
        }
      });
    }

    if (isSupabaseConfigured && supabase && !supabaseRealtimeAttached) {
      supabaseRealtimeAttached = true;
      supabase
        .channel('cordis-realtime')
        .on(
          'postgres_changes',
          { event: 'INSERT', schema: 'public', table: 'messages' },
          (payload) => {
            const m = payload.new as Record<string, unknown>;
            const msg: ChatMessage = {
              id: String(m.id),
              channelId: String(m.channel_id),
              authorId: m.author_id ? String(m.author_id) : 'system',
              authorName: String(m.author_name ?? 'Member'),
              authorAvatar: m.author_avatar ? String(m.author_avatar) : undefined,
              isBot: Boolean(m.is_bot),
              content: String(m.content ?? ''),
              attachmentUrl: m.attachment_url ? String(m.attachment_url) : undefined,
              attachmentName: m.attachment_name ? String(m.attachment_name) : undefined,
              attachmentType: m.attachment_type ? String(m.attachment_type) : undefined,
              voiceNoteUrl: m.voice_note_url ? String(m.voice_note_url) : undefined,
              voiceNoteDurationMs:
                typeof m.voice_note_duration_ms === 'number' ? m.voice_note_duration_ms : undefined,
              replyToId: m.reply_to_id ? String(m.reply_to_id) : undefined,
              reactions: [],
              createdAt: String(m.created_at ?? new Date().toISOString()),
            };
            set((s) => {
              const existing = s.messagesByChannel[msg.channelId] ?? [];
              if (existing.some((x) => x.id === msg.id)) return s;
              return {
                messagesByChannel: {
                  ...s.messagesByChannel,
                  [msg.channelId]: [...existing, msg],
                },
              };
            });
          }
        )
        .on(
          'postgres_changes',
          { event: 'INSERT', schema: 'public', table: 'channels' },
          (payload) => {
            const c = payload.new as Record<string, unknown>;
            const ch: Channel = {
              id: String(c.id),
              serverId: String(c.server_id),
              name: String(c.name),
              topic: c.topic ? String(c.topic) : undefined,
              type: c.type as ChannelType,
              position: Number(c.position ?? 0),
            };
            set((s) => {
              if (!s.servers.some((srv) => srv.id === ch.serverId)) return s;
              if (s.channels.some((existing) => existing.id === ch.id)) return s;
              return { channels: [...s.channels, ch] };
            });
          }
        )
        .on(
          'postgres_changes',
          { event: 'INSERT', schema: 'public', table: 'soundboard_clips' },
          (payload) => {
            const cl = payload.new as Record<string, unknown>;
            const clip: SoundboardClip = {
              id: String(cl.id),
              serverId: cl.server_id ? String(cl.server_id) : null,
              name: String(cl.name),
              emoji: String(cl.emoji ?? '🔊'),
              category: String(cl.category ?? 'Custom'),
              storagePath: String(cl.storage_path ?? ''),
              publicUrl: cl.public_url ? String(cl.public_url) : undefined,
              durationMs: Number(cl.duration_ms ?? 1500),
              volume: Number(cl.volume ?? 0.85),
              hotkey: cl.hotkey ? String(cl.hotkey) : undefined,
              uploadedBy: cl.uploaded_by ? String(cl.uploaded_by) : 'system',
              createdAt: String(cl.created_at ?? new Date().toISOString()),
            };
            set((s) => {
              if (s.soundboardClips.some((x) => x.id === clip.id)) return s;
              return { soundboardClips: [...s.soundboardClips, clip] };
            });
          }
        )
        .subscribe();
    }

    const profile = await dataService.getCurrentProfile();
    if (!profile) {
      set({ initialized: true, profile: null });
      return;
    }

    const { servers, channels, soundboardClips } = await dataService.fetchWorkspaceData(profile.id);
    const activeServerId = servers[0]?.id ?? null;
    const firstChannel =
      channels.find((c) => c.serverId === activeServerId && c.type === 'text') ??
      channels.find((c) => c.serverId === activeServerId) ??
      null;

    subscribeAllTextRooms(channels);
    socket.emit('presence:identify', {
      userId: profile.id,
      displayName: profile.displayName,
    });

    set({
      initialized: true,
      profile,
      servers,
      channels,
      soundboardClips,
      activeServerId,
      activeChannelId: firstChannel?.id ?? null,
    });

    if (activeServerId) {
      void get().refreshServerMembers(activeServerId);
    }

    if (firstChannel) {
      await get().selectChannel(firstChannel.id);
    }
  },

  signInGuest: async (displayName) => {
    const profile = await dataService.signInLocalGuest(displayName);
    set({ profile });
    await get().bootstrap();
    toast.success(`Signed in as ${profile.displayName}`);
  },

  signInSupabase: async (email, password) => {
    const profile = await dataService.signInWithSupabase(email, password);
    set({ profile });
    await get().bootstrap();
    toast.success(`Welcome back, ${profile.displayName}`);
  },

  signUpSupabase: async (email, password, displayName) => {
    const profile = await dataService.signUpWithSupabase(email, password, displayName);
    set({ profile });
    await get().bootstrap();
    toast.success('Account created! Welcome to Cordis.');
  },

  signOut: async () => {
    await get().leaveVoiceCall();
    await dataService.signOut();
    set({ profile: null, servers: [], channels: [], activeServerId: null, activeChannelId: null });
  },

  selectServer: (serverId) => {
    const serverChannels = get().channels.filter((c) => c.serverId === serverId);
    const firstText = serverChannels.find((c) => c.type === 'text') ?? serverChannels[0] ?? null;
    set({ activeServerId: serverId });
    void get().refreshServerMembers(serverId);
    if (firstText) {
      void get().selectChannel(firstText.id);
    }
  },

  refreshServerMembers: async (explicitServerId) => {
    const serverId = explicitServerId ?? get().activeServerId;
    if (!serverId) {
      set({ serverMembers: [] });
      return;
    }
    const members = await dataService.fetchServerMembers(serverId, get().profile);
    if (get().activeServerId === serverId) {
      set({ serverMembers: members });
    }
  },

  selectChannel: async (channelId) => {
    const channel = get().channels.find((c) => c.id === channelId);
    if (!channel) return;
    set({ activeChannelId: channelId, activeServerId: channel.serverId });
    getSocket().emit('channel:subscribe', channelId);

    if (channel.type === 'text') {
      const messages = await dataService.fetchMessages(channelId);
      set((s) => ({
        messagesByChannel: { ...s.messagesByChannel, [channelId]: messages },
      }));
    } else {
      getSocket().emit('music:get', channelId);
    }
  },

  createServer: async (name) => {
    const profile = get().profile;
    if (!profile || !name.trim()) return;
    try {
      const { server, channels } = await dataService.createServer(name, profile.id);
      subscribeAllTextRooms(channels);
      set((s) => ({
        servers: [...s.servers, server],
        channels: [...s.channels, ...channels],
        activeServerId: server.id,
      }));
      const first = channels.find((c) => c.type === 'text') ?? channels[0];
      if (first) {
        await get().selectChannel(first.id);
      }
      void get().refreshServerMembers(server.id);
      toast.success(`Created server "${server.name}" (Invite: ${server.inviteCode})`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to create server');
    }
  },

  joinServerByCode: async (code) => {
    const profile = get().profile;
    if (!profile) return;
    try {
      const joined = await dataService.joinServerByInvite(code, profile.id);
      if (!joined) {
        toast.error('Invite code not found.');
        return;
      }

      const workspace = await dataService.fetchWorkspaceData(profile.id);
      const servers = workspace.servers.some((s) => s.id === joined.server.id)
        ? workspace.servers
        : [...workspace.servers, joined.server];

      const mergedChannels = [...workspace.channels];
      for (const ch of joined.channels) {
        if (!mergedChannels.some((existing) => existing.id === ch.id)) {
          mergedChannels.push(ch);
        }
      }

      subscribeAllTextRooms(mergedChannels);
      set({
        servers,
        channels: mergedChannels,
        soundboardClips: workspace.soundboardClips,
        activeServerId: joined.server.id,
      });

      const first =
        mergedChannels.find((c) => c.serverId === joined.server.id && c.type === 'text') ??
        mergedChannels.find((c) => c.serverId === joined.server.id);
      if (first) {
        await get().selectChannel(first.id);
      }
      void get().refreshServerMembers(joined.server.id);
      toast.success(`Joined ${joined.server.name}!`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not join server');
    }
  },

  createChannel: async (name, type) => {
    const serverId = get().activeServerId;
    if (!serverId || !name.trim()) return;
    try {
      const ch = await dataService.createChannel(serverId, name, type);
      set((s) => ({ channels: [...s.channels, ch] }));
      await get().selectChannel(ch.id);
      toast.success(`Created #${ch.name}`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to create channel');
    }
  },

  sendMessage: async (content, attachment, voiceNote) => {
    const s = get();
    const channelId = s.activeChannelId;
    const profile = s.profile;
    if (!channelId || !profile) {
      toast.error('Select or join a server channel before sending messages.');
      return;
    }

    const trimmed = content.trim();
    if (!trimmed && !attachment && !voiceNote) return;

    const parsedCmd = trimmed ? parseSlashCommand(trimmed) : null;
    if (parsedCmd?.type === 'shrug') {
      content = '¯\\_(ツ)_/¯';
    }

    try {
      const msg = await dataService.sendMessage({
        channelId,
        authorId: profile.id,
        authorName: profile.displayName,
        authorAvatar: profile.avatarUrl,
        content: parsedCmd?.type === 'shrug' ? '¯\\_(ツ)_/¯' : trimmed,
        attachmentUrl: attachment?.url,
        attachmentName: attachment?.name,
        attachmentType: attachment?.type,
        voiceNoteUrl: voiceNote?.url,
        voiceNoteDurationMs: voiceNote?.durationMs,
        replyToId: s.replyingTo?.id,
      });

      set((prev) => ({
        replyingTo: null,
        messagesByChannel: {
          ...prev.messagesByChannel,
          [channelId]: [...(prev.messagesByChannel[channelId] ?? []), msg],
        },
      }));
      getSocket().emit('chat:message', msg);

      if (parsedCmd && parsedCmd.type !== 'shrug') {
        await handleSlashBotReply(parsedCmd, channelId, get, set);
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to send message');
    }
  },

  toggleReaction: (channelId, messageId, emoji) => {
    const userId = get().profile?.id;
    if (!userId) return;
    set((s) => {
      const list = s.messagesByChannel[channelId] ?? [];
      const updated = list.map((msg) => {
        if (msg.id !== messageId) return msg;
        const found = msg.reactions.find((r) => r.emoji === emoji);
        if (!found) {
          return { ...msg, reactions: [...msg.reactions, { emoji, userIds: [userId] }] };
        }
        const has = found.userIds.includes(userId);
        const nextIds = has ? found.userIds.filter((id) => id !== userId) : [...found.userIds, userId];
        return {
          ...msg,
          reactions: msg.reactions
            .map((r) => (r.emoji === emoji ? { ...r, userIds: nextIds } : r))
            .filter((r) => r.userIds.length > 0),
        };
      });
      return { messagesByChannel: { ...s.messagesByChannel, [channelId]: updated } };
    });
    getSocket().emit('chat:reaction', { channelId, messageId, emoji, userId });
  },

  setReplyingTo: (msg) => set({ replyingTo: msg }),

  emitTyping: () => {
    const s = get();
    if (!s.activeChannelId || !s.profile) return;
    getSocket().emit('chat:typing', {
      channelId: s.activeChannelId,
      userId: s.profile.id,
      displayName: s.profile.displayName,
    });
  },

  openGreenRoom: (channelId) => set({ greenRoomChannelId: channelId }),
  closeGreenRoom: () => set({ greenRoomChannelId: null }),

  joinVoiceCall: async ({ channelId, muted, cameraOn, rnnoiseEnabled, micDeviceId, camDeviceId }) => {
    const profile = get().profile;
    if (!profile) return;

    set({
      greenRoomChannelId: null,
      activeVoiceChannelId: channelId,
      activeChannelId: channelId,
      muted,
      cameraOn,
      rnnoiseEnabled,
      screenSharing: false,
    });

    await callManager.joinCall({
      channelId,
      userId: profile.id,
      displayName: profile.displayName,
      avatarUrl: profile.avatarUrl,
      muted,
      cameraOn,
      rnnoiseEnabled,
      micDeviceId,
      camDeviceId,
    });

    getSocket().emit('music:get', channelId);
    const channelName = get().channels.find((c) => c.id === channelId)?.name ?? 'Voice';
    toast.success(`Connected to ${channelName}`);
  },

  leaveVoiceCall: async () => {
    if (!get().activeVoiceChannelId) return;
    await callManager.leaveCall();
    musicPlayerEngine.stopAllEngines();
    set({
      activeVoiceChannelId: null,
      roomParticipants: [],
      cameraOn: false,
      screenSharing: false,
      pinnedParticipantId: null,
    });
    toast('Disconnected from call');
  },

  toggleMute: () => {
    const next = !get().muted;
    callManager.setMuted(next);
    set({ muted: next });
  },

  toggleDeafen: () => {
    const next = !get().deafened;
    callManager.setDeafened(next);
    musicPlayerEngine.setLocalAudioModifiers({ deafened: next });
    set({ deafened: next, muted: next ? true : get().muted });
  },

  toggleCamera: async () => {
    const next = !get().cameraOn;
    const actual = await callManager.toggleCamera(next);
    set({ cameraOn: actual });
  },

  toggleScreenShare: async () => {
    const next = !get().screenSharing;
    const actual = await callManager.toggleScreenShare(next);
    set({ screenSharing: actual });
  },

  toggleRnnoise: () => {
    const next = !get().rnnoiseEnabled;
    callManager.setRnnoiseEnabled(next);
    set({ rnnoiseEnabled: next });
    toast(next ? 'RNNoise AI Cancellation enabled' : 'RNNoise AI Cancellation paused', {
      duration: 1600,
    });
  },

  setCallLayout: (layout) => set({ callLayout: layout }),
  setPinnedParticipant: (id) => set({ pinnedParticipantId: id }),
  setInCallSideChatOpen: (open) => set({ inCallSideChatOpen: open }),

  sendCallReaction: (emoji) => {
    const s = get();
    if (!s.activeVoiceChannelId || !s.profile) return;
    getSocket().emit('call:reaction', {
      channelId: s.activeVoiceChannelId,
      userId: s.profile.id,
      displayName: s.profile.displayName,
      emoji,
    });
  },

  setRightDrawer: (tab) => set((s) => ({ rightDrawer: s.rightDrawer === tab ? 'none' : tab })),
  setQuickSwitcherOpen: (open) => set({ quickSwitcherOpen: open }),
  setCloudModalOpen: (open) => set({ cloudModalOpen: open }),

  setSoundboardVolume: (vol) => set({ soundboardVolume: vol }),

  triggerSoundClip: async (clip, mode) => {
    const s = get();
    if (mode === 'preview' || !s.activeVoiceChannelId) {
      await soundboardAudioEngine.playClip({
        publicUrl: clip.publicUrl,
        presetKey: clip.presetKey,
        volume: clip.volume,
        masterVolume: s.soundboardVolume,
      });
      if (!s.activeVoiceChannelId) {
        toast(`${clip.emoji} Previewed "${clip.name}" locally`);
      }
      return;
    }

    getSocket().emit('soundboard:trigger', {
      channelId: s.activeVoiceChannelId,
      clipId: clip.id,
      clipName: clip.name,
      emoji: clip.emoji,
      publicUrl: clip.publicUrl,
      presetKey: clip.presetKey,
      triggeredBy: s.profile?.id ?? 'anon',
      triggeredByName: s.profile?.displayName ?? 'Member',
      volume: clip.volume,
    });
  },

  addSoundClip: async (input) => {
    const s = get();
    const profile = s.profile;
    if (!profile) return;
    const clip = await dataService.createSoundboardClip({
      serverId: input.globalClip ? null : s.activeServerId,
      name: input.name,
      emoji: input.emoji,
      category: input.category,
      durationMs: input.durationMs,
      uploadedBy: profile.id,
      blob: input.blob,
      fileName: input.fileName,
      hotkey: input.hotkey,
    });
    set((prev) => ({ soundboardClips: [...prev.soundboardClips, clip] }));
    getSocket().emit('soundboard:created', clip);
    toast.success(`Saved "${clip.name}" to database Soundcard!`);
  },

  deleteSoundClip: async (clipId) => {
    await dataService.deleteSoundboardClip(clipId);
    set((s) => ({ soundboardClips: s.soundboardClips.filter((c) => c.id !== clipId) }));
    getSocket().emit('soundboard:deleted', clipId);
    toast('Removed soundboard clip');
  },

  enqueueMusicQuery: async (query, explicitChannelId) => {
    const s = get();
    const targetChannelId =
      explicitChannelId ??
      s.activeVoiceChannelId ??
      s.channels.find((c) => c.serverId === s.activeServerId && (c.type === 'video' || c.type === 'voice'))?.id ??
      s.activeChannelId;

    if (!targetChannelId) return null;

    const res = await fetch(`${API_BASE_URL}/api/music/resolve`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        query,
        addedBy: s.profile?.id ?? 'anon',
        addedByName: s.profile?.displayName ?? 'Member',
      }),
    });

    if (!res.ok) {
      toast.error('Failed to resolve track');
      return null;
    }

    const { track } = (await res.json()) as { track: MusicTrack };
    getSocket().emit('music:command', {
      channelId: targetChannelId,
      action: 'enqueue',
      track,
    });
    toast.success(`Queued: ${track.title}`);
    return track;
  },

  sendMusicCommand: (action, extra) => {
    const s = get();
    const targetChannelId =
      s.activeVoiceChannelId ??
      s.channels.find((c) => c.serverId === s.activeServerId && (c.type === 'video' || c.type === 'voice'))?.id;
    if (!targetChannelId) return;

    getSocket().emit('music:command', {
      channelId: targetChannelId,
      action,
      ...extra,
    });
  },

  setLocalMusicVolume: (vol) => {
    musicPlayerEngine.setLocalAudioModifiers({ localVolumePercent: vol });
    set({ localMusicVolume: vol });
  },

  setWatchYouTubeTogether: (open) => set({ watchYouTubeTogether: open }),
}));

async function handleSlashBotReply(
  cmd: Exclude<ReturnType<typeof parseSlashCommand>, null | { type: 'shrug' }>,
  textChannelId: string,
  get: () => CordisStore,
  set: (fn: (s: CordisStore) => Partial<CordisStore>) => void
) {
  const s = get();
  const voiceTargetId =
    s.activeVoiceChannelId ??
    s.channels.find((c) => c.serverId === s.activeServerId && (c.type === 'video' || c.type === 'voice'))?.id ??
    textChannelId;

  let replyText = '';

  switch (cmd.type) {
    case 'play': {
      const track = await s.enqueueMusicQuery(cmd.query, voiceTargetId);
      replyText = track
        ? `🎵 Queued **${track.title}** (${track.artist}) [${track.sourceType.toUpperCase()}] in voice room.`
        : '❌ Could not resolve that track.';
      break;
    }
    case 'skip':
      s.sendMusicCommand('skip');
      replyText = '⏭️ Skipped to the next track.';
      break;
    case 'pause':
      s.sendMusicCommand('pause');
      replyText = '⏸️ Music Bot paused.';
      break;
    case 'resume':
      s.sendMusicCommand('play');
      replyText = '▶️ Music Bot resumed.';
      break;
    case 'clear':
      s.sendMusicCommand('clear');
      replyText = '🧹 Cleared the music queue.';
      break;
    case 'volume':
      s.sendMusicCommand('volume', { volume: cmd.level });
      replyText = `🔊 Set Music Bot volume to **${cmd.level}%**.`;
      break;
    case 'loop':
      s.sendMusicCommand('loop', { loopMode: cmd.mode });
      replyText = `🔁 Loop mode set to **${cmd.mode}**.`;
      break;
    case 'queue': {
      const q = s.musicStateByChannel[voiceTargetId] ?? makeEmptyMusicState(voiceTargetId);
      replyText = q.currentTrack
        ? `🎶 Now Playing: **${q.currentTrack.title}** (${q.queue.length} upcoming)`
        : 'Queue is currently empty. Use `/play <youtube/spotify/query>`.';
      break;
    }
    case 'sound': {
      const match = s.soundboardClips.find((c) =>
        c.name.toLowerCase().includes(cmd.name.toLowerCase())
      );
      if (match) {
        await s.triggerSoundClip(match, s.activeVoiceChannelId ? 'broadcast' : 'preview');
        replyText = `${match.emoji} Played Soundcard clip **${match.name}**.`;
      } else {
        replyText = `❓ No Soundcard clip matched "${cmd.name}".`;
      }
      break;
    }
  }

  if (replyText) {
    const botMsg = await dataService.sendMessage({
      channelId: textChannelId,
      authorId: 'cordis-bot',
      authorName: 'Cordis Bot',
      isBot: true,
      content: replyText,
    });
    set((prev) => ({
      messagesByChannel: {
        ...prev.messagesByChannel,
        [textChannelId]: [...(prev.messagesByChannel[textChannelId] ?? []), botMsg],
      },
    }));
    getSocket().emit('chat:message', botMsg);
  }
}
