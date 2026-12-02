import { useEffect, useRef, useState } from 'react';
import * as Popover from '@radix-ui/react-popover';
import * as Slider from '@radix-ui/react-slider';
import {
  Disc3,
  LayoutGrid,
  Maximize2,
  MessageSquare,
  Mic,
  MicOff,
  MonitorUp,
  PhoneOff,
  Radio,
  ShieldCheck,
  Smile,
  Sparkles,
  Video,
  VideoOff,
  Volume2,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import type { VoiceParticipant } from '@cordis/shared';
import { musicPlayerEngine } from '../audio/MusicPlayerEngine';
import { callManager, type CallMediaState } from '../rtc/CallManager';
import { useCordisStore } from '../store/useCordisStore';
import { ChatView } from './ChatView';

const CALL_REACTIONS = ['🔥', '👏', '😂', '🎉', '❤️'];

function StreamVideo({
  stream,
  muted = false,
  mirror = false,
}: {
  stream: MediaStream | null;
  muted?: boolean;
  mirror?: boolean;
}) {
  const ref = useRef<HTMLVideoElement | null>(null);
  useEffect(() => {
    if (ref.current) {
      ref.current.srcObject = stream;
    }
  }, [stream]);

  return (
    <video
      ref={ref}
      autoPlay
      playsInline
      muted={muted}
      className={`h-full w-full object-cover ${mirror ? '-scale-x-100' : ''}`}
    />
  );
}

function ParticipantTile({
  participant,
  stream,
  isSelf,
  pinned,
  onPin,
}: {
  participant: VoiceParticipant;
  stream: MediaStream | null;
  isSelf: boolean;
  pinned: boolean;
  onPin: () => void;
}) {
  const [localVol, setLocalVol] = useState(() =>
    callManager.getParticipantVolume(participant.socketId)
  );
  const hasVideo = Boolean(stream && stream.getVideoTracks().some((t) => t.enabled));

  return (
    <div
      className={`group relative flex aspect-video min-h-[180px] flex-col items-center justify-center overflow-hidden rounded-2xl border bg-[#0d1018] transition-[border-color,box-shadow] duration-150 ${
        participant.speaking && !participant.muted
          ? 'border-emerald-400 shadow-[0_0_0_2px_rgba(16,185,129,0.28)]'
          : 'border-white/10'
      }`}
    >
      {hasVideo ? (
        <StreamVideo stream={stream} muted={isSelf} mirror={isSelf && !participant.screenSharing} />
      ) : (
        <div className="flex flex-col items-center gap-2">
          <div
            className={`flex h-16 w-16 items-center justify-center rounded-full text-xl font-bold ${
              participant.speaking && !participant.muted
                ? 'bg-emerald-500/25 text-emerald-200 ring-2 ring-emerald-400'
                : 'bg-indigo-500/20 text-indigo-200 ring-1 ring-white/15'
            }`}
          >
            {participant.displayName[0]?.toUpperCase() ?? 'M'}
          </div>
        </div>
      )}

      {/* Top Overlay Badges */}
      <div className="absolute top-2.5 right-2.5 left-2.5 flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          {participant.rnnoiseEnabled && (
            <span className="inline-flex items-center gap-1 rounded-full bg-indigo-500/25 px-2 py-0.5 text-[10px] font-medium text-indigo-200 backdrop-blur">
              <ShieldCheck className="h-3 w-3" />
              RNNoise
            </span>
          )}
          {participant.screenSharing && (
            <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/25 px-2 py-0.5 text-[10px] font-medium text-amber-200 backdrop-blur">
              <MonitorUp className="h-3 w-3" />
              Presenting
            </span>
          )}
        </div>

        <div className="flex items-center gap-1 opacity-0 transition-opacity duration-150 group-hover:opacity-100">
          {!isSelf && (
            <Popover.Root>
              <Popover.Trigger asChild>
                <button
                  type="button"
                  title="Participant Volume"
                  className="pressable rounded-lg bg-black/70 p-1.5 text-white backdrop-blur hover:bg-black/90"
                >
                  <Volume2 className="h-3.5 w-3.5" />
                </button>
              </Popover.Trigger>
              <Popover.Portal>
                <Popover.Content
                  sideOffset={6}
                  className="origin-popover z-50 w-44 rounded-xl border border-white/10 bg-[#12151e] p-3 shadow-xl outline-none"
                >
                  <div className="mb-2 flex items-center justify-between text-xs text-slate-300">
                    <span>User Volume</span>
                    <span className="tabular-nums text-indigo-300">{localVol}%</span>
                  </div>
                  <Slider.Root
                    value={[localVol]}
                    max={200}
                    step={5}
                    onValueChange={([v]) => {
                      setLocalVol(v);
                      callManager.setParticipantVolume(participant.socketId, v);
                    }}
                    className="relative flex h-5 w-full touch-none items-center select-none"
                  >
                    <Slider.Track className="relative h-1.5 grow rounded-full bg-white/15">
                      <Slider.Range className="absolute h-full rounded-full bg-indigo-500" />
                    </Slider.Track>
                    <Slider.Thumb className="block h-3.5 w-3.5 rounded-full bg-white shadow" />
                  </Slider.Root>
                </Popover.Content>
              </Popover.Portal>
            </Popover.Root>
          )}

          <button
            type="button"
            onClick={onPin}
            title={pinned ? 'Unpin' : 'Spotlight'}
            className="pressable rounded-lg bg-black/70 p-1.5 text-white backdrop-blur hover:bg-black/90"
          >
            <Maximize2 className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Bottom Nameplate */}
      <div className="absolute right-2.5 bottom-2.5 left-2.5 flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-1.5 rounded-full bg-black/70 px-2.5 py-1 text-xs font-medium text-white backdrop-blur">
          {participant.muted ? (
            <MicOff className="h-3.5 w-3.5 shrink-0 text-rose-400" />
          ) : (
            <Mic className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
          )}
          <span className="truncate">
            {participant.displayName} {isSelf ? '(You)' : ''}
          </span>
        </div>
      </div>
    </div>
  );
}

export function CallStageView() {
  const {
    profile,
    channels,
    activeVoiceChannelId,
    roomParticipants,
    callLayout,
    pinnedParticipantId,
    muted,
    cameraOn,
    screenSharing,
    rnnoiseEnabled,
    floatingReactions,
    inCallSideChatOpen,
    rightDrawer,
    musicStateByChannel,
    watchYouTubeTogether,
    toggleMute,
    toggleCamera,
    toggleScreenShare,
    toggleRnnoise,
    setCallLayout,
    setPinnedParticipant,
    setInCallSideChatOpen,
    sendCallReaction,
    setRightDrawer,
    leaveVoiceCall,
  } = useCordisStore();

  const [mediaState, setMediaState] = useState<CallMediaState>(() => callManager.getState());
  const ytContainerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => callManager.subscribe(setMediaState), []);

  useEffect(() => {
    musicPlayerEngine.attachYouTubeContainer(ytContainerRef.current);
  }, []);

  const voiceChannel = channels.find((c) => c.id === activeVoiceChannelId);
  const musicState = activeVoiceChannelId ? musicStateByChannel[activeVoiceChannelId] : undefined;

  const displayParticipants: VoiceParticipant[] =
    roomParticipants.length > 0
      ? roomParticipants
      : profile && activeVoiceChannelId
        ? [
            {
              socketId: 'self',
              userId: profile.id,
              displayName: profile.displayName,
              channelId: activeVoiceChannelId,
              muted,
              deafened: false,
              cameraOn,
              screenSharing,
              rnnoiseEnabled,
              speaking: mediaState.isSpeaking,
            },
          ]
        : [];

  const spotlightTarget =
    displayParticipants.find((p) => p.socketId === pinnedParticipantId) ??
    displayParticipants.find((p) => p.screenSharing) ??
    displayParticipants[0];

  return (
    <div className="relative flex min-h-0 min-w-0 flex-1 flex-col bg-[#0c0f17]">
      {/* Call Top Header */}
      <div className="flex h-13 shrink-0 items-center justify-between gap-3 border-b border-white/[0.06] px-4">
        <div className="flex min-w-0 items-center gap-2.5">
          <span className="flex h-2.5 w-2.5 shrink-0 rounded-full bg-emerald-400" />
          <h3 className="truncate text-sm font-semibold text-white">
            {voiceChannel?.name ?? 'Meet Stage'}
          </h3>
          <span className="hidden rounded-full border border-white/10 bg-white/[0.04] px-2 py-0.5 text-[11px] text-slate-300 sm:inline-flex">
            {mediaState.engineMode === 'livekit' ? 'LiveKit SFU' : 'WebRTC Mesh'}
          </span>
          {rnnoiseEnabled && (
            <span className="hidden items-center gap-1 rounded-full bg-indigo-500/15 px-2 py-0.5 text-[11px] font-medium text-indigo-300 md:inline-flex">
              <ShieldCheck className="h-3 w-3" />
              RNNoise Active
            </span>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          {musicState?.currentTrack && (
            <button
              type="button"
              onClick={() => setRightDrawer('music')}
              className="pressable hidden items-center gap-1.5 rounded-full border border-amber-400/25 bg-amber-500/10 px-2.5 py-1 text-xs text-amber-200 sm:inline-flex"
            >
              <Disc3 className={`h-3.5 w-3.5 ${musicState.isPlaying ? 'animate-spin' : ''}`} />
              <span className="max-w-36 truncate">{musicState.currentTrack.title}</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setCallLayout(callLayout === 'grid' ? 'spotlight' : 'grid')}
            className="pressable inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.04] px-2.5 py-1.5 text-xs text-slate-200 hover:bg-white/10"
          >
            <LayoutGrid className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">
              {callLayout === 'grid' ? 'Grid' : 'Spotlight'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setInCallSideChatOpen(!inCallSideChatOpen)}
            className={`pressable inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs ${
              inCallSideChatOpen
                ? 'border-indigo-400/40 bg-indigo-500/20 text-indigo-200'
                : 'border-white/10 bg-white/[0.04] text-slate-200 hover:bg-white/10'
            }`}
          >
            <MessageSquare className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Chat</span>
          </button>
        </div>
      </div>

      {mediaState.hardwareNote && (
        <div className="border-b border-amber-500/20 bg-amber-500/10 px-4 py-1.5 text-xs text-amber-200">
          {mediaState.hardwareNote}
        </div>
      )}

      {/* Stage + Optional In-Call Side Chat */}
      <div className="flex min-h-0 flex-1 overflow-hidden">
        <div className="scroll-contain relative flex-1 overflow-y-auto p-4">
          {/* Expandable YouTube Watch Together Stage (always mounted so audio persists when minimized) */}
          <div
            className={
              watchYouTubeTogether && musicState?.currentTrack?.sourceType === 'youtube'
                ? 'mb-4 overflow-hidden rounded-2xl border border-rose-500/30 bg-black shadow-2xl'
                : 'sr-only h-px w-px overflow-hidden'
            }
          >
            {watchYouTubeTogether && musicState?.currentTrack?.sourceType === 'youtube' && (
              <div className="flex items-center justify-between bg-[#151925] px-3 py-1.5 text-xs text-slate-300">
                <span className="truncate font-medium">
                  📺 Watch Together — {musicState.currentTrack.title}
                </span>
              </div>
            )}
            <div ref={ytContainerRef} className="aspect-video max-h-72 w-full" />
          </div>

          {/* Video / Participant Grid or Spotlight */}
          {callLayout === 'spotlight' && spotlightTarget ? (
            <div className="space-y-3">
              <div className="mx-auto max-w-4xl">
                <ParticipantTile
                  participant={spotlightTarget}
                  stream={
                    spotlightTarget.userId === profile?.id
                      ? mediaState.localScreenStream ?? mediaState.localCameraStream
                      : mediaState.remoteStreams[spotlightTarget.socketId] ??
                        mediaState.remoteStreams[spotlightTarget.userId] ??
                        null
                  }
                  isSelf={spotlightTarget.userId === profile?.id}
                  pinned={pinnedParticipantId === spotlightTarget.socketId}
                  onPin={() =>
                    setPinnedParticipant(
                      pinnedParticipantId === spotlightTarget.socketId
                        ? null
                        : spotlightTarget.socketId
                    )
                  }
                />
              </div>

              {displayParticipants.length > 1 && (
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
                  {displayParticipants
                    .filter((p) => p.socketId !== spotlightTarget.socketId)
                    .map((p) => (
                      <ParticipantTile
                        key={p.socketId}
                        participant={p}
                        stream={
                          p.userId === profile?.id
                            ? mediaState.localCameraStream
                            : mediaState.remoteStreams[p.socketId] ??
                              mediaState.remoteStreams[p.userId] ??
                              null
                        }
                        isSelf={p.userId === profile?.id}
                        pinned={false}
                        onPin={() => setPinnedParticipant(p.socketId)}
                      />
                    ))}
                </div>
              )}
            </div>
          ) : (
            <div
              className={`grid gap-3 ${
                displayParticipants.length <= 1
                  ? 'mx-auto max-w-3xl grid-cols-1'
                  : displayParticipants.length === 2
                    ? 'grid-cols-1 md:grid-cols-2'
                    : 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3'
              }`}
            >
              {displayParticipants.map((p) => {
                const isSelf = p.userId === profile?.id;
                const stream = isSelf
                  ? mediaState.localScreenStream ?? mediaState.localCameraStream
                  : mediaState.remoteStreams[p.socketId] ??
                    mediaState.remoteStreams[p.userId] ??
                    null;

                return (
                  <ParticipantTile
                    key={p.socketId}
                    participant={p}
                    stream={stream}
                    isSelf={isSelf}
                    pinned={pinnedParticipantId === p.socketId}
                    onPin={() => {
                      setPinnedParticipant(p.socketId);
                      setCallLayout('spotlight');
                    }}
                  />
                );
              })}
            </div>
          )}

          {/* Floating Call Reactions Overlay */}
          <div className="pointer-events-none absolute right-6 bottom-6 left-6 flex justify-center gap-3">
            <AnimatePresence mode="popLayout">
              {floatingReactions.map((r) => (
                <motion.div
                  key={r.id}
                  initial={{ opacity: 0, y: 24, scale: 0.9 }}
                  animate={{ opacity: 1, y: -36, scale: 1 }}
                  exit={{ opacity: 0, y: -80 }}
                  transition={{ duration: 0.45, ease: [0.23, 1, 0.32, 1] }}
                  className="flex items-center gap-1.5 rounded-full border border-white/15 bg-black/75 px-3 py-1.5 text-sm shadow-lg backdrop-blur"
                >
                  <span className="text-lg">{r.emoji}</span>
                  <span className="text-xs font-medium text-white">{r.displayName}</span>
                </motion.div>
              ))}
            </AnimatePresence>
          </div>
        </div>

        {inCallSideChatOpen && (
          <div className="hidden w-80 shrink-0 border-l border-white/[0.06] lg:flex lg:flex-col">
            <div className="flex h-10 items-center border-b border-white/[0.06] px-3 text-xs font-semibold text-slate-300">
              In-Call Chat
            </div>
            <ChatView compact />
          </div>
        )}
      </div>

      {/* Bottom Google Meet Control Dock */}
      <div className="flex shrink-0 flex-wrap items-center justify-center gap-2 border-t border-white/[0.06] bg-[#090b10] px-4 py-3">
        <button
          type="button"
          onClick={toggleMute}
          className={`pressable inline-flex items-center gap-2 rounded-full px-4 py-2.5 text-xs font-semibold ${
            muted
              ? 'bg-rose-500 text-white'
              : 'bg-[#1a1f2e] text-white hover:bg-[#23293d]'
          }`}
        >
          {muted ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
          <span>{muted ? 'Unmute' : 'Mute'}</span>
        </button>

        <button
          type="button"
          onClick={toggleRnnoise}
          title="RNNoise AI Background Suppression"
          className={`pressable inline-flex items-center gap-1.5 rounded-full px-3.5 py-2.5 text-xs font-semibold ${
            rnnoiseEnabled
              ? 'bg-indigo-500/25 text-indigo-200 ring-1 ring-indigo-400/40'
              : 'bg-[#1a1f2e] text-slate-400 hover:text-white'
          }`}
        >
          <ShieldCheck className="h-4 w-4" />
          <span className="hidden sm:inline">Noise Cancel</span>
        </button>

        <button
          type="button"
          onClick={() => void toggleCamera()}
          className={`pressable inline-flex items-center gap-2 rounded-full px-4 py-2.5 text-xs font-semibold ${
            !cameraOn
              ? 'bg-[#1a1f2e] text-slate-300 hover:bg-[#23293d]'
              : 'bg-emerald-500/20 text-emerald-200 ring-1 ring-emerald-400/40'
          }`}
        >
          {cameraOn ? <Video className="h-4 w-4" /> : <VideoOff className="h-4 w-4" />}
          <span className="hidden sm:inline">{cameraOn ? 'Cam On' : 'Cam Off'}</span>
        </button>

        <button
          type="button"
          onClick={() => void toggleScreenShare()}
          className={`pressable inline-flex items-center gap-1.5 rounded-full px-3.5 py-2.5 text-xs font-semibold ${
            screenSharing
              ? 'bg-amber-500 text-slate-950'
              : 'bg-[#1a1f2e] text-slate-200 hover:bg-[#23293d]'
          }`}
        >
          <MonitorUp className="h-4 w-4" />
          <span className="hidden sm:inline">{screenSharing ? 'Sharing' : 'Present'}</span>
        </button>

        {/* Reactions Popover */}
        <Popover.Root>
          <Popover.Trigger asChild>
            <button
              type="button"
              title="Send Reaction"
              className="pressable inline-flex items-center gap-1.5 rounded-full bg-[#1a1f2e] px-3.5 py-2.5 text-xs font-semibold text-slate-200 hover:bg-[#23293d]"
            >
              <Smile className="h-4 w-4 text-amber-300" />
            </button>
          </Popover.Trigger>
          <Popover.Portal>
            <Popover.Content
              sideOffset={10}
              className="origin-popover z-50 flex items-center gap-1 rounded-full border border-white/10 bg-[#12151e] p-1.5 shadow-2xl outline-none"
            >
              {CALL_REACTIONS.map((emoji) => (
                <button
                  key={emoji}
                  type="button"
                  onClick={() => sendCallReaction(emoji)}
                  className="pressable rounded-full px-2.5 py-1.5 text-lg hover:bg-white/10"
                >
                  {emoji}
                </button>
              ))}
            </Popover.Content>
          </Popover.Portal>
        </Popover.Root>

        <button
          type="button"
          onClick={() => setRightDrawer('soundboard')}
          className={`pressable inline-flex items-center gap-1.5 rounded-full px-3.5 py-2.5 text-xs font-semibold ${
            rightDrawer === 'soundboard'
              ? 'bg-indigo-500 text-white'
              : 'bg-[#1a1f2e] text-slate-200 hover:bg-[#23293d]'
          }`}
        >
          <Sparkles className="h-4 w-4" />
          <span className="hidden md:inline">Soundcard</span>
        </button>

        <button
          type="button"
          onClick={() => setRightDrawer('music')}
          className={`pressable inline-flex items-center gap-1.5 rounded-full px-3.5 py-2.5 text-xs font-semibold ${
            rightDrawer === 'music'
              ? 'bg-amber-500 text-slate-950'
              : 'bg-[#1a1f2e] text-slate-200 hover:bg-[#23293d]'
          }`}
        >
          <Radio className="h-4 w-4" />
          <span className="hidden md:inline">Music Bot</span>
        </button>

        <button
          type="button"
          onClick={() => void leaveVoiceCall()}
          className="pressable inline-flex items-center gap-1.5 rounded-full bg-rose-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-rose-500"
        >
          <PhoneOff className="h-4 w-4" />
          <span>Leave</span>
        </button>
      </div>
    </div>
  );
}
