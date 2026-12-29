import React, { useState } from 'react';
import { MapPin, ZoomIn, ZoomOut, RotateCcw, Navigation } from 'lucide-react';

export interface MapPinItem {
  id: string;
  label: string;
  sublabel?: string;
  day?: number;
  x: number; // 0-100 percentage
  y: number; // 0-100 percentage
  costLabel?: string;
}

interface InteractiveMapProps {
  title: string;
  pins: MapPinItem[];
  heightClass?: string;
  selectedDay?: number | null;
}

export function InteractiveMap({
  title,
  pins,
  heightClass = 'h-[360px]',
  selectedDay = null,
}: InteractiveMapProps) {
  const [zoom, setZoom] = useState(1);
  const [activePinId, setActivePinId] = useState<string | null>(pins[0]?.id || null);

  const visiblePins = selectedDay ? pins.filter((p) => !p.day || p.day === selectedDay) : pins;
  const activePin = visiblePins.find((p) => p.id === activePinId) || visiblePins[0] || null;

  const polylinePoints = visiblePins
    .map((p) => `${p.x * 8},${p.y * 4.2}`)
    .join(' ');

  return (
    <div className="rounded-xl border border-slate-200 bg-[#f4f7fb] overflow-hidden">
      <div className="flex items-center justify-between px-4 py-2.5 bg-white border-b border-slate-200">
        <div className="flex items-center gap-2 min-w-0">
          <Navigation className="w-4 h-4 text-[#1d4ed8] shrink-0" />
          <span className="text-sm font-semibold text-[#0b1f3a] truncate">{title}</span>
          <span className="text-xs text-slate-500 hidden sm:inline whitespace-nowrap">
            · Interactive schematic map (demo)
          </span>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => setZoom((z) => Math.max(0.85, Number((z - 0.15).toFixed(2))))}
            aria-label="Zoom out map"
            className="p-1.5 rounded-md text-slate-600 hover:bg-slate-100 cursor-pointer"
          >
            <ZoomOut className="w-4 h-4" />
          </button>
          <span className="text-xs font-mono tabular-nums text-slate-500 w-10 text-center">
            {Math.round(zoom * 100)}%
          </span>
          <button
            type="button"
            onClick={() => setZoom((z) => Math.min(1.6, Number((z + 0.15).toFixed(2))))}
            aria-label="Zoom in map"
            className="p-1.5 rounded-md text-slate-600 hover:bg-slate-100 cursor-pointer"
          >
            <ZoomIn className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => setZoom(1)}
            aria-label="Reset map zoom"
            className="p-1.5 rounded-md text-slate-600 hover:bg-slate-100 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      <div className={`relative w-full ${heightClass} overflow-hidden select-none`}>
        <div
          className="absolute inset-0 transition-transform duration-200 origin-center"
          style={{ transform: `scale(${zoom})` }}
        >
          <svg
            viewBox="0 0 800 420"
            className="w-full h-full object-cover"
            role="img"
            aria-label={`Interactive route map for ${title}`}
          >
            <defs>
              <pattern id="mapGrid" width="48" height="48" patternUnits="userSpaceOnUse">
                <path d="M 48 0 L 0 0 0 48" fill="none" stroke="#dce5f2" strokeWidth="1" />
              </pattern>
              <linearGradient id="waterGrad" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="#dbeafe" />
                <stop offset="100%" stopColor="#bfdbfe" />
              </linearGradient>
            </defs>

            {/* Terrain base */}
            <rect width="800" height="420" fill="#eef3f9" />
            <rect width="800" height="420" fill="url(#mapGrid)" />

            {/* Stylized topographic land / water contours */}
            <path
              d="M -20 310 Q 140 240 290 295 T 620 265 T 840 315 L 840 440 L -20 440 Z"
              fill="url(#waterGrad)"
              opacity="0.65"
            />
            <path
              d="M 540 -10 Q 600 95 720 120 Q 780 135 830 95 L 830 -10 Z"
              fill="#d8e6df"
              opacity="0.65"
            />
            <path
              d="M 40 60 Q 130 25 220 75 Q 270 105 210 155 Q 115 190 50 135 Z"
              fill="#e2e8f0"
              opacity="0.65"
            />
            {/* Arterial road curves */}
            <path
              d="M 0 210 C 180 180, 320 260, 520 190 C 640 150, 720 165, 800 140"
              fill="none"
              stroke="#ffffff"
              strokeWidth="6"
              strokeLinecap="round"
            />
            <path
              d="M 210 0 C 240 130, 340 210, 380 420"
              fill="none"
              stroke="#ffffff"
              strokeWidth="4"
              strokeLinecap="round"
            />
            <path
              d="M 520 0 C 495 150, 575 270, 540 420"
              fill="none"
              stroke="#ffffff"
              strokeWidth="3.5"
              strokeLinecap="round"
            />

            {/* Connecting route path */}
            {visiblePins.length > 1 && (
              <polyline
                points={polylinePoints}
                fill="none"
                stroke="#1d4ed8"
                strokeWidth="2.75"
                strokeDasharray="6 6"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            )}

            {/* Pins */}
            {visiblePins.map((pin, idx) => {
              const cx = pin.x * 8;
              const cy = pin.y * 4.2;
              const isActive = activePin?.id === pin.id;
              return (
                <g
                  key={pin.id}
                  transform={`translate(${cx}, ${cy})`}
                  onClick={() => setActivePinId(pin.id)}
                  className="cursor-pointer"
                  role="button"
                  tabIndex={0}
                  aria-label={`Select stop ${idx + 1}: ${pin.label}`}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      setActivePinId(pin.id);
                    }
                  }}
                >
                  {isActive && <circle r="20" fill="#1d4ed8" opacity="0.18" />}
                  <circle
                    r={isActive ? 13 : 10}
                    fill={isActive ? '#1d4ed8' : '#0b1f3a'}
                    stroke="#ffffff"
                    strokeWidth="2.5"
                  />
                  <text
                    textAnchor="middle"
                    dominantBaseline="central"
                    fill="#ffffff"
                    fontSize={isActive ? '11' : '10'}
                    fontWeight="700"
                    fontFamily="Plus Jakarta Sans, sans-serif"
                  >
                    {idx + 1}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>

        {/* Active Stop Info Card */}
        {activePin && (
          <div className="absolute bottom-3 left-3 right-3 sm:right-auto sm:max-w-xs bg-white/95 backdrop-blur-sm border border-slate-200 rounded-xl p-3 shadow-md">
            <div className="flex items-start gap-2.5">
              <div className="w-7 h-7 rounded-lg bg-[#eff6ff] text-[#1d4ed8] flex items-center justify-center shrink-0">
                <MapPin className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <p className="text-sm font-semibold text-[#0b1f3a] truncate">{activePin.label}</p>
                <p className="text-xs text-slate-500 mt-0.5 truncate">
                  {activePin.day ? `Day ${activePin.day} · ` : ''}
                  {activePin.sublabel || 'Planned stop'}
                  {activePin.costLabel ? ` · ${activePin.costLabel}` : ''}
                </p>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
