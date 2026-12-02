import { useEffect, useRef, useState } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { Mic, MicOff, ShieldCheck, Video, VideoOff, X } from 'lucide-react';
import { NoiseCancellationPipeline } from '../audio/NoiseCancellationPipeline';
import { useCordisStore } from '../store/useCordisStore';

export function GreenRoomModal() {
  const {
    profile,
    channels,
    greenRoomChannelId,
    closeGreenRoom,
    joinVoiceCall,
  } = useCordisStore();

  const targetChannel = channels.find((c) => c.id === greenRoomChannelId);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const pipelineRef = useRef<NoiseCancellationPipeline | null>(null);

  const [muted, setMuted] = useState(false);
  const [cameraOn, setCameraOn] = useState(true);
  const [rnnoiseEnabled, setRnnoiseEnabled] = useState(true);
  const [micLevel, setMicLevel] = useState(0);
  const [devices, setDevices] = useState<MediaDeviceInfo[]>([]);
  const [micDeviceId, setMicDeviceId] = useState<string>('');
  const [camDeviceId, setCamDeviceId] = useState<string>('');
  const [previewNote, setPreviewNote] = useState<string | null>(null);
  const [joining, setJoining] = useState(false);

  useEffect(() => {
    if (!greenRoomChannelId || !targetChannel) return;
    setCameraOn(targetChannel.type === 'video');

    let cancelled = false;
    let previewStream: MediaStream | null = null;
    const pipeline = new NoiseCancellationPipeline();
    pipelineRef.current = pipeline;

    async function setupPreview() {
      if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
        setPreviewNote('Media devices unavailable — you can still join in listen & chat mode.');
        return;
      }

      try {
        const list = await navigator.mediaDevices.enumerateDevices();
        if (!cancelled) setDevices(list);
      } catch {
        // Ignore enumerate errors
      }

      try {
        previewStream = await navigator.mediaDevices.getUserMedia({
          audio: micDeviceId ? { deviceId: { exact: micDeviceId } } : true,
          video:
            targetChannel?.type === 'video'
              ? camDeviceId
                ? { deviceId: { exact: camDeviceId } }
                : true
              : false,
        });
        if (cancelled) {
          for (const t of previewStream.getTracks()) t.stop();
          return;
        }
        if (videoRef.current && previewStream.getVideoTracks().length > 0) {
          videoRef.current.srcObject = previewStream;
        }
        await pipeline.attach(previewStream, rnnoiseEnabled, {
          onLevel: (lvl) => {
            if (!cancelled) setMicLevel(lvl);
          },
        });
        setPreviewNote(null);
      } catch {
        if (!cancelled) {
          setCameraOn(false);
          setPreviewNote('No camera or mic detected — you can join in listen-only mode.');
        }
      }
    }

    void setupPreview();

    return () => {
      cancelled = true;
      pipeline.dispose();
      if (previewStream) {
        for (const t of previewStream.getTracks()) t.stop();
      }
    };
  }, [greenRoomChannelId, micDeviceId, camDeviceId]);

  useEffect(() => {
    pipelineRef.current?.setEnabled(rnnoiseEnabled);
  }, [rnnoiseEnabled]);

  useEffect(() => {
    pipelineRef.current?.setMuted(muted);
  }, [muted]);

  const handleJoin = async () => {
    if (!greenRoomChannelId) return;
    setJoining(true);
    try {
      await joinVoiceCall({
        channelId: greenRoomChannelId,
        muted,
        cameraOn,
        rnnoiseEnabled,
        micDeviceId: micDeviceId || undefined,
        camDeviceId: camDeviceId || undefined,
      });
    } finally {
      setJoining(false);
    }
  };

  const audioInputs = devices.filter((d) => d.kind === 'audioinput');
  const videoInputs = devices.filter((d) => d.kind === 'videoinput');

  return (
    <Dialog.Root
      open={Boolean(greenRoomChannelId)}
      onOpenChange={(open) => {
        if (!open) closeGreenRoom();
      }}
    >
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm" />
        <Dialog.Content className="fixed top-1/2 left-1/2 z-50 w-[94vw] max-w-2xl -translate-x-1/2 -translate-y-1/2 rounded-2xl border border-white/10 bg-[#12151e] p-6 shadow-2xl outline-none">
          <div className="mb-4 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <Dialog.Title className="truncate text-lg font-semibold text-white">
                Green Room — {targetChannel?.name ?? 'Voice'}
              </Dialog.Title>
              <p className="truncate text-xs text-slate-400">
                Check your camera, mic level, and RNNoise AI cancellation before entering
              </p>
            </div>
            <Dialog.Close className="pressable rounded-lg p-1.5 text-slate-400 hover:bg-white/10 hover:text-white">
              <X className="h-4 w-4" />
            </Dialog.Close>
          </div>

          <div className="grid gap-5 md:grid-cols-5">
            {/* Camera Preview */}
            <div className="relative aspect-video overflow-hidden rounded-2xl border border-white/10 bg-[#080a0f] md:col-span-3">
              {cameraOn && !previewNote ? (
                <video
                  ref={videoRef}
                  autoPlay
                  muted
                  playsInline
                  className="h-full w-full -scale-x-100 object-cover"
                />
              ) : (
                <div className="flex h-full w-full flex-col items-center justify-center gap-2 p-4 text-center">
                  <div className="flex h-16 w-16 items-center justify-center rounded-full bg-indigo-500/20 text-xl font-bold text-indigo-300 ring-1 ring-indigo-400/30">
                    {(profile?.displayName?.[0] ?? 'A').toUpperCase()}
                  </div>
                  <span className="text-xs text-slate-400">
                    {previewNote ?? 'Camera turned off'}
                  </span>
                </div>
              )}

              <div className="absolute inset-x-3 bottom-3 flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 rounded-full bg-black/70 px-2.5 py-1 text-[11px] text-white backdrop-blur">
                  <span className="h-2 w-2 rounded-full bg-emerald-400" />
                  <span className="truncate">{profile?.displayName ?? 'Member'}</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setMuted((m) => !m)}
                    className={`pressable rounded-full p-2 backdrop-blur ${
                      muted ? 'bg-rose-500 text-white' : 'bg-black/70 text-white hover:bg-black/90'
                    }`}
                    title={muted ? 'Unmute' : 'Mute'}
                  >
                    {muted ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
                  </button>
                  <button
                    type="button"
                    onClick={() => setCameraOn((c) => !c)}
                    className={`pressable rounded-full p-2 backdrop-blur ${
                      !cameraOn
                        ? 'bg-rose-500 text-white'
                        : 'bg-black/70 text-white hover:bg-black/90'
                    }`}
                    title={cameraOn ? 'Turn off camera' : 'Turn on camera'}
                  >
                    {cameraOn ? <Video className="h-4 w-4" /> : <VideoOff className="h-4 w-4" />}
                  </button>
                </div>
              </div>
            </div>

            {/* Audio & Device Controls */}
            <div className="flex flex-col justify-between gap-4 md:col-span-2">
              <div className="space-y-3">
                <div className="rounded-xl border border-white/10 bg-[#0b0d12] p-3">
                  <div className="mb-2 flex items-center justify-between text-xs">
                    <span className="font-medium text-slate-300">Mic Input Meter</span>
                    <span className="tabular-nums text-emerald-400">{muted ? 0 : micLevel}%</span>
                  </div>
                  <div className="h-2 overflow-hidden rounded-full bg-white/10">
                    <div
                      className="h-full rounded-full bg-emerald-400 transition-[width] duration-75"
                      style={{ width: `${muted ? 0 : micLevel}%` }}
                    />
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setRnnoiseEnabled((v) => !v)}
                  className={`pressable flex w-full items-center justify-between rounded-xl border px-3 py-2.5 text-left text-xs ${
                    rnnoiseEnabled
                      ? 'border-indigo-400/40 bg-indigo-500/15 text-indigo-200'
                      : 'border-white/10 bg-[#0b0d12] text-slate-400'
                  }`}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <ShieldCheck className="h-4 w-4 shrink-0 text-indigo-400" />
                    <div className="min-w-0">
                      <div className="truncate font-semibold">RNNoise AI Suppression</div>
                      <div className="truncate text-[10px] opacity-80">
                        Removes keyboard &amp; fan noise
                      </div>
                    </div>
                  </div>
                  <span className="shrink-0 font-semibold">{rnnoiseEnabled ? 'ON' : 'OFF'}</span>
                </button>

                {audioInputs.length > 0 && (
                  <div>
                    <label className="mb-1 block text-[11px] font-medium text-slate-400">
                      Microphone
                    </label>
                    <select
                      value={micDeviceId}
                      onChange={(e) => setMicDeviceId(e.target.value)}
                      className="w-full rounded-lg border border-white/10 bg-[#0b0d12] px-2.5 py-1.5 text-xs text-white outline-none"
                    >
                      <option value="">Default Microphone</option>
                      {audioInputs.map((d) => (
                        <option key={d.deviceId} value={d.deviceId}>
                          {d.label || 'Microphone'}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                {videoInputs.length > 0 && (
                  <div>
                    <label className="mb-1 block text-[11px] font-medium text-slate-400">
                      Camera
                    </label>
                    <select
                      value={camDeviceId}
                      onChange={(e) => setCamDeviceId(e.target.value)}
                      className="w-full rounded-lg border border-white/10 bg-[#0b0d12] px-2.5 py-1.5 text-xs text-white outline-none"
                    >
                      <option value="">Default Camera</option>
                      {videoInputs.map((d) => (
                        <option key={d.deviceId} value={d.deviceId}>
                          {d.label || 'Camera'}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>

              <button
                type="button"
                disabled={joining}
                onClick={() => void handleJoin()}
                className="pressable w-full rounded-xl bg-emerald-500 py-2.5 text-sm font-semibold text-slate-950 shadow-lg shadow-emerald-500/20 hover:bg-emerald-400 disabled:opacity-50"
              >
                {joining ? 'Connecting...' : 'Join Room Now'}
              </button>
            </div>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
