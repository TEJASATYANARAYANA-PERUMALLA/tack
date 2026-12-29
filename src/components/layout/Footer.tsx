import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Mail,
  Phone,
  MapPin,
  Sparkles,
  ChevronDown,
  ChevronUp,
  Play,
  Pause,
  RotateCcw,
  Sun,
  Moon,
  Droplets,
} from 'lucide-react';
import { BrandLogo3D } from '../common/BrandLogo3D';
import { YatraSaathiLogo3D, type YatraSaathiLogoSpeed } from '../common/YatraSaathiLogo3D';

type SheenSurface = 'dark' | 'light' | 'ocean';

const CAMERA_PRESETS = [
  { id: 'hero', label: 'Front Hero', rx: 0, ry: 0, perspective: 900 },
  { id: 'iso', label: 'Isometric', rx: 22, ry: -24, perspective: 820 },
  { id: 'top', label: 'Top-Down', rx: 32, ry: 4, perspective: 720 },
  { id: 'horizon', label: 'Low Horizon', rx: -24, ry: 18, perspective: 840 },
] as const;

export function Footer() {
  const [labOpen, setLabOpen] = useState(false);
  const [surface, setSurface] = useState<SheenSurface>('dark');
  const [speed, setSpeed] = useState<YatraSaathiLogoSpeed>('normal');
  const [animated, setAnimated] = useState(true);
  const [tiltX, setTiltX] = useState(0);
  const [tiltY, setTiltY] = useState(0);
  const [perspective, setPerspective] = useState(900);

  const stageClass =
    surface === 'light'
      ? 'bg-gradient-to-br from-slate-50 via-white to-sky-50 border-slate-200 text-[#0b1f3a]'
      : surface === 'ocean'
      ? 'bg-gradient-to-br from-[#0a2a4f] via-[#0e4d6f] to-[#081c36] border-sky-400/30 text-white'
      : 'bg-gradient-to-br from-[#040c1a] via-[#0b1f3a] to-[#13294b] border-white/15 text-white';

  const applyPreset = (preset: (typeof CAMERA_PRESETS)[number]) => {
    setTiltX(preset.rx);
    setTiltY(preset.ry);
    setPerspective(preset.perspective);
  };

  return (
    <footer className="bg-[#0b1f3a] text-slate-300 mt-auto">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-10 pb-12 border-b border-white/10">
          <div>
            <Link to="/" className="inline-flex items-center" aria-label="YatraSaathi AI Home">
              <BrandLogo3D size="sm" variant="dark" showWordmark />
            </Link>
            <p className="text-sm text-slate-400 mt-3 leading-relaxed max-w-xs">
              Your Intelligent Travel Companion. Multi-modal planning built around your real budget, pace, and preferences.
            </p>
            <p className="text-xs text-slate-400 mt-4 leading-relaxed">
              PostgreSQL-backed travel platform with Firebase Auth & RBAC. Live bookings and payments activate only when provider credentials are configured.
            </p>
          </div>

          <div>
            <h3 className="text-sm font-semibold text-white mb-4">Transport & Stays</h3>
            <ul className="space-y-2.5 text-sm">
              <li><Link to="/flights" className="hover:text-white transition-colors">Flights</Link></li>
              <li><Link to="/trains" className="hover:text-white transition-colors">Trains</Link></li>
              <li><Link to="/buses" className="hover:text-white transition-colors">Buses & Seat Picker</Link></li>
              <li><Link to="/cars" className="hover:text-white transition-colors">Car Rentals</Link></li>
              <li><Link to="/ferries" className="hover:text-white transition-colors">Ferries</Link></li>
              <li><Link to="/hotels" className="hover:text-white transition-colors">Hotels & Resorts</Link></li>
            </ul>
          </div>

          <div>
            <h3 className="text-sm font-semibold text-white mb-4">Plan & Explore</h3>
            <ul className="space-y-2.5 text-sm">
              <li><Link to="/smart-planner" className="hover:text-white transition-colors">Smart AI Trip Planner</Link></li>
              <li><Link to="/planner" className="hover:text-white transition-colors">Classic Trip Planner</Link></li>
              <li><Link to="/temples" className="hover:text-white transition-colors">Temples of India</Link></li>
              <li><Link to="/countries" className="hover:text-white transition-colors">World Countries</Link></li>
              <li><Link to="/passport" className="hover:text-white transition-colors">Travel Passport & AI Lens</Link></li>
              <li><Link to="/safety" className="hover:text-white transition-colors">Safety & Emergency SOS</Link></li>
              <li><Link to="/admin" className="hover:text-white transition-colors">Admin Console</Link></li>
            </ul>
          </div>

          <div>
            <h3 className="text-sm font-semibold text-white mb-4">Support & Resources</h3>
            <ul className="space-y-3 text-sm text-slate-400">
              <li className="flex items-center gap-2.5">
                <Mail className="w-4 h-4 text-slate-400 shrink-0" />
                <span>support@yatrasaathi.app (placeholder)</span>
              </li>
              <li className="flex items-center gap-2.5">
                <Phone className="w-4 h-4 text-slate-400 shrink-0" />
                <span>India Emergency: 112 (Official)</span>
              </li>
              <li className="flex items-center gap-2.5">
                <MapPin className="w-4 h-4 text-slate-400 shrink-0" />
                <span>Bengaluru, Karnataka, India</span>
              </li>
            </ul>
            <div className="mt-5 flex flex-wrap gap-4 text-xs text-slate-400">
              <Link to="/help" className="hover:text-white transition-colors">Help Center</Link>
              <Link to="/dashboard?tab=settings" className="hover:text-white transition-colors">Privacy & Data</Link>
              <Link to="/safety" className="hover:text-white transition-colors">Safety Center</Link>
              <Link to="/globe" className="hover:text-white transition-colors">3D Globe Explorer</Link>
              <Link to="/weather" className="hover:text-white transition-colors">Live Weather</Link>
            </div>
          </div>
        </div>

        {/* Interactive 3D Logo Showcase Bar */}
        <div className="py-5 border-b border-white/10">
          <button
            type="button"
            aria-expanded={labOpen}
            aria-controls="ys-footer-3d-showcase"
            onClick={() => setLabOpen((v) => !v)}
            className="w-full flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-white/[0.04] hover:bg-white/[0.08] border border-white/10 px-4 py-3 text-left transition-colors cursor-pointer"
          >
            <span className="flex items-center gap-3 min-w-0">
              <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-sky-400/15 text-sky-300 border border-sky-300/25">
                <Sparkles className="w-4 h-4" />
              </span>
              <span className="min-w-0">
                <span className="block text-sm font-semibold text-white">
                  Interactive 3D Logo Showcase
                </span>
                <span className="block text-xs text-slate-400 leading-snug">
                  Inspect lighting sheens, orbital speeds, and camera angles
                </span>
              </span>
            </span>
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-sky-300 shrink-0">
              {labOpen ? 'Hide Inspector' : 'Inspect 3D Emblem'}
              {labOpen ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
            </span>
          </button>

          {labOpen && (
            <div
              id="ys-footer-3d-showcase"
              className="mt-4 grid grid-cols-1 lg:grid-cols-12 gap-5 rounded-2xl bg-[#07162b] border border-white/10 p-5 sm:p-6"
            >
              {/* Inspectable 3D Stage */}
              <div
                className={`lg:col-span-6 relative rounded-2xl border overflow-hidden min-h-[260px] flex flex-col items-center justify-center p-6 transition-colors duration-300 ${stageClass}`}
                style={{ perspective: `${perspective}px` }}
              >
                <div
                  className="transition-transform duration-300 ease-out"
                  style={{
                    transformStyle: 'preserve-3d',
                    transform: `rotateX(${tiltX}deg) rotateY(${tiltY}deg)`,
                  }}
                >
                  <YatraSaathiLogo3D
                    size="xl"
                    variant={surface === 'light' ? 'light' : 'dark'}
                    animated={animated}
                    speed={speed}
                    interactive
                    showWordmark={false}
                    label="YatraSaathi AI 3D Interactive Emblem"
                  />
                </div>
                <p
                  className={`mt-5 text-[11px] font-mono ${
                    surface === 'light' ? 'text-slate-500' : 'text-slate-300/80'
                  }`}
                >
                  Tilt X {tiltX}° · Y {tiltY}° · {perspective}px perspective · {animated ? speed : 'paused'}
                </p>
              </div>

              {/* Inspector Controls */}
              <div className="lg:col-span-6 flex flex-col justify-between gap-4 text-xs">
                {/* Lighting Sheen / Surface */}
                <div className="space-y-2">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 block">
                    Lighting Sheen &amp; Surface
                  </span>
                  <div className="grid grid-cols-3 gap-2">
                    <button
                      type="button"
                      onClick={() => setSurface('dark')}
                      className={`inline-flex items-center justify-center gap-1.5 rounded-xl border px-3 py-2 font-semibold transition-colors cursor-pointer ${
                        surface === 'dark'
                          ? 'bg-sky-500/20 border-sky-400 text-sky-200'
                          : 'bg-white/5 border-white/10 text-slate-300 hover:bg-white/10'
                      }`}
                    >
                      <Moon className="w-3.5 h-3.5" /> Dark
                    </button>
                    <button
                      type="button"
                      onClick={() => setSurface('light')}
                      className={`inline-flex items-center justify-center gap-1.5 rounded-xl border px-3 py-2 font-semibold transition-colors cursor-pointer ${
                        surface === 'light'
                          ? 'bg-sky-500/20 border-sky-400 text-sky-200'
                          : 'bg-white/5 border-white/10 text-slate-300 hover:bg-white/10'
                      }`}
                    >
                      <Sun className="w-3.5 h-3.5" /> Light
                    </button>
                    <button
                      type="button"
                      onClick={() => setSurface('ocean')}
                      className={`inline-flex items-center justify-center gap-1.5 rounded-xl border px-3 py-2 font-semibold transition-colors cursor-pointer ${
                        surface === 'ocean'
                          ? 'bg-sky-500/20 border-sky-400 text-sky-200'
                          : 'bg-white/5 border-white/10 text-slate-300 hover:bg-white/10'
                      }`}
                    >
                      <Droplets className="w-3.5 h-3.5" /> Ocean
                    </button>
                  </div>
                </div>

                {/* Orbital Speed & Playback */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                      Orbital Speed
                    </span>
                    <button
                      type="button"
                      onClick={() => setAnimated((v) => !v)}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-white/10 hover:bg-white/15 px-2.5 py-1 text-[11px] font-semibold text-white cursor-pointer"
                    >
                      {animated ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3" />}
                      {animated ? 'Pause' : 'Play'}
                    </button>
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    {(['slow', 'normal', 'fast'] as const).map((opt) => (
                      <button
                        key={opt}
                        type="button"
                        onClick={() => {
                          setSpeed(opt);
                          setAnimated(true);
                        }}
                        className={`rounded-xl border px-3 py-2 font-semibold capitalize transition-colors cursor-pointer ${
                          animated && speed === opt
                            ? 'bg-amber-400/20 border-amber-300 text-amber-200'
                            : 'bg-white/5 border-white/10 text-slate-300 hover:bg-white/10'
                        }`}
                      >
                        {opt}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Camera Angle Presets & Sliders */}
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                      Camera Angle
                    </span>
                    <button
                      type="button"
                      onClick={() => applyPreset(CAMERA_PRESETS[0])}
                      className="inline-flex items-center gap-1 text-[11px] text-sky-300 hover:text-sky-200 cursor-pointer"
                    >
                      <RotateCcw className="w-3 h-3" /> Reset
                    </button>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {CAMERA_PRESETS.map((preset) => {
                      const active = tiltX === preset.rx && tiltY === preset.ry;
                      return (
                        <button
                          key={preset.id}
                          type="button"
                          onClick={() => applyPreset(preset)}
                          className={`rounded-xl border px-2.5 py-1.5 text-[11px] font-semibold transition-colors cursor-pointer ${
                            active
                              ? 'bg-sky-500/20 border-sky-400 text-sky-200'
                              : 'bg-white/5 border-white/10 text-slate-300 hover:bg-white/10'
                          }`}
                        >
                          {preset.label}
                        </button>
                      );
                    })}
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                    <label className="space-y-1">
                      <span className="flex justify-between text-[11px] text-slate-400">
                        <span>Tilt X</span>
                        <span className="font-mono text-slate-200">{tiltX}°</span>
                      </span>
                      <input
                        type="range"
                        min={-32}
                        max={32}
                        value={tiltX}
                        onChange={(e) => setTiltX(Number(e.target.value))}
                        className="w-full accent-sky-400"
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="flex justify-between text-[11px] text-slate-400">
                        <span>Tilt Y</span>
                        <span className="font-mono text-slate-200">{tiltY}°</span>
                      </span>
                      <input
                        type="range"
                        min={-32}
                        max={32}
                        value={tiltY}
                        onChange={(e) => setTiltY(Number(e.target.value))}
                        className="w-full accent-amber-400"
                      />
                    </label>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>

        <div className="pt-6 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-400">
          <p>© {new Date().getFullYear()} YatraSaathi AI. All rights reserved.</p>
          <p>Reference estimates are clearly labeled separately from verified live provider inventory.</p>
        </div>
      </div>
    </footer>
  );
}
