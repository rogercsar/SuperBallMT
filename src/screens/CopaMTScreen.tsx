import React, { useEffect, useMemo, useState } from 'react';
import { Play, ArrowLeft, Check, Trophy, RotateCcw, Search } from 'lucide-react';
import {
  INTERIOR_MUNICIPALITIES,
  MT_TEAMS,
  REGION_POLO_SUMMARY,
  TEAM_REGIONS,
  TeamRegion,
  getTeamById,
  getTeamsByRegion,
} from '../data/teams';
import { TeamCrest } from '../components/TeamCrest';
import { audioManager } from '../components/AudioManager';
import {
  abandonTournament,
  createTournamentInSupabase,
  loadLatestTournament,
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
  const [confirmReset, setConfirmReset] = useState(false);
  const [regionFilter, setRegionFilter] = useState<TeamRegion>('Clássicos MT');
  const [municipalityFilter, setMunicipalityFilter] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState('');

  useEffect(() => {
    let active = true;
    const load = async () => {
      setLoading(true);
      const saved = await loadLatestTournament(currentProfile?.id);
      if (!active) return;
      if (saved && saved.bracket_json) {
        setTournament(saved);
        setChosenTeamId(saved.chosen_team_id);
        setActiveTournamentId(saved.status === 'active' ? saved.id : null);
      }
      setLoading(false);
    };
    load();
    return () => {
      active = false;
    };
  }, [currentProfile?.id, setActiveTournamentId]);

  const filteredTeams = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const pool = q ? MT_TEAMS : getTeamsByRegion(regionFilter, regionFilter === 'Interior' ? municipalityFilter : undefined);
    if (!q) return pool;
    return pool.filter(
      (t) =>
        t.name.toLowerCase().includes(q) ||
        t.city.toLowerCase().includes(q) ||
        (t.polo ?? '').toLowerCase().includes(q)
    );
  }, [regionFilter, municipalityFilter, searchQuery]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Escape') {
        e.preventDefault();
        if (confirmReset) {
          setConfirmReset(false);
          return;
        }
        audioManager.playMenuClick();
        setScreen('MAIN_MENU');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [setScreen, confirmReset]);

  const playMatch = (homeId: string, awayId: string) => {
    if (!tournament) return;
    audioManager.playMenuConfirm();
    setActiveTournamentId(tournament.id);
    const userIsAway = awayId === tournament.chosen_team_id;
    selectHomeTeam(userIsAway ? awayId : homeId);
    selectAwayTeam(userIsAway ? homeId : awayId);
    useGameStore.getState().updateOptions({ penaltiesEnabled: true });
    setScreen('TEAM_MANAGEMENT', 'COPA_MT');
  };

  const handleResetTournament = async () => {
    audioManager.playMenuClick();
    await abandonTournament(currentProfile?.id, tournament?.id);
    setTournament(null);
    setActiveTournamentId(null);
    setConfirmReset(false);
  };

  const renderMatchRow = (slot: TournamentMatchSlot, idx: number, canPlay: boolean) => {
    const home = getTeamById(slot.homeId);
    const away = getTeamById(slot.awayId);
    const isUserMatch =
      tournament &&
      (slot.homeId === tournament.chosen_team_id || slot.awayId === tournament.chosen_team_id);
    const finished = slot.winnerId !== undefined;
    const hasPens = slot.penaltyHomeScore != null && slot.penaltyAwayScore != null;

    return (
      <div
        key={idx}
        className="ui-surface"
        style={{
          padding: '10px 16px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 10,
          flexWrap: 'wrap',
          borderColor: isUserMatch ? 'rgba(250,204,21,0.7)' : 'rgba(255,255,255,0.1)',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <TeamCrest team={home} size={30} />
          <span
            className="font-display"
            style={{ fontSize: 15, color: slot.winnerId === home.id ? '#4ade80' : '#fff' }}
          >
            {home.name}
          </span>
          <span
            className="tabular font-display"
            style={{ fontSize: 14, color: '#facc15', margin: '0 4px' }}
          >
            {finished
              ? `${slot.homeScore ?? 0} - ${slot.awayScore ?? 0}${hasPens ? ` (${slot.penaltyHomeScore}-${slot.penaltyAwayScore})` : ''}`
              : 'vs'}
          </span>
          <span
            className="font-display"
            style={{ fontSize: 15, color: slot.winnerId === away.id ? '#4ade80' : '#fff' }}
          >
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
          <span
            style={{ fontSize: 11, color: finished ? '#4ade80' : '#64748b', fontWeight: 600 }}
          >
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
    <div className="ui-backdrop" style={{ zIndex: 25, padding: '18px 24px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
        <h2 className="font-display" style={{ fontSize: 24, color: '#facc15' }}>
          COPA MATO GROSSO • PELADÃO 128
        </h2>
        <div style={{ display: 'flex', gap: 8 }}>
          {tournament &&
            (confirmReset ? (
              <>
                <button
                  className="ui-pill ui-pill-red"
                  style={{ padding: '6px 12px', fontSize: 11 }}
                  onClick={handleResetTournament}
                >
                  Confirmar Novo
                </button>
                <button
                  className="ui-pill"
                  style={{ padding: '6px 12px', fontSize: 11 }}
                  onClick={() => setConfirmReset(false)}
                >
                  Cancelar
                </button>
              </>
            ) : (
              <button
                className="ui-pill"
                style={{ padding: '6px 12px', fontSize: 11 }}
                onClick={() => {
                  audioManager.playMenuClick();
                  if (tournament.status === 'active') setConfirmReset(true);
                  else handleResetTournament();
                }}
              >
                <RotateCcw size={13} />
                <span>Novo Torneio</span>
              </button>
            ))}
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
        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 12, maxWidth: 960, width: '100%', margin: '10px auto 0', minHeight: 0 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
              {TEAM_REGIONS.map((region) => (
                <button
                  key={region}
                  className={`ui-pill ${regionFilter === region && !searchQuery ? 'ui-pill-primary' : ''}`}
                  style={{ padding: '4px 11px', fontSize: 11 }}
                  onClick={() => {
                    audioManager.playMenuClick();
                    setRegionFilter(region);
                    setMunicipalityFilter('ALL');
                    setSearchQuery('');
                  }}
                >
                  {region}
                </button>
              ))}
              {regionFilter === 'Interior' && !searchQuery && (
                <select
                  aria-label="Filtrar por município do interior"
                  value={municipalityFilter}
                  onChange={(e) => setMunicipalityFilter(e.target.value)}
                  style={{
                    padding: '4px 10px',
                    borderRadius: 9999,
                    background: 'rgba(15,23,42,0.85)',
                    border: '1px solid rgba(250,204,21,0.45)',
                    color: '#facc15',
                    fontSize: 11,
                  }}
                >
                  <option value="ALL">Todos os municípios</option>
                  {INTERIOR_MUNICIPALITIES.map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </select>
              )}
            </div>

            <div style={{ position: 'relative', minWidth: 200 }}>
              <Search
                size={12}
                color="#94a3b8"
                style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)' }}
              />
              <input
                type="text"
                placeholder="Buscar clube..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                style={{
                  width: '100%',
                  padding: '5px 10px 5px 28px',
                  borderRadius: 9999,
                  background: 'rgba(15, 23, 42, 0.78)',
                  border: '1px solid rgba(255, 255, 255, 0.16)',
                  color: '#fff',
                  fontSize: 11,
                  outline: 'none',
                }}
              />
            </div>
          </div>

          {regionFilter !== 'Clássicos MT' && !searchQuery && (
            <div style={{ fontSize: 11, color: '#cbd5e1' }}>
              {REGION_POLO_SUMMARY[regionFilter]}
            </div>
          )}

          <div
            style={{
              flex: 1,
              minHeight: 0,
              overflowY: 'auto',
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fill, minmax(150px, 1fr))',
              gap: 10,
              paddingRight: 4,
              alignContent: 'start',
            }}
          >
            {filteredTeams.map((team) => {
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
                    padding: '10px 8px',
                    cursor: 'pointer',
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    gap: 4,
                    color: '#fff',
                    borderColor: isSelected ? '#facc15' : 'rgba(255,255,255,0.1)',
                    transform: isSelected ? 'scale(1.03)' : 'scale(1)',
                    transition: 'transform 0.14s ease',
                  }}
                >
                  <TeamCrest team={team} size={38} />
                  <span className="font-display" style={{ fontSize: 13, lineHeight: 1.05, textAlign: 'center' }}>
                    {team.name}
                  </span>
                  <span style={{ fontSize: 9, color: '#94a3b8', textAlign: 'center' }}>
                    {team.city}
                  </span>
                  {isSelected && <Check size={14} color="#facc15" />}
                </button>
              );
            })}
          </div>

          <div style={{ display: 'flex', justifyContent: 'center', paddingTop: 4 }}>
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
              <span>Iniciar Copa MT (Chave da Região)</span>
            </button>
          </div>
        </div>
      ) : (
        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'center', gap: 14, maxWidth: 680, width: '100%', margin: '0 auto' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 10 }}>
            <Trophy size={22} color={tournament.current_stage === 'eliminated' ? '#ef4444' : '#facc15'} />
            <span
              className="font-display"
              style={{
                fontSize: 22,
                color: tournament.current_stage === 'eliminated' ? '#fca5a5' : '#facc15',
                letterSpacing: 1,
              }}
            >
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
