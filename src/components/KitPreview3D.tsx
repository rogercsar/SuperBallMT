import React from 'react';
import { KitData } from '../data/teams';

/**
 * Lightweight crisp SVG kit preview (replaces two extra WebGL <Canvas> contexts
 * on KitSelectScreen, preventing mobile/iOS WebGL context eviction alongside PersistentCanvas).
 */
export const KitPreview3D: React.FC<{ kit: KitData }> = ({ kit }) => {
  const reactId = React.useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const clipId = `shirt-clip-${reactId}`;

  return (
    <div
      style={{
        width: '100%',
        height: '100%',
        minHeight: 0,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        overflow: 'hidden',
      }}
    >
      <svg
        viewBox="0 0 220 260"
        style={{
          width: 'min(200px, 100%)',
          height: 'min(240px, 100%)',
          maxHeight: '100%',
          maxWidth: '100%',
          filter: 'drop-shadow(0 12px 24px rgba(0,0,0,0.65))',
        }}
        aria-label="Prévia do uniforme"
      >
        <defs>
          <clipPath id={clipId}>
            <path d="M72,22 L40,42 L18,86 L46,102 L60,78 L60,152 L160,152 L160,78 L174,102 L202,86 L180,42 L148,22 Q110,42 72,22 Z" />
          </clipPath>
        </defs>

        {/* Jersey */}
        <g clipPath={`url(#${clipId})`}>
          <rect x="0" y="0" width="220" height="160" fill={kit.shirt} />
          {kit.pattern === 'stripes' && (
            <>
              <rect x="78" y="0" width="14" height="160" fill={kit.shirtSecondary} />
              <rect x="103" y="0" width="14" height="160" fill={kit.shirtSecondary} />
              <rect x="128" y="0" width="14" height="160" fill={kit.shirtSecondary} />
            </>
          )}
          {kit.pattern === 'hoops' && (
            <>
              <rect x="0" y="66" width="220" height="22" fill={kit.shirtSecondary} />
              <rect x="0" y="106" width="220" height="22" fill={kit.shirtSecondary} />
            </>
          )}
          {kit.pattern === 'sash' && (
            <polygon points="40,160 155,10 185,10 70,160" fill={kit.shirtSecondary} />
          )}
          <rect x="18" y="80" width="38" height="14" transform="rotate(28 37 87)" fill={kit.shirtSecondary} opacity="0.9" />
          <rect x="164" y="80" width="38" height="14" transform="rotate(-28 183 87)" fill={kit.shirtSecondary} opacity="0.9" />
        </g>

        <path
          d="M72,22 L40,42 L18,86 L46,102 L60,78 L60,152 L160,152 L160,78 L174,102 L202,86 L180,42 L148,22 Q110,42 72,22 Z"
          fill="none"
          stroke="rgba(255,255,255,0.28)"
          strokeWidth="2.5"
        />
        {/* Collar */}
        <path d="M76,22 Q110,50 144,22" fill="none" stroke={kit.shirtSecondary} strokeWidth="6" />

        {/* Number */}
        <text
          x="110"
          y="108"
          textAnchor="middle"
          fill={kit.shirtSecondary}
          fontSize="44"
          fontWeight="900"
          fontFamily="Russo One, Impact, sans-serif"
          stroke="rgba(7,24,15,0.45)"
          strokeWidth="2"
        >
          10
        </text>

        {/* Shorts */}
        <path
          d="M64,162 L156,162 L164,216 L116,216 L110,190 L104,216 L56,216 Z"
          fill={kit.shorts}
          stroke="rgba(255,255,255,0.24)"
          strokeWidth="2"
        />

        {/* Socks */}
        <rect x="70" y="224" width="22" height="30" rx="5" fill={kit.socks} stroke="rgba(255,255,255,0.2)" strokeWidth="1.5" />
        <rect x="70" y="228" width="22" height="6" fill={kit.shirtSecondary} />
        <rect x="128" y="224" width="22" height="30" rx="5" fill={kit.socks} stroke="rgba(255,255,255,0.2)" strokeWidth="1.5" />
        <rect x="128" y="228" width="22" height="6" fill={kit.shirtSecondary} />
      </svg>
    </div>
  );
};
