import React, { useEffect, useState } from 'react';
import { Play, Trophy, Dumbbell, Settings, LogOut, User, LucideIcon } from 'lucide-react';
import { audioManager } from '../components/AudioManager';
import { loginOrCreateProfile, syncTeamsToSupabase } from '../services/database';
import { useGameStore } from '../store/gameStore';

interface MenuEntry {
  id: 'amistoso' | 'copa' | 'treino' | 'opcoes' | 'sair';
  label: string;
  title: string;
  description: string;
  badge: string;
  Icon: LucideIcon;
  action: () => void;
}

export const MainMenuScreen: React.FC = () => {
  const setScreen = useGameStore((s) => s.setScreen);
  const currentProfile = useGameStore((s) => s.currentProfile);
  const setCurrentProfile = useGameStore((s) => s.setCurrentProfile);

  const [focusedIdx, setFocusedIdx] = useState(0);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);
  const [showProfileModal, setShowProfileModal] = useState(false);
  const [usernameInput, setUsernameInput] = useState('');
  const [isCompactViewport, setIsCompactViewport] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth <= 860 || 'ontouchstart' in window : false
  );

  useEffect(() => {
    syncTeamsToSupabase();
    const onResize = () => {
      setIsCompactViewport(window.innerWidth <= 860 || 'ontouchstart' in window);
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const entries: MenuEntry[] = [
    {
      id: 'amistoso',
      label: 'AMISTOSO',
      title: 'PARTIDA AMISTOSA',
      description:
        'Escolha entre as equipes amadoras de Mato Grosso, defina tática e uniformes e entre em campo imediatamente.',
      badge: '1P VS CPU',
      Icon: Play,
      action: () => {
        audioManager.playMenuConfirm();
        setScreen('TEAM_SELECT');
      },
    },
    {
      id: 'copa',
      label: 'COPA MATO GROSSO',
      title: 'COPA MATO GROSSO DE VÁRZEA',
      description:
        'Selecione seu clube e dispute o torneio estadual mata-mata contra os campeões municipais de MT.',
      badge: 'CAMPEONATO',
      Icon: Trophy,
      action: () => {
        audioManager.playMenuConfirm();
        setScreen('COPA_MT');
      },
    },
    {
      id: 'treino',
      label: 'TREINO',
      title: 'TREINO LIVRE EM CAMPO',
      description:
        'Entre direto no gramado para testar passes, finalizações, dribles e troca de jogador sem esperar.',
      badge: 'PRÁTICA',
      Icon: Dumbbell,
      action: () => {
        audioManager.playMenuConfirm();
        useGameStore.getState().bumpMatchNonce();
        setScreen('TRAINING');
      },
    },
    {
      id: 'opcoes',
      label: 'OPÇÕES',
      title: 'CONFIGURAÇÕES DO SISTEMA',
      description:
        'Ajuste volumes de áudio, qualidade gráfica 3D, duração das partidas, nível da CPU e controles.',
      badge: 'SISTEMA',
      Icon: Settings,
      action: () => {
        audioManager.playMenuClick();
        setScreen('OPTIONS', 'MAIN_MENU');
      },
    },
    {
      id: 'sair',
      label: 'SAIR',
      title: window.electronAPI?.isElectron ? 'ENCERRAR JOGO' : 'CRÉDITOS & VERSÃO',
      description: window.electronAPI?.isElectron
        ? 'Fecha o aplicativo Superball MT com segurança.'
        : '© 2026 KODEI SISTEMAS - Superball MT Edição Mato Grosso. Pressione ESC para voltar à tela de Start.',
      badge: 'SISTEMA',
      Icon: LogOut,
      action: () => {
        audioManager.playMenuClick();
        if (window.electronAPI?.isElectron) {
          window.electronAPI.quitApp();
        } else {
          setInfoMsg('© 2026 KODEI SISTEMAS • Superball MT v1.0');
        }
      },
    },
  ];

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (showProfileModal) {
        if (e.code === 'Escape') setShowProfileModal(false);
        return;
      }
      if (e.code === 'ArrowUp' || e.code === 'KeyW') {
        e.preventDefault();
        audioManager.playMenuClick();
        setFocusedIdx((prev) => (prev - 1 + entries.length) % entries.length);
      } else if (e.code === 'ArrowDown' || e.code === 'KeyS') {
        e.preventDefault();
        audioManager.playMenuClick();
        setFocusedIdx((prev) => (prev + 1) % entries.length);
      } else if (e.code === 'Enter' || e.code === 'Space') {
        e.preventDefault();
        entries[focusedIdx].action();
      } else if (e.code === 'Escape') {
        e.preventDefault();
        audioManager.playMenuClick();
        setScreen('TITLE');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [focusedIdx, showProfileModal]);

  const activeEntry = entries[focusedIdx];
  const ActiveIcon = activeEntry.Icon;

  return (
    <div className="ps2-backdrop" style={{ zIndex: 25 }}>
      {/* Top Bar */}
      <div className="ps2-top-bar" style={{ padding: '0 18px', height: 46 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <span
            className="font-display"
            style={{
              background: 'linear-gradient(90deg, #facc15, #f97316)',
              color: '#020617',
              padding: '2px 10px',
              fontSize: 11,
              transform: 'skewX(-10deg)',
              textShadow: 'none',
            }}
          >
            <span style={{ display: 'inline-block', transform: 'skewX(10deg)' }}>SUPERBALL MT</span>
          </span>
          {!isCompactViewport && (
            <h2 className="font-display" style={{ fontSize: 18, color: '#fff' }}>
              MENU PRINCIPAL
            </h2>
          )}
        </div>

        <button
          onClick={() => {
            audioManager.playMenuClick();
            setShowProfileModal(true);
          }}
          className="bp-btn"
          style={{ padding: '5px 14px', fontSize: 12 }}
        >
          <User size={15} />
          <span>
            {currentProfile
              ? `${currentProfile.username} (${currentProfile.wins}V • ${currentProfile.goals_scored}G)`
              : 'ENTRAR / PERFIL'}
          </span>
        </button>
      </div>

      {showProfileModal && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 50,
            background: 'rgba(2,6,23,0.78)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <div className="ps2-panel" style={{ width: 380, padding: 24, display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div className="font-display" style={{ fontSize: 20, color: '#facc15' }}>
              PERFIL DO JOGADOR (SUPABASE)
            </div>
            <input
              type="text"
              placeholder="Seu apelido (ex: Cuiabano10)"
              value={usernameInput}
              onChange={(e) => setUsernameInput(e.target.value)}
              style={{
                padding: '10px 12px',
                background: '#020617',
                border: '1.5px solid #38bdf8',
                color: '#fff',
                fontSize: 14,
                outline: 'none',
              }}
            />
            <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end' }}>
              <button className="bp-btn" onClick={() => setShowProfileModal(false)}>
                <span>CANCELAR</span>
              </button>
              <button
                className="bp-btn bp-btn-green"
                onClick={async () => {
                  const prof = await loginOrCreateProfile(usernameInput);
                  if (prof) setCurrentProfile(prof);
                  setShowProfileModal(false);
                }}
              >
                <span>SALVAR / ENTRAR</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Compact Center Content */}
      <div
        style={{
          flex: 1,
          display: 'grid',
          gridTemplateColumns: isCompactViewport ? 'minmax(240px, 340px)' : '290px 1fr',
          justifyContent: 'center',
          gap: 28,
          padding: isCompactViewport ? '12px 20px' : '18px 40px',
          alignItems: 'center',
          maxWidth: 960,
          width: '100%',
          margin: '0 auto',
          minHeight: 0,
        }}
      >
        {/* Compact Vertical Menu */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {entries.map((item, idx) => {
            const isActive = idx === focusedIdx;
            const Icon = item.Icon;
            return (
              <button
                key={item.id}
                className={`ps2-menu-btn ${isActive ? 'ps2-menu-btn-active' : ''}`}
                style={{ padding: '9px 16px' }}
                onMouseEnter={() => setFocusedIdx(idx)}
                onClick={item.action}
              >
                <span
                  className="font-display ps2-arrow-blink"
                  style={{ width: 12, fontSize: 14, opacity: isActive ? 1 : 0 }}
                >
                  &gt;
                </span>
                <Icon size={17} />
                <span className="font-display" style={{ fontSize: 15, letterSpacing: 1 }}>
                  {item.label}
                </span>
              </button>
            );
          })}
        </div>

        {/* Right Compact Mode Card (hidden on mobile/compact viewports) */}
        {!isCompactViewport && (
          <div
            className="ps2-panel animate-slide-up"
            style={{
              padding: '22px 26px',
              minHeight: 210,
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'space-between',
              position: 'relative',
              overflow: 'hidden',
            }}
          >
            <div
              style={{
                position: 'absolute',
                right: -12,
                bottom: -16,
                opacity: 0.08,
                color: '#38bdf8',
                pointerEvents: 'none',
              }}
            >
              <ActiveIcon size={150} />
            </div>

            <div>
              <span
                className="font-display"
                style={{
                  background: '#38bdf8',
                  color: '#020617',
                  padding: '2px 10px',
                  fontSize: 10,
                  textShadow: 'none',
                  display: 'inline-block',
                  marginBottom: 10,
                }}
              >
                {activeEntry.badge}
              </span>

              <h3 className="font-display" style={{ fontSize: 22, color: '#facc15', lineHeight: 1.1 }}>
                {activeEntry.title}
              </h3>

              <p style={{ fontSize: 13, color: '#e2e8f0', lineHeight: 1.5, marginTop: 8 }}>
                {activeEntry.description}
              </p>
            </div>

            {infoMsg && (
              <div
                style={{
                  marginTop: 10,
                  padding: '6px 10px',
                  background: 'rgba(250, 204, 21, 0.16)',
                  border: '1px solid #facc15',
                  fontSize: 11,
                  color: '#fef08a',
                }}
              >
                {infoMsg}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Console Footer Bar (Desktop only - hidden on mobile) */}
      {!isCompactViewport && (
        <div className="ps2-footer-bar">
          <div style={{ display: 'flex', gap: 22 }}>
            <span><b style={{ color: '#facc15' }}>↑↓</b> Navegar</span>
            <span><b style={{ color: '#22c55e' }}>ENTER</b> Confirmar</span>
            <span><b style={{ color: '#ef4444' }}>ESC</b> Voltar</span>
          </div>
          <span style={{ color: '#94a3b8' }}>© 2026 KODEI SISTEMAS</span>
        </div>
      )}
    </div>
  );
};
