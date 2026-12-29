import React, { useEffect, useRef, useState } from 'react';
import { getTeamById } from '../data/teams';
import { TeamCrest } from '../components/TeamCrest';
import { audioManager } from '../components/AudioManager';
import { saveMatchResult } from '../services/database';
import { useGameStore } from '../store/gameStore';
import { useMatchStore } from '../store/matchStore';

export const PostMatchScreen: React.FC = () => {
  const setScreen = useGameStore((s) => s.setScreen);
  const homeTeamId = useGameStore((s) => s.homeTeamId);
  const awayTeamId = useGameStore((s) => s.awayTeamId);

  const homeScore = useMatchStore((s) => s.homeScore);
  const awayScore = useMatchStore((s) => s.awayScore);
  const stats = useMatchStore((s) => s.stats);

  const [focusedBtn, setFocusedBtn] = useState<0 | 1>(0);

  const homeTeam = getTeamById(homeTeamId);
  const awayTeam = getTeamById(awayTeamId);

  const totalPoss = stats.homePossessionTicks + stats.awayPossessionTicks;
  const homePossPct = Math.round((stats.homePossessionTicks / Math.max(1, totalPoss)) * 100);
  const awayPossPct = 100 - homePossPct;

  const savedRef = useRef(false);
  useEffect(() => {
    if (savedRef.current) return;
    savedRef.current = true;
    const state = useGameStore.getState();
    saveMatchResult({
      profileId: state.currentProfile?.id,
      tournamentId: state.activeTournamentId,
      homeTeamId,
      awayTeamId,
      homeScore,
      awayScore,
      homePossession: homePossPct,
      homeShots: stats.homeShots,
      awayShots: stats.awayShots,
      matchMode: state.matchMode,
    });
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'ArrowLeft' || e.code === 'ArrowRight' || e.code === 'Tab') {
        e.preventDefault();
        audioManager.playMenuClick();
        setFocusedBtn((b) => (b === 0 ? 1 : 0));
      } else if (e.code === 'Enter') {
        e.preventDefault();
        if (focusedBtn === 0) {
          audioManager.playMenuConfirm();
          setScreen('LOADING');
        } else {
          audioManager.playMenuClick();
          setScreen('MAIN_MENU');
        }
      } else if (e.code === 'Escape') {
        e.preventDefault();
        audioManager.playMenuClick();
        setScreen('MAIN_MENU');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [focusedBtn]);

  const renderStatBar = (label: string, leftVal: number, rightVal: number, suffix = '') => {
    const total = Math.max(1, leftVal + rightVal);
    const leftPct = Math.round((leftVal / total) * 100);
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13 }}>
          <span className="font-display" style={{ color: '#facc15' }}>{leftVal}{suffix}</span>
          <span className="font-display" style={{ color: '#cbd5e1', fontSize: 12 }}>{label}</span>
          <span className="font-display" style={{ color: '#38bdf8' }}>{rightVal}{suffix}</span>
        </div>
        <div style={{ height: 8, background: '#38bdf8', display: 'flex', border: '1px solid #fff' }}>
          <div style={{ width: `${leftPct}%`, height: '100%', background: '#facc15' }} />
        </div>
      </div>
    );
  };

  return (
    <div className="ps2-backdrop" style={{ zIndex: 30, justifyContent: 'space-between' }}>
      {/* Top Banner */}
      <div className="ps2-top-bar" style={{ justifyContent: 'center' }}>
        <h2 className="font-display" style={{ fontSize: 26, color: '#facc15', letterSpacing: 4 }}>
          FIM DE JOGO
        </h2>
      </div>

      {/* Center Giant Score + Stat Bars */}
      <div
        style={{
          flex: 1,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: 20,
        }}
      >
        <div
          className="ps2-panel animate-slide-up"
          style={{
            width: 'min(620px, 92vw)',
            padding: '28px 36px',
            display: 'flex',
            flexDirection: 'column',
            gap: 22,
          }}
        >
          {/* Giant Scoreboard */}
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-around' }}>
            <div style={{ textAlign: 'center' }}>
              <TeamCrest team={homeTeam} size={74} />
              <div className="font-display" style={{ fontSize: 16, marginTop: 6 }}>{homeTeam.name}</div>
            </div>

            <div
              className="font-display"
              style={{
                fontSize: 54,
                color: '#facc15',
                background: '#020617',
                padding: '8px 26px',
                border: '2px solid #38bdf8',
                transform: 'skewX(-10deg)',
              }}
            >
              <span style={{ display: 'inline-block', transform: 'skewX(10deg)' }}>
                {homeScore} x {awayScore}
              </span>
            </div>

            <div style={{ textAlign: 'center' }}>
              <TeamCrest team={awayTeam} size={74} />
              <div className="font-display" style={{ fontSize: 16, marginTop: 6 }}>{awayTeam.name}</div>
            </div>
          </div>

          {/* Comparison Stat Bars */}
          <div
            style={{
              background: 'rgba(2, 6, 23, 0.72)',
              padding: 16,
              border: '1px solid rgba(56,189,248,0.35)',
              display: 'flex',
              flexDirection: 'column',
              gap: 12,
            }}
          >
            {renderStatBar('POSSE DE BOLA', homePossPct, awayPossPct, '%')}
            {renderStatBar('FINALIZAÇÕES', stats.homeShots, stats.awayShots)}
            {renderStatBar('FALTAS', 0, 0)}
          </div>

          {/* Base Skewed Buttons */}
          <div style={{ display: 'flex', justifyContent: 'center', gap: 18 }}>
            <button
              className={`bp-btn ${focusedBtn === 0 ? 'bp-btn-primary' : ''}`}
              onMouseEnter={() => setFocusedBtn(0)}
              onClick={() => {
                audioManager.playMenuConfirm();
                setScreen('LOADING');
              }}
            >
              <span>REVANCHE</span>
            </button>

            <button
              className={`bp-btn ${focusedBtn === 1 ? 'bp-btn-primary' : ''}`}
              onMouseEnter={() => setFocusedBtn(1)}
              onClick={() => {
                audioManager.playMenuClick();
                setScreen('MAIN_MENU');
              }}
            >
              <span>MENU PRINCIPAL</span>
            </button>
          </div>
        </div>
      </div>

      <div className="ps2-footer-bar">
        <div style={{ display: 'flex', gap: 22 }}>
          <span><b style={{ color: '#facc15' }}>←→</b> Selecionar</span>
          <span><b style={{ color: '#22c55e' }}>ENTER</b> Confirmar</span>
        </div>
        <span style={{ color: '#94a3b8' }}>RESULTADO FINAL</span>
      </div>
    </div>
  );
};
