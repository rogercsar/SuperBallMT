import React from 'react';
import { TeamData } from '../data/teams';

interface TeamCrestProps {
  team: TeamData;
  size?: number;
  className?: string;
}

export const TeamCrest: React.FC<TeamCrestProps> = ({ team, size = 64, className = '' }) => {
  const { crest, shortName } = team;
  const reactId = React.useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const clipId = `crest-clip-${team.id}-${reactId}`;

  const renderShapePath = () => {
    switch (crest.shape) {
      case 'circle':
        return <circle cx="50" cy="50" r="44" />;
      case 'diamond':
        return <polygon points="50,4 94,50 50,96 6,50" />;
      case 'banner':
        return <path d="M14,8 H86 V62 C86,78 50,94 50,94 C50,94 14,78 14,62 Z" />;
      case 'shield':
      default:
        return <path d="M16,10 H84 V52 C84,74 50,92 50,92 C50,92 16,74 16,52 Z" />;
    }
  };

  const renderPattern = () => {
    switch (crest.pattern) {
      case 'stripes':
        return (
          <>
            <rect x="20" y="0" width="14" height="100" fill={crest.secondary} />
            <rect x="43" y="0" width="14" height="100" fill={crest.secondary} />
            <rect x="66" y="0" width="14" height="100" fill={crest.secondary} />
          </>
        );
      case 'halves':
        return <rect x="50" y="0" width="50" height="100" fill={crest.secondary} />;
      case 'sash':
        return <polygon points="0,80 80,0 100,0 100,20 20,100 0,100" fill={crest.secondary} />;
      case 'cross':
        return (
          <>
            <rect x="42" y="0" width="16" height="100" fill={crest.secondary} />
            <rect x="0" y="42" width="100" height="16" fill={crest.secondary} />
          </>
        );
      default:
        return null;
    }
  };

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 100 100"
      className={className}
      aria-label={`Escudo ${team.name}`}
      style={{ filter: 'drop-shadow(0 4px 8px rgba(0,0,0,0.6))', flexShrink: 0 }}
    >
      <defs>
        <clipPath id={clipId}>{renderShapePath()}</clipPath>
      </defs>

      <g clipPath={`url(#${clipId})`}>
        <rect x="0" y="0" width="100" height="100" fill={crest.primary} />
        {renderPattern()}
        <rect x="0" y="34" width="100" height="30" fill="rgba(7, 24, 15, 0.72)" />
      </g>

      <g fill="none" stroke={crest.accent} strokeWidth="4.5">
        {renderShapePath()}
      </g>

      <text
        x="50"
        y="55"
        textAnchor="middle"
        fill="#ffffff"
        fontSize="21"
        fontWeight="900"
        fontFamily="Russo One, Impact, sans-serif"
        letterSpacing="1"
      >
        {shortName}
      </text>
    </svg>
  );
};
