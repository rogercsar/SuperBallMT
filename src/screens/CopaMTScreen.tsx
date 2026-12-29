import React, { useEffect, useMemo, useState } from 'react';
import { Trophy, Play, GitBranch, ListOrdered, CheckCircle2 } from 'lucide-react';
import { MT_TEAMS, TeamData } from '../data/teams';
import { TeamCrest } from '../components/TeamCrest';
import { audioManager } from '../components/AudioManager';
import { createTournamentInSupabase } from '../services/database';
import { useGameStore } from '../store/gameStore';

type CopaStep = 'pick_team' | 'tournament';
type CopaTab = 'bracket' | 'standings';

export const CopaMTScreen: React.FC = () => {
  const setScreen = useGameStore((s) => s.setScreen);
  const selectHomeTeam = useGameStore((s) => s.selectHomeTeam);
  const selectAwayTeam = useGameStore((s) => s.selectAwayTeam);

  const [step, setStep] = useState<CopaStep>('pick_team');
  const [chosenTeamId, setChosenTeamId] = useState<string | null>(null);
  const [tab, setTab] = useState<CopaTab>('bracket');

  const quarterFinals = useMemo(() => {
    if (!chosenTeamId) return [];
    const userTeam = MT_TEAMS.find((t) => t.id === chosenTeamId) ?? MT_TEAMS[0];
    const others = MT_TEAMS.filter((t) => t.id !== userTeam.id);
    return [
      [userTeam, others[0]],
      [others[1], others[2]],
      [others[3], others[4]],
      [others[5], others[6]],
    ] as [TeamData, TeamData][];
  }, [chosenTeamId]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Escape') {
        e.preventDefault();
        audioManager.playMenuClick();
        if (step === 'tournament') setStep('pick_team');
        else setScreen('MAIN_MENU');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [step]);

  const playMatch = (homeId: string, awayId: string) => {
    audioManager.playMenuConfirm();
    selectHomeTeam(homeId);
    selectAwayTeam(awayId);
    setScreen('TEAM_MANAGEMENT', 'COPA_MT');
  };

  return (
    <div className="ps2-backdrop" style={{ zIndex: 25 }}>
      <div className="ps2-top-bar">
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <Trophy size={20} color="#facc15" />
          <span className="font-display" style={{ fontSize: 13, color: '#38bdf8' }}>TORNEIO</span>
        </div>
        <h2 className="font-display" style={{ fontSize: 21, color: '#facc15' }}>
          COPA MATO GROSSO
        </h2>
        <button
          className="bp-btn"
          style={{ padding: '5px 14px', fontSize: 12 }}
          onClick={() => {
            audioManager.playMenuClick();
            if (step === 'tournament') setStep('pick_team');
            else setScreen('MAIN_MENU');
          }}
        >
          <span>{step === 'tournament' ? 'TROCAR CLUBE' : 'VOLTAR'}</span>
        </button>
      </div>

      <div style={{ flex: 1, padding: '16px 32px', display: 'flex', flexDirection: 'column', gap: 14, minHeight: 0 }}>
        {step === 'pick_team' ? (
          <>
            <div className="ps2-panel" style={{ padding: '12px 18px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div>
                <div className="font-display" style={{ fontSize: 16, color: '#facc15' }}>
                  ESCOLHA SEU CLUBE PARA DISPUTAR A COPA MT
                </div>
                <div style={{ fontSize: 12, color: '#cbd5e1' }}>
                  Selecione uma equipe mato-grossense para iniciar o mata-mata.
                </div>
              </div>
              <button
                className="bp-btn bp-btn-green"
                disabled={!chosenTeamId}
                onClick={async () => {
                  audioManager.playMenuConfirm();
                  if (chosenTeamId) {
                    const profId = useGameStore.getState().currentProfile?.id;
                    const tId = await createTournamentInSupabase(profId, chosenTeamId);
                    useGameStore.getState().setActiveTournamentId(tId);
                  }
                  setStep('tournament');
                }}
              >
                <span>INICIAR COPA MT</span>
              </button>
            </div>

            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(4, 1fr)',
                gap: 12,
                flex: 1,
                alignContent: 'start',
              }}
            >
              {MT_TEAMS.map((team) => {
                const isSelected = chosenTeamId === team.id;
                return (
                  <button
                    key={team.id}
                    onClick={() => {
                      audioManager.playMenuClick();
                      setChosenTeamId(team.id);
                    }}
                    className="ps2-panel"
                    style={{
                      padding: 14,
                      cursor: 'pointer',
                      textAlign: 'left',
                      display: 'flex',
                      alignItems: 'center',
                      gap: 12,
                      borderColor: isSelected ? '#facc15' : 'rgba(56,189,248,0.35)',
                      background: isSelected
                        ? 'linear-gradient(135deg, rgba(250,204,21,0.25), rgba(5,18,45,0.92))'
                        : undefined,
                    }}
                  >
                    <TeamCrest team={team} size={48} />
                    <div style={{ minWidth: 0 }}>
                      <div className="font-display" style={{ fontSize: 14, color: '#fff' }}>{team.name}</div>
                      <div style={{ fontSize: 11, color: '#94a3b8' }}>{team.city}</div>
                      {isSelected && (
                        <div style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: 10, color: '#facc15', fontWeight: 800, marginTop: 3 }}>
                          <CheckCircle2 size={12} />
                          <span>SELECIONADO</span>
                        </div>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </>
        ) : (
          <>
            <div style={{ display: 'flex', gap: 10 }}>
              <button
                className={`bp-btn ${tab === 'bracket' ? 'bp-btn-primary' : ''}`}
                onClick={() => {
                  audioManager.playMenuClick();
                  setTab('bracket');
                }}
              >
                <GitBranch size={16} />
                <span>CHAVEAMENTO</span>
              </button>
              <button
                className={`bp-btn ${tab === 'standings' ? 'bp-btn-primary' : ''}`}
                onClick={() => {
                  audioManager.playMenuClick();
                  setTab('standings');
                }}
              >
                <ListOrdered size={16} />
                <span>CLASSIFICAÇÃO</span>
              </button>
            </div>

            {tab === 'bracket' ? (
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14, flex: 1, alignContent: 'start' }}>
                {quarterFinals.map(([home, away], idx) => {
                  const isUserMatch = home.id === chosenTeamId || away.id === chosenTeamId;
                  return (
                    <div
                      key={idx}
                      className="ps2-panel"
                      style={{
                        padding: 14,
                        borderColor: isUserMatch ? '#facc15' : 'rgba(56,189,248,0.35)',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: 10,
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, color: '#facc15', fontWeight: 800 }}>
                        <span>QUARTAS DE FINAL • JOGO {idx + 1}</span>
                        {isUserMatch && <span style={{ color: '#22c55e' }}>SUA PARTIDA</span>}
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                          <TeamCrest team={home} size={40} />
                          <div>
                            <div className="font-display" style={{ fontSize: 14 }}>{home.name}</div>
                            <div style={{ fontSize: 10, color: '#94a3b8' }}>
                              {home.id === chosenTeamId ? 'SEU CLUBE' : home.city}
                            </div>
                          </div>
                        </div>
                        <span className="font-display" style={{ color: '#facc15', fontSize: 16 }}>VS</span>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8, textAlign: 'right' }}>
                          <div>
                            <div className="font-display" style={{ fontSize: 14 }}>{away.name}</div>
                            <div style={{ fontSize: 10, color: '#94a3b8' }}>{away.city}</div>
                          </div>
                          <TeamCrest team={away} size={40} />
                        </div>
                      </div>
                      {isUserMatch && (
                        <button
                          className="bp-btn bp-btn-green"
                          style={{ padding: '7px 14px', fontSize: 12 }}
                          onClick={() => playMatch(home.id, away.id)}
                        >
                          <Play size={14} />
                          <span>JOGAR MINHA PARTIDA</span>
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="ps2-panel" style={{ flex: 1, padding: 16, overflowY: 'auto' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
                  <thead>
                    <tr style={{ borderBottom: '2px solid #facc15', color: '#facc15', textAlign: 'left' }}>
                      <th style={{ padding: 8 }}>#</th>
                      <th style={{ padding: 8 }}>CLUBE</th>
                      <th style={{ padding: 8 }}>CIDADE</th>
                      <th style={{ padding: 8, textAlign: 'center' }}>PJ</th>
                      <th style={{ padding: 8, textAlign: 'center' }}>PTS</th>
                    </tr>
                  </thead>
                  <tbody>
                    {MT_TEAMS.map((t, i) => {
                      const isMine = t.id === chosenTeamId;
                      return (
                        <tr
                          key={t.id}
                          style={{
                            borderBottom: '1px solid rgba(56,189,248,0.2)',
                            background: isMine ? 'rgba(250,204,21,0.16)' : undefined,
                          }}
                        >
                          <td className="font-display" style={{ padding: 8, color: isMine ? '#facc15' : '#94a3b8' }}>
                            {i + 1}º
                          </td>
                          <td style={{ padding: 8, display: 'flex', alignItems: 'center', gap: 10 }}>
                            <TeamCrest team={t} size={26} />
                            <span className="font-display">{t.name}</span>
                            {isMine && (
                              <span style={{ fontSize: 10, background: '#facc15', color: '#020617', padding: '1px 6px', fontWeight: 800 }}>
                                VOCÊ
                              </span>
                            )}
                          </td>
                          <td style={{ padding: 8, color: '#94a3b8' }}>{t.city}</td>
                          <td style={{ padding: 8, textAlign: 'center' }}>0</td>
                          <td className="font-display" style={{ padding: 8, textAlign: 'center', color: '#facc15' }}>0</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </>
        )}
      </div>

      <div className="ps2-footer-bar">
        <span><b style={{ color: '#ef4444' }}>ESC</b> Voltar</span>
        <span style={{ color: '#94a3b8' }}>COPA MATO GROSSO</span>
      </div>
    </div>
  );
};
