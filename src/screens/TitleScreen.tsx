import React, { useEffect } from 'react';
import { audioManager } from '../components/AudioManager';
import { useGameStore } from '../store/gameStore';

export const TitleScreen: React.FC = () => {
  const setScreen = useGameStore((s) => s.setScreen);

  const handleStart = () => {
    audioManager.playMenuConfirm();
    setScreen('MAIN_MENU');
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Enter' || e.code === 'Space') {
        e.preventDefault();
        handleStart();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  return (
    <div
      onClick={handleStart}
      style={{
        position: 'fixed',
        inset: 0,
        width: '100vw',
        height: '100vh',
        overflow: 'hidden',
        zIndex: 25,
        background:
          'linear-gradient(180deg, rgba(2,10,28,0.62) 0%, rgba(2,10,28,0.18) 48%, rgba(2,8,22,0.86) 100%)',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'space-between',
        padding: '46px 24px 20px',
        cursor: 'pointer',
      }}
    >
      {/* Top-Center Giant Metallic Tilted Logo */}
      <div style={{ textAlign: 'center', transform: 'skewX(-10deg)' }} className="animate-slide-up">
        <div
          style={{
            display: 'inline-block',
            padding: '5px 28px',
            background: 'linear-gradient(90deg, #16a34a 0%, #facc15 50%, #16a34a 100%)',
            color: '#020617',
            fontWeight: 900,
            fontSize: 13,
            letterSpacing: 3,
            border: '2px solid #fff',
            marginBottom: 8,
            boxShadow: '0 4px 16px rgba(0,0,0,0.7)',
          }}
        >
          100% ATUALIZADO - FUTEBOL AMADOR
        </div>

        <h1
          className="font-display"
          style={{
            fontSize: 'clamp(3.6rem, 8.5vw, 6.4rem)',
            lineHeight: 0.92,
            background: 'linear-gradient(180deg, #ffffff 0%, #fef08a 35%, #facc15 65%, #b45309 100%)',
            WebkitBackgroundClip: 'text',
            WebkitTextFillColor: 'transparent',
            filter: 'drop-shadow(0 8px 0 #020617) drop-shadow(0 14px 28px rgba(0,0,0,0.9))',
            letterSpacing: 3,
          }}
        >
          SUPERBALL MT
        </h1>

        <div
          style={{
            marginTop: 10,
            height: 6,
            width: '100%',
            background: 'linear-gradient(90deg, transparent, #38bdf8, #facc15, #22c55e, transparent)',
          }}
        />
      </div>

      {/* Bottom-Center Softly Blinking Start Text */}
      <div style={{ textAlign: 'center', marginBottom: 24 }}>
        <div
          className="font-display animate-pulse-glow"
          style={{
            fontSize: 'clamp(1.35rem, 2.8vw, 2.1rem)',
            color: '#facc15',
            letterSpacing: 4,
            padding: '10px 36px',
            background: 'rgba(5, 18, 45, 0.78)',
            borderTop: '2px solid #38bdf8',
            borderBottom: '2px solid #facc15',
            transform: 'skewX(-10deg)',
          }}
        >
          <span style={{ display: 'inline-block', transform: 'skewX(10deg)' }}>
            PRESSIONE START / ENTER
          </span>
        </div>
      </div>

      {/* PS2 Copyright Footer */}
      <div
        className="font-ps2"
        style={{
          fontSize: 12,
          color: '#cbd5e1',
          letterSpacing: 1.5,
          opacity: 0.9,
        }}
      >
        © 2026 KODEI SISTEMAS - EDIÇÃO MATO GROSSO
      </div>
    </div>
  );
};
