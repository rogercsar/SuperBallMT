import React from 'react';
import { Camera, FastForward, Gamepad, Mic, MicOff, Pause } from 'lucide-react';
import { getTeamById } from '../data/teams';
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

  const activeName = ballOwner ? ballOwner.name : selectedPlayerName;
  const activeNum = ballOwner ? ballOwner.number : selectedPlayerNumber;
  const activeColor = ballOwner
    ? ballOwner.team === 'home'
      ? '#facc15'
      : '#38bdf8'
    : '#facc15';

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
    <div style={{ position: 'fixed', inset: 0, width: '100vw', height: '100vh', pointerEvents: 'none', zIndex: 20 }}>
      {/* Top-Left Compact Translucent Pill Scoreboard */}
      <div
        className="tabular"
        style={{
          position: 'absolute',
          top: 12,
          left: 14,
          display: 'flex',
          alignItems: 'center',
          gap: 8,
          padding: '4px 12px',
          borderRadius: 9999,
          background: 'rgba(2, 6, 23, 0.58)',
          border: '1px solid rgba(255, 255, 255, 0.14)',
          fontSize: 12,
          fontWeight: 700,
        }}
      >
        <span style={{ color: screen === 'TRAINING' ? '#fb923c' : '#4ade80', fontSize: 11 }}>
          {screen === 'TRAINING' ? 'TREINO' : halfLabel}
        </span>
        <span style={{ width: 6, height: 6, borderRadius: '50%', background: homeKit.shirt }} />
        <span>{homeTeam.shortName}</span>
        <span style={{ color: '#facc15', fontSize: 14 }}>
          {homeScore} - {awayScore}
        </span>
        <span>{awayTeam.shortName}</span>
        <span style={{ width: 6, height: 6, borderRadius: '50%', background: awayKit.shirt }} />
        {penalties && (
          <span style={{ color: '#38bdf8', fontSize: 11, marginLeft: 4 }}>
            (Pên {penalties.homeScore}-{penalties.awayScore})
          </span>
        )}
      </div>

      {penalties && (
        <div
          style={{
            position: 'absolute',
            top: 46,
            left: 14,
            display: 'flex',
            gap: 10,
            padding: '4px 10px',
            borderRadius: 9999,
            background: 'rgba(2, 6, 23, 0.62)',
            border: '1px solid rgba(255, 255, 255, 0.12)',
            fontSize: 10,
            fontWeight: 700,
          }}
        >
          <span style={{ color: '#facc15' }}>
            {homeTeam.shortName}:{' '}
            {penalties.home.map((r, i) => (
              <span key={i} style={{ color: r === 'goal' ? '#4ade80' : '#ef4444', marginRight: 2 }}>
                ●
              </span>
            ))}
          </span>
          <span style={{ color: '#38bdf8' }}>
            {awayTeam.shortName}:{' '}
            {penalties.away.map((r, i) => (
              <span key={i} style={{ color: r === 'goal' ? '#4ade80' : '#ef4444', marginRight: 2 }}>
                ●
              </span>
            ))}
          </span>
        </div>
      )}

      {/* Top-Right Controls (Desktop: Pad/Cam/Pause, Mobile: Pause only) */}
      <div
        style={{
          position: 'absolute',
          top: 12,
          right: 14,
          display: 'flex',
          gap: 6,
          alignItems: 'center',
          pointerEvents: 'auto',
        }}
      >
        {!showTouchPad && (
          <>
            <button
              className="ui-pill"
              style={{ padding: '5px 10px', fontSize: 11 }}
              onClick={() => updateOptions({ touchControlsMode: 'on' })}
            >
              <Gamepad size={13} />
              <span>PAD</span>
            </button>
            <button
              className="ui-pill"
              style={{ padding: '5px 10px', fontSize: 11 }}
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
              <Camera size={13} color="#38bdf8" />
              <span>{camLabel} [C]</span>
            </button>
          </>
        )}

        {p2pStatus === 'connected' && (
          <button
            className={`ui-pill ${micEnabled ? 'ui-pill-green' : 'ui-pill-red'}`}
            style={{ padding: '5px 10px', fontSize: 11 }}
            onClick={() => p2pManager.toggleMic()}
          >
            {micEnabled ? <Mic size={13} /> : <MicOff size={13} />}
            <span>P2P</span>
          </button>
        )}

        <button
          className="ui-pill"
          style={{ padding: 6 }}
          onClick={() => setScreen('PAUSE', screen === 'TRAINING' ? 'TRAINING' : 'MATCH')}
        >
          <Pause size={13} />
        </button>
      </div>

      {/* Broadcast Replay Indicator & Prominent Skip Button */}
      {replayActive && (
        <>
          <div
            className="ui-fade-up"
            style={{
              position: 'absolute',
              top: 14,
              left: '50%',
              transform: 'translateX(-50%)',
              display: 'flex',
              alignItems: 'center',
              gap: 8,
              padding: '5px 14px',
              borderRadius: 9999,
              background: 'rgba(15, 23, 42, 0.85)',
              border: '1px solid rgba(239, 68, 68, 0.7)',
            }}
          >
            <span
              className="ui-pulse"
              style={{ width: 8, height: 8, borderRadius: '50%', background: '#ef4444' }}
            />
            <span className="font-display" style={{ color: '#fff', fontSize: 13, letterSpacing: 1.8 }}>
              REPLAY DO GOL
            </span>
          </div>

          <button
            className="ui-pill ui-pill-primary"
            style={{
              position: 'absolute',
              bottom: 24,
              right: 24,
              padding: '9px 18px',
              fontSize: 13,
              pointerEvents: 'auto',
              boxShadow: '0 4px 16px rgba(0, 0, 0, 0.5)',
            }}
            onClick={() => triggerSkipReplay()}
          >
            <span>Pular Replay</span>
            <FastForward size={15} />
          </button>
        </>
      )}

      {/* Minimalist Floating Goal Celebration */}
      {goalBanner?.active && (
        <div
          className="ui-fade-up"
          style={{
            position: 'absolute',
            top: '20%',
            left: '50%',
            transform: 'translateX(-50%)',
            background: 'rgba(2, 6, 23, 0.78)',
            border: '1px solid rgba(250, 204, 21, 0.65)',
            borderRadius: 9999,
            padding: '10px 28px',
            display: 'flex',
            alignItems: 'center',
            gap: 16,
          }}
        >
          <TeamCrest team={goalBanner.team === 'home' ? homeTeam : awayTeam} size={48} />
          <div>
            <div className="font-display ui-pulse" style={{ fontSize: 34, color: '#facc15', lineHeight: 0.9 }}>
              GOOOOOOL!
            </div>
            <div style={{ fontSize: 13, color: '#fff', fontWeight: 600 }}>
              {goalBanner.teamName} • <span style={{ color: '#facc15' }}>{goalBanner.scorerName}</span>
            </div>
          </div>
        </div>
      )}

      {/* Minimalist Set-Piece Pill */}
      {eventBanner && !goalBanner?.active && (
        <div
          className="ui-fade-up"
          style={{
            position: 'absolute',
            top: 52,
            left: '50%',
            transform: 'translateX(-50%)',
            background: 'rgba(2, 6, 23, 0.72)',
            border: `1px solid ${eventBanner.color}`,
            borderRadius: 9999,
            padding: '4px 16px',
            fontSize: 12,
            fontWeight: 700,
            color: eventBanner.color,
          }}
        >
          {eventBanner.label} • {eventBanner.teamShort}
        </div>
      )}

      {/* Floating Player Pill + Thin Power Bar (only visible while charging!) */}
      <div
        style={{
          position: 'absolute',
          ...(showTouchPad ? { top: 12, right: 48 } : { bottom: 16, left: 16 }),
          display: 'flex',
          flexDirection: 'column',
          gap: 4,
          minWidth: showTouchPad ? 140 : 180,
        }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 8,
            padding: '4px 12px',
            borderRadius: 9999,
            background: 'rgba(2, 6, 23, 0.56)',
            border: '1px solid rgba(255, 255, 255, 0.14)',
          }}
        >
          <span className="tabular" style={{ fontSize: 12, fontWeight: 800, color: activeColor }}>
            {activeNum}
          </span>
          <span style={{ fontSize: 12, fontWeight: 600, color: '#fff', flex: 1 }}>
            {activeName}
          </span>
          <span className="tabular" style={{ fontSize: 10, color: '#94a3b8' }}>
            {Math.round(selectedPlayerStamina)}%
          </span>
        </div>

        {/* Thin Power Bar: ONLY shown when charging a kick/pass */}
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
                background: 'linear-gradient(90deg, #4ade80, #facc15, #ef4444)',
              }}
            />
          </div>
        )}
      </div>

      {/* Clean Radar */}
      <div
        style={{
          position: 'absolute',
          bottom: 14,
          left: '50%',
          transform: 'translateX(-50%)',
        }}
      >
        <Radar homeColor={homeKit.shirt} awayColor={awayKit.shirt} />
      </div>

      {showTouchPad && <MobileControls />}
    </div>
  );
};
