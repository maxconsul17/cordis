import { useEffect, useRef, useState } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import * as Slider from '@radix-ui/react-slider';
import { Headphones, Mic, Plus, Radio, Square, Trash2, Upload, Volume2, X } from 'lucide-react';
import { toast } from 'sonner';
import { validateSoundClipMeta } from '@cordis/shared';
import { measureAudioDurationMs } from '../audio/SoundboardAudioEngine';
import { useCordisStore } from '../store/useCordisStore';

const EMOJI_CHOICES = ['🔊', '📯', '🥁', '💥', '🏆', '😂', '👻', '🚀', '🎶', '🔔'];

export function SoundboardDrawer() {
  const {
    profile,
    soundboardClips,
    soundboardVolume,
    lastTriggeredClipId,
    activeVoiceChannelId,
    setSoundboardVolume,
    triggerSoundClip,
    addSoundClip,
    deleteSoundClip,
    setRightDrawer,
  } = useCordisStore();

  const [mode, setMode] = useState<'broadcast' | 'preview'>('broadcast');
  const [search, setSearch] = useState('');
  const [addOpen, setAddOpen] = useState(false);

  // Add sound form state
  const [clipName, setClipName] = useState('');
  const [clipEmoji, setClipEmoji] = useState('🔊');
  const [clipCategory, setClipCategory] = useState('Custom');
  const [clipHotkey, setClipHotkey] = useState('');
  const [selectedBlob, setSelectedBlob] = useState<Blob | null>(null);
  const [selectedFileName, setSelectedFileName] = useState('');
  const [selectedDurationMs, setSelectedDurationMs] = useState(1500);
  const [recording, setRecording] = useState(false);
  const [saving, setSaving] = useState(false);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const recStartRef = useRef<number>(0);

  // Hotkeys 1-9 when not typing in an input
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)
      ) {
        return;
      }
      const match = soundboardClips.find((c) => c.hotkey === e.key);
      if (match) {
        void triggerSoundClip(match, mode);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [soundboardClips, mode, triggerSoundClip]);

  const filtered = soundboardClips.filter(
    (c) =>
      c.name.toLowerCase().includes(search.toLowerCase()) ||
      c.category.toLowerCase().includes(search.toLowerCase())
  );

  const handleFilePick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const dur = await measureAudioDurationMs(file);
    const check = validateSoundClipMeta({
      name: clipName || file.name.replace(/\.[^.]+$/, ''),
      durationMs: dur,
      byteLength: file.size,
      mimeType: file.type || 'audio/mpeg',
    });
    if (!check.ok) {
      toast.error(check.reason);
      return;
    }
    if (!clipName) setClipName(file.name.replace(/\.[^.]+$/, '').slice(0, 24));
    setSelectedBlob(file);
    setSelectedFileName(file.name);
    setSelectedDurationMs(dur);
  };

  const toggleMicRecord = async () => {
    if (recording && recorderRef.current) {
      recorderRef.current.stop();
      setRecording(false);
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const chunks: Blob[] = [];
      const recorder = new MediaRecorder(stream);
      recorderRef.current = recorder;
      recStartRef.current = Date.now();
      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunks.push(ev.data);
      };
      recorder.onstop = () => {
        for (const t of stream.getTracks()) t.stop();
        const blob = new Blob(chunks, { type: 'audio/webm' });
        const dur = Math.min(15_000, Math.max(400, Date.now() - recStartRef.current));
        setSelectedBlob(blob);
        setSelectedFileName('mic-clip.webm');
        setSelectedDurationMs(dur);
        if (!clipName) setClipName('Mic Clip');
      };
      recorder.start();
      setRecording(true);
    } catch {
      toast.error('Microphone unavailable');
    }
  };

  const handleSaveClip = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedBlob) {
      toast.error('Upload an audio file or record a clip first.');
      return;
    }
    setSaving(true);
    try {
      await addSoundClip({
        name: clipName.trim(),
        emoji: clipEmoji,
        category: clipCategory,
        durationMs: selectedDurationMs,
        blob: selectedBlob,
        fileName: selectedFileName || 'sound.wav',
        hotkey: clipHotkey.trim() || undefined,
      });
      setAddOpen(false);
      setClipName('');
      setSelectedBlob(null);
      setSelectedFileName('');
      setClipHotkey('');
    } finally {
      setSaving(false);
    }
  };

  return (
    <aside className="flex h-full w-80 shrink-0 flex-col border-l border-white/[0.06] bg-[#0f121a]">
      <div className="flex h-13 shrink-0 items-center justify-between gap-2 border-b border-white/[0.06] px-4">
        <div className="min-w-0">
          <h3 className="truncate text-sm font-semibold text-white">Soundcard</h3>
          <p className="truncate text-[11px] text-slate-400">
            Database clips • Hotkeys 1–8
          </p>
        </div>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setAddOpen(true)}
            className="pressable inline-flex items-center gap-1 rounded-lg bg-indigo-500 px-2.5 py-1 text-xs font-medium text-white hover:bg-indigo-400"
          >
            <Plus className="h-3.5 w-3.5" />
            Add
          </button>
          <button
            type="button"
            onClick={() => setRightDrawer('none')}
            className="pressable rounded-lg p-1.5 text-slate-400 hover:bg-white/10 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Mode & Volume Controls */}
      <div className="space-y-3 border-b border-white/[0.06] p-3">
        <div className="grid grid-cols-2 gap-1 rounded-xl bg-[#0b0d12] p-1">
          <button
            type="button"
            onClick={() => setMode('broadcast')}
            className={`pressable inline-flex items-center justify-center gap-1.5 rounded-lg py-1.5 text-xs font-medium ${
              mode === 'broadcast' ? 'bg-indigo-500 text-white' : 'text-slate-400 hover:text-white'
            }`}
          >
            <Radio className="h-3.5 w-3.5" />
            <span>Broadcast</span>
          </button>
          <button
            type="button"
            onClick={() => setMode('preview')}
            className={`pressable inline-flex items-center justify-center gap-1.5 rounded-lg py-1.5 text-xs font-medium ${
              mode === 'preview' ? 'bg-emerald-500 text-slate-950' : 'text-slate-400 hover:text-white'
            }`}
          >
            <Headphones className="h-3.5 w-3.5" />
            <span>Preview</span>
          </button>
        </div>

        <div className="flex items-center gap-2.5">
          <Volume2 className="h-4 w-4 shrink-0 text-slate-400" />
          <Slider.Root
            value={[soundboardVolume]}
            max={100}
            step={1}
            onValueChange={([v]) => setSoundboardVolume(v)}
            className="relative flex h-5 flex-1 touch-none items-center select-none"
          >
            <Slider.Track className="relative h-1.5 grow rounded-full bg-white/10">
              <Slider.Range className="absolute h-full rounded-full bg-indigo-500" />
            </Slider.Track>
            <Slider.Thumb className="block h-3.5 w-3.5 rounded-full bg-white shadow" />
          </Slider.Root>
          <span className="w-9 text-right text-xs tabular-nums text-slate-300">
            {soundboardVolume}%
          </span>
        </div>

        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Filter sound clips..."
          className="w-full rounded-xl border border-white/10 bg-[#0b0d12] px-3 py-1.5 text-xs text-white placeholder-slate-500 outline-none focus:border-indigo-500"
        />

        {!activeVoiceChannelId && mode === 'broadcast' && (
          <p className="text-[11px] text-amber-300/90">
            Not in a voice room — clicking a pad plays a local preview.
          </p>
        )}
      </div>

      {/* Sound Pads Grid */}
      <div className="scroll-contain grid flex-1 auto-rows-min grid-cols-2 gap-2.5 overflow-y-auto p-3">
        {filtered.map((clip) => {
          const active = lastTriggeredClipId === clip.id;
          const canDelete = clip.uploadedBy !== 'system' && clip.uploadedBy === profile?.id;

          return (
            <div
              key={clip.id}
              className={`group relative flex flex-col justify-between rounded-xl border p-2.5 transition-[border-color,background-color] duration-150 ${
                active
                  ? 'border-indigo-400 bg-indigo-500/20'
                  : 'border-white/10 bg-[#141824] hover:border-white/20 hover:bg-[#191f2e]'
              }`}
            >
              <button
                type="button"
                onClick={() => void triggerSoundClip(clip, mode)}
                className="pressable flex w-full flex-col items-start gap-1 text-left"
              >
                <div className="flex w-full items-center justify-between">
                  <span className="text-xl">{clip.emoji}</span>
                  {clip.hotkey && (
                    <kbd className="rounded bg-black/40 px-1.5 py-0.5 font-mono text-[10px] text-slate-400">
                      {clip.hotkey}
                    </kbd>
                  )}
                </div>
                <span className="w-full truncate text-xs font-semibold text-white">
                  {clip.name}
                </span>
                <span className="text-[10px] tabular-nums text-slate-400">
                  {(clip.durationMs / 1000).toFixed(1)}s • {clip.category}
                </span>
              </button>

              {canDelete && (
                <button
                  type="button"
                  title="Delete clip"
                  onClick={() => void deleteSoundClip(clip.id)}
                  className="pressable absolute right-1.5 bottom-1.5 rounded p-1 text-slate-500 opacity-0 transition-opacity duration-100 group-hover:opacity-100 hover:bg-rose-500/20 hover:text-rose-300"
                >
                  <Trash2 className="h-3 w-3" />
                </button>
              )}
            </div>
          );
        })}
      </div>

      {/* Add Soundcard Clip Modal */}
      <Dialog.Root open={addOpen} onOpenChange={setAddOpen}>
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm" />
          <Dialog.Content className="fixed top-1/2 left-1/2 z-50 w-[92vw] max-w-md -translate-x-1/2 -translate-y-1/2 rounded-2xl border border-white/10 bg-[#12151e] p-6 shadow-2xl outline-none">
            <div className="mb-4 flex items-center justify-between">
              <Dialog.Title className="text-base font-semibold text-white">
                Add Soundcard Clip to Database
              </Dialog.Title>
              <Dialog.Close className="pressable rounded-lg p-1 text-slate-400 hover:bg-white/10">
                <X className="h-4 w-4" />
              </Dialog.Close>
            </div>

            <form onSubmit={handleSaveClip} className="space-y-4">
              <div className="grid grid-cols-2 gap-2">
                <label className="pressable flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-white/15 bg-[#0b0d12] px-3 py-3 text-xs text-slate-200 hover:border-indigo-400/50">
                  <Upload className="h-4 w-4 text-indigo-400" />
                  <span className="truncate">Upload Audio</span>
                  <input
                    type="file"
                    accept="audio/*"
                    className="hidden"
                    onChange={handleFilePick}
                  />
                </label>

                <button
                  type="button"
                  onClick={() => void toggleMicRecord()}
                  className={`pressable flex items-center justify-center gap-2 rounded-xl border px-3 py-3 text-xs font-medium ${
                    recording
                      ? 'border-rose-400 bg-rose-500/20 text-rose-200'
                      : 'border-white/15 bg-[#0b0d12] text-slate-200 hover:border-emerald-400/50'
                  }`}
                >
                  {recording ? <Square className="h-4 w-4" /> : <Mic className="h-4 w-4 text-emerald-400" />}
                  <span>{recording ? 'Stop Mic' : 'Record Mic'}</span>
                </button>
              </div>

              {selectedFileName && (
                <div className="rounded-lg bg-emerald-500/10 px-3 py-1.5 text-xs text-emerald-300">
                  Ready: {selectedFileName} ({(selectedDurationMs / 1000).toFixed(1)}s)
                </div>
              )}

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-300">Clip Name</label>
                <input
                  type="text"
                  required
                  value={clipName}
                  onChange={(e) => setClipName(e.target.value)}
                  placeholder="e.g. Bruh Moment"
                  className="w-full rounded-xl border border-white/10 bg-[#0b0d12] px-3 py-2 text-sm text-white outline-none focus:border-indigo-500"
                />
              </div>

              <div className="flex flex-wrap gap-1.5">
                {EMOJI_CHOICES.map((em) => (
                  <button
                    key={em}
                    type="button"
                    onClick={() => setClipEmoji(em)}
                    className={`pressable rounded-lg px-2 py-1 text-base ${
                      clipEmoji === em ? 'bg-indigo-500/30 ring-1 ring-indigo-400' : 'bg-[#0b0d12]'
                    }`}
                  >
                    {em}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-300">Category</label>
                  <input
                    type="text"
                    value={clipCategory}
                    onChange={(e) => setClipCategory(e.target.value)}
                    className="w-full rounded-xl border border-white/10 bg-[#0b0d12] px-3 py-2 text-xs text-white outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-300">
                    Hotkey (Optional)
                  </label>
                  <input
                    type="text"
                    maxLength={1}
                    value={clipHotkey}
                    onChange={(e) => setClipHotkey(e.target.value)}
                    placeholder="9"
                    className="w-full rounded-xl border border-white/10 bg-[#0b0d12] px-3 py-2 text-xs text-white outline-none"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={saving}
                className="pressable w-full rounded-xl bg-indigo-500 py-2.5 text-sm font-semibold text-white hover:bg-indigo-400 disabled:opacity-50"
              >
                {saving ? 'Saving to Database...' : 'Save Soundcard Clip'}
              </button>
            </form>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </aside>
  );
}
