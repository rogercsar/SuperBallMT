import React, { useEffect, useState } from 'react';
import { Play, Trophy, Dumbbell, Settings, LogOut, User, LucideIcon } from 'lucide-react';
import { audioManager } from '../components/AudioManager';
import { loginOrCreateProfile, syncTeamsToSupabase } from '../services/database';
import { useGameStore } from '../store/gameStore';

interface MenuEntry {
  id: 'amistoso' | 'copa' | 'treino' | 'opcoes' | 'sair';
  label: string;
  subtitle: string;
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

  useEffect(() => {
    syncTeamsToSupabase();
  }, []);

  const entries: MenuEntry[] = [
    {
      id: 'amistoso',
      label: 'AMISTOSO',
      subtitle: 'Partida rápida 1P vs CPU ou 1P vs 2P',
      Icon: Play,
      action: () => {
        audioManager.playMenuConfirm();
        setScreen('TEAM_SELECT');
      },
    },
    {
      id: 'copa',
      label: 'COPA MATO GROSSO',
      subtitle: 'Torneio mata-mata com os clubes de MT',
      Icon: Trophy,
      action: () => {
        audioManager.playMenuConfirm();
        setScreen('COPA_MT');
      },
    },
    {
      id: 'treino',
      label: 'TREINO',
      subtitle: 'Pratique chutes, passes e dribles livremente',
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
      subtitle: 'Áudio, rádios online, câmera e controles',
      Icon: Settings,
      action: () => {
        audioManager.playMenuClick();
        setScreen('OPTIONS', 'MAIN_MENU');
      },
    },
    {
      id: 'sair',
      label: 'SAIR',
      subtitle: 'Encerrar sessão ou fechar o jogo',
      Icon: LogOut,
      action: () => {
        audioManager.playMenuClick();
        if (window.electronAPI?.isElectron) {
          window.electronAPI.quitApp();
        } else {
          audioManager.stopRadio();
          setCurrentProfile(null);
          setScreen('AUTH');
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

  return (
    <div className="ui-backdrop-left" style={{ zIndex: 25, padding: '24px 36px' }}>
      {/* Clean Floating Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <div className="font-display" style={{ fontSize: 26, color: '#fff', letterSpacing: 1 }}>
          SUPERBALL <span style={{ color: '#facc15' }}>MT</span>
        </div>

        <button
          onClick={() => {
            audioManager.playMenuClick();
            setShowProfileModal(true);
          }}
          className="ui-pill"
        >
          <User size={14} color="#facc15" />
          <span className="tabular">
            {currentProfile
              ? `${currentProfile.username} • ${currentProfile.wins}V ${currentProfile.goals_scored}G`
              : 'Perfil'}
          </span>
        </button>
      </div>

      {/* Left-Aligned Floating Text Menu (No heavy boxes) */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 6, maxWidth: 340 }}>
        {entries.map((item, idx) => {
          const isActive = idx === focusedIdx;
          const Icon = item.Icon;
          return (
            <button
              key={item.id}
              className={`ui-nav-item ${isActive ? 'ui-nav-item-active' : ''}`}
              onMouseEnter={() => setFocusedIdx(idx)}
              onClick={item.action}
            >
              <div
                style={{
                  width: 3,
                  height: 22,
                  borderRadius: 99,
                  background: isActive ? '#facc15' : 'transparent',
                }}
              />
              <Icon size={20} />
              <div>
                <div className="font-display" style={{ fontSize: 24, lineHeight: 1 }}>
                  {item.label}
                </div>
                {isActive && (
                  <div style={{ fontSize: 11, color: '#cbd5e1', marginTop: 2 }}>{item.subtitle}</div>
                )}
              </div>
            </button>
          );
        })}

        {infoMsg && <div style={{ fontSize: 12, color: '#facc15', marginLeft: 18, marginTop: 6 }}>{infoMsg}</div>}
      </div>

      <div style={{ fontSize: 11, color: 'rgba(255,255,255,0.4)' }}>
        EDIÇÃO MATO GROSSO
      </div>

      {showProfileModal && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 50,
            background: 'rgba(2,6,23,0.72)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <div className="ui-surface" style={{ width: 340, padding: 20, display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div className="font-display" style={{ fontSize: 20, color: '#facc15' }}>
              Trocar Perfil
            </div>
            <input
              type="text"
              placeholder="Apelido"
              value={usernameInput}
              onChange={(e) => setUsernameInput(e.target.value)}
              style={{
                padding: '9px 12px',
                borderRadius: 10,
                background: 'rgba(15,23,42,0.8)',
                border: '1px solid rgba(255,255,255,0.16)',
                color: '#fff',
                fontSize: 13,
                outline: 'none',
              }}
            />
            <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
              <button className="ui-pill" onClick={() => setShowProfileModal(false)}>
                Cancelar
              </button>
              <button
                className="ui-pill ui-pill-green"
                onClick={async () => {
                  const prof = await loginOrCreateProfile(usernameInput);
                  if (prof) setCurrentProfile(prof);
                  setShowProfileModal(false);
                }}
              >
                Salvar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
