import React from 'react';
import { Camera, Gamepad, Pause } from 'lucide-react';
import { getTeamById } from '../data/teams';
import { useGameStore } from '../store/gameStore';
import { useMatchStore } from '../store/matchStore';
import { MobileControls } from './MobileControls';
import { Radar } from './Radar';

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
      {/* Top-Left Polished TV Broadcast Scoreboard */}
      <div
        style={{
          position: 'absolute',
          top: 16,
          left: 20,
          display: 'flex',
          alignItems: 'stretch',
          transform: 'skewX(-12deg)',
          border: '1.5px solid rgba(56, 189, 248, 0.85)',
          boxShadow: '0 6px 20px rgba(0,0,0,0.8), inset 0 1px 0 rgba(255,255,255,0.25)',
          background: 'linear-gradient(180deg, rgba(12, 42, 98, 0.94), rgba(5, 18, 45, 0.96))',
          overflow: 'hidden',
        }}
      >
        {/* Clock / Half */}
        <div
          style={{
            padding: '5px 12px',
            background: screen === 'TRAINING' ? 'linear-gradient(180deg, #f97316, #c2410c)' : 'linear-gradient(180deg, #22c55e, #15803d)',
            display: 'flex',
            alignItems: 'center',
            gap: 6,
            borderRight: '1.5px solid rgba(255,255,255,0.35)',
          }}
        >
          <span className="font-display" style={{ fontSize: 15, color: '#fff', transform: 'skewX(12deg)' }}>
            {screen === 'TRAINING' ? 'TREINO' : `${half}ºT ${timeStr}`}
          </span>
        </div>

        {/* Home Strip + Short */}
        <div style={{ width: 6, background: homeKit.shirt }} />
        <div style={{ padding: '5px 12px', display: 'flex', alignItems: 'center' }}>
          <span className="font-display" style={{ fontSize: 16, color: '#fff', transform: 'skewX(12deg)' }}>
            {homeTeam.shortName}
          </span>
        </div>

        {/* Score */}
        <div
          style={{
            padding: '5px 14px',
            background: '#020617',
            borderLeft: '1px solid rgba(255,255,255,0.18)',
            borderRight: '1px solid rgba(255,255,255,0.18)',
            display: 'flex',
            alignItems: 'center',
          }}
        >
          <span className="font-display" style={{ fontSize: 20, color: '#facc15', letterSpacing: 2, transform: 'skewX(12deg)' }}>
            {homeScore} - {awayScore}
          </span>
        </div>

        {/* Away Short + Strip */}
        <div style={{ padding: '5px 12px', display: 'flex', alignItems: 'center' }}>
          <span className="font-display" style={{ fontSize: 16, color: '#fff', transform: 'skewX(12deg)' }}>
            {awayTeam.shortName}
          </span>
        </div>
        <div style={{ width: 6, background: awayKit.shirt }} />
      </div>

      {/* Top-Right Sleek Camera, Pad & Pause Controls */}
      <div
        style={{
          position: 'absolute',
          top: 16,
          right: 20,
          display: 'flex',
          gap: 8,
          pointerEvents: 'auto',
        }}
      >
        <button
          onClick={() => {
            const next = showTouchPad ? 'off' : 'on';
            updateOptions({ touchControlsMode: next });
          }}
          style={{
            background: showTouchPad
              ? 'linear-gradient(180deg, #facc15, #f97316)'
              : 'linear-gradient(180deg, rgba(12, 42, 98, 0.9), rgba(5, 18, 45, 0.94))',
            border: '1.5px solid rgba(56, 189, 248, 0.75)',
            color: showTouchPad ? '#020617' : '#e2e8f0',
            padding: '6px 10px',
            transform: 'skewX(-12deg)',
            cursor: 'pointer',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 5, transform: 'skewX(12deg)' }}>
            <Gamepad size={14} />
            <span className="font-display" style={{ fontSize: 11, textShadow: showTouchPad ? 'none' : undefined }}>
              PAD
            </span>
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
            padding: '6px 12px',
            transform: 'skewX(-12deg)',
            cursor: 'pointer',
            boxShadow: '0 4px 14px rgba(0,0,0,0.65)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, transform: 'skewX(12deg)' }}>
            <Camera size={14} color="#38bdf8" />
            <span className="font-display" style={{ fontSize: 11 }}>
              {camLabel} [C]
            </span>
          </div>
        </button>

        <button
          onClick={() => setScreen(screen === 'TRAINING' ? 'MAIN_MENU' : 'PAUSE')}
          style={{
            background: 'linear-gradient(180deg, rgba(12, 42, 98, 0.9), rgba(5, 18, 45, 0.94))',
            border: '1.5px solid rgba(250, 204, 21, 0.75)',
            color: '#fff',
            padding: '6px 10px',
            transform: 'skewX(-12deg)',
            cursor: 'pointer',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', transform: 'skewX(12deg)' }}>
            <Pause size={14} />
          </div>
        </button>
      </div>

      {/* Goal Celebration Overlay */}
      {goalBanner?.active && (
        <div
          className="animate-slide-up"
          style={{
            position: 'absolute',
            top: '24%',
            left: '50%',
            transform: 'translateX(-50%) skewX(-12deg)',
            background: 'linear-gradient(90deg, #ca8a04, #facc15, #22c55e)',
            padding: '14px 48px',
            border: '3px solid #ffffff',
            boxShadow: '0 14px 44px rgba(0,0,0,0.85)',
            textAlign: 'center',
          }}
        >
          <div className="font-display animate-pulse-glow" style={{ fontSize: 48, color: '#020617', lineHeight: 1, textShadow: 'none' }}>
            GOOOOOOL!
          </div>
          <div className="font-display" style={{ fontSize: 18, color: '#05122d', marginTop: 4, textShadow: 'none' }}>
            {goalBanner.teamName} — {goalBanner.scorerName}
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

      {/* Bottom-Left (or Top-Left below scoreboard when Mobile Pad is visible) */}
      <div
        style={{
          position: 'absolute',
          ...(showTouchPad ? { top: 60, left: 20 } : { bottom: 18, left: 20 }),
          background: 'linear-gradient(165deg, rgba(12, 42, 98, 0.92), rgba(5, 18, 45, 0.96))',
          border: `1.5px solid ${activeColor}`,
          padding: '8px 16px',
          minWidth: 230,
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
