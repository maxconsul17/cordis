import { randomUUID } from 'node:crypto';
import type { Server as SocketIOServer, Socket } from 'socket.io';
import type {
  CallReactionEvent,
  ChatMessage,
  LoopMode,
  MusicQueueState,
  MusicTrack,
  SoundboardClip,
  SoundboardTriggerEvent,
  VoiceParticipant,
} from '@cordis/shared';

interface JoinVoicePayload {
  channelId: string;
  userId: string;
  displayName: string;
  avatarUrl?: string;
  muted: boolean;
  deafened: boolean;
  cameraOn: boolean;
  screenSharing: boolean;
  rnnoiseEnabled: boolean;
}

type MusicCommandPayload =
  | { channelId: string; action: 'enqueue'; track: MusicTrack }
  | { channelId: string; action: 'play' }
  | { channelId: string; action: 'pause'; positionMs?: number }
  | { channelId: string; action: 'skip' }
  | { channelId: string; action: 'seek'; positionMs: number }
  | { channelId: string; action: 'volume'; volume: number }
  | { channelId: string; action: 'loop'; loopMode: LoopMode }
  | { channelId: string; action: 'autoDuck'; autoDuck: boolean }
  | { channelId: string; action: 'clear' }
  | { channelId: string; action: 'remove'; trackId: string };

interface SoundboardTriggerPayload {
  channelId: string;
  clipId: string;
  clipName: string;
  emoji: string;
  publicUrl?: string;
  presetKey?: string;
  triggeredBy: string;
  triggeredByName: string;
  volume?: number;
}

function defaultMusicState(channelId: string): MusicQueueState {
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

function advanceTrack(state: MusicQueueState, now: number): MusicQueueState {
  if (state.loopMode === 'track' && state.currentTrack) {
    return {
      ...state,
      isPlaying: true,
      positionMs: 0,
      updatedAtMs: now,
    };
  }

  const nextQueue = [...state.queue];
  if (state.loopMode === 'queue' && state.currentTrack) {
    nextQueue.push(state.currentTrack);
  }

  const nextTrack = nextQueue.shift() ?? null;
  return {
    ...state,
    currentTrack: nextTrack,
    queue: nextQueue,
    isPlaying: Boolean(nextTrack),
    positionMs: 0,
    updatedAtMs: now,
  };
}

export function attachSocketHub(io: SocketIOServer): void {
  const voiceRooms = new Map<string, Map<string, VoiceParticipant>>();
  const socketToChannel = new Map<string, string>();
  const socketToUser = new Map<string, string>();
  const musicQueues = new Map<string, MusicQueueState>();
  const lastSoundboardAt = new Map<string, number>();

  const broadcastOnlineUsers = () => {
    const uniqueIds = Array.from(new Set(socketToUser.values()));
    io.emit('presence:online-users', uniqueIds);
  };

  const getParticipantsList = (channelId: string): VoiceParticipant[] => {
    return Array.from(voiceRooms.get(channelId)?.values() ?? []);
  };

  const broadcastAllVoiceOverview = () => {
    const snapshot: Record<string, VoiceParticipant[]> = {};
    for (const [channelId, map] of voiceRooms.entries()) {
      snapshot[channelId] = Array.from(map.values());
    }
    io.emit('voice:overview', snapshot);
  };

  const leaveCurrentVoiceRoom = (socket: Socket) => {
    const prevChannel = socketToChannel.get(socket.id);
    if (!prevChannel) return;

    const roomMap = voiceRooms.get(prevChannel);
    if (roomMap) {
      roomMap.delete(socket.id);
      if (roomMap.size === 0) {
        voiceRooms.delete(prevChannel);
      }
    }
    socketToChannel.delete(socket.id);
    socket.leave(`voice:${prevChannel}`);

    io.to(`voice:${prevChannel}`).emit('voice:participants', getParticipantsList(prevChannel));
    io.to(`voice:${prevChannel}`).emit('rtc:peer-left', { socketId: socket.id });
    broadcastAllVoiceOverview();
  };

  io.on('connection', (socket) => {
    // Send initial overview of who is in which voice/video channel
    const initialSnapshot: Record<string, VoiceParticipant[]> = {};
    for (const [channelId, map] of voiceRooms.entries()) {
      initialSnapshot[channelId] = Array.from(map.values());
    }
    socket.emit('voice:overview', initialSnapshot);
    socket.emit('presence:online-users', Array.from(new Set(socketToUser.values())));

    socket.on('presence:identify', (payload: { userId: string }) => {
      if (!payload?.userId) return;
      socketToUser.set(socket.id, payload.userId);
      broadcastOnlineUsers();
    });

    socket.on('channel:subscribe', (channelId: string, ack?: () => void) => {
      if (!channelId) return;
      socket.join(`text:${channelId}`);
      if (typeof ack === 'function') ack();
    });

    socket.on('chat:message', (message: ChatMessage) => {
      if (!message?.channelId) return;
      socket.to(`text:${message.channelId}`).emit('chat:message', message);
    });

    socket.on('chat:reaction', (payload: { channelId: string; messageId: string; emoji: string; userId: string }) => {
      if (!payload?.channelId) return;
      socket.to(`text:${payload.channelId}`).emit('chat:reaction', payload);
    });

    socket.on('chat:typing', (payload: { channelId: string; userId: string; displayName: string }) => {
      if (!payload?.channelId) return;
      socket.to(`text:${payload.channelId}`).emit('chat:typing', payload);
    });

    socket.on('soundboard:created', (clip: SoundboardClip) => {
      socket.broadcast.emit('soundboard:created', clip);
    });

    socket.on('soundboard:deleted', (clipId: string) => {
      socket.broadcast.emit('soundboard:deleted', clipId);
    });

    socket.on('voice:join', (payload: JoinVoicePayload) => {
      if (!payload?.channelId) return;
      leaveCurrentVoiceRoom(socket);

      let roomMap = voiceRooms.get(payload.channelId);
      if (!roomMap) {
        roomMap = new Map();
        voiceRooms.set(payload.channelId, roomMap);
      }

      const participant: VoiceParticipant = {
        socketId: socket.id,
        userId: payload.userId,
        displayName: payload.displayName,
        avatarUrl: payload.avatarUrl,
        channelId: payload.channelId,
        muted: payload.muted,
        deafened: payload.deafened,
        cameraOn: payload.cameraOn,
        screenSharing: payload.screenSharing,
        rnnoiseEnabled: payload.rnnoiseEnabled,
        speaking: false,
      };

      roomMap.set(socket.id, participant);
      socketToChannel.set(socket.id, payload.channelId);
      socket.join(`voice:${payload.channelId}`);

      const participants = getParticipantsList(payload.channelId);
      io.to(`voice:${payload.channelId}`).emit('voice:participants', participants);
      socket.emit('music:state', musicQueues.get(payload.channelId) ?? defaultMusicState(payload.channelId));
      broadcastAllVoiceOverview();
    });

    socket.on('voice:leave', () => {
      leaveCurrentVoiceRoom(socket);
    });

    socket.on('voice:state', (patch: Partial<VoiceParticipant>) => {
      const channelId = socketToChannel.get(socket.id);
      if (!channelId) return;
      const roomMap = voiceRooms.get(channelId);
      const existing = roomMap?.get(socket.id);
      if (!roomMap || !existing) return;

      const updated: VoiceParticipant = {
        ...existing,
        ...patch,
        socketId: socket.id,
        channelId,
      };
      roomMap.set(socket.id, updated);
      io.to(`voice:${channelId}`).emit('voice:participants', getParticipantsList(channelId));
      broadcastAllVoiceOverview();
    });

    // WebRTC P2P Mesh Signaling Relay
    socket.on('rtc:offer', (payload: { targetSocketId: string; sdp: unknown }) => {
      if (!payload?.targetSocketId) return;
      io.to(payload.targetSocketId).emit('rtc:offer', {
        fromSocketId: socket.id,
        sdp: payload.sdp,
      });
    });

    socket.on('rtc:answer', (payload: { targetSocketId: string; sdp: unknown }) => {
      if (!payload?.targetSocketId) return;
      io.to(payload.targetSocketId).emit('rtc:answer', {
        fromSocketId: socket.id,
        sdp: payload.sdp,
      });
    });

    socket.on('rtc:ice-candidate', (payload: { targetSocketId: string; candidate: unknown }) => {
      if (!payload?.targetSocketId) return;
      io.to(payload.targetSocketId).emit('rtc:ice-candidate', {
        fromSocketId: socket.id,
        candidate: payload.candidate,
      });
    });

    // Floating Call Reactions
    socket.on('call:reaction', (payload: { channelId: string; userId: string; displayName: string; emoji: string }) => {
      if (!payload?.channelId || !payload.emoji) return;
      const event: CallReactionEvent = {
        id: randomUUID(),
        channelId: payload.channelId,
        userId: payload.userId,
        displayName: payload.displayName,
        emoji: payload.emoji,
        createdAtMs: Date.now(),
      };
      io.to(`voice:${payload.channelId}`).emit('call:reaction', event);
    });

    // Soundboard Trigger Broadcast (anti-spam 350ms cooldown per user)
    socket.on('soundboard:trigger', (payload: SoundboardTriggerPayload) => {
      if (!payload?.channelId || !payload.clipId) return;
      const now = Date.now();
      const prev = lastSoundboardAt.get(socket.id) ?? 0;
      if (now - prev < 350) return;
      lastSoundboardAt.set(socket.id, now);

      const event: SoundboardTriggerEvent = {
        clipId: payload.clipId,
        clipName: payload.clipName,
        emoji: payload.emoji,
        channelId: payload.channelId,
        triggeredBy: payload.triggeredBy,
        triggeredByName: payload.triggeredByName,
        publicUrl: payload.publicUrl,
        presetKey: payload.presetKey,
        volume: Math.max(0, Math.min(1.5, payload.volume ?? 0.85)),
        triggeredAtMs: now,
      };
      io.to(`voice:${payload.channelId}`).emit('soundboard:triggered', event);
    });

    // Music Bot Authoritative State Machine
    socket.on('music:get', (channelId: string) => {
      if (!channelId) return;
      socket.emit('music:state', musicQueues.get(channelId) ?? defaultMusicState(channelId));
    });

    socket.on('music:command', (cmd: MusicCommandPayload) => {
      if (!cmd?.channelId) return;
      const now = Date.now();
      let state = musicQueues.get(cmd.channelId) ?? defaultMusicState(cmd.channelId);

      switch (cmd.action) {
        case 'enqueue': {
          if (!state.currentTrack) {
            state = {
              ...state,
              currentTrack: cmd.track,
              isPlaying: true,
              positionMs: 0,
              updatedAtMs: now,
            };
          } else {
            state = {
              ...state,
              queue: [...state.queue, cmd.track],
            };
          }
          break;
        }
        case 'play': {
          if (state.currentTrack) {
            state = { ...state, isPlaying: true, updatedAtMs: now };
          } else if (state.queue.length > 0) {
            state = advanceTrack(state, now);
          }
          break;
        }
        case 'pause': {
          const elapsed = state.isPlaying ? Math.max(0, now - state.updatedAtMs) : 0;
          state = {
            ...state,
            isPlaying: false,
            positionMs: cmd.positionMs ?? state.positionMs + elapsed,
            updatedAtMs: now,
          };
          break;
        }
        case 'skip': {
          state = advanceTrack(state, now);
          break;
        }
        case 'seek': {
          state = {
            ...state,
            positionMs: Math.max(0, cmd.positionMs),
            updatedAtMs: now,
          };
          break;
        }
        case 'volume': {
          state = {
            ...state,
            volume: Math.max(0, Math.min(100, Math.round(cmd.volume))),
          };
          break;
        }
        case 'loop': {
          state = { ...state, loopMode: cmd.loopMode };
          break;
        }
        case 'autoDuck': {
          state = { ...state, autoDuck: cmd.autoDuck };
          break;
        }
        case 'clear': {
          state = {
            ...state,
            currentTrack: null,
            queue: [],
            isPlaying: false,
            positionMs: 0,
            updatedAtMs: now,
          };
          break;
        }
        case 'remove': {
          state = {
            ...state,
            queue: state.queue.filter((t) => t.id !== cmd.trackId),
          };
          break;
        }
      }

      musicQueues.set(cmd.channelId, state);
      io.emit('music:state', state);
    });

    socket.on('disconnect', () => {
      leaveCurrentVoiceRoom(socket);
      if (socketToUser.delete(socket.id)) {
        broadcastOnlineUsers();
      }
    });
  });
}
