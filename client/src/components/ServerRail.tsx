import { useState } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { AudioWaveform, Cloud, Compass, Plus, Search, X } from 'lucide-react';
import { useCordisStore } from '../store/useCordisStore';

export function ServerRail() {
  const {
    servers,
    activeServerId,
    selectServer,
    createServer,
    joinServerByCode,
    setQuickSwitcherOpen,
    setCloudModalOpen,
  } = useCordisStore();

  const [createOpen, setCreateOpen] = useState(false);
  const [serverName, setServerName] = useState('');
  const [inviteCode, setInviteCode] = useState('');
  const [tab, setTab] = useState<'create' | 'join'>('create');

  const handleAction = async (e: React.FormEvent) => {
    e.preventDefault();
    if (tab === 'create' && serverName.trim()) {
      await createServer(serverName);
      setServerName('');
      setCreateOpen(false);
    } else if (tab === 'join' && inviteCode.trim()) {
      await joinServerByCode(inviteCode);
      setInviteCode('');
      setCreateOpen(false);
    }
  };

  return (
    <aside className="flex h-full w-[72px] shrink-0 flex-col items-center gap-2.5 border-r border-white/[0.06] bg-[#080a0f] py-3">
      <button
        type="button"
        onClick={() => setQuickSwitcherOpen(true)}
        title="Quick Switcher (Ctrl+K)"
        className="pressable group relative flex h-12 w-12 items-center justify-center rounded-2xl bg-indigo-500/90 text-white shadow-md shadow-indigo-500/20 hover:rounded-xl hover:bg-indigo-500"
      >
        <AudioWaveform className="h-6 w-6" />
      </button>

      <div className="h-px w-8 bg-white/10" />

      <div className="scroll-contain flex flex-1 flex-col items-center gap-2.5 overflow-y-auto px-2 py-1">
        {servers.map((srv) => {
          const active = srv.id === activeServerId;
          const initials = srv.name
            .split(/\s+/)
            .slice(0, 2)
            .map((w) => w[0]?.toUpperCase() ?? '')
            .join('');

          return (
            <div key={srv.id} className="relative flex items-center">
              <span
                aria-hidden
                className={`absolute -left-2 w-1 rounded-r-full bg-white transition-[height,opacity] duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] ${
                  active ? 'h-8 opacity-100' : 'h-2 opacity-0'
                }`}
              />
              <button
                type="button"
                onClick={() => selectServer(srv.id)}
                title={`${srv.name} (Invite: ${srv.inviteCode})`}
                style={{ backgroundColor: active ? srv.accentColor : undefined }}
                className={`pressable flex h-12 w-12 items-center justify-center text-sm font-semibold transition-[border-radius,background-color,color] duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] ${
                  active
                    ? 'rounded-xl text-white shadow-lg'
                    : 'rounded-2xl bg-[#161a26] text-slate-300 hover:rounded-xl hover:bg-[#1f2436] hover:text-white'
                }`}
              >
                {initials || 'C'}
              </button>
            </div>
          );
        })}

        <Dialog.Root open={createOpen} onOpenChange={setCreateOpen}>
          <Dialog.Trigger asChild>
            <button
              type="button"
              title="Create or Join Server"
              className="pressable flex h-12 w-12 items-center justify-center rounded-2xl border border-dashed border-white/15 bg-[#12151e] text-emerald-400 hover:rounded-xl hover:border-emerald-400/50 hover:bg-emerald-500/10"
            >
              <Plus className="h-5 w-5" />
            </button>
          </Dialog.Trigger>

          <Dialog.Portal>
            <Dialog.Overlay className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm" />
            <Dialog.Content className="fixed top-1/2 left-1/2 z-50 w-[92vw] max-w-md -translate-x-1/2 -translate-y-1/2 rounded-2xl border border-white/10 bg-[#12151e] p-6 shadow-2xl outline-none">
              <div className="mb-4 flex items-center justify-between">
                <Dialog.Title className="text-lg font-semibold text-white">
                  {tab === 'create' ? 'Create a Server' : 'Join via Invite Code'}
                </Dialog.Title>
                <Dialog.Close className="pressable rounded-lg p-1.5 text-slate-400 hover:bg-white/10 hover:text-white">
                  <X className="h-4 w-4" />
                </Dialog.Close>
              </div>

              <div className="mb-4 grid grid-cols-2 gap-2 rounded-xl bg-[#0b0d12] p-1">
                <button
                  type="button"
                  onClick={() => setTab('create')}
                  className={`pressable rounded-lg py-1.5 text-xs font-medium ${
                    tab === 'create' ? 'bg-indigo-500 text-white' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  Create New
                </button>
                <button
                  type="button"
                  onClick={() => setTab('join')}
                  className={`pressable rounded-lg py-1.5 text-xs font-medium ${
                    tab === 'join' ? 'bg-indigo-500 text-white' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  Join Invite
                </button>
              </div>

              <form onSubmit={handleAction} className="space-y-4">
                {tab === 'create' ? (
                  <div>
                    <label className="mb-1.5 block text-xs font-medium text-slate-300">
                      Server Name
                    </label>
                    <input
                      type="text"
                      required
                      value={serverName}
                      onChange={(e) => setServerName(e.target.value)}
                      placeholder="e.g. Late Night Gaming"
                      className="w-full rounded-xl border border-white/10 bg-[#0b0d12] px-3.5 py-2.5 text-sm text-white outline-none focus:border-indigo-500"
                    />
                  </div>
                ) : (
                  <div>
                    <label className="mb-1.5 block text-xs font-medium text-slate-300">
                      Invite Code
                    </label>
                    <input
                      type="text"
                      required
                      value={inviteCode}
                      onChange={(e) => setInviteCode(e.target.value)}
                      placeholder="e.g. CORDIS01"
                      className="w-full rounded-xl border border-white/10 bg-[#0b0d12] px-3.5 py-2.5 text-sm uppercase text-white outline-none focus:border-indigo-500"
                    />
                  </div>
                )}

                <button
                  type="submit"
                  className="pressable w-full rounded-xl bg-indigo-500 py-2.5 text-sm font-medium text-white hover:bg-indigo-400"
                >
                  {tab === 'create' ? 'Create Server' : 'Join Server'}
                </button>
              </form>
            </Dialog.Content>
          </Dialog.Portal>
        </Dialog.Root>
      </div>

      <div className="flex flex-col items-center gap-2 pt-1">
        <button
          type="button"
          onClick={() => setQuickSwitcherOpen(true)}
          title="Quick Switcher (Ctrl+K)"
          className="pressable flex h-10 w-10 items-center justify-center rounded-xl bg-[#12151e] text-slate-400 hover:bg-white/10 hover:text-white"
        >
          <Search className="h-4 w-4" />
        </button>
        <button
          type="button"
          onClick={() => setCloudModalOpen(true)}
          title="Render, Supabase & LiveKit Cloud Status"
          className="pressable flex h-10 w-10 items-center justify-center rounded-xl bg-[#12151e] text-emerald-400 hover:bg-emerald-500/15"
        >
          <Cloud className="h-4 w-4" />
        </button>
        <span title="Cordis HQ" className="text-[10px] text-slate-500">
          <Compass className="h-3.5 w-3.5" />
        </span>
      </div>
    </aside>
  );
}
