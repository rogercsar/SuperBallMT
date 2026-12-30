import React, { useEffect, useRef, useState } from 'react';
import { RotateCcw, Home, Trophy } from 'lucide-react';
import { getTeamById } from '../data/teams';
import { TeamCrest } from '../components/TeamCrest';
import { audioManager } from '../components/AudioManager';
import { advanceTournamentMatch, refreshUserProfile, saveMatchResult } from '../services/database';
import { p2pManager, useP2PStore } from '../services/p2pManager';
import { useGameStore } from '../store/gameStore';
import { useMatchStore } from '../store/matchStore';

export const PostMatchScreen: React.FC = () => {
  const setScreen = useGameStore((s) => s.setScreen);
  const homeTeamId = useGameStore((s) => s.homeTeamId);
  const awayTeamId = useGameStore((s) => s.awayTeamId);
  const activeTournamentId = useGameStore((s) => s.activeTournamentId);
  const setActiveTournamentId = useGameStore((s) => s.setActiveTournamentId);

  const homeScore = useMatchStore((s) => s.homeScore);
  const awayScore = useMatchStore((s) => s.awayScore);
  const penalties = useMatchStore((s) => s.penalties);
  const stats = useMatchStore((s) => s.stats);

  const p2pStatus = useP2PStore((s) => s.connectionStatus);
  const p2pRole = useP2PStore((s) => s.role);
  const isP2PGuest = p2pStatus === 'connected' && p2pRole === 'guest';

  const [focusedBtn, setFocusedBtn] = useState<0 | 1>(0);
  const [saveError, setSaveError] = useState<string | null>(null);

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
      try {
        // Flip attribution for P2P Guest so Guest receives their own wins/losses/goals
        const saveRes = await saveMatchResult({
          profileId: state.currentProfile?.id,
          tournamentId: state.activeTournamentId,
          homeTeamId: isP2PGuest ? awayTeamId : homeTeamId,
          awayTeamId: isP2PGuest ? homeTeamId : awayTeamId,
          homeScore: isP2PGuest ? awayScore : homeScore,
          awayScore: isP2PGuest ? homeScore : awayScore,
          homePossession: isP2PGuest ? awayPossPct : homePossPct,
          homeShots: isP2PGuest ? stats.awayShots : stats.homeShots,
          awayShots: isP2PGuest ? stats.homeShots : stats.awayShots,
          matchMode: state.matchMode,
          penaltyHomeScore: penalties
            ? isP2PGuest
              ? penalties.awayScore
              : penalties.homeScore
            : null,
          penaltyAwayScore: penalties
            ? isP2PGuest
              ? penalties.homeScore
              : penalties.awayScore
            : null,
          penaltyWinner: penalties?.winner
            ? isP2PGuest
              ? penalties.winner === 'home'
                ? 'away'
                : 'home'
              : penalties.winner
            : null,
        });
        if (!saveRes.ok && state.currentProfile && !state.currentProfile.id.startsWith('local-')) {
          setSaveError('Não foi possível sincronizar o resultado com o ranking online.');
        }
        if (state.activeTournamentId) {
          await advanceTournamentMatch({
            tournamentId: state.activeTournamentId,
            profileId: state.currentProfile?.id,
            userHomeScore: homeScore,
            userAwayScore: awayScore,
            penaltyHomeScore: penalties?.homeScore ?? null,
            penaltyAwayScore: penalties?.awayScore ?? null,
            penaltyWinner: penalties?.winner ?? null,
          });
        }
        if (state.currentProfile?.id) {
          const refreshed = await refreshUserProfile(state.currentProfile.id);
          if (refreshed) state.setCurrentProfile(refreshed);
        }
      } catch {
        setSaveError('Erro ao salvar histórico da partida.');
      }
    };
    run();
  }, []);

  const goPrimary = () => {
    audioManager.playMenuConfirm();
    if (activeTournamentId) {
      setScreen('COPA_MT');
    } else {
      setScreen('LOADING');
    }
  };

  const goMainMenu = () => {
    audioManager.playMenuClick();
    p2pManager.resetMatchP2P();
    setActiveTournamentId(null);
    setScreen('MAIN_MENU');
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'ArrowLeft' || e.code === 'ArrowRight' || e.code === 'Tab') {
        e.preventDefault();
        audioManager.playMenuClick();
        setFocusedBtn((b) => (b === 0 ? 1 : 0));
      } else if (e.code === 'Enter') {
        e.preventDefault();
        if (focusedBtn === 0) goPrimary();
        else goMainMenu();
      } else if (e.code === 'Escape') {
        e.preventDefault();
        goMainMenu();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [focusedBtn, activeTournamentId]);

  const renderStatBar = (label: string, leftVal: number, rightVal: number, suffix = '') => {
    const total = Math.max(1, leftVal + rightVal);
    const leftPct = Math.round((leftVal / total) * 100);
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
        <div className="tabular" style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12 }}>
          <span style={{ color: '#e8b84b', fontWeight: 700 }}>{leftVal}{suffix}</span>
          <span style={{ color: '#aeb9ad', fontSize: 11 }}>{label}</span>
          <span style={{ color: '#258a55', fontWeight: 700 }}>{rightVal}{suffix}</span>
        </div>
        <div style={{ height: 4, borderRadius: 99, background: '#258a55', display: 'flex', overflow: 'hidden' }}>
          <div style={{ width: `${leftPct}%`, height: '100%', background: '#e8b84b' }} />
        </div>
      </div>
    );
  };

  return (
    <div className="ui-backdrop" style={{ zIndex: 30, alignItems: 'center', padding: '36px 24px' }}>
      <div className="font-display" style={{ fontSize: 22, color: '#aeb9ad', letterSpacing: 3 }}>
        FIM DE JOGO
      </div>

      <div style={{ width: 'min(480px, 90vw)', display: 'flex', flexDirection: 'column', gap: 22 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-around' }}>
          <div style={{ textAlign: 'center' }}>
            <TeamCrest team={homeTeam} size={64} />
            <div className="font-display" style={{ fontSize: 15, marginTop: 6 }}>{homeTeam.name}</div>
          </div>

          <div style={{ textAlign: 'center' }}>
            <div className="font-display tabular" style={{ fontSize: 54, color: '#e8b84b', lineHeight: 1 }}>
              {homeScore} - {awayScore}
            </div>
            {penalties && (
              <div className="tabular" style={{ fontSize: 13, color: '#258a55', fontWeight: 700, marginTop: 4 }}>
                Pênaltis: {penalties.homeScore} - {penalties.awayScore}
              </div>
            )}
          </div>

          <div style={{ textAlign: 'center' }}>
            <TeamCrest team={awayTeam} size={64} />
            <div className="font-display" style={{ fontSize: 15, marginTop: 6 }}>{awayTeam.name}</div>
          </div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {renderStatBar('POSSE DE BOLA', homePossPct, awayPossPct, '%')}
          {renderStatBar('FINALIZAÇÕES', stats.homeShots, stats.awayShots)}
          {renderStatBar('FALTAS', stats.homeFouls, stats.awayFouls)}
          {renderStatBar('IMPEDIMENTOS', stats.homeOffsides, stats.awayOffsides)}
          {renderStatBar('CARTÕES AMARELOS', stats.homeYellowCards, stats.awayYellowCards)}
          {(stats.homeRedCards > 0 || stats.awayRedCards > 0) &&
            renderStatBar('CARTÕES VERMELHOS', stats.homeRedCards, stats.awayRedCards)}
        </div>

        {saveError && (
          <div role="alert" style={{ textAlign: 'center', fontSize: 11, color: '#fca5a5' }}>
            {saveError}
          </div>
        )}
      </div>

      <div style={{ display: 'flex', gap: 12 }}>
        <button
          type="button"
          className={`ui-pill ${focusedBtn === 0 ? 'ui-pill-green' : ''}`}
          onMouseEnter={() => setFocusedBtn(0)}
          onClick={goPrimary}
        >
          {activeTournamentId ? <Trophy size={14} /> : <RotateCcw size={14} />}
          <span>{activeTournamentId ? 'Continuar Copa MT' : 'Revanche'}</span>
        </button>

        <button
          type="button"
          className={`ui-pill ${focusedBtn === 1 ? 'ui-pill-primary' : ''}`}
          onMouseEnter={() => setFocusedBtn(1)}
          onClick={goMainMenu}
        >
          <Home size={14} />
          <span>Menu Principal</span>
        </button>
      </div>
    </div>
  );
};
