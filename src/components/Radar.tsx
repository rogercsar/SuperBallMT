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
        width: 176,
        height: 88,
        borderRadius: 10,
        background: 'rgba(6, 62, 46, 0.44)',
        border: '1px solid rgba(255, 255, 255, 0.2)',
        position: 'relative',
        overflow: 'hidden',
      }}
    >
      <div
        style={{
          position: 'absolute',
          left: '50%',
          top: 0,
          bottom: 0,
          width: 1,
          background: 'rgba(255,255,255,0.22)',
        }}
      />
      <div
        style={{
          position: 'absolute',
          left: '50%',
          top: '50%',
          width: 22,
          height: 22,
          transform: 'translate(-50%, -50%)',
          borderRadius: '50%',
          border: '1px solid rgba(255,255,255,0.22)',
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
              width: isBall ? 6 : 5,
              height: isBall ? 6 : 5,
              transform: 'translate(-50%, -50%)',
              borderRadius: '50%',
              backgroundColor: isBall ? '#ffffff' : d.team === 'home' ? homeColor : awayColor,
              border: d.isControlled ? '1.5px solid #e8b84b' : undefined,
              zIndex: isBall ? 10 : d.isControlled ? 8 : 5,
            }}
          />
        );
      })}
    </div>
  );
};
