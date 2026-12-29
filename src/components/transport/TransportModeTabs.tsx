import React from 'react';
import { Link } from 'react-router-dom';
import { Plane, TrainFront, BusFront, Ship, CarFront, Layers } from 'lucide-react';

export type TransportTabKey = 'flights' | 'trains' | 'buses' | 'ferries' | 'cars' | 'all';

interface TransportModeTabsProps {
  active: TransportTabKey;
  from?: string;
  to?: string;
  date?: string;
  guests?: number;
  dark?: boolean;
}

const TABS: Array<{
  key: TransportTabKey;
  label: string;
  path: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { key: 'flights', label: 'Flights', path: '/flights', icon: Plane },
  { key: 'trains', label: 'Trains', path: '/trains', icon: TrainFront },
  { key: 'buses', label: 'Buses', path: '/buses', icon: BusFront },
  { key: 'ferries', label: 'Ferries', path: '/ferries', icon: Ship },
  { key: 'cars', label: 'Cars & Taxis', path: '/cars', icon: CarFront },
  { key: 'all', label: 'All Transport', path: '/transport', icon: Layers },
];

export function TransportModeTabs({
  active,
  from,
  to,
  date,
  guests,
  dark = true,
}: TransportModeTabsProps) {
  const buildHref = (basePath: string) => {
    const sp = new URLSearchParams();
    if (from && from.trim()) sp.set('from', from.trim());
    if (to && to.trim()) sp.set('to', to.trim());
    if (date && date.trim()) sp.set('date', date.trim());
    if (guests && guests > 0) sp.set('guests', String(guests));
    const q = sp.toString();
    return q ? `${basePath}?${q}` : basePath;
  };

  return (
    <nav
      aria-label="Transport modes"
      className="flex items-center gap-1.5 overflow-x-auto pb-1 mb-5 -mx-1 px-1"
    >
      {TABS.map((tab) => {
        const Icon = tab.icon;
        const isActive = active === tab.key;
        const activeClasses = dark
          ? 'bg-white text-[#0b1f3a] shadow-sm'
          : 'bg-[#0b1f3a] text-white shadow-sm';
        const inactiveClasses = dark
          ? 'bg-white/10 text-sky-100 hover:bg-white/20'
          : 'bg-slate-100 text-slate-700 hover:bg-slate-200';
        return (
          <Link
            key={tab.key}
            to={buildHref(tab.path)}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs sm:text-sm font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 ${
              isActive ? activeClasses : inactiveClasses
            }`}
          >
            <Icon className="w-3.5 h-3.5" />
            {tab.label}
          </Link>
        );
      })}
    </nav>
  );
}
