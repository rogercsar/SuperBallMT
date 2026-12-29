import React, { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, ArrowLeft, ArrowRight, Wifi } from 'lucide-react';
import { SKY_OPTIONS, getSkyById } from '../data/skys';
import { MT_TEAMS, TeamData, getTeamById } from '../data/teams';
import { TeamCrest } from '../components/TeamCrest';
import { P2PLobbyModal } from '../components/P2PLobbyModal';
import { p2pManager, useP2PStore } from '../services/p2pManager';
import { audioManager } from '../components/AudioManager';
import { useGameStore } from '../store/gameStore';

const ThinStat: React.FC<{ label: string; value: number; color: string }> = ({ label, value, color }) => (
  <div style={{ display: 'flex', alignItems: 'center', gap: 6, width: '100%', maxWidth: 160 }}>
    <span style={{ fontSize: 10, color: '#94a3b8', width: 26, fontWeight: 600 }}>{label}</span>
    <div style={{ flex: 1, height: 3, background: 'rgba(255,255,255,0.14)', borderRadius: 99, overflow: 'hidden' }}>
      <div style={{ width: `${(value / 5) * 100}%`, height: '100%', background: color, borderRadius: 99 }} />
    </div>
  </div>
);

export const TeamSelectScreen: React.FC = () => {
  const setScreen = useGameStore((s) => s.setScreen);
  const matchMode = useGameStore((s) => s.matchMode);
  const setMatchMode = useGameStore((s) => s.setMatchMode);
  const homeTeamId = useGameStore((s) => s.homeTeamId);
  const awayTeamId = useGameStore((s) => s.awayTeamId);
  const selectHomeTeam = useGameStore((s) => s.selectHomeTeam);
  const selectAwayTeam = useGameStore((s) => s.selectAwayTeam);
  const skyId = useGameStore((s) => s.options.skyId);
  const updateOptions = useGameStore((s) => s.updateOptions);

  const [activeSide, setActiveSide] = useState<'home' | 'away'>('home');
  const [showP2PLobby, setShowP2PLobby] = useState(false);
  const p2pStatus = useP2PStore((s) => s.connectionStatus);
  const p2pRole = useP2PStore((s) => s.role);
  const isP2P = p2pStatus === 'connected';
  const currentSky = getSkyById(skyId);

  useEffect(() => {
    if (isP2P) {
      setShowP2PLobby(false);
      setActiveSide(p2pRole === 'guest' ? 'away' : 'home');
    }
  }, [isP2P, p2pRole]);

  const homeTeam = getTeamById(homeTeamId);
  const awayTeam = getTeamById(awayTeamId);

  const cycleTeam = (side: 'home' | 'away', dir: -1 | 1) => {
    if (isP2P && ((p2pRole === 'host' && side !== 'home') || (p2pRole === 'guest' && side !== 'away'))) {
      return;
    }
    audioManager.playMenuClick();
    const curId = side === 'home' ? homeTeamId : awayTeamId;
    const idx = MT_TEAMS.findIndex((t) => t.id === curId);
    const next = MT_TEAMS[(idx + dir + MT_TEAMS.length) % MT_TEAMS.length];
    if (side === 'home') {
      selectHomeTeam(next.id);
      if (isP2P) p2pManager.sendPrepUpdate('home', { teamId: next.id });
    } else {
      selectAwayTeam(next.id);
      if (isP2P) p2pManager.sendPrepUpdate('away', { teamId: next.id });
    }
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'ArrowRight' || e.code === 'KeyD') {
        e.preventDefault();
        cycleTeam(activeSide, 1);
      } else if (e.code === 'ArrowLeft' || e.code === 'KeyA') {
        e.preventDefault();
        cycleTeam(activeSide, -1);
      } else if (e.code === 'Enter') {
        e.preventDefault();
        audioManager.playMenuConfirm();
        if (activeSide === 'home') setActiveSide('away');
        else setScreen('TEAM_MANAGEMENT', 'TEAM_SELECT');
      } else if (e.code === 'Tab') {
        e.preventDefault();
        audioManager.playMenuConfirm();
        setScreen('TEAM_MANAGEMENT', 'TEAM_SELECT');
      } else if (e.code === 'Escape') {
        e.preventDefault();
        audioManager.playMenuClick();
        setScreen('MAIN_MENU');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeSide, homeTeamId, awayTeamId]);

  const renderFloatingTeam = (team: TeamData, side: 'home' | 'away') => {
    const isHome = side === 'home';
    const isSelected = activeSide === side;
    const avgOvr = Math.round(team.players.slice(0, 11).reduce((s, p) => s + p.ovr, 0) / 11);

    return (
      <div
        onClick={() => setActiveSide(side)}
        style={{
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          gap: 8,
          cursor: 'pointer',
          opacity: isSelected ? 1 : 0.72,
          transform: isSelected ? 'scale(1.03)' : 'scale(1)',
          transition: 'transform 0.14s ease, opacity 0.14s ease',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <span style={{ fontSize: 11, fontWeight: 700, color: isHome ? '#facc15' : '#4ade80' }}>
            {isHome ? 'P1 • CASA' : matchMode === '1P_2P' ? 'P2 • FORA' : 'CPU • FORA'}
          </span>
          <span className="font-display tabular" style={{ fontSize: 18, color: '#fff' }}>
            {avgOvr}
          </span>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <button
            type="button"
            className="ui-pill"
            style={{ padding: 6 }}
            onClick={(e) => {
              e.stopPropagation();
              cycleTeam(side, -1);
            }}
          >
            <ChevronLeft size={16} />
          </button>

          <TeamCrest team={team} size={68} />

          <button
            type="button"
            className="ui-pill"
            style={{ padding: 6 }}
            onClick={(e) => {
              e.stopPropagation();
              cycleTeam(side, 1);
            }}
          >
            <ChevronRight size={16} />
          </button>
        </div>

        <div style={{ textAlign: 'center' }}>
          <div className="font-display" style={{ fontSize: 22, color: '#fff', lineHeight: 1 }}>
            {team.name}
          </div>
          <div style={{ fontSize: 11, color: '#94a3b8' }}>{team.city}</div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 4, width: '100%', alignItems: 'center' }}>
          <ThinStat label="ATQ" value={team.stars.attack} color="#ef4444" />
          <ThinStat label="MEI" value={team.stars.midfield} color="#22c55e" />
          <ThinStat label="DEF" value={team.stars.defense} color="#38bdf8" />
        </div>
      </div>
    );
  };

  return (
    <div className="ui-backdrop" style={{ zIndex: 25, padding: '18px 24px' }}>
      {/* Clean Top Controls */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <div style={{ display: 'flex', gap: 6 }}>
          <button
            className={`ui-pill ${matchMode === '1P_CPU' ? 'ui-pill-primary' : ''}`}
            style={{ padding: '5px 12px', fontSize: 11 }}
            onClick={() => {
              audioManager.playMenuClick();
              setMatchMode('1P_CPU');
            }}
          >
            1P vs CPU
          </button>
          <button
            className={`ui-pill ${matchMode === '1P_2P' ? 'ui-pill-primary' : ''}`}
            style={{ padding: '5px 12px', fontSize: 11 }}
            onClick={() => {
              audioManager.playMenuClick();
              setMatchMode('1P_2P');
            }}
          >
            1P vs 2P
          </button>
          <button
            className="ui-pill ui-pill-green"
            style={{ padding: '5px 12px', fontSize: 11 }}
            onClick={() => {
              audioManager.playMenuClick();
              setMatchMode('1P_2P');
              setShowP2PLobby(true);
            }}
          >
            <Wifi size={12} />
            <span>Online P2P</span>
          </button>
        </div>

        <h2 className="font-display" style={{ fontSize: 22, color: '#fff', letterSpacing: 1 }}>
          SELEÇÃO DE TIMES
        </h2>

        <button
          className="ui-pill"
          style={{ padding: '5px 12px', fontSize: 11 }}
          onClick={() => {
            audioManager.playMenuClick();
            const idx = SKY_OPTIONS.findIndex((s) => s.id === skyId);
            const next = SKY_OPTIONS[(idx + 1) % SKY_OPTIONS.length];
            updateOptions({ skyId: next.id });
          }}
        >
          {currentSky.label}
        </button>
      </div>

      {/* Floating Confrontation */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: '1fr auto 1fr',
          gap: 16,
          alignItems: 'center',
          maxWidth: 820,
          width: '100%',
          margin: '0 auto',
        }}
      >
        {renderFloatingTeam(homeTeam, 'home')}
        <div className="font-display" style={{ fontSize: 28, color: '#facc15', opacity: 0.9 }}>
          VS
        </div>
        {renderFloatingTeam(awayTeam, 'away')}
      </div>

      {/* Single-line Compact Club Selector + Footer Actions */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div
          style={{
            display: 'flex',
            justifyContent: 'center',
            gap: 10,
            overflowX: 'auto',
            padding: '4px 8px',
          }}
        >
          {MT_TEAMS.map((team) => {
            const isHome = team.id === homeTeamId;
            const isAway = team.id === awayTeamId;
            return (
              <button
                key={team.id}
                onClick={() => {
                  audioManager.playMenuClick();
                  if (activeSide === 'home') selectHomeTeam(team.id);
                  else selectAwayTeam(team.id);
                }}
                style={{
                  background: 'transparent',
                  border: 'none',
                  borderBottom: isHome
                    ? '2px solid #facc15'
                    : isAway
                    ? '2px solid #4ade80'
                    : '2px solid transparent',
                  padding: '4px 6px',
                  cursor: 'pointer',
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  gap: 2,
                  opacity: isHome || isAway ? 1 : 0.6,
                  transition: 'opacity 0.14s ease, transform 0.14s ease',
                  flexShrink: 0,
                }}
              >
                <TeamCrest team={team} size={30} />
                <span className="font-display" style={{ fontSize: 11, color: '#fff' }}>
                  {team.shortName}
                </span>
              </button>
            );
          })}
        </div>

        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <button
            className="ui-pill"
            onClick={() => {
              audioManager.playMenuClick();
              setScreen('MAIN_MENU');
            }}
          >
            <ArrowLeft size={14} />
            <span>Voltar</span>
          </button>

          <button
            className="ui-pill ui-pill-green"
            onClick={() => {
              audioManager.playMenuConfirm();
              setScreen('TEAM_MANAGEMENT', 'TEAM_SELECT');
            }}
          >
            <span>Estratégia / Jogar</span>
            <ArrowRight size={14} />
          </button>
        </div>
      </div>
      {showP2PLobby && <P2PLobbyModal onClose={() => setShowP2PLobby(false)} />}
    </div>
  );
};
