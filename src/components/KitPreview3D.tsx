import React from 'react';
import { CrestData, KitData } from '../data/teams';

interface KitPreviewProps {
  kit: KitData;
  crest?: CrestData;
  skinTone?: string;
  hairColor?: string;
  playerNumber?: number;
}

/**
 * Lightweight crisp SVG player avatar wearing the full team kit & chest crest
 * (keeps mobile/iOS safe without opening extra WebGL <Canvas> contexts).
 */
export const KitPreview3D: React.FC<KitPreviewProps> = ({
  kit,
  crest,
  skinTone = '#d99b72',
  hairColor = '#1c1917',
  playerNumber = 10,
}) => {
  const reactId = React.useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const clipId = `shirt-clip-${reactId}`;
  const crestClipId = `crest-clip-${reactId}`;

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
        viewBox="0 0 220 330"
        style={{
          width: 'min(200px, 100%)',
          height: 'min(290px, 100%)',
          maxHeight: '100%',
          maxWidth: '100%',
          filter: 'drop-shadow(0 12px 24px rgba(0,0,0,0.65))',
        }}
        aria-label="Prévia do jogador com uniforme"
      >
        <defs>
          <clipPath id={clipId}>
            <path d="M74,82 L44,98 L24,138 L48,150 L62,126 L62,196 L158,196 L158,126 L172,150 L196,138 L176,98 L146,82 Q110,98 74,82 Z" />
          </clipPath>
          <clipPath id={crestClipId}>
            <path d="M126,110 L144,110 L144,123 Q144,132 135,136 Q126,132 126,123 Z" />
          </clipPath>
        </defs>

        {/* Ground shadow */}
        <ellipse cx="110" cy="316" rx="54" ry="9" fill="rgba(0,0,0,0.45)" />

        {/* Left & Right Forearms + Hands */}
        <path d="M30,136 L19,176 L33,180 L46,144 Z" fill={skinTone} stroke="rgba(0,0,0,0.22)" strokeWidth="1.2" />
        <circle cx="24" cy="182" r="7" fill={skinTone} stroke="rgba(0,0,0,0.2)" strokeWidth="1" />
        <path d="M190,136 L201,176 L187,180 L174,144 Z" fill={skinTone} stroke="rgba(0,0,0,0.22)" strokeWidth="1.2" />
        <circle cx="196" cy="182" r="7" fill={skinTone} stroke="rgba(0,0,0,0.2)" strokeWidth="1" />

        {/* Neck */}
        <rect x="99" y="64" width="22" height="24" rx="8" fill={skinTone} />

        {/* Head */}
        <ellipse cx="110" cy="44" rx="23" ry="26" fill={skinTone} stroke="rgba(0,0,0,0.22)" strokeWidth="1.2" />
        {/* Ears */}
        <ellipse cx="86" cy="45" rx="4" ry="6" fill={skinTone} />
        <ellipse cx="134" cy="45" rx="4" ry="6" fill={skinTone} />
        {/* Hair */}
        <path
          d="M86,38 Q86,14 110,14 Q134,14 134,38 Q126,26 110,27 Q94,26 86,38 Z"
          fill={hairColor}
        />
        {/* Eyes & Smile */}
        <circle cx="101" cy="43" r="2.2" fill="#111827" />
        <circle cx="119" cy="43" r="2.2" fill="#111827" />
        <path d="M103,55 Q110,60 117,55" fill="none" stroke="rgba(17,24,39,0.55)" strokeWidth="2" strokeLinecap="round" />

        {/* Jersey */}
        <g clipPath={`url(#${clipId})`}>
          <rect x="0" y="75" width="220" height="130" fill={kit.shirt} />
          {kit.pattern === 'stripes' && (
            <>
              <rect x="78" y="75" width="14" height="130" fill={kit.shirtSecondary} />
              <rect x="103" y="75" width="14" height="130" fill={kit.shirtSecondary} />
              <rect x="128" y="75" width="14" height="130" fill={kit.shirtSecondary} />
            </>
          )}
          {kit.pattern === 'hoops' && (
            <>
              <rect x="0" y="122" width="220" height="18" fill={kit.shirtSecondary} />
              <rect x="0" y="156" width="220" height="18" fill={kit.shirtSecondary} />
            </>
          )}
          {kit.pattern === 'sash' && (
            <polygon points="44,200 154,75 182,75 72,200" fill={kit.shirtSecondary} />
          )}
          <rect x="24" y="132" width="34" height="11" transform="rotate(28 41 138)" fill={kit.shirtSecondary} opacity="0.92" />
          <rect x="162" y="132" width="34" height="11" transform="rotate(-28 179 138)" fill={kit.shirtSecondary} opacity="0.92" />
        </g>

        <path
          d="M74,82 L44,98 L24,138 L48,150 L62,126 L62,196 L158,196 L158,126 L172,150 L196,138 L176,98 L146,82 Q110,98 74,82 Z"
          fill="none"
          stroke="rgba(255,255,255,0.28)"
          strokeWidth="2.2"
        />
        {/* Collar */}
        <path d="M78,82 Q110,104 142,82" fill="none" stroke={kit.shirtSecondary} strokeWidth="5.5" />

        {/* Team Crest on Left Chest */}
        {crest && (
          <g>
            <g clipPath={`url(#${crestClipId})`}>
              <rect x="125" y="109" width="20" height="28" fill={crest.primary} />
              {crest.pattern === 'stripes' && (
                <>
                  <rect x="129" y="109" width="4" height="28" fill={crest.secondary} />
                  <rect x="137" y="109" width="4" height="28" fill={crest.secondary} />
                </>
              )}
              {crest.pattern === 'halves' && (
                <rect x="135" y="109" width="10" height="28" fill={crest.secondary} />
              )}
              {crest.pattern === 'sash' && (
                <polygon points="124,134 142,109 146,113 128,138" fill={crest.secondary} />
              )}
              {crest.pattern === 'cross' && (
                <>
                  <rect x="133" y="109" width="4" height="28" fill={crest.secondary} />
                  <rect x="125" y="120" width="20" height="4" fill={crest.secondary} />
                </>
              )}
            </g>
            <path
              d="M126,110 L144,110 L144,123 Q144,132 135,136 Q126,132 126,123 Z"
              fill="none"
              stroke={crest.accent}
              strokeWidth="1.8"
            />
          </g>
        )}

        {/* Number */}
        <text
          x="104"
          y="166"
          textAnchor="middle"
          fill={kit.shirtSecondary}
          fontSize="36"
          fontWeight="900"
          fontFamily="Russo One, Impact, sans-serif"
          stroke="rgba(7,24,15,0.45)"
          strokeWidth="2"
        >
          {playerNumber}
        </text>

        {/* Shorts */}
        <path
          d="M64,196 L156,196 L163,244 L116,244 L110,220 L104,244 L57,244 Z"
          fill={kit.shorts}
          stroke="rgba(255,255,255,0.24)"
          strokeWidth="2"
        />

        {/* Knees / Legs */}
        <rect x="72" y="244" width="20" height="18" fill={skinTone} />
        <rect x="128" y="244" width="20" height="18" fill={skinTone} />

        {/* Socks */}
        <rect x="71" y="260" width="22" height="36" rx="4" fill={kit.socks} stroke="rgba(255,255,255,0.2)" strokeWidth="1.5" />
        <rect x="71" y="264" width="22" height="5" fill={kit.shirtSecondary} />
        <rect x="127" y="260" width="22" height="36" rx="4" fill={kit.socks} stroke="rgba(255,255,255,0.2)" strokeWidth="1.5" />
        <rect x="127" y="264" width="22" height="5" fill={kit.shirtSecondary} />

        {/* Football Cleats / Boots */}
        <path d="M68,294 L94,294 L97,310 Q80,313 64,310 Q64,300 68,294 Z" fill="#0f172a" stroke="rgba(255,255,255,0.28)" strokeWidth="1.4" />
        <path d="M126,294 L152,294 Q156,300 156,310 Q140,313 123,310 Z" fill="#0f172a" stroke="rgba(255,255,255,0.28)" strokeWidth="1.4" />
        <rect x="65" y="309" width="31" height="3" rx="1.5" fill={kit.shirtSecondary} />
        <rect x="124" y="309" width="31" height="3" rx="1.5" fill={kit.shirtSecondary} />
      </svg>
    </div>
  );
};
