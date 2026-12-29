import React, { useEffect, useState } from 'react';
import { getTeamById } from '../data/teams';
import { TeamCrest } from '../components/TeamCrest';
import { useGameStore } from '../store/gameStore';

export const LoadingScreen: React.FC = () => {
  const setScreen = useGameStore((s) => s.setScreen);
  const bumpMatchNonce = useGameStore((s) => s.bumpMatchNonce);
  const homeTeamId = useGameStore((s) => s.homeTeamId);
  const awayTeamId = useGameStore((s) => s.awayTeamId);

  const homeTeam = getTeamById(homeTeamId);
  const awayTeam = getTeamById(awayTeamId);

  const [progress, setProgress] = useState(0);

  useEffect(() => {
    const start = performance.now();
    const duration = 2100;

    const timer = setInterval(() => {
      const elapsed = performance.now() - start;
      const pct = Math.min(100, Math.round((elapsed / duration) * 100));
      setProgress(pct);
      if (pct >= 100) {
        clearInterval(timer);
        bumpMatchNonce();
        setScreen('MATCH');
      }
    }, 45);

    return () => clearInterval(timer);
  }, [bumpMatchNonce, setScreen]);

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        width: '100vw',
        height: '100vh',
        overflow: 'hidden',
        zIndex: 30,
        background: 'linear-gradient(180deg, rgba(2,10,28,0.38) 0%, rgba(2,8,22,0.88) 100%)',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'space-between',
        padding: '44px 36px 28px',
      }}
    >
      <div />

      {/* Center Translucent Confrontation Panel */}
      <div
        className="ps2-panel"
        style={{
          padding: '28px 54px',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          gap: 18,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 40 }}>
          <div style={{ textAlign: 'center' }}>
            <TeamCrest team={homeTeam} size={102} />
            <div className="font-display" style={{ fontSize: 20, marginTop: 10 }}>{homeTeam.name}</div>
          </div>

          <div className="font-display" style={{ fontSize: 42, color: '#facc15' }}>VS</div>

          <div style={{ textAlign: 'center' }}>
            <TeamCrest team={awayTeam} size={102} />
            <div className="font-display" style={{ fontSize: 20, marginTop: 10 }}>{awayTeam.name}</div>
          </div>
        </div>

        <div
          className="font-ps2"
          style={{
            fontSize: 13,
            color: '#38bdf8',
            borderTop: '1px solid rgba(56,189,248,0.35)',
            paddingTop: 10,
            width: '100%',
            textAlign: 'center',
          }}
        >
          {homeTeam.stadium} • {homeTeam.city} - MT
        </div>
      </div>

      {/* Footer: Control Tip + Thin Bright Progress Bar */}
      <div style={{ width: 'min(640px, 90vw)', textAlign: 'center' }}>
        <div className="font-ps2" style={{ fontSize: 12, color: '#facc15', marginBottom: 12 }}>
          [SHIFT/K] CHUTAR / CARRINHO  •  [ESPAÇO/X] PASSE / BOTE  •  [T] TABELINHA  •  [V] DRIBLE
        </div>

        <div
          style={{
            height: 6,
            background: 'rgba(2, 6, 23, 0.85)',
            border: '1px solid rgba(56, 189, 248, 0.6)',
            overflow: 'hidden',
          }}
        >
          <div
            style={{
              width: `${progress}%`,
              height: '100%',
              background: 'linear-gradient(90deg, #38bdf8, #facc15, #22c55e)',
              boxShadow: '0 0 12px #facc15',
              transition: 'width 0.08s linear',
            }}
          />
        </div>

        <div className="font-display" style={{ marginTop: 8, fontSize: 13, color: '#fff', letterSpacing: 2 }}>
          ENTRANDO EM CAMPO... {progress}%
        </div>
      </div>
    </div>
  );
};
