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
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 40,
        background: '#000',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        opacity: fading ? 0 : 1,
        transition: 'opacity 0.28s ease',
      }}
    >
      <div className="ui-fade-up" style={{ textAlign: 'center' }}>
        <div style={{ fontSize: 12, letterSpacing: 4, color: '#94a3b8', fontWeight: 600 }}>
          KODEI SISTEMAS
        </div>
        <h1 className="font-display" style={{ fontSize: 'clamp(2.8rem, 6vw, 4.4rem)', color: '#facc15', marginTop: 4 }}>
          SUPERBALL MT
        </h1>
      </div>

      <div style={{ position: 'absolute', bottom: 24, right: 28, display: 'flex', alignItems: 'center', gap: 10 }}>
        <svg width="22" height="22" viewBox="0 0 24 24" className="animate-spin-slow" fill="none" stroke="#facc15" strokeWidth="2">
          <circle cx="12" cy="12" r="10" />
          <polygon points="12,7 16,10 14.5,15 9.5,15 8,10" fill="#facc15" />
        </svg>
        <span style={{ fontSize: 12, color: '#94a3b8', letterSpacing: 2, fontWeight: 600 }}>
          CARREGANDO...
        </span>
      </div>
    </div>
  );
};
