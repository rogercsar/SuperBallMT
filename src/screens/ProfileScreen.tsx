import React, { useEffect, useState } from 'react';
import { ArrowLeft, Trophy, History, LogOut, User } from 'lucide-react';
import { getTeamById } from '../data/teams';
import { TeamCrest } from '../components/TeamCrest';
import { audioManager } from '../components/AudioManager';
import { p2pManager } from '../services/p2pManager';
import {
  fetchGlobalRanking,
  fetchUserMatches,
  fetchUserTournaments,
  MatchHistoryRecord,
  refreshUserProfile,
  TournamentRecord,
  UserProfile,
} from '../services/database';
import { useGameStore } from '../store/gameStore';

type ProfileTab = 'matches' | 'tournaments' | 'ranking';

export const ProfileScreen: React.FC = () => {
  const setScreen = useGameStore((s) => s.setScreen);
  const currentProfile = useGameStore((s) => s.currentProfile);
  const setCurrentProfile = useGameStore((s) => s.setCurrentProfile);

  const [tab, setTab] = useState<ProfileTab>('matches');
  const [matches, setMatches] = useState<MatchHistoryRecord[]>([]);
  const [tournaments, setTournaments] = useState<TournamentRecord[]>([]);
  const [ranking, setRanking] = useState<UserProfile[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    const load = async () => {
      setLoading(true);
      const [refreshed, hist, tourns, rank] = await Promise.all([
        currentProfile?.id ? refreshUserProfile(currentProfile.id) : Promise.resolve(null),
        currentProfile?.id ? fetchUserMatches(currentProfile.id) : Promise.resolve([]),
        currentProfile?.id ? fetchUserTournaments(currentProfile.id) : Promise.resolve([]),
        fetchGlobalRanking(),
      ]);
      if (!active) return;
      if (refreshed) setCurrentProfile(refreshed);
      setMatches(hist);
      setTournaments(tourns);
      setRanking(rank);
      setLoading(false);
    };
    load();
    return () => {
      active = false;
    };
  }, []);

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

  const favTeam = getTeamById(currentProfile?.favorite_team_id || 'coxipo');

  return (
    <div className="ui-backdrop" style={{ zIndex: 30, padding: '18px 28px' }}>
      {/* Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <TeamCrest team={favTeam} size={40} />
          <div>
            <div className="font-display" style={{ fontSize: 22, color: '#facc15', lineHeight: 1 }}>
              {currentProfile?.username || 'Convidado MT'}
            </div>
            <div style={{ fontSize: 11, color: '#94a3b8', marginTop: 2 }}>
              {favTeam.name} • {favTeam.city}
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', gap: 8 }}>
          <button
            className="ui-pill ui-pill-red"
            style={{ padding: '6px 12px', fontSize: 11 }}
            onClick={() => {
              audioManager.playMenuClick();
              p2pManager.disconnectLobby();
              setCurrentProfile(null);
              setScreen('AUTH');
            }}
          >
            <LogOut size={13} />
            <span>Trocar Conta</span>
          </button>
          <button
            className="ui-pill"
            style={{ padding: '6px 14px', fontSize: 12 }}
            onClick={() => {
              audioManager.playMenuClick();
              setScreen('MAIN_MENU');
            }}
          >
            <ArrowLeft size={13} />
            <span>Voltar</span>
          </button>
        </div>
      </div>

      {/* Stats Summary + Tabs */}
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: 12,
          maxWidth: 880,
          width: '100%',
          alignSelf: 'center',
          marginTop: 10,
        }}
      >
        <div className="tabular" style={{ display: 'flex', gap: 16, fontSize: 13 }}>
          <span>
            <b style={{ color: '#4ade80', fontSize: 16 }}>{currentProfile?.wins ?? 0}</b>{' '}
            <span style={{ color: '#94a3b8' }}>Vitórias</span>
          </span>
          <span>
            <b style={{ color: '#facc15', fontSize: 16 }}>{currentProfile?.draws ?? 0}</b>{' '}
            <span style={{ color: '#94a3b8' }}>Empates</span>
          </span>
          <span>
            <b style={{ color: '#f87171', fontSize: 16 }}>{currentProfile?.losses ?? 0}</b>{' '}
            <span style={{ color: '#94a3b8' }}>Derrotas</span>
          </span>
          <span>
            <b style={{ color: '#38bdf8', fontSize: 16 }}>{currentProfile?.goals_scored ?? 0}</b>{' '}
            <span style={{ color: '#94a3b8' }}>Gols</span>
          </span>
        </div>

        <div style={{ display: 'flex', gap: 6 }}>
          <button
            className={`ui-pill ${tab === 'matches' ? 'ui-pill-primary' : ''}`}
            style={{ padding: '6px 14px', fontSize: 12 }}
            onClick={() => {
              audioManager.playMenuClick();
              setTab('matches');
            }}
          >
            <History size={13} />
            <span>Últimas Partidas</span>
          </button>
          <button
            className={`ui-pill ${tab === 'tournaments' ? 'ui-pill-primary' : ''}`}
            style={{ padding: '6px 14px', fontSize: 12 }}
            onClick={() => {
              audioManager.playMenuClick();
              setTab('tournaments');
            }}
          >
            <Trophy size={13} />
            <span>Torneios</span>
          </button>
          <button
            className={`ui-pill ${tab === 'ranking' ? 'ui-pill-primary' : ''}`}
            style={{ padding: '6px 14px', fontSize: 12 }}
            onClick={() => {
              audioManager.playMenuClick();
              setTab('ranking');
            }}
          >
            <Trophy size={13} />
            <span>Ranking Geral</span>
          </button>
        </div>
      </div>

      {/* Content */}
      <div
        className="ui-surface"
        style={{
          flex: 1,
          margin: '10px 0',
          padding: '14px 18px',
          overflowY: 'auto',
          maxWidth: 880,
          width: '100%',
          alignSelf: 'center',
        }}
      >
        {loading ? (
          <div style={{ textAlign: 'center', color: '#94a3b8', padding: 32, fontSize: 13 }}>
            Carregando dados...
          </div>
        ) : tab === 'matches' ? (
          matches.length === 0 ? (
            <div style={{ textAlign: 'center', color: '#94a3b8', padding: 32, fontSize: 13 }}>
              {currentProfile?.id.startsWith('local-')
                ? 'Faça login com uma conta cadastrada para registrar seu histórico no banco.'
                : 'Nenhuma partida registrada ainda. Jogue um amistoso ou a Copa MT!'}
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column' }}>
              {matches.map((m) => {
                const home = getTeamById(m.home_team_id);
                const away = getTeamById(m.away_team_id);
                const resLabel =
                  m.home_score > m.away_score ? 'V' : m.home_score === m.away_score ? 'E' : 'D';
                const resColor =
                  resLabel === 'V' ? '#4ade80' : resLabel === 'E' ? '#facc15' : '#f87171';
                return (
                  <div
                    key={m.id}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      padding: '10px 6px',
                      borderBottom: '1px solid rgba(255,255,255,0.07)',
                      fontSize: 13,
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                      <span
                        className="font-display"
                        style={{
                          width: 24,
                          height: 24,
                          borderRadius: '50%',
                          background: `${resColor}22`,
                          color: resColor,
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          fontSize: 12,
                        }}
                      >
                        {resLabel}
                      </span>
                      <TeamCrest team={home} size={24} />
                      <span className="font-display" style={{ fontSize: 14 }}>{home.shortName}</span>
                      <span className="tabular font-display" style={{ color: '#facc15', fontSize: 16 }}>
                        {m.home_score} - {m.away_score}
                      </span>
                      <span className="font-display" style={{ fontSize: 14 }}>{away.shortName}</span>
                      <TeamCrest team={away} size={24} />
                    </div>
                    <div className="tabular" style={{ fontSize: 11, color: '#94a3b8' }}>
                      {m.home_possession}% posse • {m.home_shots}x{m.away_shots} chutes
                    </div>
                  </div>
                );
              })}
            </div>
          )
        ) : tab === 'tournaments' ? (
          tournaments.length === 0 ? (
            <div style={{ textAlign: 'center', color: '#94a3b8', padding: 32, fontSize: 13 }}>
              Nenhum campeonato iniciado ainda. Acesse a Copa Mato Grosso no menu principal!
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {tournaments.map((t) => {
                const club = getTeamById(t.chosen_team_id);
                const isActive = t.status === 'active';
                const isChampion = t.current_stage === 'champion' || t.status === 'completed';
                const statusText = isActive
                  ? `EM ANDAMENTO (${t.current_stage.toUpperCase()})`
                  : isChampion
                    ? 'CAMPEÃO'
                    : t.status === 'eliminated'
                      ? 'ELIMINADO'
                      : 'ENCERRADO';
                const statusColor = isActive ? '#38bdf8' : isChampion ? '#facc15' : '#f87171';

                const allSlots = [
                  ...(t.bracket_json?.quartas ?? []).map((s) => ({ fase: 'QF', ...s })),
                  ...(t.bracket_json?.semi ?? []).map((s) => ({ fase: 'SF', ...s })),
                  ...(t.bracket_json?.final ?? []).map((s) => ({ fase: 'FN', ...s })),
                ].filter(
                  (s) =>
                    (s.homeId === t.chosen_team_id || s.awayId === t.chosen_team_id) &&
                    s.winnerId !== undefined
                );

                return (
                  <div
                    key={t.id}
                    style={{
                      padding: '10px 12px',
                      borderBottom: '1px solid rgba(255,255,255,0.08)',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 8,
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                        <TeamCrest team={club} size={28} />
                        <div>
                          <div className="font-display" style={{ fontSize: 15, color: '#fff' }}>
                            {t.name} • <span style={{ color: '#facc15' }}>{club.name}</span>
                          </div>
                          <div style={{ fontSize: 11, color: statusColor, fontWeight: 700 }}>{statusText}</div>
                        </div>
                      </div>
                      {isActive && (
                        <button
                          className="ui-pill ui-pill-green"
                          style={{ padding: '5px 12px', fontSize: 11 }}
                          onClick={() => {
                            audioManager.playMenuConfirm();
                            setScreen('COPA_MT');
                          }}
                        >
                          Continuar
                        </button>
                      )}
                    </div>

                    {allSlots.length > 0 && (
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                        {allSlots.map((s, i) => {
                          const h = getTeamById(s.homeId);
                          const a = getTeamById(s.awayId);
                          const won = s.winnerId === t.chosen_team_id;
                          return (
                            <span
                              key={i}
                              className="tabular"
                              style={{
                                fontSize: 11,
                                padding: '3px 10px',
                                borderRadius: 9999,
                                background: won ? 'rgba(34,197,94,0.14)' : 'rgba(239,68,68,0.14)',
                                color: won ? '#86efac' : '#fca5a5',
                              }}
                            >
                              {s.fase}: {h.shortName} {s.homeScore ?? 0}x{s.awayScore ?? 0} {a.shortName}
                            </span>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )
        ) : ranking.length === 0 ? (
          <div style={{ textAlign: 'center', color: '#94a3b8', padding: 32, fontSize: 13 }}>
            Nenhum jogador encontrado no ranking.
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column' }}>
            {ranking.map((u, idx) => {
              const isMe = u.id === currentProfile?.id;
              const pts = (u.wins ?? 0) * 3 + (u.draws ?? 0);
              const team = getTeamById(u.favorite_team_id || 'coxipo');
              const medalColor =
                idx === 0 ? '#facc15' : idx === 1 ? '#cbd5e1' : idx === 2 ? '#fb923c' : '#64748b';
              return (
                <div
                  key={u.id}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    padding: '9px 8px',
                    borderBottom: '1px solid rgba(255,255,255,0.07)',
                    background: isMe ? 'rgba(250, 204, 21, 0.08)' : 'transparent',
                    borderRadius: isMe ? 8 : 0,
                    fontSize: 13,
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    <span className="font-display tabular" style={{ width: 28, color: medalColor, fontSize: 15 }}>
                      #{idx + 1}
                    </span>
                    <TeamCrest team={team} size={24} />
                    <div>
                      <span className="font-display" style={{ fontSize: 14, color: isMe ? '#facc15' : '#fff' }}>
                        {u.username}
                      </span>
                      {isMe && <User size={11} color="#facc15" style={{ display: 'inline', marginLeft: 6 }} />}
                    </div>
                  </div>
                  <div className="tabular" style={{ display: 'flex', gap: 14, fontSize: 12 }}>
                    <span style={{ color: '#4ade80' }}>{u.wins}V</span>
                    <span style={{ color: '#facc15' }}>{u.draws}E</span>
                    <span style={{ color: '#f87171' }}>{u.losses}D</span>
                    <span style={{ color: '#38bdf8' }}>{u.goals_scored}G</span>
                    <b style={{ color: '#fff', minWidth: 44, textAlign: 'right' }}>{pts} pts</b>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <div />
    </div>
  );
};
