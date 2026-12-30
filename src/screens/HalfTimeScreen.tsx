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
          width: 'min(660px, 100%)',
          maxHeight: '100%',
          overflowY: 'auto',
          padding: 'clamp(18px, 4vw, 30px)',
          background: 'linear-gradient(145deg, rgba(20, 32, 29, 0.98), rgba(6, 12, 14, 0.98))',
          border: '1px solid rgba(232, 184, 75, 0.48)',
          borderRadius: 10,
          boxShadow: '0 24px 80px rgba(0,0,0,0.55)',
        }}
      >
        <div style={{ textAlign: 'center', color: '#e8b84b', fontSize: 11, fontWeight: 800, letterSpacing: 2 }}>
          INTERVALO
        </div>
        <h2 id="halftime-title" className="font-display" style={{ textAlign: 'center', color: '#fff', fontSize: 32, marginTop: 2 }}>
          ESTATÍSTICAS DO 1º TEMPO
        </h2>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr auto 1fr', alignItems: 'center', gap: 12, margin: '18px 0 22px' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: 10, minWidth: 0 }}>
            <span className="font-display" style={{ color: '#fff', fontSize: 19, textAlign: 'right', overflow: 'hidden', textOverflow: 'ellipsis' }}>{homeTeam.shortName}</span>
            <TeamCrest team={homeTeam} size={42} />
          </div>
          <div className="font-display tabular" style={{ display: 'flex', gap: 10, alignItems: 'center', color: '#e8b84b', fontSize: 34 }}>
            <span>{homeScore}</span><span style={{ color: '#aeb9ad', fontSize: 20 }}>:</span><span>{awayScore}</span>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
            <TeamCrest team={awayTeam} size={42} />
            <span className="font-display" style={{ color: '#fff', fontSize: 19, overflow: 'hidden', textOverflow: 'ellipsis' }}>{awayTeam.shortName}</span>
          </div>
        </div>

        <div style={{ borderTop: '1px solid rgba(255,255,255,0.12)' }}>
          {rows.map((row) => (
            <div key={row.label} style={{ display: 'grid', gridTemplateColumns: '1fr minmax(120px, 1.2fr) 1fr', alignItems: 'center', gap: 10, minHeight: 38, borderBottom: '1px solid rgba(255,255,255,0.09)' }}>
              <span className="tabular" style={{ textAlign: 'right', color: '#f4f0e2', fontWeight: 700 }}>{row.home}</span>
              <span style={{ textAlign: 'center', color: '#aeb9ad', fontSize: 12 }}>{row.label}</span>
              <span className="tabular" style={{ color: '#f4f0e2', fontWeight: 700 }}>{row.away}</span>
            </div>
          ))}
        </div>

        <div style={{ display: 'flex', justifyContent: 'center', flexWrap: 'wrap', gap: 10, marginTop: 22 }}>
          <button type="button" className="ui-pill ui-pill-green" onClick={resume}>
            <Play size={15} fill="currentColor" />
            <span>Retomar jogo</span>
          </button>
          <button
            type="button"
            className="ui-pill"
            onClick={() => {
              audioManager.playMenuClick();
              setManagingSide('home');
              setScreen('TEAM_MANAGEMENT', 'MATCH');
            }}
          >
            <LayoutGrid size={15} />
            <span>Formação e elenco</span>
          </button>
        </div>
      </section>
    </div>
  );
};