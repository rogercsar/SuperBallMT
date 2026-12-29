import React, { useEffect, useRef, useState } from 'react';
import { RotateCcw, Home, Trophy } from 'lucide-react';
import { getTeamById } from '../data/teams';
import { TeamCrest } from '../components/TeamCrest';
import { audioManager } from '../components/AudioManager';
import { advanceTournamentMatch, refreshUserProfile, saveMatchResult } from '../services/database';
import { useGameStore } from '../store/gameStore';
import { useMatchStore } from '../store/matchStore';

export const PostMatchScreen: React.FC = () => {
  const setScreen = useGameStore((s) => s.setScreen);
  const homeTeamId = useGameStore((s) => s.homeTeamId);
  const awayTeamId = useGameStore((s) => s.awayTeamId);
  const activeTournamentId = useGameStore((s) => s.activeTournamentId);

  const homeScore = useMatchStore((s) => s.homeScore);
  const awayScore = useMatchStore((s) => s.awayScore);
  const penalties = useMatchStore((s) => s.penalties);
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
    const run = async () => {
      await saveMatchResult({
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
      if (state.activeTournamentId) {
        await advanceTournamentMatch({
          tournamentId: state.activeTournamentId,
          userHomeScore: homeScore,
          userAwayScore: awayScore,
          penaltyWinner: penalties?.winner ?? null,
        });
      }
      if (state.currentProfile?.id) {
        const refreshed = await refreshUserProfile(state.currentProfile.id);
        if (refreshed) state.setCurrentProfile(refreshed);
      }
    };
    run();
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
        <div className="tabular" style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12 }}>
          <span style={{ color: '#facc15', fontWeight: 700 }}>{leftVal}{suffix}</span>
          <span style={{ color: '#94a3b8', fontSize: 11 }}>{label}</span>
          <span style={{ color: '#38bdf8', fontWeight: 700 }}>{rightVal}{suffix}</span>
        </div>
        <div style={{ height: 4, borderRadius: 99, background: '#38bdf8', display: 'flex', overflow: 'hidden' }}>
          <div style={{ width: `${leftPct}%`, height: '100%', background: '#facc15' }} />
        </div>
      </div>
    );
  };

  return (
    <div className="ui-backdrop" style={{ zIndex: 30, alignItems: 'center', padding: '36px 24px' }}>
      <div className="font-display" style={{ fontSize: 22, color: '#94a3b8', letterSpacing: 3 }}>
        FIM DE JOGO
      </div>

      <div style={{ width: 'min(480px, 90vw)', display: 'flex', flexDirection: 'column', gap: 24 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-around' }}>
          <div style={{ textAlign: 'center' }}>
            <TeamCrest team={homeTeam} size={64} />
            <div className="font-display" style={{ fontSize: 15, marginTop: 6 }}>{homeTeam.name}</div>
          </div>

          <div style={{ textAlign: 'center' }}>
            <div className="font-display tabular" style={{ fontSize: 54, color: '#facc15', lineHeight: 1 }}>
              {homeScore} - {awayScore}
            </div>
            {penalties && (
              <div className="tabular" style={{ fontSize: 13, color: '#38bdf8', fontWeight: 700, marginTop: 4 }}>
                Pênaltis: {penalties.homeScore} - {penalties.awayScore}
              </div>
            )}
          </div>

          <div style={{ textAlign: 'center' }}>
            <TeamCrest team={awayTeam} size={64} />
            <div className="font-display" style={{ fontSize: 15, marginTop: 6 }}>{awayTeam.name}</div>
          </div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {renderStatBar('POSSE DE BOLA', homePossPct, awayPossPct, '%')}
          {renderStatBar('FINALIZAÇÕES', stats.homeShots, stats.awayShots)}
        </div>
      </div>

      <div style={{ display: 'flex', gap: 12 }}>
        {activeTournamentId ? (
          <button
            className="ui-pill ui-pill-green"
            onClick={() => {
              audioManager.playMenuConfirm();
              setScreen('COPA_MT');
            }}
          >
            <Trophy size={14} />
            <span>Continuar Copa MT</span>
          </button>
        ) : (
          <button
            className={`ui-pill ${focusedBtn === 0 ? 'ui-pill-green' : ''}`}
            onMouseEnter={() => setFocusedBtn(0)}
            onClick={() => {
              audioManager.playMenuConfirm();
              setScreen('LOADING');
            }}
          >
            <RotateCcw size={14} />
            <span>Revanche</span>
          </button>
        )}

        <button
          className={`ui-pill ${focusedBtn === 1 ? 'ui-pill-primary' : ''}`}
          onMouseEnter={() => setFocusedBtn(1)}
          onClick={() => {
            audioManager.playMenuClick();
            setScreen('MAIN_MENU');
          }}
        >
          <Home size={14} />
          <span>Menu Principal</span>
        </button>
      </div>
    </div>
  );
};
