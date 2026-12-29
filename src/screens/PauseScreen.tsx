import React, { useEffect, useState } from 'react';
import { Play, RotateCcw, Users, Settings, LogOut } from 'lucide-react';
import { getTeamById } from '../data/teams';
import { TeamCrest } from '../components/TeamCrest';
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
  const elapsedSeconds = useMatchStore((s) => s.elapsedSeconds);
  const half = useMatchStore((s) => s.half);

  const homeTeam = getTeamById(homeTeamId);
  const awayTeam = getTeamById(awayTeamId);

  const mins = Math.floor(elapsedSeconds / 60);
  const secs = Math.floor(elapsedSeconds % 60);
  const timeStr = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;

  const [focusedIdx, setFocusedIdx] = useState(0);

  const items = [
    {
      label: activePlayScreen === 'TRAINING' ? 'CONTINUAR TREINO' : 'CONTINUAR PARTIDA',
      Icon: Play,
      highlight: true,
      action: () => {
        audioManager.playMenuConfirm();
        setScreen(activePlayScreen);
      },
    },
    {
      label: 'FORMAÇÃO / ESCALAÇÃO',
      Icon: Users,
      action: () => {
        audioManager.playMenuClick();
        setManagingSide('home');
        setScreen('TEAM_MANAGEMENT', 'PAUSE');
      },
    },
    {
      label: activePlayScreen === 'TRAINING' ? 'REINICIAR TREINO' : 'REINICIAR PARTIDA',
      Icon: RotateCcw,
      action: () => {
        audioManager.playMenuClick();
        bumpMatchNonce();
        setScreen(activePlayScreen);
      },
    },
    {
      label: 'OPÇÕES',
      Icon: Settings,
      action: () => {
        audioManager.playMenuClick();
        setScreen('OPTIONS', 'PAUSE');
      },
    },
    {
      label: 'SAIR PARA O MENU',
      Icon: LogOut,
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
        background: 'radial-gradient(circle at center, rgba(5,18,45,0.72), rgba(2,6,18,0.88))',
        backdropFilter: 'blur(4px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 16,
      }}
    >
      <div
        className="ps2-panel animate-slide-up"
        style={{
          width: 'min(420px, 94vw)',
          padding: '20px 24px',
          display: 'flex',
          flexDirection: 'column',
          gap: 14,
          borderColor: 'rgba(250, 204, 21, 0.7)',
        }}
      >
        {/* Top Pause Header + Crests & Live Score */}
        <div
          style={{
            borderBottom: '1.5px solid rgba(56,189,248,0.4)',
            paddingBottom: 12,
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: 10,
          }}
        >
          <div
            style={{
              background: 'linear-gradient(90deg, #ca8a04, #facc15, #f97316)',
              color: '#020617',
              padding: '3px 22px',
              transform: 'skewX(-12deg)',
              fontSize: 13,
              fontWeight: 900,
            }}
          >
            <span className="font-display" style={{ display: 'inline-block', transform: 'skewX(12deg)', textShadow: 'none' }}>
              JOGO PAUSADO • {activePlayScreen === 'TRAINING' ? 'TREINO' : `${half}ºT ${timeStr}`}
            </span>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 16, width: '100%' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <TeamCrest team={homeTeam} size={36} />
              <span className="font-display" style={{ fontSize: 15, color: '#fff' }}>{homeTeam.shortName}</span>
            </div>

            <div
              className="font-display"
              style={{
                background: '#020617',
                border: '1.5px solid #38bdf8',
                padding: '4px 14px',
                fontSize: 22,
                color: '#facc15',
                transform: 'skewX(-10deg)',
              }}
            >
              <span style={{ display: 'inline-block', transform: 'skewX(10deg)' }}>
                {homeScore} x {awayScore}
              </span>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <span className="font-display" style={{ fontSize: 15, color: '#fff' }}>{awayTeam.shortName}</span>
              <TeamCrest team={awayTeam} size={36} />
            </div>
          </div>
        </div>

        {/* Vertical Skewed Buttons */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {items.map((item, idx) => {
            const isFocused = focusedIdx === idx;
            const Icon = item.Icon;
            return (
              <button
                key={item.label}
                className={`ps2-menu-btn ${isFocused ? 'ps2-menu-btn-active' : ''}`}
                style={{
                  padding: '9px 14px',
                  borderLeftColor: item.highlight && !isFocused ? '#22c55e' : undefined,
                }}
                onMouseEnter={() => setFocusedIdx(idx)}
                onClick={item.action}
              >
                <span className="font-display ps2-arrow-blink" style={{ width: 12, opacity: isFocused ? 1 : 0 }}>
                  &gt;
                </span>
                <Icon size={16} />
                <span className="font-display" style={{ fontSize: 14 }}>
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
