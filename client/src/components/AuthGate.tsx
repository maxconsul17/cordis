import { useState } from 'react';
import { AudioWaveform, Disc3, ShieldCheck, Video } from 'lucide-react';
import { motion } from 'motion/react';
import { toast } from 'sonner';
import { isSupabaseConfigured } from '../services/supabaseClient';
import { useCordisStore } from '../store/useCordisStore';

export function AuthGate() {
  const { signInGuest, signInSupabase, signUpSupabase } = useCordisStore();
  const [mode, setMode] = useState<'signin' | 'signup'>('signin');
  const [displayName, setDisplayName] = useState('Alex');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      if (isSupabaseConfigured) {
        if (mode === 'signin') {
          await signInSupabase(email, password);
        } else {
          await signUpSupabase(email, password, displayName || 'Member');
        }
      } else {
        await signInGuest(displayName);
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Authentication failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="relative flex min-h-dvh w-full items-center justify-center overflow-hidden bg-[#0b0d12] px-4 py-10">
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_20%_20%,rgba(99,102,241,0.16),transparent_42%),radial-gradient(circle_at_80%_75%,rgba(16,185,129,0.12),transparent_40%)]"
      />

      <motion.div
        initial={{ opacity: 0, scale: 0.96, y: 10 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ duration: 0.24, ease: [0.23, 1, 0.32, 1] }}
        className="relative z-10 w-full max-w-md rounded-2xl border border-white/10 bg-[#12151e]/95 p-6 shadow-2xl backdrop-blur-xl sm:p-8"
      >
        <div className="mb-6 flex items-center gap-3">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-indigo-500 text-white shadow-lg shadow-indigo-500/25">
            <AudioWaveform className="h-6 w-6" />
          </div>
          <div className="min-w-0">
            <h1 className="truncate text-xl font-semibold tracking-tight text-white">Cordis</h1>
            <p className="truncate text-xs text-slate-400">
              Discord + Google Meet • RNNoise • Soundcard • Music Bot
            </p>
          </div>
        </div>

        <div className="mb-5 grid grid-cols-3 gap-2 rounded-xl border border-white/5 bg-white/[0.03] p-2.5 text-[11px] text-slate-300">
          <div className="flex items-center gap-1.5 min-w-0">
            <Video className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
            <span className="truncate">HD Meet</span>
          </div>
          <div className="flex items-center gap-1.5 min-w-0">
            <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-indigo-400" />
            <span className="truncate">RNNoise AI</span>
          </div>
          <div className="flex items-center gap-1.5 min-w-0">
            <Disc3 className="h-3.5 w-3.5 shrink-0 text-amber-400" />
            <span className="truncate">Music Bot</span>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {(!isSupabaseConfigured || mode === 'signup') && (
            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-300">
                Display Name
              </label>
              <input
                type="text"
                required
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="e.g. Alex"
                className="w-full rounded-xl border border-white/10 bg-[#0b0d12] px-3.5 py-2.5 text-sm text-white placeholder-slate-500 outline-none transition-colors duration-150 focus:border-indigo-500"
              />
            </div>
          )}

          {isSupabaseConfigured && (
            <>
              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-300">Email</label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="w-full rounded-xl border border-white/10 bg-[#0b0d12] px-3.5 py-2.5 text-sm text-white placeholder-slate-500 outline-none transition-colors duration-150 focus:border-indigo-500"
                />
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-300">Password</label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full rounded-xl border border-white/10 bg-[#0b0d12] px-3.5 py-2.5 text-sm text-white placeholder-slate-500 outline-none transition-colors duration-150 focus:border-indigo-500"
                />
              </div>
            </>
          )}

          <button
            type="submit"
            disabled={loading}
            className="pressable w-full rounded-xl bg-indigo-500 px-4 py-2.5 text-sm font-medium text-white shadow-lg shadow-indigo-500/20 hover:bg-indigo-400 disabled:opacity-50"
          >
            {loading
              ? 'Connecting...'
              : isSupabaseConfigured
                ? mode === 'signin'
                  ? 'Sign In with Supabase'
                  : 'Create Cordis Account'
                : 'Enter Cordis HQ'}
          </button>
        </form>

        {isSupabaseConfigured ? (
          <div className="mt-4 text-center text-xs text-slate-400">
            {mode === 'signin' ? (
              <button
                type="button"
                onClick={() => setMode('signup')}
                className="pressable text-indigo-400 hover:text-indigo-300"
              >
                Need an account? Sign up
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setMode('signin')}
                className="pressable text-indigo-400 hover:text-indigo-300"
              >
                Already have an account? Sign in
              </button>
            )}
          </div>
        ) : (
          <p className="mt-4 rounded-xl border border-emerald-500/20 bg-emerald-500/10 px-3 py-2 text-[11px] leading-relaxed text-emerald-300">
            Running in <strong>Instant Local Realtime Mode</strong>. Add{' '}
            <code className="rounded bg-black/30 px-1">VITE_SUPABASE_URL</code> &amp;{' '}
            <code className="rounded bg-black/30 px-1">VITE_SUPABASE_ANON_KEY</code> anytime to switch to
            Supabase Cloud Auth + Postgres.
          </p>
        )}
      </motion.div>
    </div>
  );
}
