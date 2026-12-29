import React, { useId, useRef, useState } from 'react';

export interface YatraSaathi3DLogoProps {
  /** Emblem size preset: sm (36px header), md (52px), lg (88px hero), xl (128px showcase) */
  size?: 'sm' | 'md' | 'lg' | 'xl';
  /** Surface contrast mode for companion wordmark and halo glow */
  variant?: 'light' | 'dark';
  /** Show the "YatraSaathi AI" wordmark beside the 3D emblem */
  showWordmark?: boolean;
  /** Optional subtitle displayed below the wordmark */
  subtitle?: string;
  /** Enable mouse-tracking CSS 3D tilt parallax & reactive specular light */
  interactive?: boolean;
  /** Accessible label */
  label?: string;
  className?: string;
}

const PRESETS = {
  sm: { box: 36, core: 20, ring1: 33, ring2: 26, radius: 11, depth: 4, text: 'text-lg', badge: 'text-[10px]' },
  md: { box: 52, core: 30, ring1: 48, ring2: 38, radius: 16, depth: 5, text: 'text-2xl', badge: 'text-[10px]' },
  lg: { box: 88, core: 50, ring1: 82, ring2: 66, radius: 26, depth: 8, text: 'text-3xl', badge: 'text-xs' },
  xl: { box: 128, core: 72, ring1: 120, ring2: 96, radius: 36, depth: 11, text: 'text-4xl', badge: 'text-sm' },
} as const;

/**
 * Standalone 3D animated YatraSaathi AI emblem ("Orbital Compass Prism").
 * Powered by the GPU-composited CSS 3D keyframes defined in `src/index.css`:
 *   - `.ys-logo-orbit-1` (primary golden flight-path orbit)
 *   - `.ys-logo-orbit-2` (counter-rotating cyan polar orbit)
 *   - `.ys-logo-core-float` (3D floating compass-wing prism)
 *   - `.ys-logo-sheen` (smooth diagonal glass lighting sheen)
 *   - `.ys-logo-pulse` (beacon pulse glow)
 * Automatically respects `@media (prefers-reduced-motion: reduce)` from `src/index.css`.
 */
export function YatraSaathi3DLogo({
  size = 'md',
  variant = 'light',
  showWordmark = false,
  subtitle,
  interactive = size !== 'sm',
  label = 'YatraSaathi AI',
  className = '',
}: YatraSaathi3DLogoProps) {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '');
  const d = PRESETS[size];
  const stageRef = useRef<HTMLSpanElement>(null);
  const [pose, setPose] = useState({ rx: 0, ry: 0, gx: 30, gy: 24, hovered: false });

  const handleMouseMove = (e: React.MouseEvent<HTMLSpanElement>) => {
    if (!interactive || !stageRef.current) return;
    const rect = stageRef.current.getBoundingClientRect();
    const nx = (e.clientX - rect.left) / rect.width;
    const ny = (e.clientY - rect.top) / rect.height;
    const maxTilt = size === 'xl' || size === 'lg' ? 18 : 13;
    setPose({
      rx: (0.5 - ny) * maxTilt * 1.5,
      ry: (nx - 0.5) * maxTilt * 1.5,
      gx: Math.round(nx * 100),
      gy: Math.round(ny * 100),
      hovered: true,
    });
  };

  const handleMouseLeave = () => {
    if (!interactive) return;
    setPose({ rx: 0, ry: 0, gx: 30, gy: 24, hovered: false });
  };

  const bgId = `ys3dl-bg-${uid}`;
  const rimId = `ys3dl-rim-${uid}`;
  const wingLId = `ys3dl-wl-${uid}`;
  const wingRId = `ys3dl-wr-${uid}`;
  const tailId = `ys3dl-tl-${uid}`;

  return (
    <span
      role="img"
      aria-label={label}
      className={`inline-flex items-center gap-2.5 select-none ${className}`}
    >
      {/* 3D Perspective Stage */}
      <span
        ref={stageRef}
        onMouseMove={handleMouseMove}
        onMouseLeave={handleMouseLeave}
        aria-hidden="true"
        className="relative inline-flex items-center justify-center shrink-0"
        style={{
          width: `${d.box}px`,
          height: `${d.box}px`,
          perspective: `${Math.max(340, d.box * 5)}px`,
        }}
      >
        {/* Ambient Depth Halo */}
        <span
          className="pointer-events-none absolute inset-0 rounded-full blur-md transition-opacity duration-300"
          style={{
            background:
              variant === 'dark'
                ? 'radial-gradient(circle, rgba(56,189,248,0.48) 0%, rgba(245,158,11,0.2) 55%, transparent 78%)'
                : 'radial-gradient(circle, rgba(29,78,216,0.34) 0%, rgba(14,165,233,0.16) 55%, transparent 78%)',
            opacity: pose.hovered ? 0.96 : 0.68,
            transform: 'translateY(3px) scale(1.08)',
          }}
        />

        {/* Tilted 3D Medallion Body */}
        <span
          className="relative inline-flex items-center justify-center w-full h-full"
          style={{
            transformStyle: 'preserve-3d',
            transform: `rotateX(${pose.rx}deg) rotateY(${pose.ry}deg)`,
            transition: pose.hovered
              ? 'transform 110ms ease-out'
              : 'transform 400ms cubic-bezier(0.22, 1, 0.36, 1)',
          }}
        >
          {/* Rear Extruded Depth Plate */}
          <span
            className="absolute inset-0"
            style={{
              borderRadius: `${d.radius}px`,
              transform: `translateZ(-${d.depth}px)`,
              background: 'linear-gradient(145deg, #040d1d 0%, #0b2447 100%)',
              boxShadow:
                variant === 'dark'
                  ? '0 14px 28px rgba(2,6,23,0.7), inset 0 0 0 1px rgba(125,211,252,0.22)'
                  : '0 8px 18px rgba(11,31,58,0.3), 0 2px 6px rgba(29,78,216,0.22)',
            }}
          />

          {/* Main Crystalline Sapphire Prism Squircle */}
          <span
            className="absolute inset-0 overflow-hidden"
            style={{
              borderRadius: `${d.radius}px`,
              transform: 'translateZ(0px)',
              background: 'linear-gradient(135deg, #103263 0%, #0b1f3a 42%, #1d4ed8 100%)',
              boxShadow:
                'inset 0 1.5px 1.5px rgba(255,255,255,0.44), inset 0 -2px 5px rgba(2,6,23,0.62)',
            }}
          >
            {/* Globe Meridians & Metallic Rim */}
            <svg viewBox="0 0 100 100" className="w-full h-full opacity-80" fill="none">
              <defs>
                <radialGradient id={bgId} cx="30%" cy="22%" r="82%">
                  <stop offset="0%" stopColor="#38bdf8" stopOpacity="0.52" />
                  <stop offset="48%" stopColor="#1d4ed8" stopOpacity="0.22" />
                  <stop offset="100%" stopColor="#061326" stopOpacity="0.94" />
                </radialGradient>
                <linearGradient id={rimId} x1="0" y1="0" x2="100" y2="100" gradientUnits="userSpaceOnUse">
                  <stop offset="0%" stopColor="#e0f2fe" stopOpacity="0.88" />
                  <stop offset="45%" stopColor="#38bdf8" stopOpacity="0.22" />
                  <stop offset="100%" stopColor="#fbbf24" stopOpacity="0.7" />
                </linearGradient>
              </defs>
              <rect x="0" y="0" width="100" height="100" fill={`url(#${bgId})`} />
              <circle cx="50" cy="50" r="30" stroke="#7dd3fc" strokeOpacity="0.24" strokeWidth="1.2" />
              <ellipse cx="50" cy="50" rx="14" ry="30" stroke="#7dd3fc" strokeOpacity="0.2" strokeWidth="1" />
              <ellipse cx="50" cy="50" rx="30" ry="11" stroke="#7dd3fc" strokeOpacity="0.2" strokeWidth="1" />
              <rect x="2.5" y="2.5" width="95" height="95" rx="26" stroke={`url(#${rimId})`} strokeWidth="2.2" />
            </svg>

            {/* Cursor-Reactive Specular Highlight */}
            <span
              className="pointer-events-none absolute inset-0 transition-opacity duration-200"
              style={{
                background: `radial-gradient(circle at ${pose.gx}% ${pose.gy}%, rgba(255,255,255,0.42) 0%, rgba(125,211,252,0.16) 28%, transparent 62%)`,
                opacity: pose.hovered ? 0.95 : 0.4,
              }}
            />

            {/* Smooth Diagonal Lighting Sheen (from src/index.css) */}
            <span
              className="ys-logo-sheen pointer-events-none absolute -top-1/2 -bottom-1/2 w-[52%]"
              style={{
                background:
                  'linear-gradient(90deg, transparent 0%, rgba(255,255,255,0.34) 50%, transparent 100%)',
              }}
            />
          </span>

          {/* Rotating 3D Golden Flight Orbit (from src/index.css) */}
          <span
            className="ys-logo-orbit-1 pointer-events-none absolute rounded-full"
            style={{
              width: `${d.ring1}px`,
              height: `${d.ring1}px`,
              border: `${size === 'sm' ? 1.3 : 1.9}px solid rgba(251,191,36,0.84)`,
              boxShadow: '0 0 10px rgba(245,158,11,0.42)',
            }}
          >
            <span
              className="ys-logo-pulse absolute -top-[3px] left-1/2 -translate-x-1/2 rounded-full bg-amber-300"
              style={{
                width: `${size === 'sm' ? 4.5 : size === 'md' ? 6 : 8}px`,
                height: `${size === 'sm' ? 4.5 : size === 'md' ? 6 : 8}px`,
                boxShadow: '0 0 12px 2.5px rgba(251,191,36,0.95)',
              }}
            />
          </span>

          {/* Counter-Rotating 3D Ice-Cyan Orbit (from src/index.css) */}
          <span
            className="ys-logo-orbit-2 pointer-events-none absolute rounded-full"
            style={{
              width: `${d.ring2}px`,
              height: `${d.ring2}px`,
              border: `${size === 'sm' ? 1.1 : 1.4}px dashed rgba(125,211,252,0.72)`,
            }}
          >
            <span
              className="absolute bottom-[-2.5px] right-[18%] rounded-full bg-sky-300"
              style={{
                width: `${size === 'sm' ? 3.8 : size === 'md' ? 5 : 6.5}px`,
                height: `${size === 'sm' ? 3.8 : size === 'md' ? 5 : 6.5}px`,
                boxShadow: '0 0 10px 2px rgba(56,189,248,0.95)',
              }}
            />
          </span>

          {/* Floating Sculpted 3D Compass-Wing Core (from src/index.css) */}
          <span
            className="ys-logo-core-float pointer-events-none relative inline-flex items-center justify-center"
            style={{ width: `${d.core}px`, height: `${d.core}px` }}
          >
            <svg
              viewBox="0 0 64 64"
              className="w-full h-full drop-shadow-[0_4px_7px_rgba(2,6,23,0.68)]"
              fill="none"
            >
              <defs>
                <linearGradient id={wingLId} x1="12" y1="6" x2="34" y2="56" gradientUnits="userSpaceOnUse">
                  <stop offset="0%" stopColor="#ffffff" />
                  <stop offset="52%" stopColor="#dbeafe" />
                  <stop offset="100%" stopColor="#93c5fd" />
                </linearGradient>
                <linearGradient id={wingRId} x1="32" y1="6" x2="52" y2="56" gradientUnits="userSpaceOnUse">
                  <stop offset="0%" stopColor="#bae6fd" />
                  <stop offset="54%" stopColor="#60a5fa" />
                  <stop offset="100%" stopColor="#1e40af" />
                </linearGradient>
                <linearGradient id={tailId} x1="22" y1="30" x2="42" y2="58" gradientUnits="userSpaceOnUse">
                  <stop offset="0%" stopColor="#fef08a" />
                  <stop offset="52%" stopColor="#f59e0b" />
                  <stop offset="100%" stopColor="#b45309" />
                </linearGradient>
              </defs>
              <path d="M32 6 L14 48 L32 39 Z" fill={`url(#${wingLId})`} />
              <path d="M32 6 L50 48 L32 39 Z" fill={`url(#${wingRId})`} />
              <path d="M32 39 L22 54 L32 49 L42 54 Z" fill={`url(#${tailId})`} />
              <path d="M32 23 L37 30 L32 37 L27 30 Z" fill="#ffffff" opacity="0.96" />
              <circle cx="32" cy="30" r="2.2" fill="#0284c7" />
            </svg>
          </span>
        </span>
      </span>

      {/* Companion Wordmark */}
      {showWordmark && (
        <span className="flex flex-col leading-none">
          <span
            className={`${d.text} font-extrabold tracking-tight inline-flex items-center gap-1.5 ${
              variant === 'dark' ? 'text-white' : 'text-[#0b1f3a]'
            }`}
            style={{ fontFamily: 'var(--font-display)' }}
          >
            <span>YatraSaathi</span>
            <span
              className={`${d.badge} font-bold uppercase tracking-wider px-1.5 py-0.5 rounded-md ${
                variant === 'dark'
                  ? 'bg-sky-400/20 text-sky-200 border border-sky-300/30'
                  : 'bg-[#eff6ff] text-[#1d4ed8] border border-blue-200'
              }`}
            >
              AI
            </span>
          </span>
          {subtitle && (
            <span
              className={`text-xs font-medium mt-1 ${
                variant === 'dark' ? 'text-slate-300' : 'text-slate-500'
              }`}
            >
              {subtitle}
            </span>
          )}
        </span>
      )}
    </span>
  );
}

export default YatraSaathi3DLogo;
