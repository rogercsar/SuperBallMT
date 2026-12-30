import React, { useMemo, useState } from 'react';
import { Mic, MicOff, Search, Send, Users, X } from 'lucide-react';
import { getTeamById } from '../data/teams';
import { p2pManager, useP2PStore } from '../services/p2pManager';
import { useGameStore } from '../store/gameStore';
import { TeamCrest } from './TeamCrest';
import { audioManager } from './AudioManager';

interface P2PLobbyModalProps {
  onClose: () => void;
}

export const P2PLobbyModal: React.FC<P2PLobbyModalProps> = ({ onClose }) => {
  const currentProfile = useGameStore((s) => s.currentProfile);
  const onlinePeers = useP2PStore((s) => s.onlinePeers);
  const connectionStatus = useP2PStore((s) => s.connectionStatus);
  const outgoingTargetName = useP2PStore((s) => s.outgoingTargetName);
  const micEnabled = useP2PStore((s) => s.micEnabled);
  const errorMsg = useP2PStore((s) => s.errorMsg);

  const [query, setQuery] = useState('');

  const filteredPeers = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return onlinePeers;
    return onlinePeers.filter((p) => p.username.toLowerCase().includes(q));
  }, [onlinePeers, query]);

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 55,
        background: 'rgba(7, 24, 15, 0.78)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 16,
      }}
    >
      <div
        className="ui-surface ui-fade-up"
        style={{
          width: 'min(480px, 94vw)',
          maxHeight: '86vh',
          padding: '20px 22px',
          display: 'flex',
          flexDirection: 'column',
          gap: 14,
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <Users size={18} color="#e8b84b" />
            <span className="font-display" style={{ fontSize: 20, color: '#e8b84b' }}>
              DESAFIO ONLINE (P2P)
            </span>
          </div>
          <button
            className="ui-pill"
            aria-label="Fechar lobby P2P"
            style={{ padding: 6 }}
            onClick={() => {
              audioManager.playMenuClick();
              onClose();
            }}
          >
            <X size={15} />
          </button>
        </div>

        {/* Search & Mic */}
        <div style={{ display: 'flex', gap: 8 }}>
          <div style={{ position: 'relative', flex: 1 }}>
            <Search
              size={14}
              color="#aeb9ad"
              style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)' }}
            />
            <input
              type="text"
              placeholder="Pesquisar usuário online..."
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              style={{
                width: '100%',
                padding: '9px 12px 9px 34px',
                borderRadius: 9999,
                background: 'rgba(16, 41, 27, 0.78)',
                border: '1px solid rgba(255, 255, 255, 0.16)',
                color: '#fff',
                fontSize: 13,
                outline: 'none',
              }}
            />
          </div>

          <button
            className={`ui-pill ${micEnabled ? 'ui-pill-green' : ''}`}
            style={{ padding: '7px 14px', fontSize: 12 }}
            onClick={() => {
              audioManager.playMenuClick();
              p2pManager.toggleMic();
            }}
          >
            {micEnabled ? <Mic size={14} /> : <MicOff size={14} />}
            <span>{micEnabled ? 'Mic On' : 'Mic Off'}</span>
          </button>
        </div>

        {errorMsg && (
          <div style={{ fontSize: 12, color: '#fca5a5', textAlign: 'center' }}>{errorMsg}</div>
        )}

        {connectionStatus === 'inviting' && (
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 10 }}>
            <span style={{ fontSize: 12, color: '#e8b84b' }}>
              Aguardando {outgoingTargetName} aceitar o convite...
            </span>
            <button
              type="button"
              className="ui-pill ui-pill-red"
              style={{ padding: '4px 10px', fontSize: 11 }}
              onClick={() => {
                audioManager.playMenuClick();
                p2pManager.cancelInvite();
              }}
            >
              Cancelar
            </button>
          </div>
        )}
        {connectionStatus === 'connecting' && (
          <div style={{ fontSize: 12, color: '#258a55', textAlign: 'center' }}>
            Estabelecendo conexão P2P...
          </div>
        )}

        {/* Online Users List */}
        <div
          style={{
            flex: 1,
            minHeight: 160,
            maxHeight: 280,
            overflowY: 'auto',
            display: 'flex',
            flexDirection: 'column',
            gap: 6,
          }}
        >
          {filteredPeers.length === 0 ? (
            <div style={{ textAlign: 'center', color: '#aeb9ad', padding: 28, fontSize: 12 }}>
              {onlinePeers.length === 0
                ? 'Nenhum outro jogador online no lobby agora. Abra o jogo em outro celular/aba logado com outro usuário para testar!'
                : 'Nenhum usuário encontrado com esse apelido.'}
            </div>
          ) : (
            filteredPeers.map((peer) => {
              const team = getTeamById(peer.favoriteTeamId);
              return (
                <div
                  key={peer.userId}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    padding: '8px 10px',
                    borderBottom: '1px solid rgba(255,255,255,0.08)',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    <span
                      style={{
                        width: 8,
                        height: 8,
                        borderRadius: '50%',
                        background: peer.status === 'online' ? '#4bb878' : '#e8b84b',
                      }}
                    />
                    <TeamCrest team={team} size={26} />
                    <div>
                      <div className="font-display" style={{ fontSize: 14 }}>{peer.username}</div>
                      <div style={{ fontSize: 10, color: '#aeb9ad' }}>
                        {peer.status === 'online' ? 'Disponível' : 'Em partida'}
                      </div>
                    </div>
                  </div>

                  <button
                    className="ui-pill ui-pill-primary"
                    style={{ padding: '5px 12px', fontSize: 11 }}
                    disabled={connectionStatus === 'inviting' || connectionStatus === 'connecting'}
                    onClick={() => {
                      audioManager.playMenuConfirm();
                      p2pManager.sendInvite(peer.userId, peer.username);
                    }}
                  >
                    <Send size={12} />
                    <span>Convidar</span>
                  </button>
                </div>
              );
            })
          )}
        </div>

        <div style={{ fontSize: 11, color: '#839687', textAlign: 'center' }}>
          Seu usuário no lobby: <b style={{ color: '#d6d3c4' }}>{currentProfile?.username || 'Convidado'}</b>
        </div>
      </div>
    </div>
  );
};
