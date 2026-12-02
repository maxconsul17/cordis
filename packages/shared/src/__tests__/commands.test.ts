import { describe, expect, it } from 'vitest';
import { parseSlashCommand } from '../commands.js';

describe('parseSlashCommand', () => {
  it('returns null for normal chat messages', () => {
    expect(parseSlashCommand('hello everyone!')).toBeNull();
    expect(parseSlashCommand('   not a /command')).toBeNull();
  });

  it('parses /play with URL or search query', () => {
    expect(parseSlashCommand('/play https://youtu.be/dQw4w9WgXcQ')).toEqual({
      type: 'play',
      query: 'https://youtu.be/dQw4w9WgXcQ',
    });
    expect(parseSlashCommand('  /p   lofi beats to study  ')).toEqual({
      type: 'play',
      query: 'lofi beats to study',
    });
  });

  it('parses /skip, /pause, /resume, /queue, /clear', () => {
    expect(parseSlashCommand('/skip')).toEqual({ type: 'skip' });
    expect(parseSlashCommand('/pause')).toEqual({ type: 'pause' });
    expect(parseSlashCommand('/resume')).toEqual({ type: 'resume' });
    expect(parseSlashCommand('/queue')).toEqual({ type: 'queue' });
    expect(parseSlashCommand('/clear')).toEqual({ type: 'clear' });
  });

  it('parses /volume and clamps between 0 and 100', () => {
    expect(parseSlashCommand('/volume 75')).toEqual({ type: 'volume', level: 75 });
    expect(parseSlashCommand('/volume 250')).toEqual({ type: 'volume', level: 100 });
    expect(parseSlashCommand('/volume -10')).toEqual({ type: 'volume', level: 0 });
    expect(parseSlashCommand('/volume abc')).toBeNull();
  });

  it('parses /loop modes', () => {
    expect(parseSlashCommand('/loop track')).toEqual({ type: 'loop', mode: 'track' });
    expect(parseSlashCommand('/loop queue')).toEqual({ type: 'loop', mode: 'queue' });
    expect(parseSlashCommand('/loop off')).toEqual({ type: 'loop', mode: 'off' });
    expect(parseSlashCommand('/loop invalid')).toBeNull();
  });

  it('parses /sound and /shrug', () => {
    expect(parseSlashCommand('/sound airhorn')).toEqual({ type: 'sound', name: 'airhorn' });
    expect(parseSlashCommand('/shrug')).toEqual({ type: 'shrug' });
  });
});
