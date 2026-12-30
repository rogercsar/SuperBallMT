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
        <img src="/images/logo.png" alt="Superball MT - Futebol Amador" style={{ width: 'min(70vw, 420px)', maxHeight: '52dvh', objectFit: 'contain', filter: 'drop-shadow(0 10px 24px rgba(0,0,0,0.65))' }} />
      </div>

      <div style={{ position: 'absolute', bottom: 24, right: 28, display: 'flex', alignItems: 'center', gap: 10 }}>
        <svg width="22" height="22" viewBox="0 0 24 24" className="animate-spin-slow" fill="none" stroke="#e8b84b" strokeWidth="2">
          <circle cx="12" cy="12" r="10" />
          <polygon points="12,7 16,10 14.5,15 9.5,15 8,10" fill="#e8b84b" />
        </svg>
        <span style={{ fontSize: 12, color: '#e6e1d3', letterSpacing: 2, fontWeight: 600 }}>
          CARREGANDO...
        </span>
      </div>
    </div>
  );
};
