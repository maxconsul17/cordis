import { useEffect } from 'react';
import { Command } from 'cmdk';
import { Disc3, Hash, Sparkles, Video, Volume2 } from 'lucide-react';
import { useCordisStore } from '../store/useCordisStore';

export function QuickSwitcher() {
  const {
    channels,
    soundboardClips,
    quickSwitcherOpen,
    setQuickSwitcherOpen,
    selectChannel,
    openGreenRoom,
    triggerSoundClip,
    setRightDrawer,
    activeVoiceChannelId,
  } = useCordisStore();

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setQuickSwitcherOpen(!quickSwitcherOpen);
      } else if (e.key === 'Escape' && quickSwitcherOpen) {
        setQuickSwitcherOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [quickSwitcherOpen, setQuickSwitcherOpen]);

  // Instant 0ms show/hide per Emil Kowalski keyboard-action rule (no entrance animation)
  if (!quickSwitcherOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/70 pt-20 px-4"
      onClick={() => setQuickSwitcherOpen(false)}
    >
      <div
        className="w-full max-w-lg overflow-hidden rounded-2xl border border-white/15 bg-[#12151e] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <Command className="w-full text-white">
          <Command.Input
            autoFocus
            placeholder="Jump to channel, open Soundcard, Music Bot, or trigger sound..."
            className="w-full border-b border-white/10 bg-transparent px-4 py-3 text-sm text-white placeholder-slate-500 outline-none"
          />
          <Command.List className="max-h-80 overflow-y-auto p-2">
            <Command.Empty className="py-6 text-center text-xs text-slate-500">
              No matching channels or actions.
            </Command.Empty>

            <Command.Group heading="Channels" className="px-2 py-1 text-[11px] text-slate-500">
              {channels.map((ch) => (
                <Command.Item
                  key={ch.id}
                  value={`${ch.name} ${ch.type}`}
                  onSelect={() => {
                    setQuickSwitcherOpen(false);
                    if (ch.type === 'text') {
                      void selectChannel(ch.id);
                    } else {
                      openGreenRoom(ch.id);
                    }
                  }}
                  className="flex cursor-pointer items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm text-slate-200 aria-selected:bg-indigo-500 aria-selected:text-white"
                >
                  {ch.type === 'text' ? (
                    <Hash className="h-4 w-4 shrink-0" />
                  ) : ch.type === 'video' ? (
                    <Video className="h-4 w-4 shrink-0" />
                  ) : (
                    <Volume2 className="h-4 w-4 shrink-0" />
                  )}
                  <span className="truncate">{ch.name}</span>
                </Command.Item>
              ))}
            </Command.Group>

            <Command.Group heading="Tools" className="mt-1 px-2 py-1 text-[11px] text-slate-500">
              <Command.Item
                value="open soundcard soundboard"
                onSelect={() => {
                  setQuickSwitcherOpen(false);
                  setRightDrawer('soundboard');
                }}
                className="flex cursor-pointer items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm text-slate-200 aria-selected:bg-indigo-500 aria-selected:text-white"
              >
                <Sparkles className="h-4 w-4" />
                <span>Open Soundcard Drawer</span>
              </Command.Item>
              <Command.Item
                value="open music bot player"
                onSelect={() => {
                  setQuickSwitcherOpen(false);
                  setRightDrawer('music');
                }}
                className="flex cursor-pointer items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm text-slate-200 aria-selected:bg-indigo-500 aria-selected:text-white"
              >
                <Disc3 className="h-4 w-4" />
                <span>Open Music Bot Drawer</span>
              </Command.Item>
            </Command.Group>

            <Command.Group heading="Soundcard Clips" className="mt-1 px-2 py-1 text-[11px] text-slate-500">
              {soundboardClips.slice(0, 8).map((clip) => (
                <Command.Item
                  key={clip.id}
                  value={`sound ${clip.name}`}
                  onSelect={() => {
                    setQuickSwitcherOpen(false);
                    void triggerSoundClip(clip, activeVoiceChannelId ? 'broadcast' : 'preview');
                  }}
                  className="flex cursor-pointer items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm text-slate-200 aria-selected:bg-indigo-500 aria-selected:text-white"
                >
                  <span>{clip.emoji}</span>
                  <span className="truncate">Play {clip.name}</span>
                </Command.Item>
              ))}
            </Command.Group>
          </Command.List>
        </Command>
      </div>
    </div>
  );
}
