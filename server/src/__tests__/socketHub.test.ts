import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { io as createClient, type Socket } from 'socket.io-client';
import type { MusicQueueState, SoundboardTriggerEvent } from '@cordis/shared';
import { buildApp, type CordisApp } from '../app.js';

function waitForEvent<T>(socket: Socket, event: string, timeoutMs = 3000): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`Timed out waiting for ${event}`)), timeoutMs);
    socket.once(event, (payload: T) => {
      clearTimeout(timer);
      resolve(payload);
    });
  });
}

describe('Cordis Socket.IO Realtime Hub', () => {
  let app: CordisApp;
  let baseUrl: string;
  const sockets: Socket[] = [];

  beforeAll(async () => {
    app = await buildApp({ env: { PORT: 0 } });
    const address = await app.fastify.listen({ port: 0, host: '127.0.0.1' });
    baseUrl = address;
  });

  afterAll(async () => {
    for (const s of sockets) {
      s.disconnect();
    }
    await app.close();
  });

  it('broadcasts voice room joins, music bot state, soundboard clips, and WebRTC signaling', async () => {
    const c1 = createClient(baseUrl, { transports: ['websocket'] });
    const c2 = createClient(baseUrl, { transports: ['websocket'] });
    sockets.push(c1, c2);

    await Promise.all([waitForEvent(c1, 'connect'), waitForEvent(c2, 'connect')]);

    const joinP2 = waitForEvent<Array<{ userId: string }>>(c2, 'voice:participants');
    c1.emit('voice:join', {
      channelId: 'room-1',
      userId: 'u1',
      displayName: 'Alex',
      muted: false,
      deafened: false,
      cameraOn: true,
      screenSharing: false,
      rnnoiseEnabled: true,
    });
    c2.emit('voice:join', {
      channelId: 'room-1',
      userId: 'u2',
      displayName: 'Maya',
      muted: false,
      deafened: false,
      cameraOn: false,
      screenSharing: false,
      rnnoiseEnabled: true,
    });

    await joinP2;

    // 1. Music command sync
    const musicStateP = waitForEvent<MusicQueueState>(c2, 'music:state');
    c1.emit('music:command', {
      channelId: 'room-1',
      action: 'enqueue',
      track: {
        id: 'trk-1',
        title: 'Neon Horizon',
        artist: 'Cordis Synth',
        sourceType: 'synth_preset',
        streamUrl: 'synth:neon-horizon',
        durationMs: 120_000,
        addedBy: 'u1',
        addedByName: 'Alex',
      },
    });
    const musicState = await musicStateP;
    expect(musicState.isPlaying).toBe(true);
    expect(musicState.currentTrack?.title).toBe('Neon Horizon');

    // 2. Soundboard broadcast
    const sfxP = waitForEvent<SoundboardTriggerEvent>(c2, 'soundboard:triggered');
    c1.emit('soundboard:trigger', {
      channelId: 'room-1',
      clipId: 'clip-airhorn',
      clipName: 'Airhorn',
      emoji: '📯',
      presetKey: 'airhorn',
      triggeredBy: 'u1',
      triggeredByName: 'Alex',
      volume: 0.9,
    });
    const sfx = await sfxP;
    expect(sfx.clipName).toBe('Airhorn');
    expect(sfx.channelId).toBe('room-1');

    // 3. WebRTC offer relay
    const offerP = waitForEvent<{ fromSocketId: string; sdp: unknown }>(c2, 'rtc:offer');
    c1.emit('rtc:offer', {
      targetSocketId: c2.id,
      sdp: { type: 'offer', sdp: 'v=0-fake-sdp' },
    });
    const offer = await offerP;
    expect(offer.fromSocketId).toBe(c1.id);
    expect(offer.sdp).toEqual({ type: 'offer', sdp: 'v=0-fake-sdp' });
  });
});
