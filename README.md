# Cordis

**Discord + Google Meet** real-time workspace built for **Render** and **Supabase**.

## Features
- **Discord Workspace:** Servers, invite codes, text channels, voice rooms, HD video Meet stages, Markdown formatting, replies, emoji reactions, file/image drops, and 1-click **Voice Notes**.
- **Google Meet Live Stage:** Grid & Spotlight views, screen sharing with system audio, **Green Room** pre-join camera/mic/RNNoise lobby, floating call reactions, in-call side chat, and a **Floating PiP Mini-Player** when browsing text channels mid-call.
- **RNNoise AI Noise Cancellation:** In-browser WASM `AudioWorklet` (`@sapphi-red/web-noise-suppressor`) + high-pass filter + live mic meter and VAD speaking detection.
- **Database Soundcard (Soundboard):** Persistent sound clips in Supabase Postgres + Storage (with 8 synthesized default SFX, upload `.mp3/.wav/.ogg`, record from mic, hotkeys `1–8`, Preview vs Broadcast).
- **Synchronized Music Bot:** Supports YouTube links (with Watch-Together video stage), Spotify track links, direct audio URLs, and built-in synth streams — plus `/play`, `/skip`, `/pause`, `/volume`, `/loop`, and **Smart Auto-Ducking** when someone speaks.
- **Dual-Mode Architecture:** Runs immediately in **Local Realtime Mode** (IndexedDB + Socket.IO + P2P Mesh WebRTC) with zero keys, and upgrades automatically to **Supabase Cloud + LiveKit SFU** when env vars are set.

## Local Development

```bash
npm install
npm run dev
```

- Web Client: `http://localhost:5173`
- Realtime / Music / Signaling API: `http://localhost:4000`

## Verification

```bash
npm test
npm run typecheck
npm run build
```

## Deploy to Render + Supabase
1. Create a Supabase project and run [`supabase/migrations/0001_cordis_schema.sql`](supabase/migrations/0001_cordis_schema.sql) in the SQL Editor.
2. Create a Render Blueprint from [`render.yaml`](render.yaml) pointing to this repository.
3. Configure `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `VITE_API_URL`, `CLIENT_ORIGIN`, and optional `LIVEKIT_URL` / `LIVEKIT_API_KEY` / `LIVEKIT_API_SECRET`.
