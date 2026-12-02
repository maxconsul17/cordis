import { useRef, useState } from 'react';
import { Mic, Paperclip, Send, Square, X } from 'lucide-react';
import { toast } from 'sonner';
import { dataService } from '../services/dataService';
import { useCordisStore } from '../store/useCordisStore';

const SLASH_SUGGESTIONS = [
  { cmd: '/play ', desc: 'Queue YouTube, Spotify, or search query' },
  { cmd: '/skip', desc: 'Skip the current Music Bot track' },
  { cmd: '/pause', desc: 'Pause the Music Bot' },
  { cmd: '/resume', desc: 'Resume the Music Bot' },
  { cmd: '/volume 70', desc: 'Set Music Bot volume (0–100)' },
  { cmd: '/loop track', desc: 'Loop current track (track | queue | off)' },
  { cmd: '/sound airhorn', desc: 'Trigger a Soundcard clip in voice' },
];

export function MessageComposer() {
  const { replyingTo, setReplyingTo, sendMessage, emitTyping } = useCordisStore();
  const [text, setText] = useState('');
  const [recordingVoiceNote, setRecordingVoiceNote] = useState(false);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const voiceStartRef = useRef<number>(0);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const showSlashMenu = text.startsWith('/') && !text.includes(' ');
  const filteredCommands = SLASH_SUGGESTIONS.filter((s) =>
    s.cmd.toLowerCase().startsWith(text.toLowerCase())
  );

  const handleSend = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!text.trim()) return;
    const current = text;
    setText('');
    await sendMessage(current);
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const uploaded = await dataService.uploadMediaBlob('attachments', file.name, file);
      await sendMessage('', {
        url: uploaded.publicUrl,
        name: file.name,
        type: file.type,
      });
      toast.success(`Uploaded ${file.name}`);
    } catch {
      toast.error('Failed to upload file');
    } finally {
      e.target.value = '';
    }
  };

  const toggleVoiceNote = async () => {
    if (recordingVoiceNote && recorderRef.current) {
      recorderRef.current.stop();
      setRecordingVoiceNote(false);
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const chunks: Blob[] = [];
      const recorder = new MediaRecorder(stream);
      recorderRef.current = recorder;
      voiceStartRef.current = Date.now();

      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunks.push(ev.data);
      };
      recorder.onstop = async () => {
        for (const t of stream.getTracks()) t.stop();
        const blob = new Blob(chunks, { type: 'audio/webm' });
        const durationMs = Math.max(500, Date.now() - voiceStartRef.current);
        const uploaded = await dataService.uploadMediaBlob('voice-notes', 'voice-note.webm', blob);
        await sendMessage('', undefined, { url: uploaded.publicUrl, durationMs });
        toast.success('Voice note sent');
      };

      recorder.start();
      setRecordingVoiceNote(true);
    } catch {
      toast.error('Microphone unavailable for voice note');
    }
  };

  return (
    <div className="relative shrink-0 px-4 pb-4 pt-1">
      {showSlashMenu && filteredCommands.length > 0 && (
        <div className="mb-2 overflow-hidden rounded-xl border border-white/10 bg-[#0b0d12] shadow-xl">
          <div className="border-b border-white/[0.06] px-3 py-1.5 text-[11px] font-semibold text-slate-400">
            Slash Commands
          </div>
          {filteredCommands.map((item) => (
            <button
              key={item.cmd}
              type="button"
              onClick={() => setText(item.cmd)}
              className="pressable flex w-full items-center justify-between gap-3 px-3 py-2 text-left text-xs hover:bg-white/[0.06]"
            >
              <code className="font-semibold text-indigo-300">{item.cmd}</code>
              <span className="truncate text-slate-400">{item.desc}</span>
            </button>
          ))}
        </div>
      )}

      {replyingTo && (
        <div className="mb-1.5 flex items-center justify-between rounded-t-xl border border-b-0 border-white/10 bg-[#0d1018] px-3 py-1.5 text-xs text-slate-300">
          <span className="truncate">
            Replying to <strong>{replyingTo.authorName}</strong>
          </span>
          <button
            type="button"
            onClick={() => setReplyingTo(null)}
            className="pressable rounded p-0.5 text-slate-400 hover:text-white"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      <form
        onSubmit={handleSend}
        className="flex items-center gap-2 rounded-2xl border border-white/10 bg-[#0b0d12] px-3 py-2 focus-within:border-indigo-500/60"
      >
        <input
          ref={fileInputRef}
          type="file"
          className="hidden"
          onChange={handleFileUpload}
        />

        <button
          type="button"
          title="Upload image or file"
          onClick={() => fileInputRef.current?.click()}
          className="pressable rounded-lg p-1.5 text-slate-400 hover:bg-white/10 hover:text-white"
        >
          <Paperclip className="h-4 w-4" />
        </button>

        <input
          type="text"
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            emitTyping();
          }}
          enterKeyHint="send"
          placeholder="Message or type /play <youtube or spotify link>..."
          className="min-w-0 flex-1 bg-transparent text-sm text-white placeholder-slate-500 outline-none"
        />

        <button
          type="button"
          title={recordingVoiceNote ? 'Stop & Send Voice Note' : 'Record Voice Note'}
          onClick={() => void toggleVoiceNote()}
          className={`pressable rounded-lg p-1.5 ${
            recordingVoiceNote
              ? 'bg-rose-500 text-white'
              : 'text-slate-400 hover:bg-white/10 hover:text-white'
          }`}
        >
          {recordingVoiceNote ? <Square className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
        </button>

        <button
          type="submit"
          title="Send message"
          className="pressable rounded-xl bg-indigo-500 p-2 text-white hover:bg-indigo-400 disabled:opacity-40"
          disabled={!text.trim()}
        >
          <Send className="h-4 w-4" />
        </button>
      </form>
    </div>
  );
}
