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
        <img src="/images/logo.png" alt="Superball MT - Futebol Amador" style={{ width: 'min(76vw, 520px)', maxHeight: '58dvh', objectFit: 'contain', filter: 'drop-shadow(0 10px 24px rgba(0,0,0,0.65))' }} />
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
