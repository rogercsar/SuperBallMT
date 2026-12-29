import React, { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, Check } from 'lucide-react';
import { getTeamById } from '../data/teams';
import { KitPreview3D } from '../components/KitPreview3D';
import { TeamCrest } from '../components/TeamCrest';
import { audioManager } from '../components/AudioManager';
import { useGameStore } from '../store/gameStore';

export const KitSelectScreen: React.FC = () => {
  const setScreen = useGameStore((s) => s.setScreen);
  const homeTeamId = useGameStore((s) => s.homeTeamId);
  const awayTeamId = useGameStore((s) => s.awayTeamId);
  const homeKitIndex = useGameStore((s) => s.homeKitIndex);
  const awayKitIndex = useGameStore((s) => s.awayKitIndex);
  const setHomeKit = useGameStore((s) => s.setHomeKit);
  const setAwayKit = useGameStore((s) => s.setAwayKit);

  const [focusedSide, setFocusedSide] = useState<'home' | 'away'>('home');

  const homeTeam = getTeamById(homeTeamId);
  const awayTeam = getTeamById(awayTeamId);
  const homeKit = homeTeam.kits[homeKitIndex] ?? homeTeam.kits[0];
  const awayKit = awayTeam.kits[awayKitIndex] ?? awayTeam.kits[0];

  const cycleKit = (side: 'home' | 'away', dir: -1 | 1) => {
    audioManager.playMenuClick();
    if (side === 'home') {
      setHomeKit((homeKitIndex + dir + 3) % 3);
    } else {
      setAwayKit((awayKitIndex + dir + 3) % 3);
    }
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'ArrowLeft' || e.code === 'KeyA') {
        e.preventDefault();
        cycleKit(focusedSide, -1);
      } else if (e.code === 'ArrowRight' || e.code === 'KeyD') {
        e.preventDefault();
        cycleKit(focusedSide, 1);
      } else if (e.code === 'Tab') {
        e.preventDefault();
        setFocusedSide((s) => (s === 'home' ? 'away' : 'home'));
      } else if (e.code === 'Enter') {
        e.preventDefault();
        audioManager.playMenuConfirm();
        setScreen('LOADING');
      } else if (e.code === 'Escape') {
        e.preventDefault();
        audioManager.playMenuClick();
        setScreen('TEAM_MANAGEMENT', 'TEAM_SELECT');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [focusedSide, homeKitIndex, awayKitIndex]);

  const renderSide = (side: 'home' | 'away') => {
    const isHome = side === 'home';
    const team = isHome ? homeTeam : awayTeam;
    const kit = isHome ? homeKit : awayKit;
    const kitIdx = isHome ? homeKitIndex : awayKitIndex;
    const isFocused = focusedSide === side;

    return (
      <div
        onClick={() => setFocusedSide(side)}
        className="ps2-panel"
        style={{
          padding: '14px 20px',
          borderColor: isFocused ? '#facc15' : 'rgba(56,189,248,0.4)',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          gap: 10,
          minHeight: 0,
        }}
      >
        {/* Top Crest + Name + Kit Arrows */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <TeamCrest team={team} size={42} />
            <div>
              <div style={{ fontSize: 10, color: isHome ? '#60a5fa' : '#4ade80', fontWeight: 800 }}>
                {isHome ? 'CASA (P1)' : 'VISITANTE (CPU)'}
              </div>
              <div className="font-display" style={{ fontSize: 18 }}>{team.name}</div>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <button
              className="bp-btn"
              style={{ padding: '6px 10px' }}
              onClick={(e) => {
                e.stopPropagation();
                cycleKit(side, -1);
              }}
            >
              <ChevronLeft size={16} />
            </button>
            <span className="font-display" style={{ fontSize: 12, color: '#facc15', minWidth: 110, textAlign: 'center' }}>
              UNIFORME {kitIdx + 1}
            </span>
            <button
              className="bp-btn"
              style={{ padding: '6px 10px' }}
              onClick={(e) => {
                e.stopPropagation();
                cycleKit(side, 1);
              }}
            >
              <ChevronRight size={16} />
            </button>
          </div>
        </div>

        {/* Center 3D Pedestal Stage */}
        <div style={{ flex: 1, minHeight: 0, display: 'flex', alignItems: 'center' }}>
          <KitPreview3D kit={kit} />
        </div>

        {/* Base Swatches (Camisa, Calção, Meião) + Confirm */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <span style={{ fontSize: 11, color: '#94a3b8' }}>CORES:</span>
            <div title="Camisa" style={{ width: 22, height: 22, background: kit.shirt, border: '2px solid #fff' }} />
            <div title="Calção" style={{ width: 22, height: 22, background: kit.shorts, border: '2px solid #fff' }} />
            <div title="Meião" style={{ width: 22, height: 22, background: kit.socks, border: '2px solid #fff' }} />
            <span style={{ fontSize: 12, color: '#e2e8f0', marginLeft: 4 }}>{kit.name}</span>
          </div>

          <button
            className="bp-btn bp-btn-green"
            style={{ padding: '7px 16px', fontSize: 12 }}
            onClick={(e) => {
              e.stopPropagation();
              audioManager.playMenuConfirm();
              setScreen('LOADING');
            }}
          >
            <Check size={15} />
            <span>CONFIRMAR</span>
          </button>
        </div>
      </div>
    );
  };

  return (
    <div className="ps2-backdrop" style={{ zIndex: 25 }}>
      <div className="ps2-top-bar">
        <span className="font-display" style={{ fontSize: 13, color: '#60a5fa' }}>CASA</span>
        <h2 className="font-display" style={{ fontSize: 21, color: '#facc15' }}>
          SELEÇÃO DE UNIFORMES 3D
        </h2>
        <span className="font-display" style={{ fontSize: 13, color: '#4ade80' }}>VISITANTE</span>
      </div>

      {/* 2 Vertical Halves */}
      <div
        style={{
          flex: 1,
          display: 'grid',
          gridTemplateColumns: '1fr 1fr',
          gap: 20,
          padding: '16px 28px',
          minHeight: 0,
        }}
      >
        {renderSide('home')}
        {renderSide('away')}
      </div>

      <div className="ps2-footer-bar">
        <div style={{ display: 'flex', gap: 22 }}>
          <span><b style={{ color: '#facc15' }}>←→ / A D</b> Trocar Uniforme</span>
          <span><b style={{ color: '#38bdf8' }}>TAB</b> Alternar Lado</span>
          <span><b style={{ color: '#22c55e' }}>ENTER</b> Iniciar Partida</span>
          <span><b style={{ color: '#ef4444' }}>ESC</b> Voltar</span>
        </div>
        <span style={{ color: '#94a3b8' }}>VESTIÁRIO 3D</span>
      </div>
    </div>
  );
};
