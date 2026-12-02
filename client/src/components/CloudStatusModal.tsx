import { useEffect, useState } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { CheckCircle2, Cloud, Server, X } from 'lucide-react';
import { API_BASE_URL } from '../services/socketClient';
import { isSupabaseConfigured } from '../services/supabaseClient';
import { useCordisStore } from '../store/useCordisStore';

interface HealthSnapshot {
  status: string;
  capabilities: {
    livekitConfigured: boolean;
    supabaseConfigured: boolean;
    spotifyConfigured: boolean;
  };
}

export function CloudStatusModal() {
  const { cloudModalOpen, setCloudModalOpen } = useCordisStore();
  const [health, setHealth] = useState<HealthSnapshot | null>(null);

  useEffect(() => {
    if (!cloudModalOpen) return;
    fetch(`${API_BASE_URL}/health`)
      .then((r) => r.json())
      .then((d: HealthSnapshot) => setHealth(d))
      .catch(() => setHealth(null));
  }, [cloudModalOpen]);

  return (
    <Dialog.Root open={cloudModalOpen} onOpenChange={setCloudModalOpen}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm" />
        <Dialog.Content className="fixed top-1/2 left-1/2 z-50 w-[94vw] max-w-lg -translate-x-1/2 -translate-y-1/2 rounded-2xl border border-white/10 bg-[#12151e] p-6 shadow-2xl outline-none">
          <div className="mb-4 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Cloud className="h-5 w-5 text-emerald-400" />
              <Dialog.Title className="text-base font-semibold text-white">
                Render + Supabase + LiveKit Deployment Status
              </Dialog.Title>
            </div>
            <Dialog.Close className="pressable rounded-lg p-1 text-slate-400 hover:bg-white/10">
              <X className="h-4 w-4" />
            </Dialog.Close>
          </div>

          <div className="space-y-2.5 text-xs">
            <div className="flex items-center justify-between rounded-xl border border-white/10 bg-[#0b0d12] px-3.5 py-2.5">
              <div className="flex items-center gap-2 text-slate-200">
                <Server className="h-4 w-4 text-indigo-400" />
                <span>Cordis Realtime API ({API_BASE_URL})</span>
              </div>
              <span className={health?.status === 'ok' ? 'text-emerald-400' : 'text-amber-300'}>
                {health?.status === 'ok' ? 'Connected' : 'Checking / Offline'}
              </span>
            </div>

            <div className="flex items-center justify-between rounded-xl border border-white/10 bg-[#0b0d12] px-3.5 py-2.5">
              <div className="flex items-center gap-2 text-slate-200">
                <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                <span>Supabase Auth, Postgres &amp; Storage</span>
              </div>
              <span className={isSupabaseConfigured ? 'text-emerald-400' : 'text-slate-400'}>
                {isSupabaseConfigured ? 'Supabase Cloud' : 'Local Realtime Mode'}
              </span>
            </div>

            <div className="flex items-center justify-between rounded-xl border border-white/10 bg-[#0b0d12] px-3.5 py-2.5">
              <div className="flex items-center gap-2 text-slate-200">
                <CheckCircle2 className="h-4 w-4 text-amber-400" />
                <span>WebRTC Video &amp; Voice Engine</span>
              </div>
              <span className="text-emerald-400">
                {health?.capabilities.livekitConfigured ? 'LiveKit SFU' : 'WebRTC P2P Mesh'}
              </span>
            </div>
          </div>

          <div className="mt-4 rounded-xl border border-white/10 bg-[#0b0d12] p-3 text-[11px] leading-relaxed text-slate-400">
            <p className="mb-1.5 font-semibold text-slate-200">Deploy to Render + Supabase:</p>
            <ol className="list-inside list-decimal space-y-1">
              <li>
                Run <code className="text-indigo-300">supabase/migrations/0001_cordis_schema.sql</code>{' '}
                in your Supabase SQL Editor.
              </li>
              <li>
                Connect this GitHub repo in Render Blueprint using{' '}
                <code className="text-indigo-300">render.yaml</code>.
              </li>
              <li>
                Set <code className="text-indigo-300">VITE_SUPABASE_URL</code>,{' '}
                <code className="text-indigo-300">VITE_SUPABASE_ANON_KEY</code>, and optional{' '}
                <code className="text-indigo-300">LIVEKIT_*</code> keys.
              </li>
            </ol>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
