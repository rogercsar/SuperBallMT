import { create } from 'zustand';
import { RealtimeChannel } from '@supabase/supabase-js';
import { supabase } from '../lib/supabase';
import { useGameStore } from '../store/gameStore';
import { FormationId } from '../data/formations';
import { useMatchStore, MatchHalf } from '../store/matchStore';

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

export interface GuestInputPacket {
  t: 'in';
  u: number;
  l: number;
  s: boolean;
  k?: 'pass' | 'shoot' | 'cross' | 'lob_pass' | 'switch';
  p?: number;
}

export interface HostStatePacket {
  t: 'st';
  b: [number, number, number];
  hs: number;
  as: number;
  es: number;
  h: MatchHalf;
  p: [number, number, number, number][]; // [x, z, rotY, isMoving(0|1)]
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

const ICE_SERVERS: RTCConfiguration = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
  ],
};

class P2PManager {
  private channel: RealtimeChannel | null = null;
  private pc: RTCPeerConnection | null = null;
  private dc: RTCDataChannel | null = null;
  private localStream: MediaStream | null = null;
  private remoteAudio: HTMLAudioElement | null = null;
  private peerId: string | null = null;
  private activeInviteId: string | null = null;
  private selfId = '';
  private selfName = '';

  public latestGuestInput: GuestInputPacket = { t: 'in', u: 0, l: 0, s: false };
  public pendingGuestKick: { type: 'pass' | 'shoot' | 'cross' | 'lob_pass' | 'switch'; power: number } | null = null;
  public latestHostState: HostStatePacket | null = null;

  connectLobby(userId: string, username: string, favoriteTeamId: string) {
    if (!userId || (this.channel && this.selfId === userId)) return;
    this.disconnectLobby();

    this.selfId = userId;
    this.selfName = username;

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
            username: first.username || 'Jogador',
            favoriteTeamId: first.favoriteTeamId || 'coxipo',
            status: first.status || 'online',
          });
        }
      }
      useP2PStore.getState().setState({ onlinePeers: peers });
    });

    ch.on('broadcast', { event: 'invite' }, ({ payload }) => {
      if (payload?.toId !== this.selfId) return;
      useP2PStore.getState().setState({
        incomingInvite: {
          inviteId: payload.inviteId,
          fromId: payload.fromId,
          fromName: payload.fromName,
          homeTeamId: payload.homeTeamId,
          awayTeamId: payload.awayTeamId,
        },
      });
    });

    ch.on('broadcast', { event: 'invite_response' }, async ({ payload }) => {
      if (payload?.toId !== this.selfId || payload?.inviteId !== this.activeInviteId) return;
      if (!payload.accepted) {
        useP2PStore.getState().setState({
          connectionStatus: 'error',
          outgoingTargetName: null,
          errorMsg: `${payload.fromName || 'Adversário'} recusou o desafio.`,
        });
        return;
      }

      // Host creates WebRTC Offer
      this.peerId = payload.fromId;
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

  disconnectLobby() {
    if (this.channel) {
      supabase.removeChannel(this.channel);
      this.channel = null;
    }
  }

  sendInvite(targetUserId: string, targetUsername: string) {
    if (!this.channel || !this.selfId) return;
    const game = useGameStore.getState();
    const inviteId = `inv-${Date.now()}`;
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

    const pc = new RTCPeerConnection(ICE_SERVERS);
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
      const stream = e.streams[0];
      if (!stream) return;
      if (!this.remoteAudio) {
        this.remoteAudio = new Audio();
        this.remoteAudio.autoplay = true;
      }
      this.remoteAudio.srcObject = stream;
      this.remoteAudio.play().catch(() => {});
      useP2PStore.getState().setState({ remoteAudioConnected: true });
    };

    if (isHost) {
      const dc = pc.createDataChannel('superball', { ordered: false, maxRetransmits: 0 });
      this.setupDataChannel(dc);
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
    } else {
      pc.ondatachannel = (e) => {
        this.setupDataChannel(e.channel);
      };
    }
  }

  private setupDataChannel(dc: RTCDataChannel) {
    this.dc = dc;
    dc.onopen = () => {
      useP2PStore.getState().setState({
        connectionStatus: 'connected',
        outgoingTargetName: null,
        localReady: false,
        remoteReady: false,
        errorMsg: null,
      });
      const game = useGameStore.getState();
      game.setMatchMode('1P_2P');
      // Both Host and Guest enter Team Select so Guest can customize team, formation, and kit!
      game.setScreen('TEAM_SELECT', 'MAIN_MENU');
    };

    dc.onmessage = (e) => {
      try {
        const msg = JSON.parse(e.data);
        if (msg.t === 'in') {
          this.latestGuestInput = msg as GuestInputPacket;
          if (msg.k) {
            this.pendingGuestKick = { type: msg.k, power: msg.p ?? 0.6 };
          }
        } else if (msg.t === 'st') {
          this.latestHostState = msg as HostStatePacket;
        } else if (msg.t === 'prep') {
          const game = useGameStore.getState();
          if (msg.side === 'home') {
            if (msg.teamId) game.selectHomeTeam(msg.teamId);
            if (typeof msg.kitIndex === 'number') game.setHomeKit(msg.kitIndex);
            if (msg.formation) game.setFormation('home', msg.formation as FormationId);
          } else if (msg.side === 'away') {
            if (msg.teamId) game.selectAwayTeam(msg.teamId);
            if (typeof msg.kitIndex === 'number') game.setAwayKit(msg.kitIndex);
            if (msg.formation) game.setFormation('away', msg.formation as FormationId);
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
      this.resetMatchP2P();
    };
  }

  private async handleSignal(signal: { type: string; sdp?: RTCSessionDescriptionInit; candidate?: RTCIceCandidateInit }) {
    if (!this.pc) return;
    if (signal.type === 'sdp' && signal.sdp) {
      await this.pc.setRemoteDescription(new RTCSessionDescription(signal.sdp));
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
      await this.pc.addIceCandidate(new RTCIceCandidate(signal.candidate)).catch(() => {});
    }
  }

  async toggleMic(): Promise<boolean> {
    const store = useP2PStore.getState();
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
      }
      store.setState({ micEnabled: true, errorMsg: null });
      return true;
    } catch {
      store.setState({ micEnabled: false, errorMsg: 'Permissão de microfone negada.' });
      return false;
    }
  }

  sendPrepUpdate(side: 'home' | 'away', data: { teamId?: string; kitIndex?: number; formation?: FormationId }) {
    if (this.dc && this.dc.readyState === 'open') {
      try {
        this.dc.send(JSON.stringify({ t: 'prep', side, ...data }));
      } catch {}
    }
  }

  setLocalReady(ready: boolean) {
    useP2PStore.getState().setState({ localReady: ready });
    if (this.dc && this.dc.readyState === 'open') {
      try {
        this.dc.send(JSON.stringify({ t: 'ready', ready }));
      } catch {}
    }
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
    if (this.dc && this.dc.readyState === 'open') {
      try {
        this.dc.send(JSON.stringify(packet));
      } catch {}
    }
  }

  sendHostState(packet: HostStatePacket) {
    if (this.dc && this.dc.readyState === 'open') {
      try {
        this.dc.send(JSON.stringify(packet));
      } catch {}
    }
  }

  private closePeerOnly() {
    if (this.dc) {
      this.dc.close();
      this.dc = null;
    }
    if (this.pc) {
      this.pc.close();
      this.pc = null;
    }
    this.latestHostState = null;
    this.pendingGuestKick = null;
  }

  resetMatchP2P() {
    this.closePeerOnly();
    useP2PStore.getState().setState({
      role: 'none',
      connectionStatus: 'idle',
      outgoingTargetName: null,
      remoteAudioConnected: false,
      localReady: false,
      remoteReady: false,
    });
  }
}

export const p2pManager = new P2PManager();
