import React, { useRef, useState } from 'react';
import { virtualInput } from '../game/virtualInput';

const STICK_RADIUS = 52;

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

    // Screen X -> right (+1), Screen Y up -> +1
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
    width: 54,
    height: 54,
    borderRadius: '50%',
    background: 'radial-gradient(circle at 35% 30%, rgba(30,41,59,0.92), rgba(2,6,23,0.95))',
    border: `2.5px solid ${borderColor}`,
    color: textColor,
    display: 'flex',
    flexDirection: 'column',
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
      {/* Left Side: Virtual Analog Stick (Walk + Sprint on outer edge) */}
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
          bottom: 24,
          left: 24,
          width: STICK_RADIUS * 2 + 16,
          height: STICK_RADIUS * 2 + 16,
          borderRadius: '50%',
          background: 'rgba(5, 18, 45, 0.55)',
          border: `2px solid ${knob.sprint ? '#facc15' : 'rgba(56, 189, 248, 0.65)'}`,
          boxShadow: knob.sprint ? '0 0 18px rgba(250, 204, 21, 0.5)' : '0 4px 14px rgba(0,0,0,0.6)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          pointerEvents: 'auto',
          touchAction: 'none',
        }}
      >
        {/* Inner Walk Zone Ring */}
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
        {/* Movable Analog Thumb */}
        <div
          style={{
            width: 48,
            height: 48,
            borderRadius: '50%',
            transform: `translate(${knob.x}px, ${knob.y}px)`,
            background: knob.sprint
              ? 'radial-gradient(circle at 35% 30%, #fef08a, #f97316)'
              : 'radial-gradient(circle at 35% 30%, #94a3b8, #1e293b)',
            border: '2px solid #ffffff',
            boxShadow: '0 4px 10px rgba(0,0,0,0.7)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            fontSize: 9,
            fontWeight: 900,
            color: knob.sprint ? '#020617' : '#fff',
            pointerEvents: 'none',
          }}
        >
          {knob.sprint ? 'CORRER' : 'ANDAR'}
        </div>
      </div>

      {/* Right Side: PS2 Diamond Action Pad + Drible / 1-2 */}
      <div
        style={{
          position: 'absolute',
          bottom: 22,
          right: 22,
          width: 176,
          height: 196,
          pointerEvents: 'auto',
          touchAction: 'none',
        }}
      >
        {/* Top Shoulder Pills: DRIBLE & 1-2 */}
        <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 8 }}>
          <button
            onPointerDown={(e) => {
              e.preventDefault();
              virtualInput.dribbleJustPressed = true;
            }}
            style={{
              padding: '5px 12px',
              background: 'rgba(5, 18, 45, 0.85)',
              border: '1.5px solid #facc15',
              color: '#facc15',
              borderRadius: 99,
              fontSize: 10,
              fontWeight: 900,
              touchAction: 'none',
            }}
          >
            DRIBLE
          </button>
          <button
            onPointerDown={(e) => {
              e.preventDefault();
              virtualInput.oneTwoJustPressed = true;
            }}
            style={{
              padding: '5px 12px',
              background: 'rgba(5, 18, 45, 0.85)',
              border: '1.5px solid #38bdf8',
              color: '#38bdf8',
              borderRadius: 99,
              fontSize: 10,
              fontWeight: 900,
              touchAction: 'none',
            }}
          >
            1-2
          </button>
        </div>

        {/* PS2 Diamond Buttons */}
        <div style={{ position: 'relative', width: 172, height: 156 }}>
          {/* △ Top: Trocar */}
          <button
            onPointerDown={(e) => {
              e.preventDefault();
              virtualInput.switchJustPressed = true;
            }}
            style={{
              ...ps2BtnStyle('#22c55e', '#4ade80'),
              position: 'absolute',
              top: 0,
              left: '50%',
              transform: 'translateX(-50%)',
            }}
          >
            <span style={{ fontSize: 17, lineHeight: 1 }}>△</span>
            <span style={{ fontSize: 8, fontWeight: 800 }}>TROCAR</span>
          </button>

          {/* □ Left: Chute / Carrinho */}
          <button
            onPointerDown={(e) => {
              e.preventDefault();
              virtualInput.shootHeld = true;
            }}
            onPointerUp={() => {
              virtualInput.shootHeld = false;
              virtualInput.shootJustReleased = true;
            }}
            onPointerCancel={() => {
              virtualInput.shootHeld = false;
              virtualInput.shootJustReleased = true;
            }}
            style={{
              ...ps2BtnStyle('#ec4899', '#f472b6'),
              position: 'absolute',
              left: 0,
              top: '50%',
              transform: 'translateY(-50%)',
            }}
          >
            <span style={{ fontSize: 17, lineHeight: 1 }}>□</span>
            <span style={{ fontSize: 8, fontWeight: 800 }}>CHUTE</span>
          </button>

          {/* ○ Right: Cruzamento */}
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
            <span style={{ fontSize: 17, lineHeight: 1 }}>◯</span>
            <span style={{ fontSize: 8, fontWeight: 800 }}>CRUZAR</span>
          </button>

          {/* ✕ Bottom: Passe / Bote */}
          <button
            onPointerDown={(e) => {
              e.preventDefault();
              virtualInput.passHeld = true;
            }}
            onPointerUp={() => {
              virtualInput.passHeld = false;
              virtualInput.passJustReleased = true;
            }}
            onPointerCancel={() => {
              virtualInput.passHeld = false;
              virtualInput.passJustReleased = true;
            }}
            style={{
              ...ps2BtnStyle('#3b82f6', '#60a5fa'),
              position: 'absolute',
              bottom: 0,
              left: '50%',
              transform: 'translateX(-50%)',
            }}
          >
            <span style={{ fontSize: 17, lineHeight: 1 }}>✕</span>
            <span style={{ fontSize: 8, fontWeight: 800 }}>PASSE</span>
          </button>
        </div>
      </div>
    </div>
  );
};
