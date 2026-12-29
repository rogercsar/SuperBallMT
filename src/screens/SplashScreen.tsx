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
      await new Promise((r) => setTimeout(r, 900));
      if (!active) return;
      setFading(true);
      await new Promise((r) => setTimeout(r, 320));
      if (active) setScreen('TITLE');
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
        width: '100vw',
        height: '100vh',
        zIndex: 40,
        background: '#000000',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        opacity: fading ? 0 : 1,
        transition: 'opacity 0.3s ease',
      }}
    >
      {/* Producer / Team Logo */}
      <div style={{ textAlign: 'center' }} className="animate-slide-up">
        <div
          className="font-ps2"
          style={{
            display: 'inline-block',
            padding: '6px 26px',
            background: 'linear-gradient(90deg, #1e3a8a, #38bdf8)',
            color: '#fff',
            fontSize: 13,
            transform: 'skewX(-12deg)',
            marginBottom: 14,
          }}
        >
          <span style={{ display: 'inline-block', transform: 'skewX(12deg)' }}>
            KODEI SISTEMAS APRESENTA
          </span>
        </div>

        <h1
          className="font-display"
          style={{
            fontSize: 'clamp(2.4rem, 5vw, 4rem)',
            color: '#facc15',
            letterSpacing: 3,
          }}
        >
          SUPERBALL TEAM
        </h1>

        <p
          className="font-ps2"
          style={{
            marginTop: 18,
            fontSize: 13,
            color: '#94a3b8',
            letterSpacing: 1.5,
          }}
        >
          AVISO: JOGO DE FUTEBOL AMADOR MATO-GROSSENSE • USO RECREATIVO
        </p>
      </div>

      {/* Bottom-Right Spinning Ball + CARREGANDO... */}
      <div
        style={{
          position: 'absolute',
          bottom: 28,
          right: 36,
          display: 'flex',
          alignItems: 'center',
          gap: 12,
        }}
      >
        <svg
          width="28"
          height="28"
          viewBox="0 0 24 24"
          className="animate-spin-slow"
          fill="none"
          stroke="#facc15"
          strokeWidth="2"
        >
          <circle cx="12" cy="12" r="10" fill="#0f172a" />
          <polygon points="12,7 16,10 14.5,15 9.5,15 8,10" fill="#facc15" />
          <line x1="12" y1="2" x2="12" y2="7" />
          <line x1="21" y1="9" x2="16" y2="10" />
          <line x1="17.5" y1="20" x2="14.5" y2="15" />
          <line x1="6.5" y1="20" x2="9.5" y2="15" />
          <line x1="3" y1="9" x2="8" y2="10" />
        </svg>
        <span className="font-display" style={{ fontSize: 16, color: '#facc15', letterSpacing: 2 }}>
          CARREGANDO...
        </span>
      </div>
    </div>
  );
};
