import React, { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, ArrowLeft, Play } from 'lucide-react';
import { getTeamById } from '../data/teams';
import { KitPreview3D } from '../components/KitPreview3D';
import { TeamCrest } from '../components/TeamCrest';
import { p2pManager, useP2PStore } from '../services/p2pManager';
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
  const p2pStatus = useP2PStore((s) => s.connectionStatus);
  const p2pRole = useP2PStore((s) => s.role);
  const isP2P = p2pStatus === 'connected';

  const homeTeam = getTeamById(homeTeamId);
  const awayTeam = getTeamById(awayTeamId);
  const homeKit = homeTeam.kits[homeKitIndex] ?? homeTeam.kits[0];
  const awayKit = awayTeam.kits[awayKitIndex] ?? awayTeam.kits[0];

  const cycleKit = (side: 'home' | 'away', dir: -1 | 1) => {
    if (isP2P && ((p2pRole === 'host' && side !== 'home') || (p2pRole === 'guest' && side !== 'away'))) {
      return;
    }
    audioManager.playMenuClick();
    if (side === 'home') {
      const next = (homeKitIndex + dir + 3) % 3;
      setHomeKit(next);
      if (isP2P && p2pRole === 'host') p2pManager.sendPrepUpdate('home', { kitIndex: next });
    } else {
      const next = (awayKitIndex + dir + 3) % 3;
      setAwayKit(next);
      if (isP2P && p2pRole === 'guest') p2pManager.sendPrepUpdate('away', { kitIndex: next });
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
        setScreen(isP2P ? 'TEAM_MANAGEMENT' : 'LOADING');
      } else if (e.code === 'Escape') {
        e.preventDefault();
        audioManager.playMenuClick();
        setScreen('TEAM_MANAGEMENT', 'TEAM_SELECT');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [focusedSide, homeKitIndex, awayKitIndex, isP2P, p2pRole]);

  const renderSide = (side: 'home' | 'away') => {
    const isHome = side === 'home';
    const team = isHome ? homeTeam : awayTeam;
    const kit = isHome ? homeKit : awayKit;
    const kitIdx = isHome ? homeKitIndex : awayKitIndex;
    const isFocused = focusedSide === side;

    return (
      <div
        onClick={() => setFocusedSide(side)}
        style={{
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 8,
          minHeight: 0,
          opacity: isFocused ? 1 : 0.78,
          transition: 'opacity 0.14s ease',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <TeamCrest team={team} size={32} />
          <span className="font-display" style={{ fontSize: 18 }}>{team.name}</span>
        </div>

        <div style={{ width: '100%', flex: 1, minHeight: 0 }}>
          <KitPreview3D kit={kit} />
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <button
            type="button"
            aria-label="Uniforme anterior"
            className="ui-pill"
            style={{ padding: 6 }}
            onClick={(e) => {
              e.stopPropagation();
              cycleKit(side, -1);
            }}
          >
            <ChevronLeft size={16} />
          </button>

          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <span style={{ width: 12, height: 12, borderRadius: '50%', background: kit.shirt, border: '1px solid #fff' }} />
            <span style={{ width: 12, height: 12, borderRadius: '50%', background: kit.shorts, border: '1px solid #fff' }} />
            <span style={{ width: 12, height: 12, borderRadius: '50%', background: kit.socks, border: '1px solid #fff' }} />
            <span style={{ fontSize: 12, color: '#e8b84b', fontWeight: 600, marginLeft: 4 }}>
              Uniforme {kitIdx + 1}
            </span>
          </div>

          <button
            type="button"
            aria-label="Próximo uniforme"
            className="ui-pill"
            style={{ padding: 6 }}
            onClick={(e) => {
              e.stopPropagation();
              cycleKit(side, 1);
            }}
          >
            <ChevronRight size={16} />
          </button>
        </div>
      </div>
    );
  };

  return (
    <div className="ui-backdrop" style={{ zIndex: 25, padding: '18px 28px' }}>
      <div style={{ textAlign: 'center' }}>
        <h2 className="font-display" style={{ fontSize: 22, color: '#fff', letterSpacing: 1 }}>
          UNIFORMES 3D
        </h2>
      </div>

      <div
        style={{
          flex: 1,
          display: 'grid',
          gridTemplateColumns: '1fr 1fr',
          gap: 16,
          minHeight: 0,
          margin: '8px 0',
        }}
      >
        {renderSide('home')}
        {renderSide('away')}
      </div>

      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <button
          className="ui-pill"
          onClick={() => {
            audioManager.playMenuClick();
            setScreen('TEAM_MANAGEMENT', 'TEAM_SELECT');
          }}
        >
          <ArrowLeft size={14} />
          <span>Voltar</span>
        </button>

        <button
          className="ui-pill ui-pill-green"
          onClick={() => {
            audioManager.playMenuConfirm();
            setScreen(isP2P ? 'TEAM_MANAGEMENT' : 'LOADING');
          }}
        >
          <Play size={14} />
          <span>Iniciar Partida</span>
        </button>
      </div>
    </div>
  );
};
