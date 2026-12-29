import React, { useEffect, useState } from 'react';
import { preloadCharacterAssets } from '../game/AssetLoader';
import { useGameStore } from '../store/gameStore';

export const SplashScreen: React.FC = () => {
  const setScreen = useGameStore((s) => s.setScreen);
  const [fading, setFading] = useState(false);

  useEffect(() => {
    let active = true;
    const run = async () => {
      await preloadCharacterAssets();
      await new Promise((r) => setTimeout(r, 850));
      if (!active) return;
      setFading(true);
      await new Promise((r) => setTimeout(r, 280));
      if (active) setScreen('AUTH');
    };
    run();
    return () => {
      active = false;
    };
  }, [setScreen]);

  return (
    <div
      className="ui-backdrop"
      style={{
        zIndex: 40,
        alignItems: 'center',
        justifyContent: 'center',
        opacity: fading ? 0 : 1,
        transition: 'opacity 0.28s ease',
      }}
    >
      <div className="ui-fade-up" style={{ textAlign: 'center' }}>
        <div style={{ fontSize: 12, letterSpacing: 4, color: '#4ade80', fontWeight: 700 }}>
          KODEI SISTEMAS • MATO GROSSO
        </div>
        <h1
          className="font-display"
          style={{
            fontSize: 'clamp(3rem, 7vw, 4.8rem)',
            color: '#facc15',
            textShadow: '0 6px 28px rgba(0, 0, 0, 0.8)',
            marginTop: 6,
          }}
        >
          SUPERBALL <span style={{ color: '#fff' }}>MT</span>
        </h1>
      </div>

      <div style={{ position: 'absolute', bottom: 24, right: 28, display: 'flex', alignItems: 'center', gap: 10 }}>
        <svg width="22" height="22" viewBox="0 0 24 24" className="animate-spin-slow" fill="none" stroke="#facc15" strokeWidth="2">
          <circle cx="12" cy="12" r="10" />
          <polygon points="12,7 16,10 14.5,15 9.5,15 8,10" fill="#facc15" />
        </svg>
        <span style={{ fontSize: 12, color: '#e2e8f0', letterSpacing: 2, fontWeight: 600 }}>
          CARREGANDO...
        </span>
      </div>
    </div>
  );
};
