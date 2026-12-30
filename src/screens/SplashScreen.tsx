import React, { useEffect, useState } from 'react';
import { preloadCharacterAssets } from '../game/AssetLoader';
import { useGameStore } from '../store/gameStore';

export const SplashScreen: React.FC = () => {
  const setScreen = useGameStore((s) => s.setScreen);
  const [fading, setFading] = useState(false);
  const [progress, setProgress] = useState(8);

  useEffect(() => {
    let active = true;
    const tick = window.setInterval(() => {
      setProgress((prev) => (prev < 78 ? Math.min(78, prev + 4) : prev));
    }, 65);

    const run = async () => {
      await preloadCharacterAssets();
      if (!active) return;
      window.clearInterval(tick);
      setProgress(100);
      await new Promise((r) => setTimeout(r, 450));
      if (!active) return;
      setFading(true);
      await new Promise((r) => setTimeout(r, 280));
      if (active) setScreen('AUTH');
    };
    run();
    return () => {
      active = false;
      window.clearInterval(tick);
    };
  }, [setScreen]);

  return (
    <div
      className="ui-backdrop"
      style={{
        zIndex: 40,
        alignItems: 'center',
        justifyContent: 'center',
        gap: 20,
        opacity: fading ? 0 : 1,
        transition: 'opacity 0.28s ease',
      }}
    >
      <div className="ui-fade-up" style={{ textAlign: 'center', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 18 }}>
        <img src="/images/logo.png" alt="Superball MT - Futebol Amador" style={{ width: 'min(70vw, 420px)', maxHeight: '48dvh', objectFit: 'contain', filter: 'drop-shadow(0 10px 24px rgba(0,0,0,0.65))' }} />

        <div style={{ width: 'min(340px, 76vw)', textAlign: 'center' }}>
          <div style={{ height: 5, background: 'rgba(255,255,255,0.16)', borderRadius: 99, overflow: 'hidden' }}>
            <div
              style={{
                width: `${progress}%`,
                height: '100%',
                background: 'linear-gradient(90deg, #4bb878, #e8b84b)',
                borderRadius: 99,
                transition: 'width 0.14s ease-out',
              }}
            />
          </div>
          <div className="tabular" style={{ marginTop: 8, fontSize: 11, color: '#e6e1d3', letterSpacing: 1.5, fontWeight: 700 }}>
            CARREGANDO JOGO... {progress}%
          </div>
        </div>
      </div>

      <div style={{ position: 'absolute', bottom: 20, right: 24, display: 'flex', alignItems: 'center', gap: 8 }}>
        <svg width="18" height="18" viewBox="0 0 24 24" className="animate-spin-slow" fill="none" stroke="#e8b84b" strokeWidth="2">
          <circle cx="12" cy="12" r="10" />
          <polygon points="12,7 16,10 14.5,15 9.5,15 8,10" fill="#e8b84b" />
        </svg>
      </div>
    </div>
  );
};
