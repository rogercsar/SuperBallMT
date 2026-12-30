import React, { useEffect, useState } from 'react';
import { ArrowLeft, CheckCircle2, Dumbbell, Lock, Play, Target, Trophy } from 'lucide-react';
import {
  CAREER_STAGES,
  TRAINING_DRILLS,
  TrainingCategory,
  TrainingDrillType,
} from '../data/trainingModes';
import { getTeamById } from '../data/teams';
import { TeamCrest } from '../components/TeamCrest';
import { audioManager } from '../components/AudioManager';
import { useGameStore } from '../store/gameStore';

export const TrainingSelectScreen: React.FC = () => {
  const setScreen = useGameStore((s) => s.setScreen);
  const setTrainingConfig = useGameStore((s) => s.setTrainingConfig);
  const bumpMatchNonce = useGameStore((s) => s.bumpMatchNonce);
  const setActiveTournamentId = useGameStore((s) => s.setActiveTournamentId);
  const completedCareerStages = useGameStore((s) => s.completedCareerStages);
  const homeTeamId = useGameStore((s) => s.homeTeamId);

  const [tab, setTab] = useState<TrainingCategory>('drill');
  const homeTeam = getTeamById(homeTeamId);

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

  const startTraining = (
    category: TrainingCategory,
    drill: TrainingDrillType,
    careerStageId: string | null = null
  ) => {
    audioManager.playMenuConfirm();
    setActiveTournamentId(null);
    setTrainingConfig({ category, drill, careerStageId });
    bumpMatchNonce();
    setScreen('TRAINING');
  };

  return (
    <div className="ui-backdrop" style={{ zIndex: 25, padding: '16px 24px', gap: 12 }}>
      {/* Top Bar */}
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: 10,
          flexWrap: 'wrap',
          width: '100%',
          maxWidth: 940,
          margin: '0 auto',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <TeamCrest team={homeTeam} size={32} />
          <div>
            <h2 className="font-display" style={{ fontSize: 22, color: '#fff', lineHeight: 1 }}>
              CENTRAL DE TREINOS
            </h2>
            <div style={{ fontSize: 11, color: '#aeb9ad' }}>
              {homeTeam.name} • {completedCareerStages.length}/{CAREER_STAGES.length} fases concluídas
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          <button
            type="button"
            className={`ui-pill ${tab === 'drill' ? 'ui-pill-primary' : ''}`}
            style={{ padding: '6px 12px', fontSize: 11 }}
            onClick={() => {
              audioManager.playMenuClick();
              setTab('drill');
            }}
          >
            <Target size={13} />
            <span>Treinos Específicos</span>
          </button>
          <button
            type="button"
            className={`ui-pill ${tab === 'career' ? 'ui-pill-primary' : ''}`}
            style={{ padding: '6px 12px', fontSize: 11 }}
            onClick={() => {
              audioManager.playMenuClick();
              setTab('career');
            }}
          >
            <Trophy size={13} />
            <span>Carreira ({completedCareerStages.length}/{CAREER_STAGES.length})</span>
          </button>
          <button
            type="button"
            className={`ui-pill ${tab === 'free' ? 'ui-pill-primary' : ''}`}
            style={{ padding: '6px 12px', fontSize: 11 }}
            onClick={() => {
              audioManager.playMenuClick();
              setTab('free');
            }}
          >
            <Dumbbell size={13} />
            <span>Treino Livre</span>
          </button>
        </div>

        <button
          type="button"
          className="ui-pill"
          style={{ padding: '6px 12px', fontSize: 11 }}
          onClick={() => {
            audioManager.playMenuClick();
            setScreen('MAIN_MENU');
          }}
        >
          <ArrowLeft size={13} />
          <span>Voltar</span>
        </button>
      </div>

      {/* Main Content */}
      <div
        className="ui-surface"
        style={{
          flex: 1,
          minHeight: 0,
          width: '100%',
          maxWidth: 940,
          margin: '0 auto',
          padding: 18,
          overflowY: 'auto',
        }}
      >
        {tab === 'free' && (
          <div
            style={{
              height: '100%',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              textAlign: 'center',
              gap: 14,
              maxWidth: 460,
              margin: '0 auto',
            }}
          >
            <Dumbbell size={44} color="#e8b84b" />
            <h3 className="font-display" style={{ fontSize: 28, color: '#fff' }}>
              TREINO LIVRE EM CAMPO
            </h3>
            <p style={{ fontSize: 13, color: '#d6d3c4', lineHeight: 1.5 }}>
              Pratique chutes colocados, cruzamentos na área, tabelas e jogadas individuais com o
              time completo contra o goleiro adversário, sem regras de saída ou placar.
            </p>
            <button
              type="button"
              className="ui-pill ui-pill-green"
              style={{ padding: '10px 24px', fontSize: 14 }}
              onClick={() => startTraining('free', 'free', null)}
            >
              <Play size={15} />
              <span>Entrar em Campo</span>
            </button>
          </div>
        )}

        {tab === 'drill' && (
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(230px, 1fr))',
              gap: 12,
            }}
          >
            {TRAINING_DRILLS.map((drill) => (
              <button
                key={drill.id}
                type="button"
                onClick={() => startTraining('drill', drill.id, null)}
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'flex-start',
                  gap: 8,
                  padding: '14px 16px',
                  borderRadius: 12,
                  background: 'rgba(16, 41, 27, 0.68)',
                  border: '1px solid rgba(255, 255, 255, 0.14)',
                  color: '#fff',
                  textAlign: 'left',
                  cursor: 'pointer',
                }}
              >
                <span
                  style={{
                    fontSize: 9,
                    fontWeight: 800,
                    padding: '2px 8px',
                    borderRadius: 99,
                    background: 'rgba(232, 184, 75, 0.18)',
                    color: '#e8b84b',
                    letterSpacing: 0.7,
                  }}
                >
                  {drill.badge}
                </span>
                <div className="font-display" style={{ fontSize: 22, color: '#fff', lineHeight: 1 }}>
                  {drill.title}
                </div>
                <div style={{ fontSize: 12, color: '#aeb9ad', lineHeight: 1.4, flex: 1 }}>
                  {drill.description}
                </div>
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 6,
                    fontSize: 11,
                    fontWeight: 700,
                    color: '#4bb878',
                    marginTop: 4,
                  }}
                >
                  <Play size={12} />
                  <span>Iniciar Treino</span>
                </div>
              </button>
            ))}
          </div>
        )}

        {tab === 'career' && (
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))',
              gap: 10,
            }}
          >
            {CAREER_STAGES.map((stage, idx) => {
              const completed = completedCareerStages.includes(stage.id);
              const unlocked =
                idx === 0 ||
                completed ||
                completedCareerStages.includes(CAREER_STAGES[idx - 1].id);

              return (
                <button
                  key={stage.id}
                  type="button"
                  disabled={!unlocked}
                  onClick={() => startTraining('career', stage.drill, stage.id)}
                  style={{
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'flex-start',
                    gap: 6,
                    padding: '12px 14px',
                    borderRadius: 12,
                    background: completed
                      ? 'rgba(37, 138, 85, 0.18)'
                      : unlocked
                        ? 'rgba(16, 41, 27, 0.68)'
                        : 'rgba(15, 23, 42, 0.45)',
                    border: `1px solid ${completed
                      ? 'rgba(75, 184, 120, 0.65)'
                      : unlocked
                        ? 'rgba(232, 184, 75, 0.4)'
                        : 'rgba(255, 255, 255, 0.08)'
                      }`,
                    color: '#fff',
                    textAlign: 'left',
                    cursor: unlocked ? 'pointer' : 'not-allowed',
                    opacity: unlocked ? 1 : 0.55,
                  }}
                >
                  <div
                    style={{
                      width: '100%',
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: 8,
                    }}
                  >
                    <span
                      className="font-display"
                      style={{
                        fontSize: 18,
                        color: completed ? '#4bb878' : unlocked ? '#e8b84b' : '#94a3b8',
                      }}
                    >
                      {stage.title}
                    </span>
                    {completed ? (
                      <CheckCircle2 size={16} color="#4bb878" />
                    ) : !unlocked ? (
                      <Lock size={15} color="#94a3b8" />
                    ) : (
                      <Play size={15} color="#e8b84b" />
                    )}
                  </div>
                  <div style={{ fontSize: 12, color: '#d6d3c4', lineHeight: 1.35 }}>
                    {stage.objective}
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
