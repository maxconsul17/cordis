export type UserStatus = 'online' | 'idle' | 'dnd' | 'offline';

export interface UserProfile {
  id: string;
  username: string;
  displayName: string;
  avatarUrl?: string;
  status: UserStatus;
  customStatus?: string;
}

export interface Server {
  id: string;
  name: string;
  iconUrl?: string;
  accentColor: string;
  ownerId: string;
  inviteCode: string;
  createdAt: string;
}

export interface ServerMemberProfile {
  userId: string;
  username: string;
  displayName: string;
  avatarUrl?: string;
  role: 'owner' | 'admin' | 'member';
  joinedAt?: string;
}

export type ChannelType = 'text' | 'voice' | 'video';

export interface Channel {
  id: string;
  serverId: string;
  name: string;
  topic?: string;
  type: ChannelType;
  position: number;
}

export interface MessageReaction {
  emoji: string;
  userIds: string[];
}

export interface ChatMessage {
  id: string;
  channelId: string;
  authorId: string;
  authorName: string;
  authorAvatar?: string;
  isBot?: boolean;
  content: string;
  attachmentUrl?: string;
  attachmentName?: string;
  attachmentType?: string;
  voiceNoteUrl?: string;
  voiceNoteDurationMs?: number;
  replyToId?: string;
  reactions: MessageReaction[];
  createdAt: string;
}

export interface SoundboardClip {
  id: string;
  serverId: string | null;
  name: string;
  emoji: string;
  category: string;
  storagePath: string;
  publicUrl?: string;
  durationMs: number;
  volume: number;
  hotkey?: string;
  uploadedBy: string;
  presetKey?: string;
  createdAt: string;
}

export type TrackSourceType =
  | 'youtube'
  | 'spotify'
  | 'direct_audio'
  | 'synth_preset'
  | 'upload';

export interface MusicTrack {
  id: string;
  title: string;
  artist: string;
  artworkUrl?: string;
  sourceType: TrackSourceType;
  youtubeVideoId?: string;
  streamUrl?: string;
  externalUrl?: string;
  durationMs: number;
  addedBy: string;
  addedByName: string;
}

export type LoopMode = 'off' | 'track' | 'queue';

export interface MusicQueueState {
  channelId: string;
  isPlaying: boolean;
  currentTrack: MusicTrack | null;
  queue: MusicTrack[];
  positionMs: number;
  updatedAtMs: number;
  volume: number;
  loopMode: LoopMode;
  autoDuck: boolean;
}

export interface VoiceParticipant {
  socketId: string;
  userId: string;
  displayName: string;
  avatarUrl?: string;
  channelId: string;
  muted: boolean;
  deafened: boolean;
  cameraOn: boolean;
  screenSharing: boolean;
  rnnoiseEnabled: boolean;
  speaking: boolean;
}

export interface CallReactionEvent {
  id: string;
  channelId: string;
  userId: string;
  displayName: string;
  emoji: string;
  createdAtMs: number;
}

export interface SoundboardTriggerEvent {
  clipId: string;
  clipName: string;
  emoji: string;
  channelId: string;
  triggeredBy: string;
  triggeredByName: string;
  publicUrl?: string;
  presetKey?: string;
  volume: number;
  triggeredAtMs: number;
}

export type ParsedSlashCommand =
  | { type: 'play'; query: string }
  | { type: 'skip' }
  | { type: 'pause' }
  | { type: 'resume' }
  | { type: 'queue' }
  | { type: 'clear' }
  | { type: 'volume'; level: number }
  | { type: 'loop'; mode: LoopMode }
  | { type: 'sound'; name: string }
  | { type: 'shrug' };
