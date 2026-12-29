import React, { useEffect, useState } from 'react';
import { getTeamById } from '../data/teams';
import { audioManager } from '../components/AudioManager';
import { useGameStore } from '../store/gameStore';
import { useMatchStore } from '../store/matchStore';

export const PauseScreen: React.FC = () => {
  const setScreen = useGameStore((s) => s.setScreen);
  const returnScreen = useGameStore((s) => s.returnScreen);
  const setManagingSide = useGameStore((s) => s.setManagingSide);
  const bumpMatchNonce = useGameStore((s) => s.bumpMatchNonce);
  const homeTeamId = useGameStore((s) => s.homeTeamId);
  const awayTeamId = useGameStore((s) => s.awayTeamId);

  const activePlayScreen = returnScreen === 'TRAINING' ? 'TRAINING' : 'MATCH';

  const homeScore = useMatchStore((s) => s.homeScore);
  const awayScore = useMatchStore((s) => s.awayScore);

  const homeTeam = getTeamById(homeTeamId);
  const awayTeam = getTeamById(awayTeamId);

  const [focusedIdx, setFocusedIdx] = useState(0);

  const items = [
    {
      label: activePlayScreen === 'TRAINING' ? 'CONTINUAR TREINO' : 'CONTINUAR PARTIDA',
      action: () => {
        audioManager.playMenuConfirm();
        setScreen(activePlayScreen);
      },
    },
    {
      label: 'FORMAÇÃO / ESCALAÇÃO',
      action: () => {
        audioManager.playMenuClick();
        setManagingSide('home');
        setScreen('TEAM_MANAGEMENT', 'PAUSE');
      },
    },
    {
      label: activePlayScreen === 'TRAINING' ? 'REINICIAR TREINO' : 'REINICIAR PARTIDA',
      action: () => {
        audioManager.playMenuClick();
        bumpMatchNonce();
        setScreen(activePlayScreen);
      },
    },
    {
      label: 'OPÇÕES',
      action: () => {
        audioManager.playMenuClick();
        setScreen('OPTIONS', 'PAUSE');
      },
    },
    {
      label: 'SAIR PARA O MENU',
      action: () => {
        audioManager.playMenuClick();
        setScreen('MAIN_MENU');
      },
    },
  ];

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'ArrowUp' || e.code === 'KeyW') {
        e.preventDefault();
        audioManager.playMenuClick();
        setFocusedIdx((p) => (p - 1 + items.length) % items.length);
      } else if (e.code === 'ArrowDown' || e.code === 'KeyS') {
        e.preventDefault();
        audioManager.playMenuClick();
        setFocusedIdx((p) => (p + 1) % items.length);
      } else if (e.code === 'Enter') {
        e.preventDefault();
        items[focusedIdx].action();
      } else if (e.code === 'Escape' || e.code === 'KeyP') {
        e.preventDefault();
        audioManager.playMenuConfirm();
        setScreen(activePlayScreen);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [focusedIdx]);

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        width: '100vw',
        height: '100vh',
        overflow: 'hidden',
        zIndex: 30,
        background: 'rgba(2, 6, 20, 0.72)',
        backdropFilter: 'blur(2px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      {/* Classic PS2 Vertical Center Box */}
      <div
        className="ps2-panel animate-slide-up"
        style={{
          width: 'min(390px, 90vw)',
          padding: '24px 28px',
          display: 'flex',
          flexDirection: 'column',
          gap: 12,
        }}
      >
        <div style={{ textAlign: 'center', borderBottom: '1px solid rgba(56,189,248,0.4)', paddingBottom: 12 }}>
          <h2 className="font-display" style={{ fontSize: 30, color: '#facc15', letterSpacing: 2 }}>
            PAUSA
          </h2>
          <div className="font-display" style={{ fontSize: 16, color: '#fff', marginTop: 4 }}>
            {homeTeam.shortName} <span style={{ color: '#facc15' }}>{homeScore} x {awayScore}</span> {awayTeam.shortName}
          </div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 9, marginTop: 4 }}>
          {items.map((item, idx) => {
            const isFocused = focusedIdx === idx;
            return (
              <button
                key={item.label}
                className={`ps2-menu-btn ${isFocused ? 'ps2-menu-btn-active' : ''}`}
                style={{ padding: '10px 16px' }}
                onMouseEnter={() => setFocusedIdx(idx)}
                onClick={item.action}
              >
                <span className="font-display ps2-arrow-blink" style={{ width: 12, opacity: isFocused ? 1 : 0 }}>
                  &gt;
                </span>
                <span className="font-display" style={{ fontSize: 15 }}>
                  {item.label}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};
