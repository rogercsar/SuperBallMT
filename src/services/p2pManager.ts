import { create } from 'zustand';
import { RealtimeChannel } from '@supabase/supabase-js';
import { supabase } from '../lib/supabase';
import { useGameStore } from '../store/gameStore';
import { FormationId, FORMATIONS } from '../data/formations';
import { MatchHalf, PenaltyState } from '../store/matchStore';
import { PlayerData } from '../data/teams';

export interface OnlinePeer {
  userId: string;
  username: string;
  favoriteTeamId: string;
  status: 'online' | 'in_match';
}

export interface P2PInvite {
  inviteId: string;
  fromId: string;
  fromName: string;
  homeTeamId: string;
  awayTeamId: string;
}

export type P2PKickAction =
  | 'pass'
  | 'shoot'
  | 'cross'
  | 'lob_pass'
  | 'one_two'
  | 'dribble'
  | 'slide'
  | 'switch';

export interface GuestInputPacket {
  t: 'in';
  u: number;
  l: number;
  s: boolean;
}

export interface GuestKickPacket {
  t: 'kick';
  k: P2PKickAction;
  p: number;
}

export interface HostStatePacket {
  t: 'st';
  b: [number, number, number];
  hs: number;
  as: number;
  es: number;
  sm?: number;
  h: MatchHalf;
  ca?: number; // controlledAwayIdx
  bo?: number | null; // ballOwnerGlobalIdx
  p: [number, number, number, number, number, number, number][];
  // [x, z, rotY, isMoving(0|1), y, rotX, rotZ]
}

export interface HostEventPacket {
  t: 'evt';
  kind:
    | 'whistle'
    | 'kick'
    | 'goal'
    | 'banner'
    | 'clear_goal'
    | 'bounce'
    | 'post'
    | 'save'
    | 'penalties'
    | 'replay'
    | 'end';
  data?: Record<string, unknown>;
}

interface P2PStoreState {
  onlinePeers: OnlinePeer[];
  incomingInvite: P2PInvite | null;
  outgoingTargetName: string | null;
  role: 'none' | 'host' | 'guest';
  connectionStatus: 'idle' | 'inviting' | 'connecting' | 'connected' | 'error';
  micEnabled: boolean;
  remoteAudioConnected: boolean;
  localReady: boolean;
  remoteReady: boolean;
  errorMsg: string | null;
  setState: (partial: Partial<P2PStoreState>) => void;
}

export const useP2PStore = create<P2PStoreState>((set) => ({
  onlinePeers: [],
  incomingInvite: null,
  outgoingTargetName: null,
  role: 'none',
  connectionStatus: 'idle',
  micEnabled: false,
  remoteAudioConnected: false,
  localReady: false,
  remoteReady: false,
  errorMsg: null,
  setState: (partial) => set(partial),
}));

function buildIceConfig(): RTCConfiguration {
  const servers: RTCIceServer[] = [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
    { urls: 'stun:stun2.l.google.com:19302' },
    { urls: 'stun:stun.cloudflare.com:3478' },
  ];
  const turnUrl = import.meta.env.VITE_TURN_URL;
  const turnUser = import.meta.env.VITE_TURN_USERNAME;
  const turnCred = import.meta.env.VITE_TURN_CREDENTIAL;
  if (turnUrl && typeof turnUrl === 'string' && turnUrl.trim()) {
    servers.push({
      urls: turnUrl.trim(),
      username: turnUser || undefined,
      credential: turnCred || undefined,
    });
  }
  return { iceServers: servers };
}

const VALID_KICKS = new Set<P2PKickAction>([
  'pass',
  'shoot',
  'cross',
  'lob_pass',
  'one_two',
  'dribble',
  'slide',
  'switch',
]);

const VALID_FORMATIONS = new Set<string>(Object.keys(FORMATIONS));

function clampNum(v: unknown, min: number, max: number, fallback = 0): number {
  if (typeof v !== 'number' || !Number.isFinite(v)) return fallback;
  return Math.max(min, Math.min(max, v));
}

class P2PManager {
  private channel: RealtimeChannel | null = null;
  private pc: RTCPeerConnection | null = null;
  private stateDc: RTCDataChannel | null = null;
  private reliableDc: RTCDataChannel | null = null;
  private localStream: MediaStream | null = null;
  private remoteAudio: HTMLAudioElement | null = null;
  private peerId: string | null = null;
  private activeInviteId: string | null = null;
  private inviteTimeoutId: number | null = null;
  private selfId = '';
  private selfName = '';
  private selfFavTeam = 'coxipo';
  private lastInputSentAt = 0;

  public latestGuestInput: GuestInputPacket = { t: 'in', u: 0, l: 0, s: false };
  public guestKickQueue: Array<{ type: P2PKickAction; power: number }> = [];
  public latestHostState: HostStatePacket | null = null;
  public hostEventQueue: HostEventPacket[] = [];

  connectLobby(userId: string, username: string, favoriteTeamId: string) {
    if (!userId || (this.channel && this.selfId === userId)) return;
    this.disconnectLobby();

    this.selfId = userId;
    this.selfName = username;
    this.selfFavTeam = favoriteTeamId;

    const ch = supabase.channel('superball-p2p-lobby', {
      config: { presence: { key: userId } },
    });

    ch.on('presence', { event: 'sync' }, () => {
      const state = ch.presenceState();
      const peers: OnlinePeer[] = [];
      for (const key of Object.keys(state)) {
        const entries = state[key] as unknown as Array<{
          userId?: string;
          username?: string;
          favoriteTeamId?: string;
          status?: 'online' | 'in_match';
        }>;
        const first = entries?.[0];
        if (first && first.userId && first.userId !== this.selfId) {
          peers.push({
            userId: first.userId,
            username: String(first.username || 'Jogador').slice(0, 28),
            favoriteTeamId: String(first.favoriteTeamId || 'coxipo'),
            status: first.status === 'in_match' ? 'in_match' : 'online',
          });
        }
      }
      useP2PStore.getState().setState({ onlinePeers: peers });
    });

    ch.on('broadcast', { event: 'invite' }, ({ payload }) => {
      if (payload?.toId !== this.selfId) return;
      if (typeof payload?.fromId !== 'string' || typeof payload?.inviteId !== 'string') return;
      useP2PStore.getState().setState({
        incomingInvite: {
          inviteId: payload.inviteId,
          fromId: payload.fromId,
          fromName: String(payload.fromName || 'Jogador').slice(0, 28),
          homeTeamId: String(payload.homeTeamId || 'coxipo'),
          awayTeamId: String(payload.awayTeamId || 'vg-united'),
        },
      });
    });

    ch.on('broadcast', { event: 'invite_cancel' }, ({ payload }) => {
      if (payload?.toId !== this.selfId) return;
      const cur = useP2PStore.getState().incomingInvite;
      if (cur && cur.inviteId === payload.inviteId) {
        useP2PStore.getState().setState({ incomingInvite: null });
      }
    });

    ch.on('broadcast', { event: 'invite_response' }, async ({ payload }) => {
      if (payload?.toId !== this.selfId || payload?.inviteId !== this.activeInviteId) return;
      this.clearInviteTimeout();
      if (!payload.accepted) {
        useP2PStore.getState().setState({
          connectionStatus: 'error',
          outgoingTargetName: null,
          errorMsg: `${String(payload.fromName || 'Adversário')} recusou o desafio.`,
        });
        return;
      }

      this.peerId = String(payload.fromId);
      useP2PStore.getState().setState({
        role: 'host',
        connectionStatus: 'connecting',
        errorMsg: null,
      });
      await this.startPeerConnection(true);
    });

    ch.on('broadcast', { event: 'webrtc_signal' }, async ({ payload }) => {
      if (payload?.toId !== this.selfId || payload?.fromId !== this.peerId) return;
      await this.handleSignal(payload.signal);
    });

    ch.subscribe(async (status) => {
      if (status === 'SUBSCRIBED') {
        await ch.track({
          userId,
          username,
          favoriteTeamId,
          status: 'online',
        });
      }
    });

    this.channel = ch;
  }

  async setPresenceStatus(status: 'online' | 'in_match') {
    if (!this.channel || !this.selfId) return;
    try {
      await this.channel.track({
        userId: this.selfId,
        username: this.selfName,
        favoriteTeamId: this.selfFavTeam,
        status,
      });
    } catch {
      // ignore
    }
  }

  disconnectLobby() {
    this.clearInviteTimeout();
    this.resetMatchP2P();
    if (this.channel) {
      supabase.removeChannel(this.channel);
      this.channel = null;
    }
    this.selfId = '';
  }

  private clearInviteTimeout() {
    if (this.inviteTimeoutId !== null) {
      window.clearTimeout(this.inviteTimeoutId);
      this.inviteTimeoutId = null;
    }
  }

  sendInvite(targetUserId: string, targetUsername: string) {
    if (!this.channel || !this.selfId) return;
    const game = useGameStore.getState();
    const inviteId = `inv-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    this.activeInviteId = inviteId;
    this.peerId = targetUserId;

    useP2PStore.getState().setState({
      outgoingTargetName: targetUsername,
      connectionStatus: 'inviting',
      role: 'host',
      errorMsg: null,
    });

    this.channel.send({
      type: 'broadcast',
      event: 'invite',
      payload: {
        inviteId,
        fromId: this.selfId,
        fromName: this.selfName,
        toId: targetUserId,
        homeTeamId: game.homeTeamId,
        awayTeamId: game.awayTeamId,
      },
    });

    this.clearInviteTimeout();
    this.inviteTimeoutId = window.setTimeout(() => {
      if (useP2PStore.getState().connectionStatus === 'inviting') {
        this.cancelInvite();
        useP2PStore.getState().setState({
          connectionStatus: 'error',
          errorMsg: 'Convite expirou sem resposta.',
        });
      }
    }, 30000);
  }

  cancelInvite() {
    this.clearInviteTimeout();
    if (this.channel && this.peerId && this.activeInviteId) {
      this.channel.send({
        type: 'broadcast',
        event: 'invite_cancel',
        payload: {
          inviteId: this.activeInviteId,
          toId: this.peerId,
        },
      });
    }
    this.activeInviteId = null;
    this.peerId = null;
    useP2PStore.getState().setState({
      outgoingTargetName: null,
      connectionStatus: 'idle',
      role: 'none',
    });
  }

  async acceptInvite(invite: P2PInvite) {
    if (!this.channel) return;
    this.activeInviteId = invite.inviteId;
    this.peerId = invite.fromId;

    const game = useGameStore.getState();
    game.selectHomeTeam(invite.homeTeamId);
    game.selectAwayTeam(invite.awayTeamId);
    game.setMatchMode('1P_2P');

    useP2PStore.getState().setState({
      incomingInvite: null,
      role: 'guest',
      connectionStatus: 'connecting',
      errorMsg: null,
    });

    await this.startPeerConnection(false);

    this.channel.send({
      type: 'broadcast',
      event: 'invite_response',
      payload: {
        inviteId: invite.inviteId,
        fromId: this.selfId,
        fromName: this.selfName,
        toId: invite.fromId,
        accepted: true,
      },
    });
  }

  declineInvite(invite: P2PInvite) {
    this.channel?.send({
      type: 'broadcast',
      event: 'invite_response',
      payload: {
        inviteId: invite.inviteId,
        fromId: this.selfId,
        fromName: this.selfName,
        toId: invite.fromId,
        accepted: false,
      },
    });
    useP2PStore.getState().setState({ incomingInvite: null });
  }

  private async startPeerConnection(isHost: boolean) {
    this.closePeerOnly();
    this.isHostPeer = isHost;

    const pc = new RTCPeerConnection(buildIceConfig());
    this.pc = pc;

    if (this.localStream) {
      this.localStream.getTracks().forEach((track) => {
        pc.addTrack(track, this.localStream!);
      });
    }

    pc.onicecandidate = (e) => {
      if (e.candidate && this.channel && this.peerId) {
        this.channel.send({
          type: 'broadcast',
          event: 'webrtc_signal',
          payload: {
            fromId: this.selfId,
            toId: this.peerId,
            signal: { type: 'ice', candidate: e.candidate },
          },
        });
      }
    };

    pc.ontrack = (e) => {
      const stream = e.streams[0] ?? new MediaStream([e.track]);
      const audio = this.ensureRemoteAudio();
      audio.srcObject = stream;
      audio.play().catch(() => {});
      useP2PStore.getState().setState({ remoteAudioConnected: true });
    };

    pc.onconnectionstatechange = () => {
      if (pc.connectionState === 'connected') {
        if (this.disconnectTimer !== null) {
          window.clearTimeout(this.disconnectTimer);
          this.disconnectTimer = null;
        }
      } else if (pc.connectionState === 'disconnected') {
        if (this.disconnectTimer === null) {
          this.disconnectTimer = window.setTimeout(() => {
            this.disconnectTimer = null;
            if (this.pc === pc && pc.connectionState !== 'connected') {
              useP2PStore.getState().setState({
                connectionStatus: 'error',
                errorMsg: 'Conexão P2P perdida.',
              });
            }
          }, 5000);
        }
      } else if (pc.connectionState === 'failed') {
        if (this.disconnectTimer !== null) {
          window.clearTimeout(this.disconnectTimer);
          this.disconnectTimer = null;
        }
        useP2PStore.getState().setState({
          connectionStatus: 'error',
          errorMsg: 'Falha na conexão P2P. Tente novamente.',
        });
      }
    };

    if (isHost) {
      // Unordered fast channel for high-frequency state/input snapshots
      const stateDc = pc.createDataChannel('superball-state', {
        ordered: false,
        maxRetransmits: 0,
      });
      // Reliable ordered channel for critical events (prep, ready, kicks, whistles, goals, end)
      const reliableDc = pc.createDataChannel('superball-reliable', { ordered: true });
      this.setupDataChannel(stateDc, 'state');
      this.setupDataChannel(reliableDc, 'reliable');
      await this.sendOffer(pc);
    } else {
      pc.ondatachannel = (e) => {
        if (e.channel.label === 'superball-reliable') {
          this.setupDataChannel(e.channel, 'reliable');
        } else {
          this.setupDataChannel(e.channel, 'state');
        }
      };
    }
  }

  private async sendOffer(pc: RTCPeerConnection) {
    const offer = await pc.createOffer();
    await pc.setLocalDescription(offer);
    this.channel?.send({
      type: 'broadcast',
      event: 'webrtc_signal',
      payload: {
        fromId: this.selfId,
        toId: this.peerId,
        signal: { type: 'sdp', sdp: pc.localDescription },
      },
    });
  }

  private setupDataChannel(dc: RTCDataChannel, kind: 'state' | 'reliable') {
    if (kind === 'state') this.stateDc = dc;
    else this.reliableDc = dc;

    dc.onopen = () => {
      // Move to Team Select once the reliable channel (or first open) connects
      if (kind === 'reliable' || !this.reliableDc) {
        const cur = useP2PStore.getState();
        if (cur.connectionStatus !== 'connected') {
          cur.setState({
            connectionStatus: 'connected',
            outgoingTargetName: null,
            localReady: false,
            remoteReady: false,
            errorMsg: null,
          });
          this.setPresenceStatus('in_match');
          const game = useGameStore.getState();
          game.setMatchMode('1P_2P');
          game.setScreen('TEAM_SELECT', 'MAIN_MENU');
        }
      }
    };

    dc.onmessage = (e) => {
      try {
        if (typeof e.data !== 'string' || e.data.length > 16384) return;
        const msg = JSON.parse(e.data) as Record<string, unknown>;
        const role = useP2PStore.getState().role;

        if (msg.t === 'in' && role === 'host') {
          this.latestGuestInput = {
            t: 'in',
            u: clampNum(msg.u, -1, 1, 0),
            l: clampNum(msg.l, -1, 1, 0),
            s: Boolean(msg.s),
          };
        } else if (msg.t === 'kick' && role === 'host') {
          const action = String(msg.k) as P2PKickAction;
          if (VALID_KICKS.has(action)) {
            if (this.guestKickQueue.length < 6) {
              this.guestKickQueue.push({
                type: action,
                power: clampNum(msg.p, 0.08, 1, 0.7),
              });
            }
          }
        } else if (msg.t === 'st' && role === 'guest') {
          if (Array.isArray(msg.b) && msg.b.length === 3 && Array.isArray(msg.p)) {
            this.latestHostState = msg as unknown as HostStatePacket;
          }
        } else if (msg.t === 'evt' && role === 'guest') {
          if (typeof msg.kind === 'string' && this.hostEventQueue.length < 32) {
            this.hostEventQueue.push(msg as unknown as HostEventPacket);
          }
        } else if (msg.t === 'prep') {
          // Enforce strict side ownership: Host can only mutate 'home', Guest only 'away'
          const expectedSide = role === 'host' ? 'away' : 'home';
          if (msg.side !== expectedSide) return;
          const game = useGameStore.getState();
          if (msg.side === 'home') {
            if (typeof msg.teamId === 'string') game.selectHomeTeam(msg.teamId);
            if (typeof msg.kitIndex === 'number') {
              game.setHomeKit(Math.max(0, Math.min(2, Math.floor(msg.kitIndex))));
            }
            if (typeof msg.formation === 'string' && VALID_FORMATIONS.has(msg.formation)) {
              game.setFormation('home', msg.formation as FormationId);
            }
            if (Array.isArray(msg.squad) && msg.squad.length >= 11) {
              game.setTeamSquad(game.homeTeamId, msg.squad as PlayerData[]);
            }
          } else {
            if (typeof msg.teamId === 'string') game.selectAwayTeam(msg.teamId);
            if (typeof msg.kitIndex === 'number') {
              game.setAwayKit(Math.max(0, Math.min(2, Math.floor(msg.kitIndex))));
            }
            if (typeof msg.formation === 'string' && VALID_FORMATIONS.has(msg.formation)) {
              game.setFormation('away', msg.formation as FormationId);
            }
            if (Array.isArray(msg.squad) && msg.squad.length >= 11) {
              game.setTeamSquad(game.awayTeamId, msg.squad as PlayerData[]);
            }
          }
        } else if (msg.t === 'ready') {
          useP2PStore.getState().setState({ remoteReady: Boolean(msg.ready) });
          this.checkBothReadyAndStart();
        }
      } catch {
        // ignore malformed packets
      }
    };

    dc.onclose = () => {
      if (kind === 'reliable') {
        this.resetMatchP2P();
      }
    };
  }

  private pendingIceCandidates: RTCIceCandidateInit[] = [];
  private disconnectTimer: number | null = null;
  private isHostPeer = false;

  private async handleSignal(signal: {
    type?: string;
    sdp?: RTCSessionDescriptionInit;
    candidate?: RTCIceCandidateInit;
  }) {
    if (!this.pc || !signal?.type) return;
    if (signal.type === 'sdp' && signal.sdp) {
      if (signal.sdp.type === 'offer' && this.pc.signalingState !== 'stable') {
        if (this.isHostPeer) return;
        await this.pc.setLocalDescription({ type: 'rollback' }).catch(() => {});
      }
      await this.pc.setRemoteDescription(new RTCSessionDescription(signal.sdp));
      if (this.pendingIceCandidates.length > 0) {
        const queued = this.pendingIceCandidates.splice(0);
        for (const cand of queued) {
          await this.pc.addIceCandidate(new RTCIceCandidate(cand)).catch(() => {});
        }
      }
      if (signal.sdp.type === 'offer') {
        const answer = await this.pc.createAnswer();
        await this.pc.setLocalDescription(answer);
        this.channel?.send({
          type: 'broadcast',
          event: 'webrtc_signal',
          payload: {
            fromId: this.selfId,
            toId: this.peerId,
            signal: { type: 'sdp', sdp: this.pc.localDescription },
          },
        });
      }
    } else if (signal.type === 'ice' && signal.candidate) {
      if (!this.pc.remoteDescription) {
        this.pendingIceCandidates.push(signal.candidate);
      } else {
        await this.pc.addIceCandidate(new RTCIceCandidate(signal.candidate)).catch(() => {});
      }
    }
  }

  private ensureRemoteAudio(): HTMLAudioElement {
    if (!this.remoteAudio) {
      const audio = new Audio();
      audio.autoplay = true;
      audio.setAttribute('playsinline', 'true');
      (audio as HTMLAudioElement & { playsInline?: boolean }).playsInline = true;
      this.remoteAudio = audio;
    }
    return this.remoteAudio;
  }

  async toggleMic(): Promise<boolean> {
    const store = useP2PStore.getState();
    const audio = this.ensureRemoteAudio();
    if (audio.srcObject) {
      audio.play().catch(() => {});
    }
    if (this.localStream) {
      const next = !store.micEnabled;
      this.localStream.getAudioTracks().forEach((t) => {
        t.enabled = next;
      });
      store.setState({ micEnabled: next });
      return next;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true },
      });
      this.localStream = stream;
      if (this.pc) {
        stream.getTracks().forEach((track) => {
          this.pc!.addTrack(track, stream);
        });
        // Renegotiate SDP so remote peer actually receives the newly added audio track
        if (this.channel && this.peerId && this.pc.signalingState === 'stable') {
          await this.sendOffer(this.pc);
        }
      }
      store.setState({ micEnabled: true, errorMsg: null });
      return true;
    } catch {
      store.setState({ micEnabled: false, errorMsg: 'Permissão de microfone negada.' });
      return false;
    }
  }

  private sendReliable(payload: Record<string, unknown>) {
    const target =
      this.reliableDc && this.reliableDc.readyState === 'open'
        ? this.reliableDc
        : this.stateDc && this.stateDc.readyState === 'open'
          ? this.stateDc
          : null;
    if (!target) return;
    try {
      target.send(JSON.stringify(payload));
    } catch {
      // ignore
    }
  }

  sendPrepUpdate(
    side: 'home' | 'away',
    data: { teamId?: string; kitIndex?: number; formation?: FormationId; squad?: PlayerData[] }
  ) {
    this.sendReliable({ t: 'prep', side, ...data });
  }

  setLocalReady(ready: boolean) {
    useP2PStore.getState().setState({ localReady: ready });
    this.sendReliable({ t: 'ready', ready });
    this.checkBothReadyAndStart();
  }

  private checkBothReadyAndStart() {
    const p2p = useP2PStore.getState();
    if (p2p.connectionStatus === 'connected' && p2p.localReady && p2p.remoteReady) {
      p2p.setState({ localReady: false, remoteReady: false });
      const game = useGameStore.getState();
      game.bumpMatchNonce();
      game.setScreen('LOADING');
    }
  }

  sendGuestInput(packet: GuestInputPacket) {
    const now = performance.now();
    // Throttle high-frequency inputs to ~30Hz
    if (now - this.lastInputSentAt < 32) return;
    this.lastInputSentAt = now;
    if (this.stateDc && this.stateDc.readyState === 'open') {
      try {
        this.stateDc.send(JSON.stringify(packet));
      } catch {
        // ignore
      }
    }
  }

  sendGuestKick(action: P2PKickAction, power: number) {
    this.sendReliable({ t: 'kick', k: action, p: clampNum(power, 0.08, 1, 0.7) });
  }

  sendHostState(packet: HostStatePacket) {
    if (this.stateDc && this.stateDc.readyState === 'open') {
      try {
        this.stateDc.send(JSON.stringify(packet));
      } catch {
        // ignore
      }
    }
  }

  sendHostEvent(event: Omit<HostEventPacket, 't'>) {
    this.sendReliable({ t: 'evt', ...event });
  }

  sendPenaltiesSync(penalties: PenaltyState | null) {
    this.sendHostEvent({ kind: 'penalties', data: { penalties } });
  }

  private stopLocalStream() {
    if (this.localStream) {
      this.localStream.getTracks().forEach((t) => t.stop());
      this.localStream = null;
    }
  }

  private closePeerOnly() {
    if (this.disconnectTimer !== null) {
      window.clearTimeout(this.disconnectTimer);
      this.disconnectTimer = null;
    }
    this.pendingIceCandidates = [];
    this.isHostPeer = false;
    if (this.stateDc) {
      this.stateDc.close();
      this.stateDc = null;
    }
    if (this.reliableDc) {
      this.reliableDc.close();
      this.reliableDc = null;
    }
    if (this.pc) {
      this.pc.close();
      this.pc = null;
    }
    this.stopLocalStream();
    if (this.remoteAudio) {
      this.remoteAudio.srcObject = null;
    }
    this.latestHostState = null;
    this.guestKickQueue = [];
    this.hostEventQueue = [];
  }

  resetMatchP2P() {
    this.clearInviteTimeout();
    this.closePeerOnly();
    this.peerId = null;
    this.activeInviteId = null;
    this.setPresenceStatus('online');
    useP2PStore.getState().setState({
      role: 'none',
      connectionStatus: 'idle',
      outgoingTargetName: null,
      micEnabled: false,
      remoteAudioConnected: false,
      localReady: false,
      remoteReady: false,
    });
  }
}

export const p2pManager = new P2PManager();
