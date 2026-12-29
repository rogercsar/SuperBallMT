import React, { useEffect, useMemo, useState } from 'react';
import { Play, ArrowLeft, Check } from 'lucide-react';
import { MT_TEAMS, TeamData } from '../data/teams';
import { TeamCrest } from '../components/TeamCrest';
import { audioManager } from '../components/AudioManager';
import { createTournamentInSupabase } from '../services/database';
import { useGameStore } from '../store/gameStore';

type CopaStep = 'pick_team' | 'tournament';

export const CopaMTScreen: React.FC = () => {
  const setScreen = useGameStore((s) => s.setScreen);
  const selectHomeTeam = useGameStore((s) => s.selectHomeTeam);
  const selectAwayTeam = useGameStore((s) => s.selectAwayTeam);

  const [step, setStep] = useState<CopaStep>('pick_team');
  const [chosenTeamId, setChosenTeamId] = useState<string | null>(null);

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
    <div className="ui-backdrop" style={{ zIndex: 25, padding: '18px 28px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <h2 className="font-display" style={{ fontSize: 24, color: '#facc15' }}>
          COPA MATO GROSSO
        </h2>
        <button
          className="ui-pill"
          style={{ padding: '6px 14px', fontSize: 12 }}
          onClick={() => {
            audioManager.playMenuClick();
            if (step === 'tournament') setStep('pick_team');
            else setScreen('MAIN_MENU');
          }}
        >
          <ArrowLeft size={14} />
          <span>{step === 'tournament' ? 'Trocar Clube' : 'Voltar'}</span>
        </button>
      </div>

      {step === 'pick_team' ? (
        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'center', gap: 20, maxWidth: 780, width: '100%', margin: '0 auto' }}>
          <div style={{ textAlign: 'center', fontSize: 13, color: '#cbd5e1' }}>
            Escolha o clube que você vai comandar no mata-mata estadual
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
                audioManager.playMenuConfirm();
                if (chosenTeamId) {
                  const profId = useGameStore.getState().currentProfile?.id;
                  const tId = await createTournamentInSupabase(profId, chosenTeamId);
                  useGameStore.getState().setActiveTournamentId(tId);
                }
                setStep('tournament');
              }}
            >
              <span>Iniciar Copa MT</span>
            </button>
          </div>
        </div>
      ) : (
        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'center', gap: 12, maxWidth: 680, width: '100%', margin: '0 auto' }}>
          {quarterFinals.map(([home, away], idx) => {
            const isUserMatch = home.id === chosenTeamId || away.id === chosenTeamId;
            return (
              <div
                key={idx}
                className="ui-surface"
                style={{
                  padding: '12px 18px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  borderColor: isUserMatch ? 'rgba(250,204,21,0.7)' : 'rgba(255,255,255,0.1)',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                  <TeamCrest team={home} size={34} />
                  <span className="font-display" style={{ fontSize: 16 }}>{home.name}</span>
                  <span style={{ fontSize: 12, color: '#facc15' }}>vs</span>
                  <span className="font-display" style={{ fontSize: 16 }}>{away.name}</span>
                  <TeamCrest team={away} size={34} />
                </div>

                {isUserMatch ? (
                  <button
                    className="ui-pill ui-pill-green"
                    style={{ padding: '6px 14px', fontSize: 12 }}
                    onClick={() => playMatch(home.id, away.id)}
                  >
                    <Play size={13} />
                    <span>Jogar</span>
                  </button>
                ) : (
                  <span style={{ fontSize: 11, color: '#64748b' }}>Chave {idx + 1}</span>
                )}
              </div>
            );
          })}
        </div>
      )}

      <div />
    </div>
  );
};
