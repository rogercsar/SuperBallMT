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
      className="ui-backdrop"
      style={{
        zIndex: 25,
        alignItems: 'center',
        padding: '56px 24px 28px',
        cursor: 'pointer',
      }}
    >
      <div className="ui-fade-up" style={{ textAlign: 'center' }}>
        <div style={{ fontSize: 12, letterSpacing: 4, color: '#4ade80', fontWeight: 700 }}>
          FUTEBOL AMADOR DE MATO GROSSO
        </div>
        <h1
          className="font-display"
          style={{
            fontSize: 'clamp(3.8rem, 9vw, 6.8rem)',
            lineHeight: 0.9,
            color: '#f8fafc',
            textShadow: '0 6px 28px rgba(0, 0, 0, 0.75)',
            marginTop: 6,
          }}
        >
          SUPERBALL <span style={{ color: '#facc15' }}>MT</span>
        </h1>
      </div>

      <div className="ui-pulse">
        <span
          className="ui-pill ui-pill-primary font-display"
          style={{ padding: '10px 36px', fontSize: 20, letterSpacing: 2 }}
        >
          PRESSIONE START / ENTER
        </span>
      </div>

      <div style={{ fontSize: 11, color: 'rgba(255,255,255,0.55)', letterSpacing: 1 }}>
        © 2026 KODEI SISTEMAS
      </div>
    </div>
  );
};
