import React, { useEffect, useState } from 'react';
import { getTeamById } from '../data/teams';
import { TeamCrest } from '../components/TeamCrest';
import { useGameStore } from '../store/gameStore';

export const LoadingScreen: React.FC = () => {
  const setScreen = useGameStore((s) => s.setScreen);
  const bumpMatchNonce = useGameStore((s) => s.bumpMatchNonce);
  const homeTeamId = useGameStore((s) => s.homeTeamId);
  const awayTeamId = useGameStore((s) => s.awayTeamId);
  const selectedStadium = useGameStore((s) => s.options.selectedStadium);

  const homeTeam = getTeamById(homeTeamId);
  const awayTeam = getTeamById(awayTeamId);

  const [progress, setProgress] = useState(0);

  useEffect(() => {
    const start = performance.now();
    const duration = 2000;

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
    <div className="ui-backdrop" style={{ zIndex: 30, padding: '36px 28px', alignItems: 'center' }}>
      <div style={{ fontSize: 12, color: '#aeb9ad', letterSpacing: 2 }}>
        {selectedStadium.toUpperCase()}
      </div>

      {/* Floating Crests */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 36 }}>
        <div style={{ textAlign: 'center' }}>
          <TeamCrest team={homeTeam} size={86} />
          <div className="font-display" style={{ fontSize: 20, marginTop: 8 }}>{homeTeam.name}</div>
        </div>

        <div className="font-display" style={{ fontSize: 32, color: '#e8b84b' }}>VS</div>

        <div style={{ textAlign: 'center' }}>
          <TeamCrest team={awayTeam} size={86} />
          <div className="font-display" style={{ fontSize: 20, marginTop: 8 }}>{awayTeam.name}</div>
        </div>
      </div>

      {/* Thin Progress Bar */}
      <div style={{ width: 'min(480px, 86vw)', textAlign: 'center' }}>
        <div style={{ height: 3, background: 'rgba(255,255,255,0.16)', borderRadius: 99, overflow: 'hidden' }}>
          <div
            style={{
              width: `${progress}%`,
              height: '100%',
              background: '#e8b84b',
              transition: 'width 0.08s linear',
            }}
          />
        </div>
        <div className="tabular" style={{ marginTop: 8, fontSize: 12, color: '#aeb9ad' }}>
          Entrando em campo... {progress}%
        </div>
      </div>
    </div>
  );
};
