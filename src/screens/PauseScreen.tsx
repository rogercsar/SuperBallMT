import React, { useEffect, useState } from 'react';
import { Play, RotateCcw, Users, Settings, LogOut } from 'lucide-react';
import { getTeamById } from '../data/teams';
import { getTrainingChallengeById, getTrainingDrillLabel } from '../data/trainingModes';
import { TeamCrest } from '../components/TeamCrest';
import { audioManager } from '../components/AudioManager';
import { p2pManager } from '../services/p2pManager';
import { useGameStore } from '../store/gameStore';
import { useMatchStore } from '../store/matchStore';

export const PauseScreen: React.FC = () => {
  const setScreen = useGameStore((s) => s.setScreen);
  const activePlayScreen = useGameStore((s) => s.activePlayScreen);
  const setManagingSide = useGameStore((s) => s.setManagingSide);
  const bumpMatchNonce = useGameStore((s) => s.bumpMatchNonce);
  const homeTeamId = useGameStore((s) => s.homeTeamId);
  const awayTeamId = useGameStore((s) => s.awayTeamId);
  const trainingConfig = useGameStore((s) => s.trainingConfig);
  const activeChallenge = getTrainingChallengeById(trainingConfig.careerStageId);
  const trainingPauseLabel = activeChallenge
    ? activeChallenge.title.toUpperCase()
    : getTrainingDrillLabel(trainingConfig.drill);

  const homeScore = useMatchStore((s) => s.homeScore);
  const awayScore = useMatchStore((s) => s.awayScore);
  const elapsedSeconds = useMatchStore((s) => s.elapsedSeconds);
  const half = useMatchStore((s) => s.half);

  const homeTeam = getTeamById(homeTeamId);
  const awayTeam = getTeamById(awayTeamId);

  const mins = Math.floor(elapsedSeconds / 60);
  const secs = Math.floor(elapsedSeconds % 60);
  const timeStr = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  const halfLabel =
    half === 'PEN'
      ? 'PÊNALTIS'
      : half === 3
        ? `PRO1 ${timeStr}`
        : half === 4
          ? `PRO2 ${timeStr}`
          : `${half}ºT ${timeStr}`;

  const [focusedIdx, setFocusedIdx] = useState(0);

  const items = [
    {
      label: activePlayScreen === 'TRAINING' ? 'CONTINUAR TREINO' : 'CONTINUAR PARTIDA',
      Icon: Play,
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
      label: activePlayScreen === 'TRAINING' ? 'TROCAR TREINO' : 'SAIR PARA O MENU',
      Icon: LogOut,
      action: () => {
        audioManager.playMenuClick();
        p2pManager.resetMatchP2P();
        setScreen(activePlayScreen === 'TRAINING' ? 'TRAINING_SELECT' : 'MAIN_MENU');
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
  }, [focusedIdx, activePlayScreen, items.length]);

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 30,
        background: 'rgba(7, 24, 15, 0.72)',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 24,
        padding: 20,
      }}
    >
      {/* Clean Floating Score Header */}
      <div style={{ textAlign: 'center' }}>
        <div style={{ fontSize: 11, color: '#aeb9ad', letterSpacing: 2, marginBottom: 8 }}>
          PAUSA • {activePlayScreen === 'TRAINING' ? trainingPauseLabel : halfLabel}
        </div>
        {activePlayScreen === 'TRAINING' ? (
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 12 }}>
            <TeamCrest team={homeTeam} size={34} />
            <span className="font-display" style={{ fontSize: 26, color: '#e8b84b' }}>
              {homeTeam.name}
            </span>
          </div>
        ) : (
          <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
            <TeamCrest team={homeTeam} size={34} />
            <span className="font-display tabular" style={{ fontSize: 28, color: '#e8b84b' }}>
              {homeTeam.shortName} {homeScore} - {awayScore} {awayTeam.shortName}
            </span>
            <TeamCrest team={awayTeam} size={34} />
          </div>
        )}
      </div>

      {/* Clean Centered Borderless Text Menu */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 6, width: 'min(300px, 85vw)' }}>
        {items.map((item, idx) => {
          const isFocused = focusedIdx === idx;
          const Icon = item.Icon;
          return (
            <button
              key={item.label}
              className={`ui-nav-item ${isFocused ? 'ui-nav-item-active' : ''}`}
              style={{ justifyContent: 'center' }}
              onMouseEnter={() => setFocusedIdx(idx)}
              onClick={item.action}
            >
              <Icon size={17} />
              <span className="font-display" style={{ fontSize: 20 }}>
                {item.label}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
};
