import React, { useEffect, useState } from 'react';
import { CloudSun, Star } from 'lucide-react';
import { SKY_OPTIONS, getSkyById } from '../data/skys';
import { MT_TEAMS, TeamData, getTeamById } from '../data/teams';
import { TeamCrest } from '../components/TeamCrest';
import { audioManager } from '../components/AudioManager';
import { useGameStore } from '../store/gameStore';

const StatRow: React.FC<{ label: string; value: number; color: string }> = ({ label, value, color }) => {
  const pct = Math.round((value / 5) * 100);
  return (
    <div style={{ display: 'grid', gridTemplateColumns: '40px 1fr 44px', alignItems: 'center', gap: 8, fontSize: 11 }}>
      <span className="font-display" style={{ color: '#cbd5e1' }}>{label}</span>
      <div style={{ height: 7, background: '#020617', border: '1px solid #38bdf8', overflow: 'hidden' }}>
        <div style={{ width: `${pct}%`, height: '100%', background: color }} />
      </div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 2, justifyContent: 'flex-end' }}>
        <Star size={11} fill="#facc15" color="#facc15" />
        <span className="font-display" style={{ color: '#facc15' }}>{value.toFixed(1)}</span>
      </div>
    </div>
  );
};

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

  const handlePickTeam = (team: TeamData) => {
    audioManager.playMenuClick();
    if (activeSide === 'home') {
      selectHomeTeam(team.id);
    } else {
      selectAwayTeam(team.id);
    }
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'ArrowRight' || e.code === 'KeyD') {
        e.preventDefault();
        const curId = activeSide === 'home' ? homeTeamId : awayTeamId;
        const idx = MT_TEAMS.findIndex((t) => t.id === curId);
        const next = MT_TEAMS[(idx + 1) % MT_TEAMS.length];
        handlePickTeam(next);
      } else if (e.code === 'ArrowLeft' || e.code === 'KeyA') {
        e.preventDefault();
        const curId = activeSide === 'home' ? homeTeamId : awayTeamId;
        const idx = MT_TEAMS.findIndex((t) => t.id === curId);
        const prev = MT_TEAMS[(idx - 1 + MT_TEAMS.length) % MT_TEAMS.length];
        handlePickTeam(prev);
      } else if (e.code === 'Enter') {
        e.preventDefault();
        audioManager.playMenuConfirm();
        if (activeSide === 'home') {
          setActiveSide('away');
        } else {
          setScreen('TEAM_MANAGEMENT', 'TEAM_SELECT');
        }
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

  const renderTeamPanel = (team: TeamData, side: 'home' | 'away') => {
    const isSelected = activeSide === side;
    const isHome = side === 'home';
    const tagBg = isHome ? '#2563eb' : '#16a34a';
    const borderCol = isSelected ? '#facc15' : 'rgba(56,189,248,0.45)';
    const avgOvr = Math.round(team.players.slice(0, 11).reduce((s, p) => s + p.ovr, 0) / 11);

    return (
      <div
        onClick={() => {
          audioManager.playMenuClick();
          setActiveSide(side);
        }}
        className="ps2-panel"
        style={{
          padding: '16px 20px',
          cursor: 'pointer',
          borderColor: borderCol,
          boxShadow: isSelected ? '0 0 24px rgba(250,204,21,0.35)' : undefined,
          display: 'flex',
          flexDirection: 'column',
          gap: 12,
        }}
      >
        {/* Top Tag Row */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <span
            className="font-display"
            style={{
              background: tagBg,
              color: '#fff',
              padding: '2px 12px',
              fontSize: 12,
              transform: 'skewX(-10deg)',
            }}
          >
            <span style={{ display: 'inline-block', transform: 'skewX(10deg)' }}>
              {isHome ? 'P1 • CASA' : matchMode === '1P_2P' ? 'P2 • FORA' : 'CPU • FORA'}
            </span>
          </span>
          {isSelected && (
            <span className="font-display ps2-arrow-blink" style={{ fontSize: 11, color: '#facc15' }}>
              &gt; SELECIONANDO
            </span>
          )}
        </div>

        {/* Crest + Name + OVR */}
        <div
          style={{
            display: 'flex',
            flexDirection: isHome ? 'row' : 'row-reverse',
            alignItems: 'center',
            gap: 16,
            textAlign: isHome ? 'left' : 'right',
          }}
        >
          <TeamCrest team={team} size={82} />
          <div style={{ flex: 1, minWidth: 0 }}>
            <div className="font-display" style={{ fontSize: 22, color: '#fff', lineHeight: 1.05 }}>
              {team.name}
            </div>
            <div style={{ fontSize: 12, color: '#38bdf8', fontWeight: 700, marginTop: 2 }}>
              {team.city} - MT
            </div>
          </div>
          <div style={{ textAlign: 'center' }}>
            <div style={{ fontSize: 10, color: '#94a3b8', fontWeight: 800 }}>OVR</div>
            <div className="font-display" style={{ fontSize: 34, color: '#facc15', lineHeight: 1 }}>
              {avgOvr}
            </div>
          </div>
        </div>

        {/* 3 Horizontal Stat Bars */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
          <StatRow label="ATQ" value={team.stars.attack} color="#ef4444" />
          <StatRow label="MEI" value={team.stars.midfield} color="#22c55e" />
          <StatRow label="DEF" value={team.stars.defense} color="#38bdf8" />
        </div>
      </div>
    );
  };

  return (
    <div className="ps2-backdrop" style={{ zIndex: 25 }}>
      {/* Top Bar with 1P vs CPU / 1P vs 2P Mode Toggle */}
      <div className="ps2-top-bar">
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <button
            className={`bp-btn ${matchMode === '1P_CPU' ? 'bp-btn-primary' : ''}`}
            style={{ padding: '4px 12px', fontSize: 11 }}
            onClick={() => {
              audioManager.playMenuClick();
              setMatchMode('1P_CPU');
            }}
          >
            <span>1P vs CPU</span>
          </button>
          <button
            className={`bp-btn ${matchMode === '1P_2P' ? 'bp-btn-primary' : ''}`}
            style={{ padding: '4px 12px', fontSize: 11 }}
            onClick={() => {
              audioManager.playMenuClick();
              setMatchMode('1P_2P');
            }}
          >
            <span>1P vs 2P</span>
          </button>
        </div>
        <h2 className="font-display" style={{ fontSize: 21, color: '#facc15', letterSpacing: 2 }}>
          SELEÇÃO DE EQUIPES
        </h2>
        <span className="font-display" style={{ fontSize: 13, color: '#4ade80' }}>
          {matchMode === '1P_2P' ? 'P1 vs P2 LOCAL' : 'P1 vs CPU'}
        </span>
      </div>

      {/* Main Content */}
      <div
        style={{
          flex: 1,
          padding: '14px 32px',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          gap: 12,
          minHeight: 0,
        }}
      >
        {/* Confrontation Panels + Center VS */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: '1fr 170px 1fr',
            gap: 16,
            alignItems: 'center',
          }}
        >
          {renderTeamPanel(homeTeam, 'home')}

          {/* Center VS & Stadium/Weather Quick Selector */}
          <div style={{ textAlign: 'center', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10 }}>
            <div
              className="font-display"
              style={{
                fontSize: 40,
                color: '#020617',
                background: 'linear-gradient(180deg, #fef08a, #f97316)',
                padding: '6px 20px',
                transform: 'skewX(-12deg)',
                border: '2px solid #fff',
                textShadow: 'none',
                boxShadow: '0 6px 20px rgba(0,0,0,0.75)',
              }}
            >
              <span style={{ display: 'inline-block', transform: 'skewX(12deg)' }}>VS</span>
            </div>

            <button
              onClick={() => {
                audioManager.playMenuClick();
                const idx = SKY_OPTIONS.findIndex((s) => s.id === skyId);
                const next = SKY_OPTIONS[(idx + 1) % SKY_OPTIONS.length];
                updateOptions({ skyId: next.id });
              }}
              className="ps2-panel"
              style={{
                padding: '6px 10px',
                cursor: 'pointer',
                color: '#e2e8f0',
                fontSize: 10,
                width: '100%',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 4, color: '#38bdf8', fontWeight: 800 }}>
                <CloudSun size={12} />
                <span>ESTÁDIO / CÉU</span>
              </div>
              <div className="font-display" style={{ fontSize: 10, color: '#facc15', marginTop: 2 }}>
                {homeTeam.stadium}
              </div>
              <div style={{ fontSize: 9, color: '#cbd5e1' }}>{currentSky.label}</div>
            </button>
          </div>

          {renderTeamPanel(awayTeam, 'away')}
        </div>

        {/* Bottom Compact Horizontal Carousel / Grid of All MT Teams */}
        <div className="ps2-panel" style={{ padding: '12px 16px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 8, fontSize: 11 }}>
            <span className="font-display" style={{ color: '#38bdf8' }}>
              CLUBES DE MATO GROSSO ({activeSide === 'home' ? 'ESCOLHENDO CASA' : 'ESCOLHENDO VISITANTE'})
            </span>
            <span style={{ color: '#94a3b8' }}>Clique ou use ← → para trocar</span>
          </div>

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(8, 1fr)',
              gap: 8,
            }}
          >
            {MT_TEAMS.map((team) => {
              const isHome = team.id === homeTeamId;
              const isAway = team.id === awayTeamId;
              return (
                <button
                  key={team.id}
                  onClick={() => handlePickTeam(team)}
                  style={{
                    padding: '8px 4px',
                    background: isHome
                      ? 'rgba(37, 99, 235, 0.45)'
                      : isAway
                      ? 'rgba(22, 163, 74, 0.45)'
                      : 'rgba(2, 10, 28, 0.78)',
                    border: isHome
                      ? '2px solid #facc15'
                      : isAway
                      ? '2px solid #4ade80'
                      : '1px solid rgba(56,189,248,0.35)',
                    cursor: 'pointer',
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    gap: 4,
                    color: '#fff',
                  }}
                >
                  <TeamCrest team={team} size={40} />
                  <span className="font-display" style={{ fontSize: 12 }}>
                    {team.shortName}
                  </span>
                  <span style={{ fontSize: 9, color: '#94a3b8' }}>{team.city}</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Fixed Console Footer Bar */}
      <div className="ps2-footer-bar">
        <div style={{ display: 'flex', gap: 22 }}>
          <span><b style={{ color: '#facc15' }}>ENTER</b> Confirmar Time</span>
          <span
            onClick={() => {
              audioManager.playMenuConfirm();
              setScreen('TEAM_MANAGEMENT', 'TEAM_SELECT');
            }}
            style={{ cursor: 'pointer' }}
          >
            <b style={{ color: '#22c55e' }}>TAB</b> Avançar para Estratégia
          </span>
          <span
            onClick={() => {
              audioManager.playMenuClick();
              setScreen('MAIN_MENU');
            }}
            style={{ cursor: 'pointer' }}
          >
            <b style={{ color: '#ef4444' }}>ESC</b> Voltar
          </span>
        </div>
        <span className="font-display" style={{ color: '#38bdf8', fontSize: 11 }}>
          LIGA MATO-GROSSENSE
        </span>
      </div>
    </div>
  );
};
