import React from 'react';
import { LayoutGrid, Play } from 'lucide-react';
import { getTeamById } from '../data/teams';
import { TeamCrest } from '../components/TeamCrest';
import { audioManager } from '../components/AudioManager';
import { useGameStore } from '../store/gameStore';
import { useMatchStore } from '../store/matchStore';

export const HalfTimeScreen: React.FC = () => {
  const active = useMatchStore((s) => s.isHalfTime);
  const stats = useMatchStore((s) => s.stats);
  const homeScore = useMatchStore((s) => s.homeScore);
  const awayScore = useMatchStore((s) => s.awayScore);
  const setHalfTime = useMatchStore((s) => s.setHalfTime);
  const setScreen = useGameStore((s) => s.setScreen);
  const setManagingSide = useGameStore((s) => s.setManagingSide);
  const homeTeam = getTeamById(useGameStore((s) => s.homeTeamId));
  const awayTeam = getTeamById(useGameStore((s) => s.awayTeamId));

  if (!active) return null;

  const possessionTotal = stats.homePossessionTicks + stats.awayPossessionTicks;
  const homePossession = Math.round((stats.homePossessionTicks / possessionTotal) * 100);
  const awayPossession = 100 - homePossession;
  const rows = [
    { label: 'Posse de bola', home: `${homePossession}%`, away: `${awayPossession}%` },
    { label: 'Finalizações', home: stats.homeShots, away: stats.awayShots },
    { label: 'Faltas', home: stats.homeFouls, away: stats.awayFouls },
    { label: 'Impedimentos', home: stats.homeOffsides, away: stats.awayOffsides },
    { label: 'Cartões amarelos', home: stats.homeYellowCards, away: stats.awayYellowCards },
    { label: 'Cartões vermelhos', home: stats.homeRedCards, away: stats.awayRedCards },
  ];

  const resume = () => {
    audioManager.playMenuConfirm();
    setHalfTime(false);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="halftime-title"
      className="ui-fade-up"
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 45,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 18,
        background: 'rgba(7, 24, 15, 0.86)',
        backdropFilter: 'blur(8px)',
      }}
    >
      <section
        style={{
          width: 'min(540px, 96vw)',
          maxHeight: '94dvh',
          overflowY: 'hidden',
          padding: '12px 18px',
          background: 'linear-gradient(145deg, rgba(20, 32, 29, 0.98), rgba(6, 12, 14, 0.98))',
          border: '1px solid rgba(232, 184, 75, 0.48)',
          borderRadius: 10,
          boxShadow: '0 24px 80px rgba(0,0,0,0.55)',
          display: 'flex',
          flexDirection: 'column',
        }}
      >
        <div style={{ textAlign: 'center', color: '#e8b84b', fontSize: 10, fontWeight: 800, letterSpacing: 2 }}>
          INTERVALO
        </div>
        <h2 id="halftime-title" className="font-display" style={{ textAlign: 'center', color: '#fff', fontSize: 'clamp(18px, 3vw, 24px)', marginTop: 1, lineHeight: 1.05 }}>
          ESTATÍSTICAS DO 1º TEMPO
        </h2>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr auto 1fr', alignItems: 'center', gap: 10, margin: '8px 0 10px' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: 8, minWidth: 0 }}>
            <span className="font-display" style={{ color: '#fff', fontSize: 15, textAlign: 'right', overflow: 'hidden', textOverflow: 'ellipsis' }}>{homeTeam.shortName}</span>
            <TeamCrest team={homeTeam} size={30} />
          </div>
          <div className="font-display tabular" style={{ display: 'flex', gap: 8, alignItems: 'center', color: '#e8b84b', fontSize: 24, lineHeight: 1 }}>
            <span>{homeScore}</span><span style={{ color: '#aeb9ad', fontSize: 16 }}>:</span><span>{awayScore}</span>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
            <TeamCrest team={awayTeam} size={30} />
            <span className="font-display" style={{ color: '#fff', fontSize: 15, overflow: 'hidden', textOverflow: 'ellipsis' }}>{awayTeam.shortName}</span>
          </div>
        </div>

        <div style={{ borderTop: '1px solid rgba(255,255,255,0.12)' }}>
          {rows.map((row) => (
            <div key={row.label} style={{ display: 'grid', gridTemplateColumns: '1fr minmax(110px, 1.2fr) 1fr', alignItems: 'center', gap: 8, minHeight: 25, fontSize: 12, borderBottom: '1px solid rgba(255,255,255,0.08)' }}>
              <span className="tabular" style={{ textAlign: 'right', color: '#f4f0e2', fontWeight: 700 }}>{row.home}</span>
              <span style={{ textAlign: 'center', color: '#aeb9ad', fontSize: 11 }}>{row.label}</span>
              <span className="tabular" style={{ color: '#f4f0e2', fontWeight: 700 }}>{row.away}</span>
            </div>
          ))}
        </div>

        <div style={{ display: 'flex', justifyContent: 'center', flexWrap: 'wrap', gap: 8, marginTop: 12 }}>
          <button type="button" className="ui-pill ui-pill-green" style={{ padding: '6px 14px', fontSize: 12 }} onClick={resume}>
            <Play size={14} fill="currentColor" />
            <span>Retomar jogo</span>
          </button>
          <button
            type="button"
            className="ui-pill"
            style={{ padding: '6px 14px', fontSize: 12 }}
            onClick={() => {
              audioManager.playMenuClick();
              setManagingSide('home');
              setScreen('TEAM_MANAGEMENT', 'MATCH');
            }}
          >
            <LayoutGrid size={14} />
            <span>Formação e elenco</span>
          </button>
        </div>
      </section>
    </div>
  );
};