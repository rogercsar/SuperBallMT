import React from 'react';
import { Camera, Gamepad, Pause } from 'lucide-react';
import { getTeamById } from '../data/teams';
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
  const goalBanner = useMatchStore((s) => s.goalBanner);
  const eventBanner = useMatchStore((s) => s.eventBanner);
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
      ? '3ª PESSOA'
      : '1ª PESSOA';

  return (
    <div style={{ position: 'fixed', inset: 0, width: '100vw', height: '100vh', pointerEvents: 'none', zIndex: 20 }}>
      {/* Top-Left Compact TV Broadcast Scoreboard */}
      <div
        style={{
          position: 'absolute',
          top: 12,
          left: 16,
          display: 'flex',
          alignItems: 'stretch',
          transform: 'skewX(-12deg)',
          border: '1.5px solid rgba(56, 189, 248, 0.85)',
          boxShadow: '0 4px 14px rgba(0,0,0,0.8)',
          background: 'linear-gradient(180deg, rgba(12, 42, 98, 0.94), rgba(5, 18, 45, 0.96))',
          overflow: 'hidden',
        }}
      >
        {/* Clock / Half */}
        <div
          style={{
            padding: '3px 8px',
            background: screen === 'TRAINING' ? 'linear-gradient(180deg, #f97316, #c2410c)' : 'linear-gradient(180deg, #22c55e, #15803d)',
            display: 'flex',
            alignItems: 'center',
            borderRight: '1px solid rgba(255,255,255,0.35)',
          }}
        >
          <span className="font-display" style={{ fontSize: 11, color: '#fff', transform: 'skewX(12deg)' }}>
            {screen === 'TRAINING' ? 'TREINO' : `${half}ºT ${timeStr}`}
          </span>
        </div>

        {/* Home Strip + Short */}
        <div style={{ width: 4, background: homeKit.shirt }} />
        <div style={{ padding: '3px 8px', display: 'flex', alignItems: 'center' }}>
          <span className="font-display" style={{ fontSize: 12, color: '#fff', transform: 'skewX(12deg)' }}>
            {homeTeam.shortName}
          </span>
        </div>

        {/* Score */}
        <div
          style={{
            padding: '3px 9px',
            background: '#020617',
            borderLeft: '1px solid rgba(255,255,255,0.18)',
            borderRight: '1px solid rgba(255,255,255,0.18)',
            display: 'flex',
            alignItems: 'center',
          }}
        >
          <span className="font-display" style={{ fontSize: 14, color: '#facc15', letterSpacing: 1, transform: 'skewX(12deg)' }}>
            {homeScore} - {awayScore}
          </span>
        </div>

        {/* Away Short + Strip */}
        <div style={{ padding: '3px 8px', display: 'flex', alignItems: 'center' }}>
          <span className="font-display" style={{ fontSize: 12, color: '#fff', transform: 'skewX(12deg)' }}>
            {awayTeam.shortName}
          </span>
        </div>
        <div style={{ width: 4, background: awayKit.shirt }} />
      </div>

      {/* Top-Right: Desktop shows Camera/Pad/Pause; Mobile shows only Pause next to Player Card */}
      <div
        style={{
          position: 'absolute',
          top: 12,
          right: 16,
          display: 'flex',
          gap: 8,
          alignItems: 'flex-start',
          pointerEvents: 'auto',
        }}
      >
        {!showTouchPad && (
          <>
            <button
              onClick={() => {
                updateOptions({ touchControlsMode: 'on' });
              }}
              style={{
                background: 'linear-gradient(180deg, rgba(12, 42, 98, 0.9), rgba(5, 18, 45, 0.94))',
                border: '1.5px solid rgba(56, 189, 248, 0.75)',
                color: '#e2e8f0',
                padding: '5px 10px',
                transform: 'skewX(-12deg)',
                cursor: 'pointer',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 5, transform: 'skewX(12deg)' }}>
                <Gamepad size={13} />
                <span className="font-display" style={{ fontSize: 10 }}>PAD</span>
              </div>
            </button>

            <button
              onClick={() => {
                const next =
                  cameraMode === 'broadcast'
                    ? 'third_person'
                    : cameraMode === 'third_person'
                    ? 'first_person'
                    : 'broadcast';
                updateOptions({ cameraMode: next });
              }}
              style={{
                background: 'linear-gradient(180deg, rgba(12, 42, 98, 0.9), rgba(5, 18, 45, 0.94))',
                border: '1.5px solid rgba(56, 189, 248, 0.75)',
                color: '#facc15',
                padding: '5px 10px',
                transform: 'skewX(-12deg)',
                cursor: 'pointer',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 5, transform: 'skewX(12deg)' }}>
                <Camera size={13} color="#38bdf8" />
                <span className="font-display" style={{ fontSize: 10 }}>
                  {camLabel} [C]
                </span>
              </div>
            </button>
          </>
        )}

        <button
          onClick={() => setScreen('PAUSE', screen === 'TRAINING' ? 'TRAINING' : 'MATCH')}
          style={{
            background: 'linear-gradient(180deg, rgba(12, 42, 98, 0.9), rgba(5, 18, 45, 0.94))',
            border: '1.5px solid rgba(250, 204, 21, 0.75)',
            color: '#fff',
            padding: '5px 9px',
            transform: 'skewX(-12deg)',
            cursor: 'pointer',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', transform: 'skewX(12deg)' }}>
            <Pause size={13} />
          </div>
        </button>
      </div>

      {/* Upgraded Goal Celebration Overlay */}
      {goalBanner?.active && (
        <div
          className="animate-slide-up"
          style={{
            position: 'absolute',
            top: '20%',
            left: '50%',
            transform: 'translateX(-50%) skewX(-12deg)',
            background: `linear-gradient(120deg, #05122d 0%, ${
              goalBanner.team === 'home' ? homeKit.shirt : awayKit.shirt
            } 55%, #05122d 100%)`,
            padding: '14px 36px',
            border: '2.5px solid #facc15',
            boxShadow: '0 16px 48px rgba(0,0,0,0.9), 0 0 30px rgba(250,204,21,0.45)',
            display: 'flex',
            alignItems: 'center',
            gap: 20,
          }}
        >
          <div style={{ transform: 'skewX(12deg)' }}>
            <TeamCrest team={goalBanner.team === 'home' ? homeTeam : awayTeam} size={62} />
          </div>
          <div style={{ transform: 'skewX(12deg)', textAlign: 'left' }}>
            <div
              className="font-display animate-pulse-glow"
              style={{
                fontSize: 'clamp(28px, 5vw, 44px)',
                color: '#facc15',
                lineHeight: 0.95,
                letterSpacing: 2,
              }}
            >
              GOOOOOOL!
            </div>
            <div className="font-display" style={{ fontSize: 15, color: '#ffffff', marginTop: 4 }}>
              {goalBanner.teamName} • <span style={{ color: '#facc15' }}>{goalBanner.scorerName}</span>
            </div>
            <div
              className="font-display"
              style={{
                marginTop: 4,
                fontSize: 13,
                color: '#cbd5e1',
                background: 'rgba(2,6,23,0.75)',
                display: 'inline-block',
                padding: '2px 10px',
              }}
            >
              {homeTeam.shortName} {homeScore} x {awayScore} {awayTeam.shortName}
            </div>
          </div>
        </div>
      )}

      {/* Set-Piece Event Banner (Lateral / Escanteio / Tiro de Meta) */}
      {eventBanner && !goalBanner?.active && (
        <div
          className="animate-slide-up"
          style={{
            position: 'absolute',
            top: 66,
            left: '50%',
            transform: 'translateX(-50%) skewX(-10deg)',
            background: 'rgba(5, 18, 45, 0.92)',
            border: `2px solid ${eventBanner.color}`,
            padding: '6px 26px',
            boxShadow: '0 6px 20px rgba(0,0,0,0.75)',
          }}
        >
          <span className="font-display" style={{ fontSize: 16, color: eventBanner.color }}>
            {eventBanner.label} — {eventBanner.teamShort}
          </span>
        </div>
      )}

      {/* Player Card: Top-Right on Mobile (where Camera/Pad used to be), Bottom-Left on Desktop */}
      <div
        style={{
          position: 'absolute',
          ...(showTouchPad ? { top: 12, right: 56 } : { bottom: 18, left: 20 }),
          background: 'linear-gradient(165deg, rgba(12, 42, 98, 0.92), rgba(5, 18, 45, 0.96))',
          border: `1.5px solid ${activeColor}`,
          padding: showTouchPad ? '5px 12px' : '8px 16px',
          minWidth: showTouchPad ? 175 : 230,
          transform: 'skewX(-12deg)',
          boxShadow: '0 6px 18px rgba(0,0,0,0.75)',
        }}
      >
        <div style={{ transform: 'skewX(12deg)' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <span
                className="font-display"
                style={{
                  background: activeColor,
                  color: '#020617',
                  padding: '2px 7px',
                  fontSize: 13,
                  textShadow: 'none',
                }}
              >
                {activeNum}
              </span>
              <span className="font-display" style={{ fontSize: 15, color: '#fff' }}>
                {activeName}
              </span>
            </div>
            <span style={{ fontSize: 10, color: '#94a3b8', fontWeight: 800 }}>
              {Math.round(selectedPlayerStamina)}%
            </span>
          </div>

          {/* Stamina Bar */}
          <div
            style={{
              marginTop: 5,
              height: 4,
              background: '#020617',
              overflow: 'hidden',
            }}
          >
            <div
              style={{
                width: `${Math.round(selectedPlayerStamina)}%`,
                height: '100%',
                background: selectedPlayerStamina > 35 ? '#22c55e' : '#f97316',
              }}
            />
          </div>

          {/* Sensitive Kick Power Bar */}
          <div
            style={{
              marginTop: 4,
              height: 7,
              background: '#020617',
              border: '1px solid rgba(255,255,255,0.3)',
              overflow: 'hidden',
            }}
          >
            <div
              style={{
                width: `${Math.round(kickPower * 100)}%`,
                height: '100%',
                background: 'linear-gradient(90deg, #22c55e, #facc15, #f97316, #ef4444)',
              }}
            />
          </div>
        </div>
      </div>

      {/* Bottom-Center Radar */}
      <div
        style={{
          position: 'absolute',
          bottom: 16,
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
