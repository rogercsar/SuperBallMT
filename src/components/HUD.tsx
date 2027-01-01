import React from 'react';
import { Camera, CheckCircle2, FastForward, Gamepad, Mic, MicOff, Pause, RotateCcw, Trophy } from 'lucide-react';
import { getTeamById } from '../data/teams';
import { CAREER_STAGES } from '../data/trainingModes';
import { p2pManager, useP2PStore } from '../services/p2pManager';
import { useGameStore } from '../store/gameStore';
import { useMatchStore } from '../store/matchStore';
import { MobileControls } from './MobileControls';
import { Radar } from './Radar';
import { TeamCrest } from './TeamCrest';

export const HUD: React.FC = () => {
  const screen = useGameStore((s) => s.screen);
  const setScreen = useGameStore((s) => s.setScreen);
  const homeTeamId = useGameStore((s) => s.homeTeamId);
  const awayTeamId = useGameStore((s) => s.awayTeamId);
  const homeKitIndex = useGameStore((s) => s.homeKitIndex);
  const awayKitIndex = useGameStore((s) => s.awayKitIndex);
  const cameraMode = useGameStore((s) => s.options.cameraMode);
  const touchControlsMode = useGameStore((s) => s.options.touchControlsMode);
  const updateOptions = useGameStore((s) => s.updateOptions);

  const isTouchDevice =
    typeof window !== 'undefined' &&
    ('ontouchstart' in window || navigator.maxTouchPoints > 0);
  const showTouchPad =
    touchControlsMode === 'on' || (touchControlsMode === 'auto' && isTouchDevice);

  const homeTeam = getTeamById(homeTeamId);
  const awayTeam = getTeamById(awayTeamId);
  const homeKit = homeTeam.kits[homeKitIndex] ?? homeTeam.kits[0];
  const awayKit = awayTeam.kits[awayKitIndex] ?? awayTeam.kits[0];

  const homeScore = useMatchStore((s) => s.homeScore);
  const awayScore = useMatchStore((s) => s.awayScore);
  const elapsedSeconds = useMatchStore((s) => s.elapsedSeconds);
  const trainingProgress = useMatchStore((s) => s.trainingProgress);
  const trainingConfig = useGameStore((s) => s.trainingConfig);
  const setTrainingConfig = useGameStore((s) => s.setTrainingConfig);
  const bumpMatchNonce = useGameStore((s) => s.bumpMatchNonce);
  const stoppageMinutes = useMatchStore((s) => s.stoppageMinutes);
  const half = useMatchStore((s) => s.half);
  const penalties = useMatchStore((s) => s.penalties);
  const goalBanner = useMatchStore((s) => s.goalBanner);
  const eventBanner = useMatchStore((s) => s.eventBanner);
  const replayActive = useMatchStore((s) => s.replayActive);
  const triggerSkipReplay = useMatchStore((s) => s.triggerSkipReplay);
  const selectedPlayerName = useMatchStore((s) => s.selectedPlayerName);
  const selectedPlayerNumber = useMatchStore((s) => s.selectedPlayerNumber);
  const selectedPlayerStamina = useMatchStore((s) => s.selectedPlayerStamina);
  const ballOwner = useMatchStore((s) => s.ballOwner);
  const kickPower = useMatchStore((s) => s.kickPower);

  const mins = Math.floor(elapsedSeconds / 60);
  const secs = Math.floor(elapsedSeconds % 60);
  const timeStr = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  const stoppageStr = stoppageMinutes > 0 && (half === 1 || half === 2) ? ` +${stoppageMinutes}'` : '';

  const activeName = ballOwner ? ballOwner.name : selectedPlayerName;
  const activeNum = ballOwner ? ballOwner.number : selectedPlayerNumber;
  const activeColor = ballOwner
    ? ballOwner.team === 'home'
      ? '#e8b84b'
      : '#258a55'
    : '#e8b84b';

  const camLabel =
    cameraMode === 'broadcast'
      ? 'TV'
      : cameraMode === 'third_person'
        ? '3ª'
        : '1ª';

  const p2pStatus = useP2PStore((s) => s.connectionStatus);
  const micEnabled = useP2PStore((s) => s.micEnabled);

  const halfLabel =
    half === 'PEN'
      ? 'PÊNALTIS'
      : half === 3
        ? `PRO1 ${timeStr}`
        : half === 4
          ? `PRO2 ${timeStr}`
          : `${half}ºT ${timeStr}`;

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        width: '100dvw',
        height: '100dvh',
        pointerEvents: 'none',
        zIndex: 20,
      }}
    >
      {/* Top Bar: Flex layout avoids overlaps across narrow mobile & P2P mic pill */}
      <div
        style={{
          position: 'absolute',
          top: 'calc(10px + env(safe-area-inset-top, 0px))',
          left: 'calc(12px + env(safe-area-inset-left, 0px))',
          right: 'calc(12px + env(safe-area-inset-right, 0px))',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 8,
          flexWrap: 'wrap',
        }}
      >
        {/* Scoreboard Pill */}
        <div
          className="tabular"
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 8,
            padding: '4px 12px',
            borderRadius: 9999,
            background: 'rgba(7, 24, 15, 0.6)',
            border: '1px solid rgba(255, 255, 255, 0.14)',
            fontSize: 12,
            fontWeight: 700,
          }}
        >
          <span style={{ color: screen === 'TRAINING' ? '#d6a53f' : '#4bb878', fontSize: 11 }}>
            {screen === 'TRAINING' ? 'TREINO' : halfLabel}
          </span>
          <span style={{ width: 6, height: 6, borderRadius: '50%', background: homeKit.shirt }} />
          <span>{homeTeam.shortName}</span>
          {screen !== 'TRAINING' && (
            <>
              <span style={{ color: '#e8b84b', fontSize: 14 }}>
                {homeScore} - {awayScore}
              </span>
              <span>{awayTeam.shortName}</span>
              <span style={{ width: 6, height: 6, borderRadius: '50%', background: awayKit.shirt }} />
            </>
          )}
          {penalties && (
            <span style={{ color: '#258a55', fontSize: 11, marginLeft: 2 }}>
              (Pên {penalties.homeScore}-{penalties.awayScore})
            </span>
          )}
        </div>

        {/* Stoppage Time Badge outside Scoreboard */}
        {screen !== 'TRAINING' && stoppageMinutes > 0 && (half === 1 || half === 2) && (
          <div
            className="tabular"
            style={{
              padding: '4px 10px',
              borderRadius: 9999,
              background: 'rgba(22, 101, 52, 0.85)',
              border: '1px solid rgba(74, 222, 128, 0.55)',
              color: '#86efac',
              fontSize: 12,
              fontWeight: 800,
              letterSpacing: 0.4,
            }}
          >
            {stoppageStr.trim()}
          </div>
        )}

        {/* Training / Career Objective Pill (centered in top bar) */}
        {screen === 'TRAINING' && trainingProgress?.active && (
          <div
            style={{
              marginLeft: 'auto',
              background: 'rgba(7, 24, 15, 0.78)',
              border: '1px solid rgba(232, 184, 75, 0.5)',
              borderRadius: 9999,
              padding: '4px 12px',
              display: 'flex',
              alignItems: 'center',
              gap: 8,
              fontSize: 11,
              fontWeight: 700,
              color: '#fff',
              whiteSpace: 'nowrap',
              maxWidth: '46vw',
              overflow: 'hidden',
            }}
          >
            <span style={{ color: '#e8b84b' }}>{trainingProgress.title}</span>
            <span style={{ color: '#d6d3c4', overflow: 'hidden', textOverflow: 'ellipsis' }}>
              {trainingProgress.objective}
            </span>
            {trainingProgress.target > 0 && (
              <span className="tabular" style={{ color: '#4bb878' }}>
                {trainingProgress.current}/{trainingProgress.target}
              </span>
            )}
            {trainingProgress.maxAttempts !== null && (
              <span className="tabular" style={{ color: '#94a3b8' }}>
                Tent. {trainingProgress.attempts}/{trainingProgress.maxAttempts}
              </span>
            )}
          </div>
        )}

        {/* Right Controls (includes compact player pill on touch screens so nothing overlaps) */}
        <div
          style={{
            display: 'flex',
            gap: 6,
            alignItems: 'center',
            pointerEvents: 'auto',
            marginLeft: 'auto',
          }}
        >
          {showTouchPad && (
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 6,
                padding: '4px 10px',
                borderRadius: 9999,
                background: 'rgba(7, 24, 15, 0.56)',
                border: '1px solid rgba(255, 255, 255, 0.14)',
                maxWidth: 150,
              }}
            >
              <span className="tabular" style={{ fontSize: 11, fontWeight: 800, color: activeColor }}>
                {activeNum}
              </span>
              <span
                style={{
                  fontSize: 11,
                  fontWeight: 600,
                  color: '#fff',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  whiteSpace: 'nowrap',
                }}
              >
                {activeName}
              </span>
            </div>
          )}

          <button
            type="button"
            className="ui-pill"
            aria-label={showTouchPad ? 'Ocultar controles touch' : 'Mostrar controles touch'}
            style={{ padding: '5px 10px', fontSize: 11 }}
            onClick={() => updateOptions({ touchControlsMode: showTouchPad ? 'off' : 'on' })}
          >
            <Gamepad size={13} color={showTouchPad ? '#e8b84b' : '#d6d3c4'} />
            <span>{showTouchPad ? 'OFF' : 'PAD'}</span>
          </button>

          {!showTouchPad && (
            <button
              type="button"
              className="ui-pill"
              aria-label="Alternar câmera"
              style={{ padding: '7px 13px', fontSize: 12 }}
              onClick={() => {
                const next =
                  cameraMode === 'broadcast'
                    ? 'third_person'
                    : cameraMode === 'third_person'
                      ? 'first_person'
                      : 'broadcast';
                updateOptions({ cameraMode: next });
              }}
            >
              <Camera size={16} color="#258a55" />
              <span>{camLabel} [C]</span>
            </button>
          )}

          {p2pStatus === 'connected' && (
            <button
              type="button"
              className={`ui-pill ${micEnabled ? 'ui-pill-green' : 'ui-pill-red'}`}
              aria-label={micEnabled ? 'Desativar microfone' : 'Ativar microfone'}
              style={{ padding: '5px 10px', fontSize: 11 }}
              onClick={() => p2pManager.toggleMic()}
            >
              {micEnabled ? <Mic size={13} /> : <MicOff size={13} />}
              <span>P2P</span>
            </button>
          )}

          <button
            type="button"
            className="ui-pill"
            aria-label="Pausar jogo"
            style={{ padding: '8px 10px' }}
            onClick={() => setScreen('PAUSE', screen === 'TRAINING' ? 'TRAINING' : 'MATCH')}
          >
            <Pause size={17} />
          </button>
        </div>
      </div>

      {/* Career Stage Result Modal */}
      {screen === 'TRAINING' &&
        trainingProgress?.active &&
        trainingProgress.status !== 'playing' && (() => {
          const isWin = trainingProgress.status === 'success';
          const curIdx = CAREER_STAGES.findIndex((s) => s.id === trainingConfig.careerStageId);
          const nextStage = curIdx >= 0 && curIdx + 1 < CAREER_STAGES.length ? CAREER_STAGES[curIdx + 1] : null;
          return (
            <div
              style={{
                position: 'fixed',
                inset: 0,
                zIndex: 35,
                background: 'rgba(7, 24, 15, 0.75)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                padding: 20,
                pointerEvents: 'auto',
              }}
            >
              <div
                className="ui-surface"
                style={{
                  padding: '22px 26px',
                  maxWidth: 400,
                  width: '100%',
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  textAlign: 'center',
                  gap: 12,
                }}
              >
                {isWin ? <Trophy size={38} color="#e8b84b" /> : <RotateCcw size={34} color="#f87171" />}
                <h3 className="font-display" style={{ fontSize: 28, color: isWin ? '#4bb878' : '#f87171' }}>
                  {isWin ? 'FASE CONCLUÍDA!' : 'TENTATIVAS ESGOTADAS'}
                </h3>
                <div style={{ fontSize: 13, color: '#d6d3c4' }}>
                  {trainingProgress.title} — {trainingProgress.objective}
                </div>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', justifyContent: 'center', marginTop: 6 }}>
                  {isWin && nextStage && (
                    <button
                      type="button"
                      className="ui-pill ui-pill-green"
                      style={{ padding: '8px 16px', fontSize: 12 }}
                      onClick={() => {
                        setTrainingConfig({
                          category: 'career',
                          drill: nextStage.drill,
                          careerStageId: nextStage.id,
                        });
                        bumpMatchNonce();
                      }}
                    >
                      <CheckCircle2 size={14} />
                      <span>Próxima Fase</span>
                    </button>
                  )}
                  <button
                    type="button"
                    className="ui-pill ui-pill-primary"
                    style={{ padding: '8px 16px', fontSize: 12 }}
                    onClick={() => bumpMatchNonce()}
                  >
                    <RotateCcw size={14} />
                    <span>Repetir</span>
                  </button>
                  <button
                    type="button"
                    className="ui-pill"
                    style={{ padding: '8px 16px', fontSize: 12 }}
                    onClick={() => setScreen('TRAINING_SELECT')}
                  >
                    <span>Treinos</span>
                  </button>
                </div>
              </div>
            </div>
          );
        })()}

      {/* Penalty Shootout Intro Screen */}
      {penalties?.introActive && (
        <div
          className="ui-fade-up"
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 35,
            background: 'rgba(7, 24, 15, 0.72)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: 20,
          }}
        >
          <div
            className="ui-surface"
            style={{
              padding: '22px 30px',
              maxWidth: 420,
              width: '100%',
              textAlign: 'center',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              gap: 10,
              border: '1px solid rgba(232, 184, 75, 0.6)',
            }}
          >
            <div style={{ fontSize: 11, fontWeight: 800, color: '#e8b84b', letterSpacing: 2 }}>
              EMPATE NO TEMPO REGULAMENTAR
            </div>
            <h2 className="font-display" style={{ fontSize: 32, color: '#fff', lineHeight: 1 }}>
              DISPUTA DE PÊNALTIS
            </h2>
            <div style={{ display: 'flex', alignItems: 'center', gap: 16, marginTop: 4 }}>
              <TeamCrest team={homeTeam} size={38} />
              <span className="font-display tabular" style={{ fontSize: 26, color: '#e8b84b' }}>
                {homeTeam.shortName} {homeScore} - {awayScore} {awayTeam.shortName}
              </span>
              <TeamCrest team={awayTeam} size={38} />
            </div>
            <div style={{ fontSize: 12, color: '#aeb9ad' }}>
              Prepare-se! Use ←/→ para mirar ou defender.
            </div>
          </div>
        </div>
      )}

      {/* Penalty Dots Strip */}
      {penalties && (
        <div
          style={{
            position: 'absolute',
            top: 'calc(46px + env(safe-area-inset-top, 0px))',
            left: 'calc(12px + env(safe-area-inset-left, 0px))',
            display: 'flex',
            gap: 10,
            padding: '4px 10px',
            borderRadius: 9999,
            background: 'rgba(7, 24, 15, 0.62)',
            border: '1px solid rgba(255, 255, 255, 0.12)',
            fontSize: 10,
            fontWeight: 700,
          }}
        >
          <span style={{ color: '#e8b84b' }}>
            {homeTeam.shortName}:{' '}
            {penalties.home.map((r, i) => (
              <span key={i} style={{ color: r === 'goal' ? '#4bb878' : '#bb3845', marginRight: 2 }}>
                ●
              </span>
            ))}
          </span>
          <span style={{ color: '#258a55' }}>
            {awayTeam.shortName}:{' '}
            {penalties.away.map((r, i) => (
              <span key={i} style={{ color: r === 'goal' ? '#4bb878' : '#bb3845', marginRight: 2 }}>
                ●
              </span>
            ))}
          </span>
        </div>
      )}

      {/* Broadcast Replay Indicator & Non-Overlapping Skip Button */}
      {replayActive && (
        <>
          <div
            className="ui-fade-up"
            style={{
              position: 'absolute',
              top: 'calc(52px + env(safe-area-inset-top, 0px))',
              left: '50%',
              transform: 'translateX(-50%)',
              display: 'flex',
              alignItems: 'center',
              gap: 8,
              padding: '5px 14px',
              borderRadius: 9999,
              background: 'rgba(16, 41, 27, 0.85)',
              border: '1px solid rgba(239, 68, 68, 0.7)',
            }}
          >
            <span
              className="ui-pulse"
              style={{ width: 8, height: 8, borderRadius: '50%', background: '#bb3845' }}
            />
            <span className="font-display" style={{ color: '#fff', fontSize: 13, letterSpacing: 1.8 }}>
              REPLAY DO GOL
            </span>
          </div>

          <button
            type="button"
            className="ui-pill ui-pill-primary"
            style={{
              position: 'absolute',
              bottom: showTouchPad
                ? 'calc(188px + env(safe-area-inset-bottom, 0px))'
                : 'calc(98px + env(safe-area-inset-bottom, 0px))',
              left: 'calc(18px + env(safe-area-inset-left, 0px))',
              padding: '9px 18px',
              fontSize: 13,
              pointerEvents: 'auto',
              boxShadow: '0 4px 16px rgba(0, 0, 0, 0.5)',
            }}
            onClick={() => triggerSkipReplay()}
          >
            <FastForward size={15} />
            <span>Pular Replay</span>
          </button>
        </>
      )}

      {/* Goal Celebration Banner */}
      {goalBanner?.active && (
        <div
          className="ui-fade-up"
          style={{
            position: 'absolute',
            top: '18%',
            left: '50%',
            transform: 'translateX(-50%)',
            background:
              'linear-gradient(135deg, rgba(6, 22, 14, 0.94) 0%, rgba(20, 56, 36, 0.92) 55%, rgba(8, 28, 17, 0.94) 100%)',
            border: '2px solid rgba(232, 184, 75, 0.9)',
            boxShadow:
              '0 12px 36px rgba(0, 0, 0, 0.68), 0 0 28px rgba(232, 184, 75, 0.3), inset 0 1px 0 rgba(255, 255, 255, 0.14)',
            borderRadius: 18,
            padding: '12px 28px',
            display: 'flex',
            alignItems: 'center',
            gap: 16,
            maxWidth: '92vw',
          }}
        >
          <TeamCrest team={goalBanner.team === 'home' ? homeTeam : awayTeam} size={48} />
          <div>
            <div
              className="font-display ui-pulse"
              style={{
                fontSize: 'clamp(28px, 5vw, 40px)',
                color: '#facc15',
                lineHeight: 0.95,
                letterSpacing: 1.5,
                textShadow: '0 2px 12px rgba(250, 204, 21, 0.45), 0 2px 4px rgba(0, 0, 0, 0.8)',
              }}
            >
              GOOOOOOL!
            </div>
            <div
              style={{
                fontSize: 'clamp(12px, 2.2vw, 14px)',
                color: '#fff',
                fontWeight: 700,
                marginTop: 4,
              }}
            >
              {goalBanner.teamName} • <span style={{ color: '#e8b84b' }}>{goalBanner.scorerName}</span>
            </div>
          </div>
        </div>
      )}

      {/* Set-Piece / Event Pill (or Training Goal Banner) */}
      {eventBanner && !goalBanner?.active && !replayActive && (
        eventBanner.label.startsWith('GOOOL') ? (
          <div
            className="ui-fade-up"
            style={{
              position: 'absolute',
              top: '18%',
              left: '50%',
              transform: 'translateX(-50%)',
              background:
                'linear-gradient(135deg, rgba(6, 22, 14, 0.94) 0%, rgba(20, 56, 36, 0.92) 55%, rgba(8, 28, 17, 0.94) 100%)',
              border: '2px solid rgba(232, 184, 75, 0.9)',
              boxShadow:
                '0 12px 36px rgba(0, 0, 0, 0.68), 0 0 28px rgba(232, 184, 75, 0.3), inset 0 1px 0 rgba(255, 255, 255, 0.14)',
              borderRadius: 18,
              padding: '12px 30px',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              maxWidth: '90vw',
            }}
          >
            <div
              className="font-display ui-pulse"
              style={{
                fontSize: 'clamp(28px, 5vw, 38px)',
                color: '#facc15',
                lineHeight: 0.95,
                letterSpacing: 1.5,
                textShadow: '0 2px 12px rgba(250, 204, 21, 0.45), 0 2px 4px rgba(0, 0, 0, 0.8)',
              }}
            >
              GOOOOL!!
            </div>
            <div style={{ fontSize: 12, color: '#e8b84b', fontWeight: 700, marginTop: 4 }}>
              {eventBanner.teamShort} • TREINO
            </div>
          </div>
        ) : (
          <div
            className="ui-fade-up"
            style={{
              position: 'absolute',
              top: 'calc(54px + env(safe-area-inset-top, 0px))',
              left: '50%',
              transform: 'translateX(-50%)',
              background: 'rgba(7, 24, 15, 0.76)',
              border: `1px solid ${eventBanner.color}`,
              borderRadius: 9999,
              padding: '4px 16px',
              fontSize: 12,
              fontWeight: 700,
              color: eventBanner.color,
              whiteSpace: 'nowrap',
            }}
          >
            {`${eventBanner.label} • ${eventBanner.teamShort}`}
          </div>
        )
      )}

      {/* Bottom-Left Desktop Player Pill + Thin Power Bar */}
      {!showTouchPad && (
        <div
          style={{
            position: 'absolute',
            bottom: 'calc(16px + env(safe-area-inset-bottom, 0px))',
            left: 'calc(16px + env(safe-area-inset-left, 0px))',
            display: 'flex',
            flexDirection: 'column',
            gap: 4,
            minWidth: 180,
          }}
        >
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 8,
              padding: '4px 12px',
              borderRadius: 9999,
              background: 'rgba(7, 24, 15, 0.56)',
              border: '1px solid rgba(255, 255, 255, 0.14)',
            }}
          >
            <span className="tabular" style={{ fontSize: 12, fontWeight: 800, color: activeColor }}>
              {activeNum}
            </span>
            <span style={{ fontSize: 12, fontWeight: 600, color: '#fff', flex: 1 }}>
              {activeName}
            </span>
            <span className="tabular" style={{ fontSize: 10, color: '#aeb9ad' }}>
              {Math.round(selectedPlayerStamina)}%
            </span>
          </div>

          {kickPower > 0.01 && (
            <div
              style={{
                height: 4,
                borderRadius: 9999,
                background: 'rgba(255, 255, 255, 0.18)',
                overflow: 'hidden',
              }}
            >
              <div
                style={{
                  width: `${Math.round(kickPower * 100)}%`,
                  height: '100%',
                  background: 'linear-gradient(90deg, #4bb878, #e8b84b, #bb3845)',
                }}
              />
            </div>
          )}
        </div>
      )}

      {/* Touch Power Bar centered above Radar */}
      {showTouchPad && kickPower > 0.01 && (
        <div
          style={{
            position: 'absolute',
            bottom: 'calc(108px + env(safe-area-inset-bottom, 0px))',
            left: '50%',
            transform: 'translateX(-50%)',
            width: 140,
            height: 6,
            borderRadius: 9999,
            background: 'rgba(7, 24, 15, 0.72)',
            border: '1px solid rgba(255,255,255,0.2)',
            overflow: 'hidden',
          }}
        >
          <div
            style={{
              width: `${Math.round(kickPower * 100)}%`,
              height: '100%',
              background: 'linear-gradient(90deg, #4bb878, #e8b84b, #bb3845)',
            }}
          />
        </div>
      )}

      {/* Radar (scaled down cleanly on narrow screens to avoid colliding with touch controls) */}
      <div
        className={showTouchPad ? 'hud-radar-touch' : ''}
        style={{
          position: 'absolute',
          bottom: 'calc(14px + env(safe-area-inset-bottom, 0px))',
          left: '50%',
          transform: 'translateX(-50%)',
          transformOrigin: 'bottom center',
        }}
      >
        <Radar homeColor={homeKit.shirt} awayColor={awayKit.shirt} />
      </div>

      {showTouchPad && <MobileControls />}
    </div>
  );
};
