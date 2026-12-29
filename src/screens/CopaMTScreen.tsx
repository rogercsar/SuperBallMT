import React, { useEffect, useState } from 'react';
import { Play, ArrowLeft, Check, Trophy, RotateCcw } from 'lucide-react';
import { getTeamById, MT_TEAMS } from '../data/teams';
import { TeamCrest } from '../components/TeamCrest';
import { audioManager } from '../components/AudioManager';
import {
  createTournamentInSupabase,
  loadActiveTournament,
  TournamentMatchSlot,
  TournamentRecord,
} from '../services/database';
import { useGameStore } from '../store/gameStore';

export const CopaMTScreen: React.FC = () => {
  const setScreen = useGameStore((s) => s.setScreen);
  const selectHomeTeam = useGameStore((s) => s.selectHomeTeam);
  const selectAwayTeam = useGameStore((s) => s.selectAwayTeam);
  const currentProfile = useGameStore((s) => s.currentProfile);
  const setActiveTournamentId = useGameStore((s) => s.setActiveTournamentId);

  const [loading, setLoading] = useState(true);
  const [tournament, setTournament] = useState<TournamentRecord | null>(null);
  const [chosenTeamId, setChosenTeamId] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const load = async () => {
      setLoading(true);
      const saved = await loadActiveTournament(currentProfile?.id);
      if (!active) return;
      if (saved && saved.bracket_json) {
        setTournament(saved);
        setChosenTeamId(saved.chosen_team_id);
        setActiveTournamentId(saved.id);
      }
      setLoading(false);
    };
    load();
    return () => {
      active = false;
    };
  }, [currentProfile?.id]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Escape') {
        e.preventDefault();
        audioManager.playMenuClick();
        setScreen('MAIN_MENU');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [setScreen]);

  const playMatch = (homeId: string, awayId: string) => {
    if (!tournament) return;
    audioManager.playMenuConfirm();
    setActiveTournamentId(tournament.id);
    // Ensure user team is always Home for controls
    const userIsAway = awayId === tournament.chosen_team_id;
    selectHomeTeam(userIsAway ? awayId : homeId);
    selectAwayTeam(userIsAway ? homeId : awayId);
    useGameStore.getState().updateOptions({ penaltiesEnabled: true });
    setScreen('TEAM_MANAGEMENT', 'COPA_MT');
  };

  const renderMatchRow = (slot: TournamentMatchSlot, idx: number, canPlay: boolean) => {
    const home = getTeamById(slot.homeId);
    const away = getTeamById(slot.awayId);
    const isUserMatch =
      tournament && (slot.homeId === tournament.chosen_team_id || slot.awayId === tournament.chosen_team_id);
    const finished = slot.winnerId !== undefined;

    return (
      <div
        key={idx}
        className="ui-surface"
        style={{
          padding: '10px 16px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          borderColor: isUserMatch ? 'rgba(250,204,21,0.7)' : 'rgba(255,255,255,0.1)',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <TeamCrest team={home} size={30} />
          <span className="font-display" style={{ fontSize: 15, color: slot.winnerId === home.id ? '#4ade80' : '#fff' }}>
            {home.name}
          </span>
          <span className="tabular font-display" style={{ fontSize: 14, color: '#facc15', margin: '0 4px' }}>
            {finished ? `${slot.homeScore ?? 0} - ${slot.awayScore ?? 0}` : 'vs'}
          </span>
          <span className="font-display" style={{ fontSize: 15, color: slot.winnerId === away.id ? '#4ade80' : '#fff' }}>
            {away.name}
          </span>
          <TeamCrest team={away} size={30} />
        </div>

        {!finished && canPlay && isUserMatch ? (
          <button
            className="ui-pill ui-pill-green"
            style={{ padding: '6px 14px', fontSize: 12 }}
            onClick={() => playMatch(home.id, away.id)}
          >
            <Play size={13} />
            <span>Jogar</span>
          </button>
        ) : (
          <span style={{ fontSize: 11, color: finished ? '#4ade80' : '#64748b', fontWeight: 600 }}>
            {finished ? 'Encerrado' : 'Aguardando'}
          </span>
        )}
      </div>
    );
  };

  const stageTitle =
    tournament?.current_stage === 'quartas'
      ? 'QUARTAS DE FINAL'
      : tournament?.current_stage === 'semi'
        ? 'SEMIFINAL'
        : tournament?.current_stage === 'final'
          ? 'GRANDE FINAL'
          : tournament?.current_stage === 'champion'
            ? 'CAMPEÃO DA COPA MT!'
            : 'ELIMINADO';

  return (
    <div className="ui-backdrop" style={{ zIndex: 25, padding: '18px 28px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <h2 className="font-display" style={{ fontSize: 24, color: '#facc15' }}>
          COPA MATO GROSSO
        </h2>
        <div style={{ display: 'flex', gap: 8 }}>
          {tournament && (
            <button
              className="ui-pill"
              style={{ padding: '6px 12px', fontSize: 11 }}
              onClick={() => {
                audioManager.playMenuClick();
                setTournament(null);
                setActiveTournamentId(null);
              }}
            >
              <RotateCcw size={13} />
              <span>Novo Torneio</span>
            </button>
          )}
          <button
            className="ui-pill"
            style={{ padding: '6px 14px', fontSize: 12 }}
            onClick={() => {
              audioManager.playMenuClick();
              setScreen('MAIN_MENU');
            }}
          >
            <ArrowLeft size={14} />
            <span>Voltar</span>
          </button>
        </div>
      </div>

      {loading ? (
        <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#94a3b8' }}>
          Carregando campeonato...
        </div>
      ) : !tournament ? (
        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'center', gap: 20, maxWidth: 780, width: '100%', margin: '0 auto' }}>
          <div style={{ textAlign: 'center', fontSize: 13, color: '#cbd5e1' }}>
            Escolha o clube que você vai comandar no mata-mata estadual (progresso salvo no banco)
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 12 }}>
            {MT_TEAMS.map((team) => {
              const isSelected = chosenTeamId === team.id;
              return (
                <button
                  key={team.id}
                  onClick={() => {
                    audioManager.playMenuClick();
                    setChosenTeamId(team.id);
                  }}
                  className="ui-surface"
                  style={{
                    padding: '12px 10px',
                    cursor: 'pointer',
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    gap: 6,
                    color: '#fff',
                    borderColor: isSelected ? '#facc15' : 'rgba(255,255,255,0.1)',
                    transform: isSelected ? 'scale(1.04)' : 'scale(1)',
                    transition: 'transform 0.14s ease',
                  }}
                >
                  <TeamCrest team={team} size={44} />
                  <span className="font-display" style={{ fontSize: 15 }}>{team.name}</span>
                  <span style={{ fontSize: 10, color: '#94a3b8' }}>{team.city}</span>
                  {isSelected && <Check size={14} color="#facc15" />}
                </button>
              );
            })}
          </div>

          <div style={{ display: 'flex', justifyContent: 'center' }}>
            <button
              className="ui-pill ui-pill-green"
              disabled={!chosenTeamId}
              onClick={async () => {
                if (!chosenTeamId) return;
                audioManager.playMenuConfirm();
                const created = await createTournamentInSupabase(currentProfile?.id, chosenTeamId);
                setTournament(created);
                setActiveTournamentId(created.id);
              }}
            >
              <span>Iniciar Copa MT</span>
            </button>
          </div>
        </div>
      ) : (
        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'center', gap: 14, maxWidth: 680, width: '100%', margin: '0 auto' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 10 }}>
            <Trophy size={20} color="#facc15" />
            <span className="font-display" style={{ fontSize: 20, color: '#facc15', letterSpacing: 1 }}>
              {stageTitle}
            </span>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 12, maxHeight: '64vh', overflowY: 'auto', paddingRight: 4 }}>
            {tournament.bracket_json?.final && tournament.bracket_json.final.length > 0 && (
              <>
                <div style={{ fontSize: 10, color: '#facc15', fontWeight: 700, letterSpacing: 1 }}>FINAL</div>
                {tournament.bracket_json.final.map((slot, idx) =>
                  renderMatchRow(slot, idx, tournament.status === 'active' && tournament.current_stage === 'final')
                )}
              </>
            )}
            {tournament.bracket_json?.semi && tournament.bracket_json.semi.length > 0 && (
              <>
                <div style={{ fontSize: 10, color: '#38bdf8', fontWeight: 700, letterSpacing: 1 }}>SEMIFINAL</div>
                {tournament.bracket_json.semi.map((slot, idx) =>
                  renderMatchRow(slot, idx, tournament.status === 'active' && tournament.current_stage === 'semi')
                )}
              </>
            )}
            {tournament.bracket_json?.quartas && tournament.bracket_json.quartas.length > 0 && (
              <>
                <div style={{ fontSize: 10, color: '#94a3b8', fontWeight: 700, letterSpacing: 1 }}>QUARTAS DE FINAL</div>
                {tournament.bracket_json.quartas.map((slot, idx) =>
                  renderMatchRow(slot, idx, tournament.status === 'active' && tournament.current_stage === 'quartas')
                )}
              </>
            )}
          </div>
        </div>
      )}

      <div />
    </div>
  );
};
