import React from 'react';
import { useMatchStore } from '../store/matchStore';

interface RadarProps {
  homeColor: string;
  awayColor: string;
}

export const Radar: React.FC<RadarProps> = ({ homeColor, awayColor }) => {
  const dots = useMatchStore((s) => s.radarDots);

  return (
    <div
      style={{
        width: 196,
        height: 98,
        background: 'rgba(6, 62, 46, 0.72)',
        border: '1.5px solid rgba(255, 255, 255, 0.55)',
        position: 'relative',
        overflow: 'hidden',
        boxShadow: '0 4px 14px rgba(0,0,0,0.55)',
      }}
    >
      {/* Halfway line & center circle */}
      <div
        style={{
          position: 'absolute',
          left: '50%',
          top: 0,
          bottom: 0,
          width: 1,
          background: 'rgba(255,255,255,0.45)',
        }}
      />
      <div
        style={{
          position: 'absolute',
          left: '50%',
          top: '50%',
          width: 24,
          height: 24,
          transform: 'translate(-50%, -50%)',
          borderRadius: '50%',
          border: '1px solid rgba(255,255,255,0.45)',
        }}
      />
      {/* Penalty boxes */}
      <div
        style={{
          position: 'absolute',
          left: 0,
          top: '25%',
          width: 20,
          height: '50%',
          border: '1px solid rgba(255,255,255,0.4)',
          borderLeft: 'none',
        }}
      />
      <div
        style={{
          position: 'absolute',
          right: 0,
          top: '25%',
          width: 20,
          height: '50%',
          border: '1px solid rgba(255,255,255,0.4)',
          borderRight: 'none',
        }}
      />

      {dots.map((d, idx) => {
        const leftPct = Math.min(97, Math.max(3, ((d.z + 1) / 2) * 100));
        const topPct = Math.min(95, Math.max(5, ((1 - d.x) / 2) * 100));
        const isBall = d.team === 'ball';

        return (
          <div
            key={idx}
            style={{
              position: 'absolute',
              left: `${leftPct}%`,
              top: `${topPct}%`,
              width: isBall ? 7 : 6,
              height: isBall ? 7 : 6,
              transform: 'translate(-50%, -50%)',
              borderRadius: '50%',
              backgroundColor: isBall ? '#ffffff' : d.team === 'home' ? homeColor : awayColor,
              border: d.isControlled
                ? '1.5px solid #facc15'
                : isBall
                ? '1.5px solid #020617'
                : '1px solid rgba(255,255,255,0.75)',
              zIndex: isBall ? 10 : d.isControlled ? 8 : 5,
            }}
          />
        );
      })}
    </div>
  );
};
