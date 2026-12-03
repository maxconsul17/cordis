import { useEffect, useState } from 'react';
import { Disc3, Menu, Radio, Search, Sparkles, Users, Video, X } from 'lucide-react';
import { Toaster } from 'sonner';
import { AuthGate } from './components/AuthGate';
import { CallStageView } from './components/CallStageView';
import { ChannelSidebar } from './components/ChannelSidebar';
import { ChatView } from './components/ChatView';
import { CloudStatusModal } from './components/CloudStatusModal';
import { EmptyServerWelcome } from './components/EmptyServerWelcome';
import { FloatingCallPiP } from './components/FloatingCallPiP';
import { GreenRoomModal } from './components/GreenRoomModal';
import { MembersDrawer } from './components/MembersDrawer';
import { MusicBotDrawer } from './components/MusicBotDrawer';
import { QuickSwitcher } from './components/QuickSwitcher';
import { ServerRail } from './components/ServerRail';
import { SoundboardDrawer } from './components/SoundboardDrawer';
import { useCordisStore } from './store/useCordisStore';

export function App() {
  const {
    initialized,
    profile,
    servers,
    channels,
    serverMembers,
    activeChannelId,
    activeVoiceChannelId,
    rightDrawer,
    bootstrap,
    setRightDrawer,
    setQuickSwitcherOpen,
    openGreenRoom,
  } = useCordisStore();

  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  useEffect(() => {
    void bootstrap();
  }, [bootstrap]);

  const activeChannel = channels.find((c) => c.id === activeChannelId);
  const showingCallStage =
    Boolean(activeVoiceChannelId) && activeChannelId === activeVoiceChannelId;

  return (
    <>
      <Toaster theme="dark" richColors position="bottom-right" />

      {!initialized ? (
        <div className="flex h-dvh w-full items-center justify-center bg-[#0b0d12] text-sm text-slate-400">
          Loading Cordis...
        </div>
      ) : !profile ? (
        <AuthGate />
      ) : (
        <div className="flex h-dvh w-full overflow-hidden bg-[#0b0d12] text-white">
          {/* Desktop Navigation Rail + Channel Sidebar */}
          <div className="hidden h-full shrink-0 md:flex">
            <ServerRail />
            <ChannelSidebar />
          </div>

          {/* Mobile Drawer Navigation */}
          {mobileNavOpen && (
            <div className="fixed inset-0 z-40 flex md:hidden">
              <div className="flex h-full shrink-0 bg-[#0b0d12] shadow-2xl">
                <ServerRail />
                <ChannelSidebar />
              </div>
              <button
                type="button"
                aria-label="Close navigation"
                onClick={() => setMobileNavOpen(false)}
                className="flex-1 bg-black/60"
              />
            </div>
          )}

          {/* Main Stage + Top Action Strip */}
          <div className="flex min-w-0 flex-1 flex-col">
            <header className="flex h-12 shrink-0 items-center justify-between gap-2 border-b border-white/[0.06] bg-[#0d1018] px-3">
              <div className="flex min-w-0 items-center gap-2">
                <button
                  type="button"
                  onClick={() => setMobileNavOpen((v) => !v)}
                  className="pressable rounded-lg p-1.5 text-slate-300 hover:bg-white/10 md:hidden"
                  aria-label="Toggle sidebar"
                >
                  {mobileNavOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
                </button>

                <button
                  type="button"
                  onClick={() => setQuickSwitcherOpen(true)}
                  className="pressable hidden items-center gap-2 rounded-lg border border-white/10 bg-[#080a0f] px-2.5 py-1 text-xs text-slate-400 hover:border-white/20 hover:text-white sm:inline-flex"
                >
                  <Search className="h-3.5 w-3.5" />
                  <span>Quick Jump</span>
                  <kbd className="rounded bg-white/10 px-1 text-[10px] text-slate-300">Ctrl K</kbd>
                </button>
              </div>

              <div className="flex shrink-0 items-center gap-1.5">
                {!activeVoiceChannelId && (
                  <button
                    type="button"
                    onClick={() => {
                      const room =
                        channels.find((c) => c.type === 'video') ??
                        channels.find((c) => c.type === 'voice');
                      if (room) openGreenRoom(room.id);
                    }}
                    className="pressable inline-flex items-center gap-1.5 rounded-lg bg-emerald-500/20 px-2.5 py-1.5 text-xs font-semibold text-emerald-300 hover:bg-emerald-500/30"
                  >
                    <Video className="h-3.5 w-3.5" />
                    <span>Join Meet</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => setRightDrawer('soundboard')}
                  className={`pressable inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium ${
                    rightDrawer === 'soundboard'
                      ? 'bg-indigo-500 text-white'
                      : 'border border-white/10 bg-white/[0.04] text-slate-200 hover:bg-white/10'
                  }`}
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Soundcard</span>
                </button>

                <button
                  type="button"
                  onClick={() => setRightDrawer('music')}
                  className={`pressable inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium ${
                    rightDrawer === 'music'
                      ? 'bg-amber-500 text-slate-950'
                      : 'border border-white/10 bg-white/[0.04] text-slate-200 hover:bg-white/10'
                  }`}
                >
                  {rightDrawer === 'music' ? (
                    <Disc3 className="h-3.5 w-3.5" />
                  ) : (
                    <Radio className="h-3.5 w-3.5" />
                  )}
                  <span className="hidden sm:inline">Music Bot</span>
                </button>

                <button
                  type="button"
                  onClick={() => setRightDrawer('members')}
                  className={`pressable inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium ${
                    rightDrawer === 'members'
                      ? 'bg-white/15 text-white'
                      : 'border border-white/10 bg-white/[0.04] text-slate-200 hover:bg-white/10'
                  }`}
                >
                  <Users className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Members</span>
                  {serverMembers.length > 0 && (
                    <span className="rounded bg-white/10 px-1 text-[10px] tabular-nums">
                      {serverMembers.length}
                    </span>
                  )}
                </button>
              </div>
            </header>

            <main className="flex min-h-0 flex-1 overflow-hidden">
              {showingCallStage ? (
                <CallStageView />
              ) : servers.length === 0 || !activeChannel ? (
                <EmptyServerWelcome />
              ) : activeChannel.type !== 'text' ? (
                <div className="flex flex-1 flex-col items-center justify-center gap-4 p-6 text-center">
                  <Video className="h-10 w-10 text-emerald-400" />
                  <div>
                    <h3 className="text-lg font-semibold text-white">{activeChannel.name}</h3>
                    <p className="text-xs text-slate-400">
                      Preview your mic, camera, and RNNoise cancellation in the Green Room
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => openGreenRoom(activeChannel.id)}
                    className="pressable rounded-xl bg-emerald-500 px-5 py-2.5 text-sm font-semibold text-slate-950 hover:bg-emerald-400"
                  >
                    Open Green Room
                  </button>
                </div>
              ) : (
                <ChatView />
              )}

              {rightDrawer === 'soundboard' && <SoundboardDrawer />}
              {rightDrawer === 'music' && <MusicBotDrawer />}
              {rightDrawer === 'members' && <MembersDrawer />}
            </main>
          </div>

          <FloatingCallPiP />
          <GreenRoomModal />
          <QuickSwitcher />
          <CloudStatusModal />
        </div>
      )}
    </>
  );
}

export default App;
