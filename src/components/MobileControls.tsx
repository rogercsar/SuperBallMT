import React, { useRef, useState } from 'react';
import { virtualInput } from '../game/virtualInput';

const STICK_RADIUS = 50;

export const MobileControls: React.FC = () => {
  const baseRef = useRef<HTMLDivElement>(null);
  const pointerIdRef = useRef<number | null>(null);
  const [knob, setKnob] = useState({ x: 0, y: 0, sprint: false });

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

  const ps2BtnStyle = (borderColor: string, textColor: string): React.CSSProperties => ({
    width: 52,
    height: 52,
    borderRadius: '50%',
    background: 'radial-gradient(circle at 35% 30%, rgba(30,41,59,0.9), rgba(2,6,23,0.94))',
    border: `2.5px solid ${borderColor}`,
    color: textColor,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    boxShadow: `0 4px 12px rgba(0,0,0,0.7), inset 0 1px 0 rgba(255,255,255,0.2)`,
    touchAction: 'none',
    userSelect: 'none',
    cursor: 'pointer',
  });

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        pointerEvents: 'none',
        zIndex: 24,
      }}
    >
      {/* Left Side: Virtual Analog Stick (no text; inner = walk, outer = sprint) */}
      <div
        ref={baseRef}
        onPointerDown={(e) => {
          e.preventDefault();
          e.currentTarget.setPointerCapture(e.pointerId);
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
          bottom: 22,
          left: 22,
          width: STICK_RADIUS * 2 + 14,
          height: STICK_RADIUS * 2 + 14,
          borderRadius: '50%',
          background: 'rgba(5, 18, 45, 0.5)',
          border: `2px solid ${knob.sprint ? '#facc15' : 'rgba(56, 189, 248, 0.65)'}`,
          boxShadow: knob.sprint ? '0 0 16px rgba(250, 204, 21, 0.45)' : '0 4px 12px rgba(0,0,0,0.6)',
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
            width: 44,
            height: 44,
            borderRadius: '50%',
            transform: `translate(${knob.x}px, ${knob.y}px)`,
            background: knob.sprint
              ? 'radial-gradient(circle at 35% 30%, #fef08a, #f97316)'
              : 'radial-gradient(circle at 35% 30%, #94a3b8, #1e293b)',
            border: '2px solid #ffffff',
            boxShadow: '0 4px 10px rgba(0,0,0,0.7)',
            pointerEvents: 'none',
          }}
        />
      </div>

      {/* Right Side: PS2 Diamond Pad (icons only; △ = Long Pass, ✕+□ = Dribble) */}
      <div
        style={{
          position: 'absolute',
          bottom: 20,
          right: 22,
          width: 164,
          height: 164,
          pointerEvents: 'auto',
          touchAction: 'none',
        }}
      >
        {/* ⇄ Quick Switch Player button above diamond */}
        <button
          onPointerDown={(e) => {
            e.preventDefault();
            virtualInput.switchJustPressed = true;
          }}
          style={{
            position: 'absolute',
            top: -42,
            right: 4,
            padding: '5px 11px',
            borderRadius: 9999,
            background: 'rgba(2, 6, 23, 0.72)',
            border: '1px solid rgba(255, 255, 255, 0.28)',
            color: '#facc15',
            fontSize: 13,
            fontWeight: 800,
            touchAction: 'none',
            userSelect: 'none',
            cursor: 'pointer',
          }}
        >
          ⇄
        </button>

        {/* △ Top: Passe Longo Alto / Lançamento */}
        <button
          onPointerDown={(e) => {
            e.preventDefault();
            virtualInput.lobPassHeld = true;
          }}
          onPointerUp={() => {
            virtualInput.lobPassHeld = false;
            virtualInput.lobPassJustReleased = true;
          }}
          onPointerCancel={() => {
            virtualInput.lobPassHeld = false;
            virtualInput.lobPassJustReleased = true;
          }}
          style={{
            ...ps2BtnStyle('#22c55e', '#4ade80'),
            position: 'absolute',
            top: 0,
            left: '50%',
            transform: 'translateX(-50%)',
          }}
        >
          <span style={{ fontSize: 22, lineHeight: 1 }}>△</span>
        </button>

        {/* □ Left: Chute / Carrinho (ou ✕+□ para Drible) */}
        <button
          onPointerDown={(e) => {
            e.preventDefault();
            if (virtualInput.passHeld) {
              virtualInput.dribbleJustPressed = true;
            } else {
              virtualInput.shootHeld = true;
            }
          }}
          onPointerUp={() => {
            if (virtualInput.shootHeld) {
              virtualInput.shootHeld = false;
              virtualInput.shootJustReleased = true;
            }
          }}
          onPointerCancel={() => {
            virtualInput.shootHeld = false;
          }}
          style={{
            ...ps2BtnStyle('#ec4899', '#f472b6'),
            position: 'absolute',
            left: 0,
            top: '50%',
            transform: 'translateY(-50%)',
          }}
        >
          <span style={{ fontSize: 22, lineHeight: 1 }}>□</span>
        </button>

        {/* ○ Right: Cruzamento / Passe Longo */}
        <button
          onPointerDown={(e) => {
            e.preventDefault();
            virtualInput.crossHeld = true;
          }}
          onPointerUp={() => {
            virtualInput.crossHeld = false;
            virtualInput.crossJustReleased = true;
          }}
          onPointerCancel={() => {
            virtualInput.crossHeld = false;
            virtualInput.crossJustReleased = true;
          }}
          style={{
            ...ps2BtnStyle('#ef4444', '#f87171'),
            position: 'absolute',
            right: 0,
            top: '50%',
            transform: 'translateY(-50%)',
          }}
        >
          <span style={{ fontSize: 22, lineHeight: 1 }}>◯</span>
        </button>

        {/* ✕ Bottom: Passe / Bote (ou ✕+□ para Drible) */}
        <button
          onPointerDown={(e) => {
            e.preventDefault();
            if (virtualInput.shootHeld) {
              virtualInput.dribbleJustPressed = true;
            } else {
              virtualInput.passHeld = true;
            }
          }}
          onPointerUp={() => {
            if (virtualInput.passHeld) {
              virtualInput.passHeld = false;
              virtualInput.passJustReleased = true;
            }
          }}
          onPointerCancel={() => {
            virtualInput.passHeld = false;
          }}
          style={{
            ...ps2BtnStyle('#3b82f6', '#60a5fa'),
            position: 'absolute',
            bottom: 0,
            left: '50%',
            transform: 'translateX(-50%)',
          }}
        >
          <span style={{ fontSize: 22, lineHeight: 1 }}>✕</span>
        </button>
      </div>
    </div>
  );
};
