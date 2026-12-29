import React, { useEffect } from 'react';
import { Link, useLocation } from 'react-router-dom';
import {
  X,
  Home,
  Compass,
  Plane,
  TrainFront,
  BusFront,
  CarFront,
  Ship,
  Building2,
  Map,
  Sparkles,
  LayoutDashboard,
  Tag,
  HelpCircle,
  ShieldCheck,
  Landmark,
  Globe,
  Globe2,
  Film,
  MapPin,
  ShieldAlert,
  BookOpen,
  CloudSun,
  Wallet,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { Button } from '../ui/Button';
import { BrandLogo3D } from '../common/BrandLogo3D';

interface MobileDrawerProps {
  open: boolean;
  onClose: () => void;
}

const ALL_LINKS = [
  { to: '/', label: 'Home', icon: Home },
  { to: '/smart-planner', label: 'Smart AI Planner', icon: Sparkles },
  { to: '/planner', label: 'Trip Planner', icon: Compass },
  { to: '/flights', label: 'Flights', icon: Plane },
  { to: '/trains', label: 'Trains', icon: TrainFront },
  { to: '/buses', label: 'Buses', icon: BusFront },
  { to: '/cars', label: 'Car Rentals', icon: CarFront },
  { to: '/ferries', label: 'Ferries', icon: Ship },
  { to: '/hotels', label: 'Hotels', icon: Building2 },
  { to: '/temples', label: 'Temples of India', icon: Landmark },
  { to: '/countries', label: 'World Countries', icon: Globe },
  { to: '/explore', label: 'Explore Destinations', icon: Map },
  { to: '/videos', label: 'Travel Videos', icon: Film },
  { to: '/maps', label: 'Interactive Maps', icon: MapPin },
  { to: '/globe', label: '3D Globe Explorer', icon: Globe2 },
  { to: '/weather', label: 'Live Weather', icon: CloudSun },
  { to: '/activities', label: 'Activities', icon: Sparkles },
  { to: '/dashboard', label: 'My Trips & Dashboard', icon: LayoutDashboard },
  { to: '/wallet', label: 'Travel Wallet & Tickets', icon: Wallet },
  { to: '/passport', label: 'Travel Passport & Lens', icon: BookOpen },
  { to: '/safety', label: 'Safety & Emergency SOS', icon: ShieldAlert },
  { to: '/offers', label: 'Offers', icon: Tag },
  { to: '/help', label: 'Help', icon: HelpCircle },
  { to: '/admin', label: 'Admin Console', icon: ShieldCheck },
];

export function MobileDrawer({ open, onClose }: MobileDrawerProps) {
  const { user, logoutSession } = useApp();
  const location = useLocation();
  const isStaff =
    user?.canonicalRole === 'ADMIN' ||
    user?.canonicalRole === 'SUPPORT' ||
    user?.canonicalRole === 'CONTENT_MANAGER' ||
    user?.role === 'admin' ||
    user?.role === 'support' ||
    user?.role === 'content_manager';

  useEffect(() => {
    onClose();
  }, [location.pathname, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 lg:hidden bg-[#061326]/50 backdrop-blur-[2px] flex justify-end"
      role="dialog"
      aria-modal="true"
      aria-label="Mobile navigation menu"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-[300px] max-w-[88vw] h-full bg-white shadow-2xl flex flex-col">
        <div className="flex items-center justify-between px-5 h-16 border-b border-slate-100">
          <BrandLogo3D size="sm" variant="light" showWordmark />
          <button
            type="button"
            onClick={onClose}
            aria-label="Close navigation menu"
            className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
          {ALL_LINKS.filter((item) => item.to !== '/admin' || isStaff).map(({ to, label, icon: Icon }) => {
            const active = to === '/' ? location.pathname === '/' : location.pathname.startsWith(to);
            return (
              <Link
                key={to}
                to={to}
                className={`flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-sm font-medium transition-colors min-h-[44px] ${
                  active
                    ? 'bg-[#eff6ff] text-[#1d4ed8]'
                    : 'text-slate-700 hover:bg-slate-50 hover:text-[#0b1f3a]'
                }`}
              >
                <Icon className="w-4.5 h-4.5 shrink-0" />
                {label}
              </Link>
            );
          })}
        </nav>

        <div className="p-4 border-t border-slate-100 bg-slate-50/70 space-y-2">
          {user ? (
            <>
              <div className="flex items-center gap-3 px-1 pb-2">
                <div className="w-9 h-9 rounded-full bg-[#0b1f3a] text-white text-xs font-semibold flex items-center justify-center">
                  {user.avatarInitials}
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-[#0b1f3a] truncate">{user.name}</p>
                  <p className="text-xs text-slate-500 truncate">{user.email}</p>
                </div>
              </div>
              <Button variant="outline" size="sm" fullWidth onClick={() => void logoutSession()}>
                Sign out
              </Button>
            </>
          ) : (
            <div className="grid grid-cols-2 gap-2">
              <Link to="/login" onClick={onClose} className="inline-flex items-center justify-center rounded-lg border border-slate-300 px-3 py-2 text-xs font-medium text-[#0b1f3a] hover:bg-slate-50">
                Log in
              </Link>
              <Link to="/signup" onClick={onClose} className="inline-flex items-center justify-center rounded-lg bg-[#1d4ed8] px-3 py-2 text-xs font-medium text-white hover:bg-[#1e40af]">
                Sign up
              </Link>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
