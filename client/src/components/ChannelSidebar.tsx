import { useState } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import {
  Copy,
  Disc3,
  Hash,
  Headphones,
  LogOut,
  Mic,
  MicOff,
  Plus,
  ShieldCheck,
  Video,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import type { ChannelType } from '@cordis/shared';
import { useCordisStore } from '../store/useCordisStore';

export function ChannelSidebar() {
  const {
    profile,
    servers,
    channels,
    activeServerId,
    activeChannelId,
    activeVoiceChannelId,
    voiceOverview,
    musicStateByChannel,
    muted,
    deafened,
    rnnoiseEnabled,
    selectChannel,
    openGreenRoom,
    createChannel,
    toggleMute,
    toggleDeafen,
    toggleRnnoise,
    leaveVoiceCall,
    signOut,
  } = useCordisStore();

  const [newChannelOpen, setNewChannelOpen] = useState(false);
  const [newChannelName, setNewChannelName] = useState('');
  const [newChannelType, setNewChannelType] = useState<ChannelType>('text');

  const activeServer = servers.find((s) => s.id === activeServerId);
  const serverChannels = channels.filter((c) => c.serverId === activeServerId);
  const textChannels = serverChannels.filter((c) => c.type === 'text');
  const voiceChannels = serverChannels.filter((c) => c.type === 'voice' || c.type === 'video');

  const handleCopyInvite = () => {
    if (!activeServer) return;
    void navigator.clipboard?.writeText(activeServer.inviteCode);
    toast.success(`Copied invite code: ${activeServer.inviteCode}`);
  };

  const handleCreateChannel = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newChannelName.trim()) return;
    await createChannel(newChannelName, newChannelType);
    setNewChannelName('');
    setNewChannelOpen(false);
  };

  return (
    <aside className="flex h-full w-60 shrink-0 flex-col border-r border-white/[0.06] bg-[#0f121a]">
      {/* Server Header */}
      <div className="flex h-13 shrink-0 items-center justify-between gap-2 border-b border-white/[0.06] px-3.5">
        <div className="min-w-0">
          <h2 className="truncate text-sm font-semibold text-white">
            {activeServer?.name ?? 'Cordis'}
          </h2>
          {activeServer && (
            <button
              type="button"
              onClick={handleCopyInvite}
              className="pressable flex items-center gap-1 text-[11px] text-slate-400 hover:text-indigo-300"
            >
              <span className="truncate">Invite: {activeServer.inviteCode}</span>
              <Copy className="h-3 w-3 shrink-0" />
            </button>
          )}
        </div>

        <Dialog.Root open={newChannelOpen} onOpenChange={setNewChannelOpen}>
          <Dialog.Trigger asChild>
            <button
              type="button"
              title="Create Channel"
              className="pressable rounded-lg p-1.5 text-slate-400 hover:bg-white/10 hover:text-white"
            >
              <Plus className="h-4 w-4" />
            </button>
          </Dialog.Trigger>
          <Dialog.Portal>
            <Dialog.Overlay className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm" />
            <Dialog.Content className="fixed top-1/2 left-1/2 z-50 w-[92vw] max-w-sm -translate-x-1/2 -translate-y-1/2 rounded-2xl border border-white/10 bg-[#12151e] p-5 shadow-2xl outline-none">
              <div className="mb-4 flex items-center justify-between">
                <Dialog.Title className="text-base font-semibold text-white">
                  Create Channel
                </Dialog.Title>
                <Dialog.Close className="pressable rounded-lg p-1 text-slate-400 hover:bg-white/10">
                  <X className="h-4 w-4" />
                </Dialog.Close>
              </div>
              <form onSubmit={handleCreateChannel} className="space-y-4">
                <div className="grid grid-cols-3 gap-1.5 rounded-xl bg-[#0b0d12] p-1">
                  {(['text', 'voice', 'video'] as ChannelType[]).map((t) => (
                    <button
                      key={t}
                      type="button"
                      onClick={() => setNewChannelType(t)}
                      className={`pressable rounded-lg py-1.5 text-xs font-medium capitalize ${
                        newChannelType === t
                          ? 'bg-indigo-500 text-white'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      {t}
                    </button>
                  ))}
                </div>
                <input
                  type="text"
                  required
                  value={newChannelName}
                  onChange={(e) => setNewChannelName(e.target.value)}
                  placeholder={newChannelType === 'text' ? 'e.g. clips-and-memes' : 'e.g. Chill Room'}
                  className="w-full rounded-xl border border-white/10 bg-[#0b0d12] px-3 py-2 text-sm text-white outline-none focus:border-indigo-500"
                />
                <button
                  type="submit"
                  className="pressable w-full rounded-xl bg-indigo-500 py-2 text-sm font-medium text-white hover:bg-indigo-400"
                >
                  Create Channel
                </button>
              </form>
            </Dialog.Content>
          </Dialog.Portal>
        </Dialog.Root>
      </div>

      {/* Channels List */}
      <div className="scroll-contain flex-1 space-y-5 overflow-y-auto px-2.5 py-3">
        <div>
          <div className="mb-1.5 px-2 text-[11px] font-semibold tracking-wider text-slate-500 uppercase">
            Text Channels
          </div>
          <div className="space-y-0.5">
            {textChannels.map((ch) => {
              const active = ch.id === activeChannelId;
              return (
                <button
                  key={ch.id}
                  type="button"
                  onClick={() => void selectChannel(ch.id)}
                  className={`pressable flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-sm transition-colors duration-150 ${
                    active
                      ? 'bg-white/10 font-medium text-white'
                      : 'text-slate-400 hover:bg-white/[0.05] hover:text-slate-200'
                  }`}
                >
                  <Hash className="h-4 w-4 shrink-0 text-slate-500" />
                  <span className="min-w-0 flex-1 truncate">{ch.name}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div>
          <div className="mb-1.5 px-2 text-[11px] font-semibold tracking-wider text-slate-500 uppercase">
            Voice &amp; Meet Rooms
          </div>
          <div className="space-y-1">
            {voiceChannels.map((ch) => {
              const inThisCall = activeVoiceChannelId === ch.id;
              const viewingThisRoom = activeChannelId === ch.id;
              const members = voiceOverview[ch.id] ?? [];
              const music = musicStateByChannel[ch.id];

              return (
                <div key={ch.id} className="space-y-1">
                  <button
                    type="button"
                    onClick={() => {
                      if (inThisCall) {
                        void selectChannel(ch.id);
                      } else {
                        openGreenRoom(ch.id);
                      }
                    }}
                    className={`pressable flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-sm transition-colors duration-150 ${
                      inThisCall || viewingThisRoom
                        ? 'bg-emerald-500/15 font-medium text-emerald-300'
                        : 'text-slate-400 hover:bg-white/[0.05] hover:text-slate-200'
                    }`}
                  >
                    {ch.type === 'video' ? (
                      <Video className="h-4 w-4 shrink-0 text-emerald-400" />
                    ) : (
                      <Volume2 className="h-4 w-4 shrink-0 text-indigo-400" />
                    )}
                    <span className="min-w-0 flex-1 truncate">{ch.name}</span>
                    {music?.isPlaying && music.currentTrack && (
                      <Disc3 className="h-3.5 w-3.5 shrink-0 animate-spin text-amber-400" />
                    )}
                  </button>

                  {members.length > 0 && (
                    <div className="space-y-1 pl-6">
                      {members.map((m) => (
                        <div
                          key={m.socketId}
                          className="flex items-center gap-2 rounded-md px-1.5 py-0.5 text-xs text-slate-300"
                        >
                          <span
                            className={`h-2 w-2 shrink-0 rounded-full ${
                              m.speaking && !m.muted
                                ? 'bg-emerald-400 ring-2 ring-emerald-400/40'
                                : 'bg-slate-500'
                            }`}
                          />
                          <span className="min-w-0 flex-1 truncate">{m.displayName}</span>
                          {m.muted && <MicOff className="h-3 w-3 shrink-0 text-rose-400" />}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Active Call Quick Banner */}
      {activeVoiceChannelId && (
        <div className="mx-2 mb-2 flex items-center justify-between gap-2 rounded-xl border border-emerald-500/25 bg-emerald-500/10 px-3 py-2">
          <div className="min-w-0">
            <div className="truncate text-xs font-semibold text-emerald-300">Voice Connected</div>
            <div className="truncate text-[11px] text-emerald-400/80">
              {channels.find((c) => c.id === activeVoiceChannelId)?.name ?? 'Room'}
            </div>
          </div>
          <button
            type="button"
            onClick={() => void leaveVoiceCall()}
            title="Disconnect"
            className="pressable rounded-lg bg-rose-500/20 p-1.5 text-rose-300 hover:bg-rose-500/30"
          >
            <LogOut className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Bottom User Pod */}
      <div className="flex items-center justify-between gap-2 border-t border-white/[0.06] bg-[#0a0c12] px-2.5 py-2.5">
        <div className="flex min-w-0 items-center gap-2">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-indigo-500/25 text-xs font-semibold text-indigo-300 ring-1 ring-indigo-400/30">
            {(profile?.displayName?.[0] ?? 'C').toUpperCase()}
          </div>
          <div className="min-w-0">
            <div className="truncate text-xs font-semibold text-white">
              {profile?.displayName ?? 'Member'}
            </div>
            <div className="truncate text-[10px] text-emerald-400">
              {rnnoiseEnabled ? 'RNNoise AI On' : 'Standard Mic'}
            </div>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1">
          <button
            type="button"
            onClick={toggleMute}
            title={muted ? 'Unmute Mic' : 'Mute Mic'}
            className={`pressable rounded-lg p-1.5 ${
              muted
                ? 'bg-rose-500/20 text-rose-300'
                : 'text-slate-400 hover:bg-white/10 hover:text-white'
            }`}
          >
            {muted ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
          </button>
          <button
            type="button"
            onClick={toggleDeafen}
            title={deafened ? 'Undeafen' : 'Deafen'}
            className={`pressable rounded-lg p-1.5 ${
              deafened
                ? 'bg-rose-500/20 text-rose-300'
                : 'text-slate-400 hover:bg-white/10 hover:text-white'
            }`}
          >
            {deafened ? <VolumeX className="h-4 w-4" /> : <Headphones className="h-4 w-4" />}
          </button>
          <button
            type="button"
            onClick={toggleRnnoise}
            title="Toggle RNNoise AI Cancellation"
            className={`pressable rounded-lg p-1.5 ${
              rnnoiseEnabled
                ? 'bg-indigo-500/20 text-indigo-300'
                : 'text-slate-400 hover:bg-white/10 hover:text-white'
            }`}
          >
            <ShieldCheck className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => void signOut()}
            title="Sign Out"
            className="pressable rounded-lg p-1.5 text-slate-500 hover:bg-white/10 hover:text-rose-300"
          >
            <LogOut className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    </aside>
  );
}
