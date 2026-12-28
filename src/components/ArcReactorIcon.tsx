import React from 'react';

interface ArcReactorIconProps {
  size?: number;
  active?: boolean;
  level?: number;
}

/** Precision counter-rotating ThoughtOS acoustic arc-reactor SVG emblem. */
export const ArcReactorIcon: React.FC<ArcReactorIconProps> = ({
  size = 28,
  active = false,
  level = 0,
}) => {
  const coreRadius = 6 + Math.min(3.5, level * 4.5);
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      aria-hidden="true"
      style={{ display: 'block' }}
    >
      {/* Outer segmented titanium cyan arc */}
      <g className={active ? 'reactor-spin-fast' : 'reactor-spin'} style={{ transformOrigin: '32px 32px' }}>
        <circle
          cx="32"
          cy="32"
          r="27"
          stroke="#38BDF8"
          strokeWidth="2.4"
          strokeLinecap="round"
          strokeDasharray="28 14 18 14 28 14"
          opacity={active ? 1 : 0.72}
        />
      </g>
      {/* Middle counter-rotating amber gold ring */}
      <g className={active ? 'reactor-spin-reverse' : ''} style={{ transformOrigin: '32px 32px' }}>
        <circle
          cx="32"
          cy="32"
          r="19.5"
          stroke="#F59E0B"
          strokeWidth="2"
          strokeLinecap="round"
          strokeDasharray="22 10 22 10"
          opacity={active ? 0.96 : 0.65}
        />
      </g>
      {/* Inner hairline ring */}
      <circle
        cx="32"
        cy="32"
        r="12.5"
        stroke="rgba(125,211,252,0.55)"
        strokeWidth="1.2"
      />
      {/* Acoustic glowing core */}
      <circle
        cx="32"
        cy="32"
        r={coreRadius}
        fill={active ? '#38BDF8' : '#7DD3FC'}
        opacity={active ? 0.95 : 0.8}
        style={{ transition: 'r 80ms ease-out' }}
      />
      <circle cx="32" cy="32" r={Math.max(2.5, coreRadius * 0.45)} fill="#F8FAFC" />
    </svg>
  );
};
