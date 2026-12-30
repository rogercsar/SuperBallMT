import React, { useRef } from 'react';
import { virtualInput } from '../game/virtualInput';

const STICK_RADIUS = 50;

export const MobileControls: React.FC = () => {
  const baseRef = useRef<HTMLDivElement>(null);
  const pointerIdRef = useRef<number | null>(null);
  const btnPointersRef = useRef<Record<string, number | null>>({});
  const chordConsumedRef = useRef<boolean>(false);
  const [knob, setKnob] = React.useState({ x: 0, y: 0, sprint: false });

  const updateStick = (clientX: number, clientY: number) => {
    const el = baseRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    let dx = clientX - cx;
    let dy = clientY - cy;
    const dist = Math.hypot(dx, dy);
    if (dist > STICK_RADIUS) {
      dx = (dx / dist) * STICK_RADIUS;
      dy = (dy / dist) * STICK_RADIUS;
    }

    const normMag = Math.min(1, dist / STICK_RADIUS);
    const isSprinting = normMag >= 0.7;

    virtualInput.moveX = Math.abs(dx) < 6 ? 0 : dx / STICK_RADIUS;
    virtualInput.moveY = Math.abs(dy) < 6 ? 0 : -dy / STICK_RADIUS;
    virtualInput.sprint = isSprinting;

    setKnob({ x: dx, y: dy, sprint: isSprinting });
  };

  const resetStick = () => {
    pointerIdRef.current = null;
    virtualInput.moveX = 0;
    virtualInput.moveY = 0;
    virtualInput.sprint = false;
    setKnob({ x: 0, y: 0, sprint: false });
  };

  const bindActionPointer = (
    key: 'lob' | 'shoot' | 'cross' | 'pass',
    onDown: () => void,
    onUp: (cancelled: boolean) => void
  ) => ({
    onPointerDown: (e: React.PointerEvent<HTMLButtonElement>) => {
      e.preventDefault();
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // ignore if unsupported
      }
      btnPointersRef.current[key] = e.pointerId;
      onDown();
    },
    onPointerUp: (e: React.PointerEvent<HTMLButtonElement>) => {
      if (btnPointersRef.current[key] !== e.pointerId) return;
      btnPointersRef.current[key] = null;
      onUp(false);
    },
    onPointerCancel: (e: React.PointerEvent<HTMLButtonElement>) => {
      if (btnPointersRef.current[key] !== e.pointerId) return;
      btnPointersRef.current[key] = null;
      // On iOS/Android multi-touch, pointercancel can fire during stick movement;
      // treat as release so taps on △/□/○/✕ are never swallowed or left stuck charging.
      onUp(false);
    },
  });

  const ps2BtnStyle = (borderColor: string, textColor: string): React.CSSProperties => ({
    width: 50,
    height: 50,
    borderRadius: '50%',
    background: 'radial-gradient(circle at 35% 30%, rgba(16,41,27,0.9), rgba(7,24,15,0.94))',
    border: `2.5px solid ${borderColor}`,
    color: textColor,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    boxShadow: '0 4px 12px rgba(0,0,0,0.7), inset 0 1px 0 rgba(255,255,255,0.2)',
    touchAction: 'none',
    userSelect: 'none',
    cursor: 'pointer',
  });

  return (
    <div
      className="mobile-controls-layer"
      style={{
        position: 'fixed',
        inset: 0,
        pointerEvents: 'none',
        zIndex: 24,
      }}
    >
      {/* Left Side: Virtual Analog Stick */}
      <div
        ref={baseRef}
        role="application"
        aria-label="Analógico virtual"
        onPointerDown={(e) => {
          e.preventDefault();
          try {
            e.currentTarget.setPointerCapture(e.pointerId);
          } catch {
            // ignore
          }
          pointerIdRef.current = e.pointerId;
          updateStick(e.clientX, e.clientY);
        }}
        onPointerMove={(e) => {
          if (pointerIdRef.current === e.pointerId) {
            updateStick(e.clientX, e.clientY);
          }
        }}
        onPointerUp={(e) => {
          if (pointerIdRef.current === e.pointerId) resetStick();
        }}
        onPointerCancel={(e) => {
          if (pointerIdRef.current === e.pointerId) resetStick();
        }}
        style={{
          position: 'absolute',
          bottom: 'calc(18px + env(safe-area-inset-bottom, 0px))',
          left: 'calc(18px + env(safe-area-inset-left, 0px))',
          width: STICK_RADIUS * 2 + 12,
          height: STICK_RADIUS * 2 + 12,
          borderRadius: '50%',
          background: 'rgba(5, 18, 45, 0.5)',
          border: `2px solid ${knob.sprint ? '#e8b84b' : 'rgba(37, 138, 85, 0.65)'}`,
          boxShadow: knob.sprint ? '0 0 16px rgba(232, 184, 75, 0.45)' : '0 4px 12px rgba(0,0,0,0.6)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          pointerEvents: 'auto',
          touchAction: 'none',
        }}
      >
        <div
          style={{
            position: 'absolute',
            width: STICK_RADIUS * 1.4,
            height: STICK_RADIUS * 1.4,
            borderRadius: '50%',
            border: '1px dashed rgba(255,255,255,0.28)',
            pointerEvents: 'none',
          }}
        />
        <div
          style={{
            width: 42,
            height: 42,
            borderRadius: '50%',
            transform: `translate(${knob.x}px, ${knob.y}px)`,
            background: knob.sprint
              ? 'radial-gradient(circle at 35% 30%, #fef08a, #e36a3e)'
              : 'radial-gradient(circle at 35% 30%, #aeb9ad, #10291b)',
            border: '2px solid #ffffff',
            boxShadow: '0 4px 10px rgba(0,0,0,0.7)',
            pointerEvents: 'none',
          }}
        />
      </div>

      {/* Right Side: PS2 Diamond Pad + Switch + 1-2 Pass */}
      <div
        style={{
          position: 'absolute',
          bottom: 'calc(18px + env(safe-area-inset-bottom, 0px))',
          right: 'calc(18px + env(safe-area-inset-right, 0px))',
          width: 158,
          height: 158,
          pointerEvents: 'auto',
          touchAction: 'none',
        }}
      >
        {/* △ Top: Lançamento */}
        <button
          type="button"
          aria-label="Passe longo alto"
          {...bindActionPointer(
            'lob',
            () => {
              virtualInput.lobPassHeld = true;
            },
            (cancelled) => {
              virtualInput.lobPassHeld = false;
              if (!cancelled) virtualInput.lobPassJustReleased = true;
            }
          )}
          style={{
            ...ps2BtnStyle('#258a55', '#4bb878'),
            position: 'absolute',
            top: 0,
            left: '50%',
            transform: 'translateX(-50%)',
          }}
        >
          <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="#4ade80" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" style={{ filter: 'drop-shadow(0 0 4px rgba(74, 222, 128, 0.55))' }}>
            <polygon points="12 4.5 20.5 19 3.5 19" />
          </svg>
        </button>

        {/* □ Left: Chute / Carrinho (ou ✕+□ para Drible sem disparar chute ao soltar) */}
        <button
          type="button"
          aria-label="Chute ou carrinho"
          {...bindActionPointer(
            'shoot',
            () => {
              if (virtualInput.passHeld) {
                chordConsumedRef.current = true;
                virtualInput.passHeld = false;
                virtualInput.shootHeld = false;
                virtualInput.dribbleJustPressed = true;
              } else {
                chordConsumedRef.current = false;
                virtualInput.shootHeld = true;
              }
            },
            (cancelled) => {
              if (chordConsumedRef.current) {
                virtualInput.shootHeld = false;
                chordConsumedRef.current = false;
                return;
              }
              if (virtualInput.shootHeld) {
                virtualInput.shootHeld = false;
                if (!cancelled) virtualInput.shootJustReleased = true;
              }
            }
          )}
          style={{
            ...ps2BtnStyle('#ec4899', '#f472b6'),
            position: 'absolute',
            left: 0,
            top: '50%',
            transform: 'translateY(-50%)',
          }}
        >
          <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="#f472b6" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" style={{ filter: 'drop-shadow(0 0 4px rgba(244, 114, 182, 0.55))' }}>
            <rect x="4.5" y="4.5" width="15" height="15" rx="2" />
          </svg>
        </button>

        {/* ○ Right: Cruzamento */}
        <button
          type="button"
          aria-label="Cruzamento"
          {...bindActionPointer(
            'cross',
            () => {
              virtualInput.crossHeld = true;
            },
            (cancelled) => {
              virtualInput.crossHeld = false;
              if (!cancelled) virtualInput.crossJustReleased = true;
            }
          )}
          style={{
            ...ps2BtnStyle('#bb3845', '#e36a71'),
            position: 'absolute',
            right: 0,
            top: '50%',
            transform: 'translateY(-50%)',
          }}
        >
          <svg viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="#f87171" strokeWidth="2.6" style={{ filter: 'drop-shadow(0 0 4px rgba(248, 113, 113, 0.55))' }}>
            <circle cx="12" cy="12" r="7.5" />
          </svg>
        </button>

        {/* ✕ Bottom: Passe / Bote (ou ✕+□ para Drible sem disparar passe ao soltar) */}
        <button
          type="button"
          aria-label="Passe ou bote"
          {...bindActionPointer(
            'pass',
            () => {
              if (virtualInput.shootHeld) {
                chordConsumedRef.current = true;
                virtualInput.shootHeld = false;
                virtualInput.passHeld = false;
                virtualInput.dribbleJustPressed = true;
              } else {
                chordConsumedRef.current = false;
                virtualInput.passHeld = true;
              }
            },
            (cancelled) => {
              if (chordConsumedRef.current) {
                virtualInput.passHeld = false;
                chordConsumedRef.current = false;
                return;
              }
              if (virtualInput.passHeld) {
                virtualInput.passHeld = false;
                if (!cancelled) virtualInput.passJustReleased = true;
              }
            }
          )}
          style={{
            ...ps2BtnStyle('#3b82f6', '#60a5fa'),
            position: 'absolute',
            bottom: 0,
            left: '50%',
            transform: 'translateX(-50%)',
          }}
        >
          <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="#60a5fa" strokeWidth="2.8" strokeLinecap="round" style={{ filter: 'drop-shadow(0 0 4px rgba(96, 165, 250, 0.55))' }}>
            <path d="M5.5 5.5L18.5 18.5M18.5 5.5L5.5 18.5" />
          </svg>
        </button>
      </div>
    </div>
  );
};
