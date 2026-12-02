import { useEffect, useState } from 'react';
import * as Slider from '@radix-ui/react-slider';
import {
  Disc3,
  ExternalLink,
  ListMusic,
  Pause,
  Play,
  Plus,
  Repeat,
  SkipForward,
  Sparkles,
  Trash2,
  Tv,
  Volume2,
  X,
} from 'lucide-react';
import { computeSyncedPositionMs, type LoopMode } from '@cordis/shared';
import { musicPlayerEngine } from '../audio/MusicPlayerEngine';
import { useCordisStore } from '../store/useCordisStore';

function formatMs(ms: number): string {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  return `${m}:${s.toString().padStart(2, '0')}`;
}

const STARTER_TRACKS = [
  { label: 'Lofi Study', query: 'lofi' },
  { label: 'Neon Synth', query: 'neon' },
  { label: 'Deep Focus', query: 'focus' },
  { label: 'YT Lofi Radio', query: 'https://www.youtube.com/watch?v=jfKfPfyJRdk' },
];

export function MusicBotDrawer() {
  const {
    channels,
    activeServerId,
    activeVoiceChannelId,
    musicStateByChannel,
    localMusicVolume,
    watchYouTubeTogether,
    enqueueMusicQuery,
    sendMusicCommand,
    setLocalMusicVolume,
    setWatchYouTubeTogether,
    setRightDrawer,
  } = useCordisStore();

  const [query, setQuery] = useState('');
  const [resolving, setResolving] = useState(false);
  const [livePosMs, setLivePosMs] = useState(0);

  const targetChannelId =
    activeVoiceChannelId ??
    channels.find(
      (c) => c.serverId === activeServerId && (c.type === 'video' || c.type === 'voice')
    )?.id ??
    '';

  const queueState = musicStateByChannel[targetChannelId];

  useEffect(() => {
    if (!queueState) {
      setLivePosMs(0);
      return;
    }
    const update = () => setLivePosMs(computeSyncedPositionMs(queueState, Date.now()));
    update();
    if (!queueState.isPlaying) return;
    const id = window.setInterval(update, 500);
    return () => window.clearInterval(id);
  }, [queueState]);

  const handleQueue = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!query.trim()) return;
    setResolving(true);
    try {
      await enqueueMusicQuery(query.trim(), targetChannelId);
      setQuery('');
    } finally {
      setResolving(false);
    }
  };

  const nextLoopMode = (): LoopMode => {
    const cur = queueState?.loopMode ?? 'off';
    return cur === 'off' ? 'queue' : cur === 'queue' ? 'track' : 'off';
  };

  const current = queueState?.currentTrack ?? null;
  const duration = current?.durationMs ?? 180_000;
  const progressPct = current ? Math.min(100, (livePosMs / Math.max(1, duration)) * 100) : 0;

  return (
    <aside className="flex h-full w-80 shrink-0 flex-col border-l border-white/[0.06] bg-[#0f121a]">
      <div className="flex h-13 shrink-0 items-center justify-between gap-2 border-b border-white/[0.06] px-4">
        <div className="min-w-0">
          <h3 className="truncate text-sm font-semibold text-white">Cordis Music Bot</h3>
          <p className="truncate text-[11px] text-slate-400">
            YouTube • Spotify • Auto-Ducking
          </p>
        </div>
        <button
          type="button"
          onClick={() => setRightDrawer('none')}
          className="pressable rounded-lg p-1.5 text-slate-400 hover:bg-white/10 hover:text-white"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Add Track Input */}
      <div className="space-y-2.5 border-b border-white/[0.06] p-3">
        <form onSubmit={handleQueue} className="flex gap-2">
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="YouTube, Spotify URL, or song..."
            className="min-w-0 flex-1 rounded-xl border border-white/10 bg-[#0b0d12] px-3 py-2 text-xs text-white placeholder-slate-500 outline-none focus:border-amber-400/60"
          />
          <button
            type="submit"
            disabled={resolving || !query.trim()}
            className="pressable shrink-0 rounded-xl bg-amber-500 px-3 py-2 text-xs font-semibold text-slate-950 hover:bg-amber-400 disabled:opacity-40"
          >
            <Plus className="h-4 w-4" />
          </button>
        </form>

        <div className="flex flex-wrap gap-1.5">
          {STARTER_TRACKS.map((t) => (
            <button
              key={t.label}
              type="button"
              onClick={() => void enqueueMusicQuery(t.query, targetChannelId)}
              className="pressable rounded-full border border-white/10 bg-white/[0.04] px-2.5 py-1 text-[11px] text-slate-300 hover:bg-white/10 hover:text-white"
            >
              + {t.label}
            </button>
          ))}
        </div>
      </div>

      {/* Now Playing Card */}
      <div className="border-b border-white/[0.06] p-3">
        {current ? (
          <div className="space-y-3 rounded-2xl border border-white/10 bg-[#141824] p-3">
            <div className="flex items-center gap-3">
              {current.artworkUrl ? (
                <img
                  src={current.artworkUrl}
                  alt={current.title}
                  className="h-12 w-12 shrink-0 rounded-xl object-cover"
                />
              ) : (
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-amber-500/20 text-amber-300">
                  <Disc3 className={`h-6 w-6 ${queueState?.isPlaying ? 'animate-spin' : ''}`} />
                </div>
              )}

              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5">
                  <span
                    className={`rounded px-1.5 py-0.5 text-[9px] font-bold uppercase ${
                      current.sourceType === 'youtube'
                        ? 'bg-rose-500/25 text-rose-300'
                        : current.sourceType === 'spotify'
                          ? 'bg-emerald-500/25 text-emerald-300'
                          : 'bg-amber-500/25 text-amber-300'
                    }`}
                  >
                    {current.sourceType.replace('_', ' ')}
                  </span>
                  {musicPlayerEngine.isDucking && (
                    <span className="rounded bg-indigo-500/25 px-1.5 py-0.5 text-[9px] font-semibold text-indigo-300">
                      DUCKING
                    </span>
                  )}
                </div>
                <div className="mt-0.5 truncate text-xs font-semibold text-white">
                  {current.title}
                </div>
                <div className="truncate text-[11px] text-slate-400">{current.artist}</div>
              </div>

              {current.externalUrl && (
                <a
                  href={current.externalUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="pressable shrink-0 rounded-lg p-1.5 text-slate-400 hover:bg-white/10 hover:text-white"
                  title="Open source"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>
              )}
            </div>

            {/* Progress Bar */}
            <div>
              <div className="h-1.5 overflow-hidden rounded-full bg-white/10">
                <div
                  className="h-full rounded-full bg-amber-400 transition-[width] duration-300"
                  style={{ width: `${progressPct}%` }}
                />
              </div>
              <div className="mt-1 flex justify-between text-[10px] tabular-nums text-slate-400">
                <span>{formatMs(livePosMs)}</span>
                <span>{formatMs(duration)}</span>
              </div>
            </div>

            {/* Playback Controls */}
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => sendMusicCommand('loop', { loopMode: nextLoopMode() })}
                className={`pressable inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-[11px] ${
                  queueState?.loopMode !== 'off'
                    ? 'bg-amber-500/20 text-amber-300'
                    : 'text-slate-400 hover:bg-white/10'
                }`}
                title="Cycle loop mode"
              >
                <Repeat className="h-3.5 w-3.5" />
                <span className="capitalize">{queueState?.loopMode ?? 'off'}</span>
              </button>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => sendMusicCommand(queueState?.isPlaying ? 'pause' : 'play')}
                  className="pressable flex h-9 w-9 items-center justify-center rounded-full bg-amber-500 text-slate-950 hover:bg-amber-400"
                >
                  {queueState?.isPlaying ? (
                    <Pause className="h-4 w-4" />
                  ) : (
                    <Play className="h-4 w-4" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => sendMusicCommand('skip')}
                  className="pressable rounded-lg bg-white/10 p-2 text-white hover:bg-white/20"
                  title="Skip track"
                >
                  <SkipForward className="h-4 w-4" />
                </button>
              </div>

              {current.sourceType === 'youtube' ? (
                <button
                  type="button"
                  onClick={() => setWatchYouTubeTogether(!watchYouTubeTogether)}
                  className={`pressable inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-[11px] ${
                    watchYouTubeTogether
                      ? 'bg-rose-500/25 text-rose-200'
                      : 'text-slate-400 hover:bg-white/10'
                  }`}
                  title="Toggle YouTube Watch Together video on stage"
                >
                  <Tv className="h-3.5 w-3.5" />
                  <span>Video</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => sendMusicCommand('clear')}
                  className="pressable rounded-lg p-1.5 text-slate-400 hover:bg-rose-500/20 hover:text-rose-300"
                  title="Clear queue"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          </div>
        ) : (
          <div className="rounded-2xl border border-dashed border-white/10 bg-[#0b0d12] p-4 text-center text-xs text-slate-400">
            Nothing playing yet. Paste a YouTube or Spotify URL above, or click a starter preset.
          </div>
        )}

        {/* Auto-Duck + Personal Music Volume */}
        <div className="mt-3 space-y-2.5">
          <button
            type="button"
            onClick={() =>
              sendMusicCommand('autoDuck', { autoDuck: !(queueState?.autoDuck ?? true) })
            }
            className={`pressable flex w-full items-center justify-between rounded-xl border px-3 py-2 text-xs ${
              (queueState?.autoDuck ?? true)
                ? 'border-indigo-400/35 bg-indigo-500/15 text-indigo-200'
                : 'border-white/10 bg-[#0b0d12] text-slate-400'
            }`}
          >
            <div className="flex items-center gap-2 min-w-0">
              <Sparkles className="h-3.5 w-3.5 shrink-0 text-indigo-400" />
              <span className="truncate font-medium">Auto-Duck While Talking</span>
            </div>
            <span className="font-semibold">
              {(queueState?.autoDuck ?? true) ? 'ON' : 'OFF'}
            </span>
          </button>

          <div className="flex items-center gap-2.5">
            <Volume2 className="h-4 w-4 shrink-0 text-slate-400" />
            <Slider.Root
              value={[localMusicVolume]}
              max={100}
              step={1}
              onValueChange={([v]) => setLocalMusicVolume(v)}
              className="relative flex h-5 flex-1 touch-none items-center select-none"
            >
              <Slider.Track className="relative h-1.5 grow rounded-full bg-white/10">
                <Slider.Range className="absolute h-full rounded-full bg-amber-400" />
              </Slider.Track>
              <Slider.Thumb className="block h-3.5 w-3.5 rounded-full bg-white shadow" />
            </Slider.Root>
            <span className="w-9 text-right text-xs tabular-nums text-slate-300">
              {localMusicVolume}%
            </span>
          </div>
        </div>
      </div>

      {/* Upcoming Queue */}
      <div className="scroll-contain flex-1 space-y-1.5 overflow-y-auto p-3">
        <div className="mb-1 flex items-center gap-1.5 text-[11px] font-semibold tracking-wider text-slate-500 uppercase">
          <ListMusic className="h-3.5 w-3.5" />
          <span>Up Next ({queueState?.queue.length ?? 0})</span>
        </div>

        {(queueState?.queue ?? []).map((track, idx) => (
          <div
            key={track.id}
            className="flex items-center justify-between gap-2 rounded-xl border border-white/[0.06] bg-[#141824] px-2.5 py-2"
          >
            <span className="w-4 shrink-0 text-[11px] tabular-nums text-slate-500">
              {idx + 1}.
            </span>
            <div className="min-w-0 flex-1">
              <div className="truncate text-xs font-medium text-white">{track.title}</div>
              <div className="truncate text-[10px] text-slate-400">
                {track.artist} • added by {track.addedByName}
              </div>
            </div>
            <button
              type="button"
              onClick={() => sendMusicCommand('remove', { trackId: track.id })}
              className="pressable rounded p-1 text-slate-500 hover:bg-rose-500/20 hover:text-rose-300"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        ))}
      </div>
    </aside>
  );
}
