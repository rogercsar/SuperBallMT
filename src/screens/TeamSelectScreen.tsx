import React, { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, ArrowLeft, ArrowRight } from 'lucide-react';
import { SKY_OPTIONS, getSkyById } from '../data/skys';
import { MT_TEAMS, TeamData, getTeamById } from '../data/teams';
import { TeamCrest } from '../components/TeamCrest';
import { audioManager } from '../components/AudioManager';
import { useGameStore } from '../store/gameStore';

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
  const currentSky = getSkyById(skyId);

  const homeTeam = getTeamById(homeTeamId);
  const awayTeam = getTeamById(awayTeamId);

  const cycleTeam = (side: 'home' | 'away', dir: -1 | 1) => {
    audioManager.playMenuClick();
    const curId = side === 'home' ? homeTeamId : awayTeamId;
    const idx = MT_TEAMS.findIndex((t) => t.id === curId);
    const next = MT_TEAMS[(idx + dir + MT_TEAMS.length) % MT_TEAMS.length];
    if (side === 'home') selectHomeTeam(next.id);
    else selectAwayTeam(next.id);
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

  const renderTeamCard = (team: TeamData, side: 'home' | 'away') => {
    const isHome = side === 'home';
    const isSelected = activeSide === side;
    const avgOvr = Math.round(team.players.slice(0, 11).reduce((s, p) => s + p.ovr, 0) / 11);

    return (
      <div
        onClick={() => setActiveSide(side)}
        className="ps2-panel"
        style={{
          padding: '10px 12px',
          borderColor: isSelected ? '#facc15' : 'rgba(56,189,248,0.4)',
          display: 'flex',
          flexDirection: 'column',
          gap: 8,
          cursor: 'pointer',
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <span
            className="font-display"
            style={{
              background: isHome ? '#2563eb' : '#16a34a',
              color: '#fff',
              padding: '2px 8px',
              fontSize: 10,
            }}
          >
            {isHome ? 'P1 • CASA' : matchMode === '1P_2P' ? 'P2 • FORA' : 'CPU • FORA'}
          </span>
          <span className="font-display" style={{ fontSize: 18, color: '#facc15' }}>
            OVR {avgOvr}
          </span>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
          <button
            type="button"
            className="bp-btn"
            style={{ padding: '6px 8px' }}
            onClick={(e) => {
              e.stopPropagation();
              cycleTeam(side, -1);
            }}
          >
            <ChevronLeft size={16} />
          </button>

          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', textAlign: 'center', minWidth: 0 }}>
            <TeamCrest team={team} size={56} />
            <div className="font-display" style={{ fontSize: 15, color: '#fff', marginTop: 4 }}>
              {team.name}
            </div>
            <div style={{ fontSize: 10, color: '#38bdf8' }}>{team.city} - MT</div>
          </div>

          <button
            type="button"
            className="bp-btn"
            style={{ padding: '6px 8px' }}
            onClick={(e) => {
              e.stopPropagation();
              cycleTeam(side, 1);
            }}
          >
            <ChevronRight size={16} />
          </button>
        </div>
      </div>
    );
  };

  return (
    <div className="ps2-backdrop" style={{ zIndex: 25 }}>
      {/* Top Bar */}
      <div className="ps2-top-bar" style={{ padding: '0 16px' }}>
        <div style={{ display: 'flex', gap: 6 }}>
          <button
            className={`bp-btn ${matchMode === '1P_CPU' ? 'bp-btn-primary' : ''}`}
            style={{ padding: '4px 10px', fontSize: 10 }}
            onClick={() => {
              audioManager.playMenuClick();
              setMatchMode('1P_CPU');
            }}
          >
            <span>1P vs CPU</span>
          </button>
          <button
            className={`bp-btn ${matchMode === '1P_2P' ? 'bp-btn-primary' : ''}`}
            style={{ padding: '4px 10px', fontSize: 10 }}
            onClick={() => {
              audioManager.playMenuClick();
              setMatchMode('1P_2P');
            }}
          >
            <span>1P vs 2P</span>
          </button>
        </div>

        <h2 className="font-display" style={{ fontSize: 'clamp(14px, 2.5vw, 20px)', color: '#facc15' }}>
          SELEÇÃO DE EQUIPES
        </h2>

        <button
          className="bp-btn"
          style={{ padding: '4px 10px', fontSize: 10 }}
          onClick={() => {
            audioManager.playMenuClick();
            const idx = SKY_OPTIONS.findIndex((s) => s.id === skyId);
            const next = SKY_OPTIONS[(idx + 1) % SKY_OPTIONS.length];
            updateOptions({ skyId: next.id });
          }}
        >
          <span>{currentSky.label.split(' ')[0]}</span>
        </button>
      </div>

      {/* Compact Body */}
      <div
        style={{
          flex: 1,
          padding: '10px 18px',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          gap: 10,
          minHeight: 0,
        }}
      >
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: '1fr auto 1fr',
            gap: 10,
            alignItems: 'center',
          }}
        >
          {renderTeamCard(homeTeam, 'home')}
          <div className="font-display" style={{ fontSize: 24, color: '#facc15' }}>
            VS
          </div>
          {renderTeamCard(awayTeam, 'away')}
        </div>

        {/* Compact Horizontal Club Strip */}
        <div
          className="ps2-panel"
          style={{
            padding: '8px 10px',
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(74px, 1fr))',
            gap: 6,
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
                  padding: '6px 4px',
                  background: isHome
                    ? 'rgba(37, 99, 235, 0.45)'
                    : isAway
                    ? 'rgba(22, 163, 74, 0.45)'
                    : 'rgba(2, 10, 28, 0.78)',
                  border: isHome
                    ? '2px solid #facc15'
                    : isAway
                    ? '2px solid #4ade80'
                    : '1px solid rgba(56,189,248,0.3)',
                  cursor: 'pointer',
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  gap: 3,
                  color: '#fff',
                }}
              >
                <TeamCrest team={team} size={32} />
                <span className="font-display" style={{ fontSize: 11 }}>{team.shortName}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Touch-Friendly Footer Bar */}
      <div className="ps2-footer-bar" style={{ padding: '0 16px', height: 46 }}>
        <button
          className="bp-btn"
          style={{ padding: '6px 14px', fontSize: 11 }}
          onClick={() => {
            audioManager.playMenuClick();
            setScreen('MAIN_MENU');
          }}
        >
          <ArrowLeft size={14} />
          <span>VOLTAR</span>
        </button>

        <button
          className="bp-btn bp-btn-green"
          style={{ padding: '6px 18px', fontSize: 12 }}
          onClick={() => {
            audioManager.playMenuConfirm();
            setScreen('TEAM_MANAGEMENT', 'TEAM_SELECT');
          }}
        >
          <span>ESTRATÉGIA / JOGAR</span>
          <ArrowRight size={15} />
        </button>
      </div>
    </div>
  );
};
