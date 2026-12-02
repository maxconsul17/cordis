import type { LoopMode, ParsedSlashCommand } from './types.js';

/**
 * Parses a Cordis chat slash command. Returns null for regular messages or malformed commands.
 */
export function parseSlashCommand(rawInput: string): ParsedSlashCommand | null {
  const trimmed = rawInput.trim();
  if (!trimmed.startsWith('/')) {
    return null;
  }

  const spaceIdx = trimmed.indexOf(' ');
  const cmd = (spaceIdx === -1 ? trimmed.slice(1) : trimmed.slice(1, spaceIdx)).toLowerCase();
  const rest = spaceIdx === -1 ? '' : trimmed.slice(spaceIdx + 1).trim();

  switch (cmd) {
    case 'play':
    case 'p': {
      if (!rest) return null;
      return { type: 'play', query: rest };
    }
    case 'skip':
    case 'next':
      return { type: 'skip' };
    case 'pause':
      return { type: 'pause' };
    case 'resume':
      return { type: 'resume' };
    case 'queue':
    case 'q':
      return { type: 'queue' };
    case 'clear':
      return { type: 'clear' };
    case 'volume':
    case 'vol': {
      if (!rest) return null;
      const parsed = Number(rest);
      if (!Number.isFinite(parsed)) return null;
      const clamped = Math.max(0, Math.min(100, Math.round(parsed)));
      return { type: 'volume', level: clamped };
    }
    case 'loop': {
      const mode = rest.toLowerCase();
      if (mode === 'off' || mode === 'track' || mode === 'queue') {
        return { type: 'loop', mode: mode as LoopMode };
      }
      return null;
    }
    case 'sound':
    case 'sfx': {
      if (!rest) return null;
      return { type: 'sound', name: rest };
    }
    case 'shrug':
      return { type: 'shrug' };
    default:
      return null;
  }
}
