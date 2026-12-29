import React, { useId, useRef, useState } from 'react';

export type YatraSaathiLogoSize = 'sm' | 'md' | 'lg' | 'xl';
export type YatraSaathiLogoVariant = 'light' | 'dark';
export type YatraSaathiLogoSpeed = 'slow' | 'normal' | 'fast';

export interface YatraSaathiLogo3DProps {
  /** Preset emblem size or explicit pixel width/height */
  size?: YatraSaathiLogoSize | number;
  /** Surface contrast mode for wordmark and ambient halo */
  variant?: YatraSaathiLogoVariant;
  /** Render the "YatraSaathi AI" wordmark beside the emblem */
  showWordmark?: boolean;
  /** Optional subtitle displayed below the wordmark */
  subtitle?: string;
  /** Enable cursor-driven 3D tilt parallax & dynamic specular highlight */
  interactive?: boolean;
  /** Toggle continuous orbit, float, and sheen animations */
  animated?: boolean;
  /** Animation tempo multiplier */
  speed?: YatraSaathiLogoSpeed;
  /** Accessible label for screen readers */
  label?: string;
  /** Additional wrapper className */
  className?: string;
}

const SIZE_PRESETS: Record<YatraSaathiLogoSize, number> = {
  sm: 36,
  md: 52,
  lg: 88,
  xl: 136,
};

const SPEED_MULTIPLIER: Record<YatraSaathiLogoSpeed, number> = {
  slow: 1.5,
  normal: 1,
  fast: 0.65,
};

/**
 * Fully standalone, zero-dependency CSS 3D animated logo component for YatraSaathi AI.
 * Drop this single file into any React app — all keyframes, 3D transforms, rotating
 * orbits, lighting sheens, and reduced-motion rules are self-contained inside.
 */
export function YatraSaathiLogo3D({
  size = 'md',
  variant = 'light',
  showWordmark = false,
  subtitle,
  interactive = true,
  animated = true,
  speed = 'normal',
  label = 'YatraSaathi AI',
  className = '',
}: YatraSaathiLogo3DProps) {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '');
  const box = typeof size === 'number' ? Math.max(24, size) : SIZE_PRESETS[size];
  const tempo = SPEED_MULTIPLIER[speed];

  const stageRef = useRef<HTMLSpanElement>(null);
  const [pose, setPose] = useState({ rx: 0, ry: 0, gx: 30, gy: 24, hovered: false });

  const radius = Math.round(box * 0.3);
  const depth = Math.max(3, Math.round(box * 0.095));
  const coreSize = Math.round(box * 0.56);
  const ringGold = Math.round(box * 0.92);
  const ringCyan = Math.round(box * 0.74);
  const ringHalo = Math.round(box * 1.08);
  const showDetailRings = box >= 40;
  const wordmarkPx = Math.max(17, Math.min(38, Math.round(box * 0.36)));
  const badgePx = Math.max(9, Math.min(13, Math.round(box * 0.14)));

  const handleMouseMove = (e: React.MouseEvent<HTMLSpanElement>) => {
    if (!interactive || !stageRef.current) return;
    const rect = stageRef.current.getBoundingClientRect();
    const nx = (e.clientX - rect.left) / rect.width;
    const ny = (e.clientY - rect.top) / rect.height;
    const maxTilt = box >= 80 ? 20 : 14;
    setPose({
      rx: (0.5 - ny) * maxTilt * 1.6,
      ry: (nx - 0.5) * maxTilt * 1.6,
      gx: Math.round(nx * 100),
      gy: Math.round(ny * 100),
      hovered: true,
    });
  };

  const handleMouseLeave = () => {
    if (!interactive) return;
    setPose({ rx: 0, ry: 0, gx: 30, gy: 24, hovered: false });
  };

  const bgGradId = `ys3d-bg-${uid}`;
  const rimGradId = `ys3d-rim-${uid}`;
  const leftFacetId = `ys3d-l-${uid}`;
  const rightFacetId = `ys3d-r-${uid}`;
  const tailGoldId = `ys3d-g-${uid}`;
  const scope = `ys3d_${uid}`;

  const css = `
    @keyframes ${scope}_orbit_gold {
      0% { transform: rotateX(68deg) rotateZ(-26deg) rotate(0deg); }
      100% { transform: rotateX(68deg) rotateZ(-26deg) rotate(360deg); }
    }
    @keyframes ${scope}_orbit_cyan {
      0% { transform: rotateX(74deg) rotateZ(24deg) rotate(360deg); }
      100% { transform: rotateX(74deg) rotateZ(24deg) rotate(0deg); }
    }
    @keyframes ${scope}_orbit_halo {
      0% { transform: rotateX(58deg) rotateY(16deg) rotate(0deg); opacity: 0.42; }
      50% { transform: rotateX(62deg) rotateY(-12deg) rotate(180deg); opacity: 0.72; }
      100% { transform: rotateX(58deg) rotateY(16deg) rotate(360deg); opacity: 0.42; }
    }
    @keyframes ${scope}_core_float {
      0%, 100% { transform: translateZ(${Math.max(8, Math.round(box * 0.19))}px) translateY(0px) rotateY(-9deg) rotateX(6deg); }
      50% { transform: translateZ(${Math.max(12, Math.round(box * 0.25))}px) translateY(${(-Math.max(1.5, box * 0.032)).toFixed(1)}px) rotateY(9deg) rotateX(-5deg); }
    }
    @keyframes ${scope}_sheen_sweep {
      0% { transform: translateX(-160%) skewX(-24deg); opacity: 0; }
      18% { opacity: 0.5; }
      46% { opacity: 0; }
      100% { transform: translateX(240%) skewX(-24deg); opacity: 0; }
    }
    @keyframes ${scope}_beacon_pulse {
      0%, 100% { transform: scale(1); opacity: 0.8; }
      50% { transform: scale(1.28); opacity: 1; }
    }
    .${scope}_gold {
      animation: ${scope}_orbit_gold ${(8.5 * tempo).toFixed(2)}s linear infinite;
    }
    .${scope}_cyan {
      animation: ${scope}_orbit_cyan ${(12 * tempo).toFixed(2)}s linear infinite;
    }
    .${scope}_halo {
      animation: ${scope}_orbit_halo ${(16 * tempo).toFixed(2)}s ease-in-out infinite;
    }
    .${scope}_core {
      animation: ${scope}_core_float ${(5 * tempo).toFixed(2)}s ease-in-out infinite;
    }
    .${scope}_sheen {
      animation: ${scope}_sheen_sweep ${(6 * tempo).toFixed(2)}s ease-in-out infinite;
    }
    .${scope}_pulse {
      animation: ${scope}_beacon_pulse ${(2.8 * tempo).toFixed(2)}s ease-in-out infinite;
    }
    .${scope}_paused * {
      animation-play-state: paused !important;
    }
    @media (prefers-reduced-motion: reduce) {
      .${scope}_gold,
      .${scope}_cyan,
      .${scope}_halo,
      .${scope}_core,
      .${scope}_sheen,
      .${scope}_pulse {
        animation: none !important;
      }
    }
  `;

  return (
    <span
      role="img"
      aria-label={label}
      className={`inline-flex items-center select-none ${animated ? '' : `${scope}_paused`} ${className}`}
      style={{ gap: `${Math.max(10, Math.round(box * 0.24))}px` }}
    >
      <style>{css}</style>

      {/* 3D Perspective Stage */}
      <span
        ref={stageRef}
        onMouseMove={handleMouseMove}
        onMouseLeave={handleMouseLeave}
        aria-hidden="true"
        className="relative inline-flex items-center justify-center shrink-0"
        style={{
          width: `${box}px`,
          height: `${box}px`,
          perspective: `${Math.max(320, box * 5)}px`,
        }}
      >
        {/* Ambient Ground / Halo Glow */}
        <span
          className="pointer-events-none absolute inset-0 rounded-full transition-opacity duration-300"
          style={{
            filter: `blur(${Math.max(6, Math.round(box * 0.16))}px)`,
            background:
              variant === 'dark'
                ? 'radial-gradient(circle, rgba(56,189,248,0.48) 0%, rgba(245,158,11,0.22) 55%, transparent 78%)'
                : 'radial-gradient(circle, rgba(29,78,216,0.34) 0%, rgba(14,165,233,0.18) 56%, transparent 78%)',
            opacity: pose.hovered ? 0.96 : 0.66,
            transform: 'translateY(4px) scale(1.1)',
          }}
        />

        {/* Rotating Outer Aura Halo (visible on md/lg/xl) */}
        {showDetailRings && (
          <span
            className={`${scope}_halo pointer-events-none absolute rounded-full`}
            style={{
              width: `${ringHalo}px`,
              height: `${ringHalo}px`,
              border: '1px solid rgba(125,211,252,0.35)',
              boxShadow: '0 0 12px rgba(56,189,248,0.2)',
            }}
          />
        )}

        {/* 3D Medallion Group */}
        <span
          className="relative inline-flex items-center justify-center w-full h-full"
          style={{
            transformStyle: 'preserve-3d',
            transform: `rotateX(${pose.rx}deg) rotateY(${pose.ry}deg)`,
            transition: pose.hovered
              ? 'transform 110ms ease-out'
              : 'transform 420ms cubic-bezier(0.22, 1, 0.36, 1)',
          }}
        >
          {/* Extruded Rear Depth Slab */}
          <span
            className="absolute inset-0"
            style={{
              borderRadius: `${radius}px`,
              transform: `translateZ(-${depth}px)`,
              background: 'linear-gradient(145deg, #040d1d 0%, #0b2447 100%)',
              boxShadow:
                variant === 'dark'
                  ? `0 ${Math.round(box * 0.16)}px ${Math.round(box * 0.34)}px rgba(2,6,23,0.72), inset 0 0 0 1px rgba(125,211,252,0.2)`
                  : `0 ${Math.round(box * 0.14)}px ${Math.round(box * 0.28)}px rgba(11,31,58,0.32), 0 3px 8px rgba(29,78,216,0.22)`,
            }}
          />

          {/* Main Beveled Sapphire Prism Body */}
          <span
            className="absolute inset-0 overflow-hidden"
            style={{
              borderRadius: `${radius}px`,
              transform: 'translateZ(0px)',
              background: 'linear-gradient(135deg, #103263 0%, #0b1f3a 44%, #1d4ed8 100%)',
              boxShadow:
                'inset 0 1.5px 1.5px rgba(255,255,255,0.44), inset 0 -2px 5px rgba(2,6,23,0.62)',
            }}
          >
            {/* Precision Globe Wireframe & Metallic Chamfer Frame */}
            <svg viewBox="0 0 100 100" className="w-full h-full opacity-80" fill="none">
              <defs>
                <radialGradient id={bgGradId} cx="30%" cy="22%" r="82%">
                  <stop offset="0%" stopColor="#38bdf8" stopOpacity="0.52" />
                  <stop offset="48%" stopColor="#1d4ed8" stopOpacity="0.22" />
                  <stop offset="100%" stopColor="#061326" stopOpacity="0.94" />
                </radialGradient>
                <linearGradient id={rimGradId} x1="0" y1="0" x2="100" y2="100" gradientUnits="userSpaceOnUse">
                  <stop offset="0%" stopColor="#e0f2fe" stopOpacity="0.88" />
                  <stop offset="45%" stopColor="#38bdf8" stopOpacity="0.24" />
                  <stop offset="100%" stopColor="#fbbf24" stopOpacity="0.72" />
                </linearGradient>
              </defs>
              <rect x="0" y="0" width="100" height="100" fill={`url(#${bgGradId})`} />
              <circle cx="50" cy="50" r="30" stroke="#7dd3fc" strokeOpacity="0.24" strokeWidth="1.2" />
              <ellipse cx="50" cy="50" rx="14" ry="30" stroke="#7dd3fc" strokeOpacity="0.2" strokeWidth="1" />
              <ellipse cx="50" cy="50" rx="30" ry="11" stroke="#7dd3fc" strokeOpacity="0.2" strokeWidth="1" />
              <rect
                x="2.5"
                y="2.5"
                width="95"
                height="95"
                rx="26"
                stroke={`url(#${rimGradId})`}
                strokeWidth="2.2"
              />
            </svg>

            {/* Pointer-Reactive Specular Highlight */}
            <span
              className="pointer-events-none absolute inset-0 transition-opacity duration-200"
              style={{
                background: `radial-gradient(circle at ${pose.gx}% ${pose.gy}%, rgba(255,255,255,0.42) 0%, rgba(125,211,252,0.16) 28%, transparent 62%)`,
                opacity: pose.hovered ? 0.95 : 0.42,
              }}
            />

            {/* Smooth Diagonal Glass Lighting Sheen Sweep */}
            <span
              className={`${scope}_sheen pointer-events-none absolute -top-1/2 -bottom-1/2 w-[52%]`}
              style={{
                background:
                  'linear-gradient(90deg, transparent 0%, rgba(255,255,255,0.34) 50%, transparent 100%)',
              }}
            />
          </span>

          {/* Primary Golden 3D Flight Orbit */}
          <span
            className={`${scope}_gold pointer-events-none absolute rounded-full`}
            style={{
              width: `${ringGold}px`,
              height: `${ringGold}px`,
              border: `${box >= 80 ? 2 : 1.4}px solid rgba(251,191,36,0.86)`,
              boxShadow: '0 0 10px rgba(245,158,11,0.42)',
            }}
          >
            <span
              className={`${scope}_pulse absolute left-1/2 -translate-x-1/2 rounded-full bg-amber-300`}
              style={{
                top: `-${Math.max(2, Math.round(box * 0.045))}px`,
                width: `${Math.max(4, Math.round(box * 0.095))}px`,
                height: `${Math.max(4, Math.round(box * 0.095))}px`,
                boxShadow: '0 0 12px 2.5px rgba(251,191,36,0.95)',
              }}
            />
          </span>

          {/* Counter-Rotating Ice-Cyan Orbit */}
          <span
            className={`${scope}_cyan pointer-events-none absolute rounded-full`}
            style={{
              width: `${ringCyan}px`,
              height: `${ringCyan}px`,
              border: `${box >= 80 ? 1.5 : 1.1}px dashed rgba(125,211,252,0.72)`,
            }}
          >
            <span
              className="absolute right-[18%] rounded-full bg-sky-300"
              style={{
                bottom: `-${Math.max(2, Math.round(box * 0.035))}px`,
                width: `${Math.max(3.5, Math.round(box * 0.072))}px`,
                height: `${Math.max(3.5, Math.round(box * 0.072))}px`,
                boxShadow: '0 0 10px 2px rgba(56,189,248,0.95)',
              }}
            />
          </span>

          {/* Floating Sculpted 3D Compass-Wing / North-Star Emblem */}
          <span
            className={`${scope}_core pointer-events-none relative inline-flex items-center justify-center`}
            style={{
              width: `${coreSize}px`,
              height: `${coreSize}px`,
            }}
          >
            <svg
              viewBox="0 0 64 64"
              className="w-full h-full"
              style={{ filter: 'drop-shadow(0 5px 8px rgba(2,6,23,0.68))' }}
              fill="none"
            >
              <defs>
                <linearGradient id={leftFacetId} x1="12" y1="6" x2="34" y2="56" gradientUnits="userSpaceOnUse">
                  <stop offset="0%" stopColor="#ffffff" />
                  <stop offset="52%" stopColor="#dbeafe" />
                  <stop offset="100%" stopColor="#93c5fd" />
                </linearGradient>
                <linearGradient id={rightFacetId} x1="32" y1="6" x2="52" y2="56" gradientUnits="userSpaceOnUse">
                  <stop offset="0%" stopColor="#bae6fd" />
                  <stop offset="54%" stopColor="#60a5fa" />
                  <stop offset="100%" stopColor="#1e40af" />
                </linearGradient>
                <linearGradient id={tailGoldId} x1="22" y1="30" x2="42" y2="58" gradientUnits="userSpaceOnUse">
                  <stop offset="0%" stopColor="#fef08a" />
                  <stop offset="52%" stopColor="#f59e0b" />
                  <stop offset="100%" stopColor="#b45309" />
                </linearGradient>
              </defs>

              <path d="M32 6 L14 48 L32 39 Z" fill={`url(#${leftFacetId})`} />
              <path d="M32 6 L50 48 L32 39 Z" fill={`url(#${rightFacetId})`} />
              <path d="M32 39 L22 54 L32 49 L42 54 Z" fill={`url(#${tailGoldId})`} />
              <path d="M32 23 L37 30 L32 37 L27 30 Z" fill="#ffffff" opacity="0.96" />
              <circle cx="32" cy="30" r="2.2" fill="#0284c7" />
            </svg>
          </span>
        </span>
      </span>

      {/* Crisp Companion Wordmark */}
      {showWordmark && (
        <span className="flex flex-col leading-none">
          <span
            className="font-extrabold tracking-tight inline-flex items-center gap-1.5"
            style={{
              fontFamily: 'var(--font-display, ui-sans-serif, system-ui, sans-serif)',
              fontSize: `${wordmarkPx}px`,
              color: variant === 'dark' ? '#ffffff' : '#0b1f3a',
            }}
          >
            <span>YatraSaathi</span>
            <span
              className="font-bold uppercase tracking-wider rounded-md"
              style={{
                fontSize: `${badgePx}px`,
                padding: '2px 6px',
                background: variant === 'dark' ? 'rgba(56,189,248,0.18)' : '#eff6ff',
                color: variant === 'dark' ? '#bae6fd' : '#1d4ed8',
                border:
                  variant === 'dark'
                    ? '1px solid rgba(125,211,252,0.34)'
                    : '1px solid rgba(191,219,254,1)',
              }}
            >
              AI
            </span>
          </span>
          {subtitle && (
            <span
              className="font-medium"
              style={{
                fontSize: `${Math.max(11, Math.round(wordmarkPx * 0.42))}px`,
                marginTop: '4px',
                color: variant === 'dark' ? '#cbd5e1' : '#64748b',
              }}
            >
              {subtitle}
            </span>
          )}
        </span>
      )}
    </span>
  );
}

export default YatraSaathiLogo3D;
