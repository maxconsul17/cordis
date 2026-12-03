import { useState } from 'react';
import { AudioWaveform, Plus, Ticket } from 'lucide-react';
import { useCordisStore } from '../store/useCordisStore';

export function EmptyServerWelcome() {
  const { createServer, joinServerByCode } = useCordisStore();
  const [inviteCode, setInviteCode] = useState('');
  const [serverName, setServerName] = useState('');
  const [busy, setBusy] = useState(false);

  const handleJoin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inviteCode.trim()) return;
    setBusy(true);
    try {
      await joinServerByCode(inviteCode);
    } finally {
      setBusy(false);
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!serverName.trim()) return;
    setBusy(true);
    try {
      await createServer(serverName);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="scroll-contain flex flex-1 items-center justify-center overflow-y-auto bg-[#131722] p-6">
      <div className="w-full max-w-2xl space-y-6">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-indigo-500 text-white shadow-lg shadow-indigo-500/20">
            <AudioWaveform className="h-6 w-6" />
          </div>
          <div className="min-w-0">
            <h2 className="truncate text-lg font-semibold text-white">
              Join or Create a Server
            </h2>
            <p className="truncate text-xs text-slate-400">
              Enter a friend&apos;s 8-character invite code or start a fresh workspace
            </p>
          </div>
        </div>

        <div className="grid gap-4 md:grid-cols-2">
          <form
            onSubmit={handleJoin}
            className="flex flex-col justify-between gap-4 rounded-2xl border border-white/10 bg-[#0f121a] p-5"
          >
            <div className="space-y-3">
              <div className="flex items-center gap-2 text-sm font-semibold text-white">
                <Ticket className="h-4 w-4 shrink-0 text-emerald-400" />
                <span className="truncate">Join via Invite Code</span>
              </div>
              <p className="text-xs leading-relaxed text-slate-400">
                Paste the invite code shown under your friend&apos;s server name.
              </p>
              <input
                type="text"
                required
                value={inviteCode}
                onChange={(e) => setInviteCode(e.target.value)}
                placeholder="e.g. X7K9P2QA"
                className="w-full rounded-xl border border-white/10 bg-[#0b0d12] px-3.5 py-2.5 text-sm uppercase text-white placeholder-slate-500 outline-none focus:border-emerald-400"
              />
            </div>

            <button
              type="submit"
              disabled={busy || !inviteCode.trim()}
              className="pressable w-full rounded-xl bg-emerald-500 py-2.5 text-sm font-semibold text-slate-950 hover:bg-emerald-400 disabled:opacity-50"
            >
              Join Server
            </button>
          </form>

          <form
            onSubmit={handleCreate}
            className="flex flex-col justify-between gap-4 rounded-2xl border border-white/10 bg-[#0f121a] p-5"
          >
            <div className="space-y-3">
              <div className="flex items-center gap-2 text-sm font-semibold text-white">
                <Plus className="h-4 w-4 shrink-0 text-indigo-400" />
                <span className="truncate">Create a New Server</span>
              </div>
              <p className="text-xs leading-relaxed text-slate-400">
                Starts with <code className="text-indigo-300">#general</code>,{' '}
                <code className="text-indigo-300">#music-bot</code>, Lounge, and Meet Stage.
              </p>
              <input
                type="text"
                required
                value={serverName}
                onChange={(e) => setServerName(e.target.value)}
                placeholder="e.g. Squad Hangout"
                className="w-full rounded-xl border border-white/10 bg-[#0b0d12] px-3.5 py-2.5 text-sm text-white placeholder-slate-500 outline-none focus:border-indigo-500"
              />
            </div>

            <button
              type="submit"
              disabled={busy || !serverName.trim()}
              className="pressable w-full rounded-xl bg-indigo-500 py-2.5 text-sm font-semibold text-white hover:bg-indigo-400 disabled:opacity-50"
            >
              Create Server
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
