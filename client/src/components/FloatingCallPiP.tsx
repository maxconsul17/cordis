import { Maximize2, Mic, MicOff, PhoneOff, Video, VideoOff } from 'lucide-react';
import { motion } from 'motion/react';
import { useCordisStore } from '../store/useCordisStore';

export function FloatingCallPiP() {
  const {
    channels,
    activeChannelId,
    activeVoiceChannelId,
    roomParticipants,
    muted,
    cameraOn,
    selectChannel,
    toggleMute,
    toggleCamera,
    leaveVoiceCall,
  } = useCordisStore();

  // Only show floating PiP when user is in a call AND currently browsing a different channel
  if (!activeVoiceChannelId || activeChannelId === activeVoiceChannelId) {
    return null;
  }

  const voiceChannel = channels.find((c) => c.id === activeVoiceChannelId);

  return (
    <motion.div
      initial={{ opacity: 0, y: 16, scale: 0.95 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: 16, scale: 0.95 }}
      transition={{ duration: 0.2, ease: [0.23, 1, 0.32, 1] }}
      className="fixed right-5 bottom-20 z-40 w-72 rounded-2xl border border-emerald-500/30 bg-[#10141f]/95 p-3 shadow-2xl backdrop-blur-xl"
    >
      <div className="mb-2.5 flex items-center justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5">
            <span className="h-2 w-2 shrink-0 rounded-full bg-emerald-400" />
            <span className="truncate text-xs font-semibold text-white">
              {voiceChannel?.name ?? 'Active Call'}
            </span>
          </div>
          <div className="truncate text-[11px] text-slate-400">
            {roomParticipants.length || 1} connected
          </div>
        </div>
        <button
          type="button"
          onClick={() => void selectChannel(activeVoiceChannelId)}
          title="Return to Call Stage"
          className="pressable rounded-lg bg-white/10 p-1.5 text-slate-200 hover:bg-white/20"
        >
          <Maximize2 className="h-3.5 w-3.5" />
        </button>
      </div>

      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={toggleMute}
          className={`pressable flex flex-1 items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-medium ${
            muted ? 'bg-rose-500/20 text-rose-300' : 'bg-white/10 text-white'
          }`}
        >
          {muted ? <MicOff className="h-3.5 w-3.5" /> : <Mic className="h-3.5 w-3.5" />}
          <span>{muted ? 'Muted' : 'Mic'}</span>
        </button>
        <button
          type="button"
          onClick={() => void toggleCamera()}
          className={`pressable flex flex-1 items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-medium ${
            cameraOn ? 'bg-emerald-500/20 text-emerald-300' : 'bg-white/10 text-slate-300'
          }`}
        >
          {cameraOn ? <Video className="h-3.5 w-3.5" /> : <VideoOff className="h-3.5 w-3.5" />}
          <span>Cam</span>
        </button>
        <button
          type="button"
          onClick={() => void leaveVoiceCall()}
          className="pressable rounded-xl bg-rose-600 px-3 py-2 text-white hover:bg-rose-500"
          title="Leave Call"
        >
          <PhoneOff className="h-3.5 w-3.5" />
        </button>
      </div>
    </motion.div>
  );
}
