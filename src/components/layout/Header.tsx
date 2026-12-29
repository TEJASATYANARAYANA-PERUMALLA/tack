import React, { useState, useRef, useEffect } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import {
  ChevronDown,
  Search,
  Bell,
  Menu,
  Plane,
  TrainFront,
  BusFront,
  CarFront,
  Ship,
  Compass,
  Sparkles,
  Tag,
  HelpCircle,
  LayoutDashboard,
  ShieldCheck,
  LogOut,
  Users,
  Bookmark,
  Mic,
  Film,
  MapPin,
  Landmark,
  Globe,
  Globe2,
  ShieldAlert,
  BookOpen,
  CloudSun,
  Wallet,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { YatraSaathi3DLogo } from '../common/YatraSaathi3DLogo';

interface HeaderProps {
  onOpenMobile: () => void;
}

export function Header({ onOpenMobile }: HeaderProps) {
  const {
    user,
    logoutSession,
    setSearchModalOpen,
    notifications,
    setNotificationsOpen,
    setVoicePanelOpen,
  } = useApp();
  const isStaff =
    user?.canonicalRole === 'ADMIN' ||
    user?.canonicalRole === 'SUPPORT' ||
    user?.canonicalRole === 'CONTENT_MANAGER' ||
    user?.role === 'admin' ||
    user?.role === 'support' ||
    user?.role === 'content_manager';
  const [transportOpen, setTransportOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const location = useLocation();

  const headerRef = useRef<HTMLElement>(null);
  const unreadCount = notifications.filter((n) => !n.read).length;

  useEffect(() => {
    setTransportOpen(false);
    setMoreOpen(false);
    setProfileOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    const handleClick = (e: MouseEvent) => {
      if (headerRef.current && !headerRef.current.contains(e.target as Node)) {
        setTransportOpen(false);
        setMoreOpen(false);
        setProfileOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClick);
    return () => document.removeEventListener('mousedown', handleClick);
  }, []);

  const isTransportActive = ['/flights', '/trains', '/buses', '/cars', '/ferries'].some((p) =>
    location.pathname.startsWith(p)
  );
  const isExploreActive = ['/explore', '/social', '/temples', '/countries', '/videos', '/maps', '/globe', '/weather', '/activities', '/offers', '/help', '/safety', '/passport'].some((p) =>
    location.pathname.startsWith(p)
  );

  const navLinkClass = ({ isActive }: { isActive: boolean }) =>
    `text-sm font-medium whitespace-nowrap shrink-0 transition-colors py-1 border-b-2 ${
      isActive
        ? 'text-[#1d4ed8] border-[#1d4ed8]'
        : 'text-slate-600 hover:text-[#0b1f3a] border-transparent'
    }`;

  return (
    <header
      ref={headerRef}
      className="sticky top-0 z-40 h-16 bg-white/95 backdrop-blur-md border-b border-slate-200/80"
    >
      <div className="max-w-7xl mx-auto h-full px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4 lg:gap-8">
        {/* Zone 1: Brand Wordmark with 3D Animated Logo */}
        <Link
          to="/"
          className="inline-flex items-center whitespace-nowrap shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1d4ed8] rounded-xl"
          aria-label="YatraSaathi AI Home"
        >
          <YatraSaathi3DLogo size="sm" variant="light" showWordmark />
        </Link>

        {/* Zone 2: Clean single-line navigation */}
        <nav className="hidden lg:flex items-center gap-6" aria-label="Primary navigation">
          <NavLink to="/" end className={navLinkClass}>
            Home
          </NavLink>
          <NavLink to="/smart-planner" className={navLinkClass}>
            Smart AI Planner
          </NavLink>
          <NavLink to="/planner" className={navLinkClass}>
            Trip Planner
          </NavLink>

          {/* Transport Dropdown */}
          <div className="relative">
            <button
              type="button"
              onClick={() => {
                setTransportOpen((v) => !v);
                setMoreOpen(false);
                setProfileOpen(false);
              }}
              aria-expanded={transportOpen}
              className={`flex items-center gap-1 text-sm font-medium whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors cursor-pointer ${
                isTransportActive
                  ? 'text-[#1d4ed8] border-[#1d4ed8]'
                  : 'text-slate-600 hover:text-[#0b1f3a] border-transparent'
              }`}
            >
              Transport
              <ChevronDown className={`w-3.5 h-3.5 transition-transform ${transportOpen ? 'rotate-180' : ''}`} />
            </button>

            {transportOpen && (
              <div className="absolute left-0 top-full mt-2 w-60 rounded-xl bg-white border border-slate-200 shadow-xl py-2 z-50">
                {[
                  { to: '/flights', label: 'Flights', desc: 'One-way, round-trip & multi-city', icon: Plane },
                  { to: '/trains', label: 'Trains', desc: 'Rail routes & class fares', icon: TrainFront },
                  { to: '/buses', label: 'Buses', desc: 'AC sleeper & seat picker', icon: BusFront },
                  { to: '/cars', label: 'Car Rentals', desc: 'Self-drive & chauffeur', icon: CarFront },
                  { to: '/ferries', label: 'Ferries', desc: 'Island & coastal crossings', icon: Ship },
                ].map(({ to, label, desc, icon: Icon }) => (
                  <Link
                    key={to}
                    to={to}
                    className="flex items-start gap-3 px-4 py-2.5 hover:bg-slate-50 transition-colors"
                  >
                    <Icon className="w-4 h-4 text-[#1d4ed8] mt-0.5 shrink-0" />
                    <div>
                      <p className="text-sm font-medium text-[#0b1f3a] leading-tight">{label}</p>
                      <p className="text-xs text-slate-500 mt-0.5">{desc}</p>
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </div>

          <NavLink to="/hotels" className={navLinkClass}>
            Hotels
          </NavLink>

          {/* Explore & Discover Dropdown */}
          <div className="relative">
            <button
              type="button"
              onClick={() => {
                setMoreOpen((v) => !v);
                setTransportOpen(false);
                setProfileOpen(false);
              }}
              aria-expanded={moreOpen}
              className={`flex items-center gap-1 text-sm font-medium whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors cursor-pointer ${
                isExploreActive
                  ? 'text-[#1d4ed8] border-[#1d4ed8]'
                  : 'text-slate-600 hover:text-[#0b1f3a] border-transparent'
              }`}
            >
              Explore
              <ChevronDown className={`w-3.5 h-3.5 transition-transform ${moreOpen ? 'rotate-180' : ''}`} />
            </button>

            {moreOpen && (
              <div className="absolute left-0 top-full mt-2 w-56 rounded-xl bg-white border border-slate-200 shadow-xl py-2 z-50">
                {[
                  { to: '/social', label: 'Community & Group Hub', icon: Users },
                  { to: '/temples', label: 'Temples of India', icon: Landmark },
                  { to: '/countries', label: 'World Countries', icon: Globe },
                  { to: '/explore', label: 'Destinations', icon: Compass },
                  { to: '/videos', label: 'Travel Videos', icon: Film },
                  { to: '/maps', label: 'Interactive Maps', icon: MapPin },
                  { to: '/globe', label: '3D Globe Explorer', icon: Globe2 },
                  { to: '/weather', label: 'Live Weather', icon: CloudSun },
                  { to: '/activities', label: 'Activities', icon: Sparkles },
                  { to: '/offers', label: 'Offers & Deals', icon: Tag },
                  { to: '/passport', label: 'Travel Passport & Lens', icon: BookOpen },
                  { to: '/safety', label: 'Safety & Emergency', icon: ShieldAlert },
                  { to: '/help', label: 'Help & FAQs', icon: HelpCircle },
                ].map(({ to, label, icon: Icon }) => (
                  <Link
                    key={to}
                    to={to}
                    className="flex items-center gap-3 px-4 py-2.5 text-sm font-medium text-slate-700 hover:text-[#0b1f3a] hover:bg-slate-50 transition-colors"
                  >
                    <Icon className="w-4 h-4 text-[#1d4ed8] shrink-0" />
                    {label}
                  </Link>
                ))}
              </div>
            )}
          </div>

          <NavLink to="/dashboard" className={navLinkClass}>
            My Trips
          </NavLink>
        </nav>

        {/* Zone 3: Utilities & Profile/Auth */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setVoicePanelOpen(true)}
            aria-label="Open YatraSaathi Voice AI"
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[#1d4ed8] bg-[#eff6ff] hover:bg-blue-100 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Mic className="w-4 h-4" />
            <span className="hidden md:inline">Voice AI</span>
          </button>

          <button
            type="button"
            onClick={() => setSearchModalOpen(true)}
            aria-label="Search destinations, flights, and hotels"
            className="p-2 rounded-lg text-slate-600 hover:text-[#0b1f3a] hover:bg-slate-100 transition-colors cursor-pointer"
          >
            <Search className="w-4.5 h-4.5" />
          </button>

          <button
            type="button"
            onClick={() => setNotificationsOpen(true)}
            aria-label={`Notifications${unreadCount > 0 ? ` (${unreadCount} unread)` : ''}`}
            className="relative p-2 rounded-lg text-slate-600 hover:text-[#0b1f3a] hover:bg-slate-100 transition-colors cursor-pointer"
          >
            <Bell className="w-4.5 h-4.5" />
            {unreadCount > 0 && (
              <span className="absolute top-1.5 right-1.5 min-w-[14px] h-[14px] px-0.5 rounded-full bg-[#1d4ed8] text-white text-[9px] font-bold flex items-center justify-center leading-none">
                {unreadCount}
              </span>
            )}
          </button>

          {user ? (
            <div className="relative hidden sm:block">
              <button
                type="button"
                onClick={() => {
                  setProfileOpen((v) => !v);
                  setTransportOpen(false);
                  setMoreOpen(false);
                }}
                aria-expanded={profileOpen}
                aria-label="User profile menu"
                className="flex items-center gap-2 pl-1 pr-2.5 py-1 rounded-lg hover:bg-slate-100 transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <span className="w-7.5 h-7.5 rounded-full bg-[#0b1f3a] text-white text-xs font-semibold flex items-center justify-center">
                  {user.avatarInitials}
                </span>
                <span className="text-sm font-medium text-[#0b1f3a] hidden xl:inline">
                  {user.name.split(' ')[0]}
                </span>
                <ChevronDown className="w-3.5 h-3.5 text-slate-500" />
              </button>

              {profileOpen && (
                <div className="absolute right-0 top-full mt-2 w-60 rounded-xl bg-white border border-slate-200 shadow-xl py-2 z-50">
                  <div className="px-4 py-2.5 border-b border-slate-100">
                    <p className="text-sm font-semibold text-[#0b1f3a] truncate">{user.name}</p>
                    <p className="text-xs text-slate-500 truncate">{user.email}</p>
                  </div>
                  <Link
                    to="/dashboard"
                    className="flex items-center gap-2.5 px-4 py-2 text-sm text-slate-700 hover:bg-slate-50"
                  >
                    <LayoutDashboard className="w-4 h-4 text-slate-500" />
                    Dashboard & My Trips
                  </Link>
                  <Link
                    to="/wallet"
                    className="flex items-center gap-2.5 px-4 py-2 text-sm text-slate-700 hover:bg-slate-50"
                  >
                    <Wallet className="w-4 h-4 text-[#1d4ed8]" />
                    Travel Wallet & Tickets
                  </Link>
                  <Link
                    to="/dashboard?tab=group"
                    className="flex items-center gap-2.5 px-4 py-2 text-sm text-slate-700 hover:bg-slate-50"
                  >
                    <Users className="w-4 h-4 text-slate-500" />
                    Group Travel & Splits
                  </Link>
                  <Link
                    to="/dashboard?tab=saved"
                    className="flex items-center gap-2.5 px-4 py-2 text-sm text-slate-700 hover:bg-slate-50"
                  >
                    <Bookmark className="w-4 h-4 text-slate-500" />
                    Saved Places
                  </Link>
                  <Link
                    to="/passport"
                    className="flex items-center gap-2.5 px-4 py-2 text-sm text-slate-700 hover:bg-slate-50"
                  >
                    <BookOpen className="w-4 h-4 text-slate-500" />
                    Passport & Journal
                  </Link>
                  <Link
                    to="/safety"
                    className="flex items-center gap-2.5 px-4 py-2 text-sm text-slate-700 hover:bg-slate-50"
                  >
                    <ShieldAlert className="w-4 h-4 text-rose-500" />
                    Safety & SOS
                  </Link>
                  {isStaff && (
                    <Link
                      to="/admin"
                      className="flex items-center gap-2.5 px-4 py-2 text-sm text-slate-700 hover:bg-slate-50 border-t border-slate-100 mt-1 pt-2"
                    >
                      <ShieldCheck className="w-4 h-4 text-[#1d4ed8]" />
                      Admin Console
                    </Link>
                  )}
                  <button
                    type="button"
                    onClick={() => void logoutSession()}
                    className="w-full flex items-center gap-2.5 px-4 py-2 text-sm text-red-600 hover:bg-red-50 cursor-pointer border-t border-slate-100 mt-1 pt-2"
                  >
                    <LogOut className="w-4 h-4" />
                    Sign out
                  </button>
                </div>
              )}
            </div>
          ) : (
            <div className="hidden sm:flex items-center gap-2 shrink-0">
              <Link
                to="/login"
                className="inline-flex items-center px-3.5 py-2 text-sm font-medium text-[#0b1f3a] hover:bg-slate-100 rounded-lg transition-colors whitespace-nowrap"
              >
                Log in
              </Link>
              <Link
                to="/signup"
                className="inline-flex items-center px-4 py-2 text-sm font-medium text-white bg-[#1d4ed8] hover:bg-[#1e40af] rounded-lg transition-colors whitespace-nowrap"
              >
                Sign up
              </Link>
            </div>
          )}

          <button
            type="button"
            onClick={onOpenMobile}
            aria-label="Open navigation menu"
            className="lg:hidden p-2 rounded-lg text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer"
          >
            <Menu className="w-5 h-5" />
          </button>
        </div>
      </div>
    </header>
  );
}
