import { Room, RoomEvent, Track, type RemoteParticipant } from 'livekit-client';
import type { VoiceParticipant } from '@cordis/shared';
import { API_BASE_URL, getSocket } from '../services/socketClient';
import { NoiseCancellationPipeline } from '../audio/NoiseCancellationPipeline';

export interface CallMediaState {
  localRawStream: MediaStream | null;
  localCameraStream: MediaStream | null;
  localScreenStream: MediaStream | null;
  remoteStreams: Record<string, MediaStream>;
  remoteScreenStreams: Record<string, MediaStream>;
  engineMode: 'idle' | 'livekit' | 'p2p-mesh';
  micLevel: number;
  isSpeaking: boolean;
  rnnoiseActive: boolean;
  hardwareNote: string | null;
}

type StateListener = (state: CallMediaState) => void;

const ICE_SERVERS: RTCConfiguration = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
  ],
};

export class CallManager {
  private noisePipeline = new NoiseCancellationPipeline();
  private peers = new Map<string, RTCPeerConnection>();
  private livekitRoom: Room | null = null;
  private listeners = new Set<StateListener>();
  private socketBound = false;
  private currentChannelId: string | null = null;
  private currentUserId: string | null = null;
  private participantVolumes = new Map<string, number>();
  private remoteAudioElements = new Map<string, HTMLAudioElement>();
  private deafened = false;

  private state: CallMediaState = {
    localRawStream: null,
    localCameraStream: null,
    localScreenStream: null,
    remoteStreams: {},
    remoteScreenStreams: {},
    engineMode: 'idle',
    micLevel: 0,
    isSpeaking: false,
    rnnoiseActive: false,
    hardwareNote: null,
  };

  subscribe(fn: StateListener): () => void {
    this.listeners.add(fn);
    fn(this.state);
    return () => this.listeners.delete(fn);
  }

  private emitState(patch: Partial<CallMediaState>): void {
    this.state = { ...this.state, ...patch };
    for (const fn of this.listeners) {
      fn(this.state);
    }
  }

  getState(): CallMediaState {
    return this.state;
  }

  setParticipantVolume(socketOrIdentity: string, volumePercent: number): void {
    const clamped = Math.max(0, Math.min(200, volumePercent));
    this.participantVolumes.set(socketOrIdentity, clamped);
    const audioEl = this.remoteAudioElements.get(socketOrIdentity);
    if (audioEl) {
      audioEl.volume = this.deafened ? 0 : Math.min(1, clamped / 100);
    }
  }

  getParticipantVolume(socketOrIdentity: string): number {
    return this.participantVolumes.get(socketOrIdentity) ?? 100;
  }

  setDeafened(deafened: boolean): void {
    this.deafened = deafened;
    for (const [id, audioEl] of this.remoteAudioElements.entries()) {
      const vol = this.getParticipantVolume(id);
      audioEl.volume = deafened ? 0 : Math.min(1, vol / 100);
    }
    if (deafened) {
      this.setMuted(true);
    }
  }

  setMuted(muted: boolean): void {
    this.noisePipeline.setMuted(muted);
    if (this.livekitRoom) {
      void this.livekitRoom.localParticipant.setMicrophoneEnabled(!muted).catch(() => {});
    }
    getSocket().emit('voice:state', { muted });
  }

  setRnnoiseEnabled(enabled: boolean): void {
    this.noisePipeline.setEnabled(enabled);
    getSocket().emit('voice:state', { rnnoiseEnabled: enabled });
  }

  async toggleCamera(
    enable: boolean,
    deviceId?: string
  ): Promise<boolean> {
    if (!enable) {
      if (this.state.localCameraStream) {
        for (const t of this.state.localCameraStream.getTracks()) t.stop();
      }
      if (this.livekitRoom) {
        await this.livekitRoom.localParticipant.setCameraEnabled(false).catch(() => {});
      }
      this.removeMeshTrackKind('video', 'camera');
      this.emitState({ localCameraStream: null });
      getSocket().emit('voice:state', { cameraOn: false });
      return false;
    }

    try {
      const camStream = await navigator.mediaDevices.getUserMedia({
        video: deviceId ? { deviceId: { exact: deviceId } } : { width: 1280, height: 720 },
      });
      this.emitState({ localCameraStream: camStream });
      if (this.livekitRoom) {
        await this.livekitRoom.localParticipant.setCameraEnabled(true).catch(() => {});
      } else {
        const videoTrack = camStream.getVideoTracks()[0];
        if (videoTrack) {
          this.addOrReplaceMeshTrack(videoTrack, camStream);
        }
      }
      getSocket().emit('voice:state', { cameraOn: true });
      return true;
    } catch {
      this.emitState({ hardwareNote: 'Camera unavailable in this browser/device.' });
      getSocket().emit('voice:state', { cameraOn: false });
      return false;
    }
  }

  async toggleScreenShare(enable: boolean): Promise<boolean> {
    if (!enable) {
      if (this.state.localScreenStream) {
        for (const t of this.state.localScreenStream.getTracks()) t.stop();
      }
      if (this.livekitRoom) {
        await this.livekitRoom.localParticipant.setScreenShareEnabled(false).catch(() => {});
      }
      this.emitState({ localScreenStream: null });
      getSocket().emit('voice:state', { screenSharing: false });
      return false;
    }

    try {
      const screenStream = await navigator.mediaDevices.getDisplayMedia({
        video: true,
        audio: true,
      });
      const videoTrack = screenStream.getVideoTracks()[0];
      if (videoTrack) {
        videoTrack.onended = () => {
          void this.toggleScreenShare(false);
        };
      }
      this.emitState({ localScreenStream: screenStream });
      if (this.livekitRoom) {
        await this.livekitRoom.localParticipant
          .setScreenShareEnabled(true, { audio: true })
          .catch(() => {});
      } else if (videoTrack) {
        this.addOrReplaceMeshTrack(videoTrack, screenStream);
      }
      getSocket().emit('voice:state', { screenSharing: true });
      return true;
    } catch {
      getSocket().emit('voice:state', { screenSharing: false });
      return false;
    }
  }

  async joinCall(params: {
    channelId: string;
    userId: string;
    displayName: string;
    avatarUrl?: string;
    muted: boolean;
    cameraOn: boolean;
    rnnoiseEnabled: boolean;
    micDeviceId?: string;
    camDeviceId?: string;
  }): Promise<void> {
    await this.leaveCall();
    this.currentChannelId = params.channelId;
    this.currentUserId = params.userId;

    let audioStream: MediaStream | null = null;
    let cameraStream: MediaStream | null = null;
    let hardwareNote: string | null = null;

    if (typeof navigator !== 'undefined' && navigator.mediaDevices?.getUserMedia) {
      try {
        audioStream = await navigator.mediaDevices.getUserMedia({
          audio: {
            deviceId: params.micDeviceId ? { exact: params.micDeviceId } : undefined,
            echoCancellation: true,
            noiseSuppression: !params.rnnoiseEnabled,
            autoGainControl: true,
          },
        });
        await this.noisePipeline.attach(audioStream, params.rnnoiseEnabled, {
          onLevel: (micLevel, isSpeaking) => {
            const changed = isSpeaking !== this.state.isSpeaking;
            this.emitState({ micLevel, isSpeaking });
            if (changed) {
              getSocket().emit('voice:state', { speaking: isSpeaking });
            }
          },
        });
        this.noisePipeline.setMuted(params.muted);
      } catch {
        hardwareNote = 'Joined in listen-only mode (no microphone detected).';
      }

      if (params.cameraOn) {
        try {
          cameraStream = await navigator.mediaDevices.getUserMedia({
            video: params.camDeviceId ? { deviceId: { exact: params.camDeviceId } } : true,
          });
        } catch {
          hardwareNote = hardwareNote ?? 'Camera not detected; joined audio-only.';
        }
      }
    } else {
      hardwareNote = 'Joined in listen-only mode (mediaDevices unavailable).';
    }

    this.emitState({
      localRawStream: audioStream,
      localCameraStream: cameraStream,
      rnnoiseActive: this.noisePipeline.isRnnoiseActive,
      hardwareNote,
    });

    const socket = getSocket();
    this.bindSocketSignaling();

    // Ask backend whether LiveKit is configured or P2P mesh fallback applies
    let mode: 'livekit' | 'p2p-mesh' = 'p2p-mesh';
    let tokenData: { mode: string; url?: string; token?: string } | null = null;
    try {
      const res = await fetch(`${API_BASE_URL}/api/livekit/token`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          roomId: params.channelId,
          userId: params.userId,
          displayName: params.displayName,
        }),
      });
      if (res.ok) {
        tokenData = (await res.json()) as { mode: string; url?: string; token?: string };
        if (tokenData.mode === 'livekit' && tokenData.url && tokenData.token) {
          mode = 'livekit';
        }
      }
    } catch {
      mode = 'p2p-mesh';
    }

    if (mode === 'livekit' && tokenData?.url && tokenData?.token) {
      try {
        await this.connectLiveKit(tokenData.url, tokenData.token, params.muted, Boolean(cameraStream));
        this.emitState({ engineMode: 'livekit' });
      } catch {
        this.emitState({ engineMode: 'p2p-mesh' });
      }
    } else {
      this.emitState({ engineMode: 'p2p-mesh' });
    }

    socket.emit('voice:join', {
      channelId: params.channelId,
      userId: params.userId,
      displayName: params.displayName,
      avatarUrl: params.avatarUrl,
      muted: params.muted,
      deafened: this.deafened,
      cameraOn: Boolean(cameraStream),
      screenSharing: false,
      rnnoiseEnabled: params.rnnoiseEnabled,
    });
  }

  private async connectLiveKit(
    url: string,
    token: string,
    muted: boolean,
    cameraOn: boolean
  ): Promise<void> {
    const room = new Room({ adaptiveStream: true, dynacast: true });
    this.livekitRoom = room;

    const attachParticipantTracks = (participant: RemoteParticipant) => {
      const stream = new MediaStream();
      for (const pub of participant.trackPublications.values()) {
        if (pub.track?.mediaStreamTrack) {
          stream.addTrack(pub.track.mediaStreamTrack);
        }
      }
      if (stream.getTracks().length > 0) {
        this.attachRemoteAudioElement(participant.identity, stream);
        this.emitState({
          remoteStreams: { ...this.state.remoteStreams, [participant.identity]: stream },
        });
      }
    };

    room.on(RoomEvent.TrackSubscribed, (_track, _pub, participant) => {
      attachParticipantTracks(participant);
    });

    room.on(RoomEvent.TrackUnsubscribed, (_track, _pub, participant) => {
      attachParticipantTracks(participant);
    });

    room.on(RoomEvent.ParticipantDisconnected, (participant) => {
      const next = { ...this.state.remoteStreams };
      delete next[participant.identity];
      this.remoteAudioElements.get(participant.identity)?.pause();
      this.remoteAudioElements.delete(participant.identity);
      this.emitState({ remoteStreams: next });
    });

    await room.connect(url, token);
    const processedAudio = this.noisePipeline.processedStream?.getAudioTracks()[0];
    if (processedAudio) {
      await room.localParticipant.publishTrack(processedAudio, {
        source: Track.Source.Microphone,
      });
      await room.localParticipant.setMicrophoneEnabled(!muted);
    }
    if (cameraOn && this.state.localCameraStream) {
      const videoTrack = this.state.localCameraStream.getVideoTracks()[0];
      if (videoTrack) {
        await room.localParticipant.publishTrack(videoTrack, {
          source: Track.Source.Camera,
        });
      }
    }
  }

  private bindSocketSignaling(): void {
    if (this.socketBound) return;
    this.socketBound = true;
    const socket = getSocket();

    socket.on('voice:participants', (list: VoiceParticipant[]) => {
      if (this.state.engineMode !== 'p2p-mesh') return;
      const mySocketId = socket.id;
      for (const p of list) {
        if (p.socketId !== mySocketId && !this.peers.has(p.socketId) && mySocketId && mySocketId < p.socketId) {
          void this.initiateMeshPeer(p.socketId);
        }
      }
    });

    socket.on('rtc:offer', async ({ fromSocketId, sdp }: { fromSocketId: string; sdp: RTCSessionDescriptionInit }) => {
      const pc = this.ensureMeshPeer(fromSocketId);
      await pc.setRemoteDescription(new RTCSessionDescription(sdp));
      const answer = await pc.createAnswer();
      await pc.setLocalDescription(answer);
      socket.emit('rtc:answer', { targetSocketId: fromSocketId, sdp: answer });
    });

    socket.on('rtc:answer', async ({ fromSocketId, sdp }: { fromSocketId: string; sdp: RTCSessionDescriptionInit }) => {
      const pc = this.peers.get(fromSocketId);
      if (!pc) return;
      await pc.setRemoteDescription(new RTCSessionDescription(sdp));
    });

    socket.on('rtc:ice-candidate', async ({ fromSocketId, candidate }: { fromSocketId: string; candidate: RTCIceCandidateInit }) => {
      const pc = this.peers.get(fromSocketId);
      if (!pc || !candidate) return;
      try {
        await pc.addIceCandidate(new RTCIceCandidate(candidate));
      } catch {
        // Ignore stale candidates
      }
    });

    socket.on('rtc:peer-left', ({ socketId }: { socketId: string }) => {
      this.closeMeshPeer(socketId);
    });
  }

  private ensureMeshPeer(remoteSocketId: string): RTCPeerConnection {
    const existing = this.peers.get(remoteSocketId);
    if (existing) return existing;

    const pc = new RTCPeerConnection(ICE_SERVERS);
    this.peers.set(remoteSocketId, pc);
    const socket = getSocket();

    const processedAudio = this.noisePipeline.processedStream;
    if (processedAudio) {
      for (const track of processedAudio.getAudioTracks()) {
        pc.addTrack(track, processedAudio);
      }
    }
    if (this.state.localCameraStream) {
      for (const track of this.state.localCameraStream.getVideoTracks()) {
        pc.addTrack(track, this.state.localCameraStream);
      }
    }
    if (this.state.localScreenStream) {
      for (const track of this.state.localScreenStream.getTracks()) {
        pc.addTrack(track, this.state.localScreenStream);
      }
    }

    pc.onicecandidate = (event) => {
      if (event.candidate) {
        socket.emit('rtc:ice-candidate', {
          targetSocketId: remoteSocketId,
          candidate: event.candidate.toJSON(),
        });
      }
    };

    pc.ontrack = (event) => {
      const stream = event.streams[0] ?? new MediaStream([event.track]);
      this.attachRemoteAudioElement(remoteSocketId, stream);
      this.emitState({
        remoteStreams: { ...this.state.remoteStreams, [remoteSocketId]: stream },
      });
    };

    return pc;
  }

  private async initiateMeshPeer(remoteSocketId: string): Promise<void> {
    const pc = this.ensureMeshPeer(remoteSocketId);
    const offer = await pc.createOffer();
    await pc.setLocalDescription(offer);
    getSocket().emit('rtc:offer', { targetSocketId: remoteSocketId, sdp: offer });
  }

  private addOrReplaceMeshTrack(track: MediaStreamTrack, stream: MediaStream): void {
    for (const [remoteSocketId, pc] of this.peers.entries()) {
      const sender = pc.getSenders().find((s) => s.track?.kind === track.kind);
      if (sender) {
        void sender.replaceTrack(track);
      } else {
        pc.addTrack(track, stream);
        void this.initiateMeshPeer(remoteSocketId);
      }
    }
  }

  private removeMeshTrackKind(kind: 'video' | 'audio', _labelHint: string): void {
    for (const pc of this.peers.values()) {
      for (const sender of pc.getSenders()) {
        if (sender.track?.kind === kind) {
          pc.removeTrack(sender);
        }
      }
    }
  }

  private attachRemoteAudioElement(id: string, stream: MediaStream): void {
    if (typeof Audio === 'undefined' || stream.getAudioTracks().length === 0) return;
    let audioEl = this.remoteAudioElements.get(id);
    if (!audioEl) {
      audioEl = new Audio();
      audioEl.autoplay = true;
      this.remoteAudioElements.set(id, audioEl);
    }
    audioEl.srcObject = stream;
    const vol = this.getParticipantVolume(id);
    audioEl.volume = this.deafened ? 0 : Math.min(1, vol / 100);
    void audioEl.play().catch(() => {});
  }

  private closeMeshPeer(socketId: string): void {
    const pc = this.peers.get(socketId);
    if (pc) {
      pc.close();
      this.peers.delete(socketId);
    }
    const audioEl = this.remoteAudioElements.get(socketId);
    if (audioEl) {
      audioEl.pause();
      this.remoteAudioElements.delete(socketId);
    }
    if (this.state.remoteStreams[socketId]) {
      const next = { ...this.state.remoteStreams };
      delete next[socketId];
      this.emitState({ remoteStreams: next });
    }
  }

  async leaveCall(): Promise<void> {
    if (this.currentChannelId) {
      getSocket().emit('voice:leave');
    }
    this.currentChannelId = null;
    this.currentUserId = null;

    if (this.livekitRoom) {
      await this.livekitRoom.disconnect().catch(() => {});
      this.livekitRoom = null;
    }

    for (const socketId of Array.from(this.peers.keys())) {
      this.closeMeshPeer(socketId);
    }

    this.noisePipeline.dispose();
    if (this.state.localRawStream) {
      for (const t of this.state.localRawStream.getTracks()) t.stop();
    }
    if (this.state.localCameraStream) {
      for (const t of this.state.localCameraStream.getTracks()) t.stop();
    }
    if (this.state.localScreenStream) {
      for (const t of this.state.localScreenStream.getTracks()) t.stop();
    }

    this.emitState({
      localRawStream: null,
      localCameraStream: null,
      localScreenStream: null,
      remoteStreams: {},
      remoteScreenStreams: {},
      engineMode: 'idle',
      micLevel: 0,
      isSpeaking: false,
      rnnoiseActive: false,
      hardwareNote: null,
    });
  }
}

export const callManager = new CallManager();
