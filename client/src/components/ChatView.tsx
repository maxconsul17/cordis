import { useEffect, useRef } from 'react';
import { Bot, CornerUpLeft, FileText, Hash, Smile, Volume2 } from 'lucide-react';
import type { ChatMessage } from '@cordis/shared';
import { useCordisStore } from '../store/useCordisStore';
import { MessageComposer } from './MessageComposer';

const QUICK_EMOJIS = ['🔥', '👍', '😂', '🎧', '❤️'];

function formatTime(iso: string): string {
  try {
    return new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  } catch {
    return '';
  }
}

function renderFormattedText(text: string): React.ReactNode {
  // Highlight **bold** and `code` spans cleanly without raw HTML injection
  const parts = text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
  return parts.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**')) {
      return (
        <strong key={idx} className="font-semibold text-white">
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith('`') && part.endsWith('`')) {
      return (
        <code
          key={idx}
          className="rounded bg-white/10 px-1.5 py-0.5 font-mono text-xs text-indigo-200"
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    return <span key={idx}>{part}</span>;
  });
}

export function ChatView({ compact = false }: { compact?: boolean }) {
  const {
    channels,
    activeChannelId,
    activeVoiceChannelId,
    messagesByChannel,
    typingUsers,
    toggleReaction,
    setReplyingTo,
  } = useCordisStore();

  const bottomRef = useRef<HTMLDivElement | null>(null);
  const channel = channels.find((c) => c.id === activeChannelId);
  const effectiveChannelId =
    channel?.type === 'text'
      ? channel.id
      : channels.find((c) => c.serverId === channel?.serverId && c.type === 'text')?.id ??
        activeVoiceChannelId ??
        '';

  const messages = messagesByChannel[effectiveChannelId] ?? [];
  const typingUser = typingUsers[effectiveChannelId];

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, effectiveChannelId]);

  const msgMap = new Map<string, ChatMessage>(messages.map((m) => [m.id, m]));

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col bg-[#131722]">
      {!compact && channel && (
        <div className="flex h-13 shrink-0 items-center justify-between gap-3 border-b border-white/[0.06] px-4">
          <div className="flex min-w-0 items-center gap-2">
            <Hash className="h-5 w-5 shrink-0 text-slate-400" />
            <h3 className="truncate text-sm font-semibold text-white">{channel.name}</h3>
            {channel.topic && (
              <span className="hidden truncate border-l border-white/10 pl-3 text-xs text-slate-400 md:block">
                {channel.topic}
              </span>
            )}
          </div>
        </div>
      )}

      <div className="scroll-contain flex-1 space-y-3 overflow-y-auto px-4 py-4">
        {messages.length === 0 && (
          <div className="rounded-2xl border border-white/[0.06] bg-white/[0.02] p-5 text-sm text-slate-400">
            This is the start of <strong className="text-white">#{channel?.name ?? 'chat'}</strong>.
            Send a message, record a voice note, or run{' '}
            <code className="rounded bg-white/10 px-1.5 py-0.5 text-xs text-indigo-300">
              /play lofi
            </code>
            .
          </div>
        )}

        {messages.map((msg) => {
          const replyTarget = msg.replyToId ? msgMap.get(msg.replyToId) : undefined;
          return (
            <div
              key={msg.id}
              className="group relative flex items-start gap-3 rounded-xl px-2 py-1.5 transition-colors duration-100 hover:bg-white/[0.03]"
            >
              <div
                className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xs font-semibold ${
                  msg.isBot
                    ? 'bg-indigo-500/25 text-indigo-300 ring-1 ring-indigo-400/30'
                    : 'bg-slate-700/80 text-white'
                }`}
              >
                {msg.isBot ? <Bot className="h-4 w-4" /> : msg.authorName[0]?.toUpperCase()}
              </div>

              <div className="min-w-0 flex-1">
                {replyTarget && (
                  <div className="mb-1 flex items-center gap-1.5 text-xs text-slate-400">
                    <CornerUpLeft className="h-3 w-3 shrink-0 text-indigo-400" />
                    <span className="truncate">
                      Replying to <strong className="text-slate-300">{replyTarget.authorName}</strong>:{' '}
                      {replyTarget.content.slice(0, 50)}
                    </span>
                  </div>
                )}

                <div className="flex items-baseline gap-2">
                  <span className="truncate text-sm font-semibold text-white">
                    {msg.authorName}
                  </span>
                  {msg.isBot && (
                    <span className="rounded bg-indigo-500/25 px-1.5 py-0.5 text-[10px] font-semibold text-indigo-300">
                      BOT
                    </span>
                  )}
                  <span className="shrink-0 text-[11px] text-slate-500">
                    {formatTime(msg.createdAt)}
                  </span>
                </div>

                {msg.content && (
                  <p className="mt-0.5 break-words text-sm leading-relaxed text-slate-200 select-text">
                    {renderFormattedText(msg.content)}
                  </p>
                )}

                {msg.voiceNoteUrl && (
                  <div className="mt-2 flex max-w-xs items-center gap-2.5 rounded-xl border border-indigo-400/20 bg-indigo-500/10 px-3 py-2">
                    <Volume2 className="h-4 w-4 shrink-0 text-indigo-300" />
                    <audio controls src={msg.voiceNoteUrl} className="h-8 w-full" />
                  </div>
                )}

                {msg.attachmentUrl && (
                  <div className="mt-2">
                    {msg.attachmentType?.startsWith('image/') ? (
                      <img
                        src={msg.attachmentUrl}
                        alt={msg.attachmentName ?? 'Attachment'}
                        className="max-h-60 rounded-xl border border-white/10 object-cover"
                      />
                    ) : (
                      <a
                        href={msg.attachmentUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex max-w-xs items-center gap-2 rounded-xl border border-white/10 bg-[#0b0d12] px-3 py-2 text-xs text-indigo-300 hover:border-indigo-400/40"
                      >
                        <FileText className="h-4 w-4 shrink-0" />
                        <span className="truncate">{msg.attachmentName ?? 'Download file'}</span>
                      </a>
                    )}
                  </div>
                )}

                {msg.reactions.length > 0 && (
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    {msg.reactions.map((r) => (
                      <button
                        key={r.emoji}
                        type="button"
                        onClick={() => toggleReaction(effectiveChannelId, msg.id, r.emoji)}
                        className="pressable inline-flex items-center gap-1 rounded-full border border-indigo-400/25 bg-indigo-500/10 px-2 py-0.5 text-xs text-indigo-200 hover:bg-indigo-500/20"
                      >
                        <span>{r.emoji}</span>
                        <span className="tabular-nums">{r.userIds.length}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Hover Quick Actions */}
              <div className="flex shrink-0 items-center gap-0.5 rounded-lg border border-white/10 bg-[#0f121a] p-0.5 opacity-0 transition-opacity duration-100 group-hover:opacity-100">
                {QUICK_EMOJIS.slice(0, 3).map((emoji) => (
                  <button
                    key={emoji}
                    type="button"
                    onClick={() => toggleReaction(effectiveChannelId, msg.id, emoji)}
                    className="pressable rounded px-1.5 py-1 text-xs hover:bg-white/10"
                  >
                    {emoji}
                  </button>
                ))}
                <button
                  type="button"
                  title="Reply"
                  onClick={() => setReplyingTo(msg)}
                  className="pressable rounded p-1 text-slate-400 hover:bg-white/10 hover:text-white"
                >
                  <CornerUpLeft className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  title="React ❤️"
                  onClick={() => toggleReaction(effectiveChannelId, msg.id, '❤️')}
                  className="pressable rounded p-1 text-slate-400 hover:bg-white/10 hover:text-white"
                >
                  <Smile className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          );
        })}

        <div ref={bottomRef} />
      </div>

      {typingUser && (
        <div className="px-4 pb-1 text-xs text-slate-400">
          <strong className="text-slate-200">{typingUser}</strong> is typing...
        </div>
      )}

      <MessageComposer />
    </div>
  );
}
