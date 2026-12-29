import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Plane,
  TrainFront,
  BusFront,
  CarFront,
  Ship,
  Building2,
  ArrowRight,
  Heart,
  Star,
  MapPin,
  Clock,
  Tag,
  Compass,
  Wallet,
  Route,
  Users,
} from 'lucide-react';
import { IMAGES, DESTINATIONS, HOTELS, ACTIVITIES, OFFERS, TESTIMONIALS, GLOBAL_CITIES } from '../data/demoData';
import { formatINR } from '../utils/calculations';
import { useApp } from '../context/AppContext';
import { ImageWithFallback } from '../components/ui/ImageWithFallback';
import { Button } from '../components/ui/Button';
import { PlacesAutocompleteInput } from '../components/maps/PlacesAutocompleteInput';
import { McpTravelAssistantCard } from '../components/assistant/McpTravelAssistantCard';
import { YatraSaathi3DLogo } from '../components/common/YatraSaathi3DLogo';

type SearchTab = 'flights' | 'trains' | 'buses' | 'cars' | 'ferries' | 'hotels';

const SEARCH_TABS: Array<{ id: SearchTab; label: string; route: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'flights', label: 'Flights', route: '/flights', icon: Plane },
  { id: 'trains', label: 'Trains', route: '/trains', icon: TrainFront },
  { id: 'buses', label: 'Buses', route: '/buses', icon: BusFront },
  { id: 'cars', label: 'Car Rentals', route: '/cars', icon: CarFront },
  { id: 'ferries', label: 'Ferries', route: '/ferries', icon: Ship },
  { id: 'hotels', label: 'Hotels', route: '/hotels', icon: Building2 },
];

export function HomePage() {
  const navigate = useNavigate();
  const { favoriteIds, toggleFavorite } = useApp();
  const [activeTab, setActiveTab] = useState<SearchTab>('flights');
  const [origin, setOrigin] = useState('Bengaluru');
  const [destination, setDestination] = useState('Jaipur');
  const [travelDate, setTravelDate] = useState('2027-01-14');
  const [travelers, setTravelers] = useState(2);

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const tab = SEARCH_TABS.find((t) => t.id === activeTab)!;
    const params = new URLSearchParams();
    if (activeTab !== 'hotels') params.set('from', origin);
    params.set('to', destination);
    params.set('date', travelDate);
    params.set('guests', String(travelers));
    navigate(`${tab.route}?${params.toString()}`);
  };

  return (
    <div className="bg-white">
      {/* A. Hero Section */}
      <section className="relative min-h-[580px] lg:min-h-[640px] flex items-center">
        <div className="absolute inset-0 overflow-hidden">
          <ImageWithFallback
            src={IMAGES.hero}
            alt="Aerial view of coastal bay and hillside villas at golden hour"
            className="w-full h-full object-cover object-center"
          />
          <div className="absolute inset-0 bg-gradient-to-b from-[#061326]/70 via-[#0b1f3a]/55 to-[#061326]/80" />
        </div>

        <div className="relative z-10 max-w-7xl mx-auto w-full px-4 sm:px-6 lg:px-8 py-16 lg:py-20">
          <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-8">
            <div className="max-w-3xl">
              <div className="inline-flex items-center gap-3 mb-4">
                <YatraSaathi3DLogo size="md" variant="dark" interactive />
                <p className="text-sm font-medium text-sky-200 tracking-wide">
                  YatraSaathi AI · Your Intelligent Travel Companion
                </p>
              </div>
              <h1 className="text-4xl sm:text-5xl lg:text-[3.65rem] font-bold text-white leading-[1.08] tracking-tight">
                Your Journey. Your Budget. Our Intelligence.
              </h1>
              <p className="mt-5 text-base sm:text-lg text-slate-200 leading-relaxed max-w-2xl">
                Compare flights, trains, buses, ferries, car rentals, and stays worldwide in one clear plan—shaped around your real budget and preferred currency.
              </p>
              <div className="mt-7 flex flex-wrap items-center gap-3">
                <Button
                  variant="primary"
                  size="lg"
                  onClick={() => navigate('/smart-planner')}
                >
                  <Compass className="w-4.5 h-4.5" />
                  Smart AI Trip Planner
                  <ArrowRight className="w-4 h-4" />
                </Button>
                <Link
                  to="/planner"
                  className="inline-flex items-center gap-2 px-5 py-3 text-sm font-medium text-white border border-white/30 rounded-lg hover:bg-white/10 transition-colors"
                >
                  Classic Planner
                </Link>
                <Link
                  to="/explore"
                  className="inline-flex items-center gap-2 px-5 py-3 text-sm font-medium text-white border border-white/30 rounded-lg hover:bg-white/10 transition-colors"
                >
                  Explore Destinations
                </Link>
              </div>
            </div>

            <div className="hidden lg:flex flex-col items-center justify-center shrink-0 pr-4">
              <YatraSaathi3DLogo size="xl" variant="dark" interactive label="YatraSaathi AI 3D Emblem" />
            </div>
          </div>

          {/* B. Multi-Modal Transportation Search Bar */}
          <div className="mt-10 bg-white rounded-2xl shadow-2xl border border-slate-200/80 overflow-hidden">
            <div
              className="flex items-center overflow-x-auto no-scrollbar border-b border-slate-100 px-2 pt-2 gap-1"
              role="tablist"
              aria-label="Transportation and stay search mode"
            >
              {SEARCH_TABS.map((tab) => {
                const Icon = tab.icon;
                const active = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setActiveTab(tab.id)}
                    className={`flex items-center gap-1.5 sm:gap-2 px-3 sm:px-4 py-2.5 text-xs sm:text-sm font-medium whitespace-nowrap shrink-0 rounded-t-lg border-b-2 transition-colors cursor-pointer ${
                      active
                        ? 'text-[#1d4ed8] border-[#1d4ed8] bg-[#eff6ff]/50'
                        : 'text-slate-600 border-transparent hover:text-[#0b1f3a] hover:bg-slate-50'
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                    {tab.label}
                  </button>
                );
              })}
            </div>

            <form
              onSubmit={handleSearch}
              className="p-4 sm:p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3 items-end"
            >
              {activeTab !== 'hotels' && (
                <div className="lg:col-span-3">
                  <label htmlFor="hero-origin" className="block text-xs font-medium text-slate-500 mb-1">
                    {activeTab === 'ferries' ? 'Departure Port' : activeTab === 'cars' ? 'Pickup City' : 'From'}
                  </label>
                  <input
                    id="hero-origin"
                    list="city-options"
                    value={origin}
                    onChange={(e) => setOrigin(e.target.value)}
                    placeholder="City or station"
                    className="w-full px-3.5 py-2.5 text-sm font-medium text-[#0b1f3a] bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:border-[#1d4ed8] focus:outline-none"
                  />
                </div>
              )}

              <div className={activeTab === 'hotels' ? 'lg:col-span-5' : 'lg:col-span-3'}>
                <label htmlFor="hero-dest" className="block text-xs font-medium text-slate-500 mb-1">
                  {activeTab === 'hotels'
                    ? 'Destination or Property'
                    : activeTab === 'ferries'
                    ? 'Arrival Port'
                    : activeTab === 'cars'
                    ? 'Drop-off City'
                    : 'To'}
                </label>
                <PlacesAutocompleteInput
                  id="hero-dest"
                  fallbackListId="city-options"
                  value={destination}
                  onChange={setDestination}
                  placeholder="Where are you heading?"
                  includedPrimaryTypes={
                    activeTab === 'hotels'
                      ? ['lodging', 'locality']
                      : activeTab === 'flights'
                      ? ['airport', 'locality']
                      : activeTab === 'trains'
                      ? ['train_station', 'locality']
                      : undefined
                  }
                  className="w-full px-3.5 py-2.5 text-sm font-medium text-[#0b1f3a] bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:border-[#1d4ed8] focus:outline-none"
                />
              </div>

              <div className="lg:col-span-2">
                <label htmlFor="hero-date" className="block text-xs font-medium text-slate-500 mb-1">
                  {activeTab === 'hotels' ? 'Check-in' : 'Travel Date'}
                </label>
                <input
                  id="hero-date"
                  type="date"
                  value={travelDate}
                  onChange={(e) => setTravelDate(e.target.value)}
                  className="w-full px-3 py-2.5 text-sm font-medium text-[#0b1f3a] bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:border-[#1d4ed8] focus:outline-none"
                />
              </div>

              <div className="lg:col-span-2">
                <label htmlFor="hero-guests" className="block text-xs font-medium text-slate-500 mb-1">
                  {activeTab === 'cars' ? 'Passengers' : 'Travelers'}
                </label>
                <select
                  id="hero-guests"
                  value={travelers}
                  onChange={(e) => setTravelers(Number(e.target.value))}
                  className="w-full px-3 py-2.5 text-sm font-medium text-[#0b1f3a] bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:border-[#1d4ed8] focus:outline-none"
                >
                  {[1, 2, 3, 4, 5, 6].map((n) => (
                    <option key={n} value={n}>
                      {n} {n === 1 ? 'Traveler' : 'Travelers'}
                    </option>
                  ))}
                </select>
              </div>

              <div className="lg:col-span-2">
                <Button type="submit" fullWidth size="md" className="h-[42px]">
                  Search Demo
                </Button>
              </div>

              <datalist id="city-options">
                {GLOBAL_CITIES.map((city) => (
                  <option key={city} value={city} />
                ))}
              </datalist>
            </form>
            <div className="px-5 py-2 bg-slate-50 border-t border-slate-100 text-xs text-slate-500 flex flex-wrap items-center justify-between gap-2">
              <span>Demonstration preview · Sample schedules and fares in INR.</span>
              <Link to="/planner" className="text-[#1d4ed8] font-medium hover:underline">
                Not sure where to go? Try Surprise Me in Trip Planner
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* Live AI Travel Assistant (Gemini + PostgreSQL RAG + Official MCP Tools) */}
      <McpTravelAssistantCard />

      {/* C. AI Trip Planner Promotional Spotlight */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-20">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-center bg-[#f7f9fc] rounded-3xl border border-slate-200/80 p-8 sm:p-10 lg:p-12">
          <div className="lg:col-span-6 space-y-5">
            <p className="text-sm font-medium text-[#1d4ed8]">Flagship Feature · Interactive Demo</p>
            <h2 className="text-3xl sm:text-4xl font-bold text-[#0b1f3a] tracking-tight leading-tight">
              Start with your budget, get a complete day-by-day route.
            </h2>
            <p className="text-slate-600 text-base leading-relaxed">
              Enter your starting city, total INR budget, preferred transport, dining style, and pace. Swap hotels, add or remove activities, and watch your remaining budget recalculate immediately.
            </p>
            <ul className="space-y-2.5 text-sm text-slate-700 pt-1">
              <li className="flex items-center gap-2.5">
                <Wallet className="w-4 h-4 text-[#1d4ed8] shrink-0" />
                Live breakdown across transport, stay, food, and activities
              </li>
              <li className="flex items-center gap-2.5">
                <Route className="w-4 h-4 text-[#1d4ed8] shrink-0" />
                Morning, afternoon, and evening itinerary with schematic map
              </li>
              <li className="flex items-center gap-2.5">
                <Users className="w-4 h-4 text-[#1d4ed8] shrink-0" />
                Save trips locally, share summaries, or split costs in Group Travel
              </li>
            </ul>
            <div className="pt-2">
              <Button variant="secondary" size="lg" onClick={() => navigate('/planner')}>
                Open Trip Planner
                <ArrowRight className="w-4 h-4" />
              </Button>
            </div>
          </div>

          <div className="lg:col-span-6">
            <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 space-y-5">
              <div className="flex items-start justify-between gap-4 border-b border-slate-100 pb-4">
                <div>
                  <p className="text-xs text-slate-500">Sample generated plan · 4 Days / 3 Nights</p>
                  <h3 className="text-lg font-bold text-[#0b1f3a] mt-0.5">Jaipur Heritage & Forts</h3>
                </div>
                <div className="text-right">
                  <p className="text-xs text-slate-500">Target budget</p>
                  <p className="text-lg font-mono font-semibold tabular-nums text-[#0b1f3a]">₹48,000</p>
                </div>
              </div>

              <div className="space-y-3 text-sm">
                {[
                  { label: 'Round-trip Flights (2 Adults)', amount: 20720, pct: 43, color: 'bg-[#0b1f3a]' },
                  { label: 'Boutique Haveli Stay (3 Nights)', amount: 16296, pct: 34, color: 'bg-[#1d4ed8]' },
                  { label: 'Dining & Regional Meals', amount: 5240, pct: 11, color: 'bg-sky-500' },
                  { label: 'Activities & Local Transit', amount: 4400, pct: 9, color: 'bg-emerald-600' },
                ].map((row) => (
                  <div key={row.label}>
                    <div className="flex items-center justify-between mb-1">
                      <span className="text-slate-700">{row.label}</span>
                      <span className="font-mono tabular-nums font-medium text-[#0b1f3a]">
                        {formatINR(row.amount)}
                      </span>
                    </div>
                    <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                      <div className={`h-full rounded-full ${row.color}`} style={{ width: `${row.pct}%` }} />
                    </div>
                  </div>
                ))}
              </div>

              <div className="pt-3 border-t border-slate-100 flex items-center justify-between">
                <span className="text-sm font-medium text-emerald-700">Remaining buffer (sample)</span>
                <span className="text-base font-mono font-semibold tabular-nums text-emerald-700">
                  {formatINR(1344)}
                </span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* D. Popular Destinations */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pb-20">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
          <div>
            <h2 className="text-2xl sm:text-3xl font-bold text-[#0b1f3a] tracking-tight">
              Popular destinations
            </h2>
            <p className="text-slate-600 mt-1 text-sm sm:text-base">
              Curated routes across India with sample daily budgets and seasonal guides.
            </p>
          </div>
          <Link
            to="/explore"
            className="text-sm font-semibold text-[#1d4ed8] hover:text-[#1e40af] inline-flex items-center gap-1 whitespace-nowrap"
          >
            View all destinations <ArrowRight className="w-4 h-4" />
          </Link>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {DESTINATIONS.slice(0, 6).map((dest) => {
            const isFav = favoriteIds.includes(dest.id);
            return (
              <article
                key={dest.id}
                className="group bg-white rounded-2xl border border-slate-200/80 overflow-hidden hover:shadow-lg transition-all duration-200 flex flex-col"
              >
                <div className="relative aspect-[4/3] overflow-hidden bg-slate-100">
                  <Link to={`/explore/${dest.id}`} className="block w-full h-full">
                    <ImageWithFallback
                      src={dest.image}
                      alt={`${dest.name}, ${dest.stateOrCountry}`}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                    />
                  </Link>
                  <button
                    type="button"
                    onClick={() => toggleFavorite(dest.id, dest.name)}
                    aria-label={isFav ? `Remove ${dest.name} from saved` : `Save ${dest.name}`}
                    className="absolute top-3 right-3 w-9 h-9 rounded-full bg-white/90 backdrop-blur-sm flex items-center justify-center text-slate-700 hover:bg-white shadow-sm cursor-pointer"
                  >
                    <Heart className={`w-4.5 h-4.5 ${isFav ? 'fill-red-500 text-red-500' : ''}`} />
                  </button>
                </div>
                <div className="p-5 flex-1 flex flex-col">
                  <p className="text-xs text-slate-500">
                    {dest.region} · {dest.idealDurationDays} days ideal · {dest.bestTimeToVisit}
                  </p>
                  <Link to={`/explore/${dest.id}`}>
                    <h3 className="text-lg font-bold text-[#0b1f3a] mt-1 group-hover:text-[#1d4ed8] transition-colors">
                      {dest.name}
                    </h3>
                  </Link>
                  <p className="text-sm text-slate-600 mt-1.5 line-clamp-2 flex-1">
                    {dest.tagline}
                  </p>
                  <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between">
                    <span className="text-sm text-slate-500">
                      Est. <strong className="font-mono tabular-nums text-[#0b1f3a]">{formatINR(dest.avgDailyBudgetINR)}</strong>/day
                    </span>
                    <span className="inline-flex items-center gap-1 text-sm font-medium text-[#0b1f3a] tabular-nums">
                      <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
                      {dest.rating}
                    </span>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      </section>

      {/* E. Recommended Hotels */}
      <section className="bg-[#f7f9fc] border-y border-slate-200/70 py-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
            <div>
              <h2 className="text-2xl sm:text-3xl font-bold text-[#0b1f3a] tracking-tight">
                Recommended stays
              </h2>
              <p className="text-slate-600 mt-1 text-sm sm:text-base">
                Handpicked boutique havelis, backwater cottages, and hillside sanctuaries (sample rates).
              </p>
            </div>
            <Link
              to="/hotels"
              className="text-sm font-semibold text-[#1d4ed8] hover:text-[#1e40af] inline-flex items-center gap-1 whitespace-nowrap"
            >
              Browse all stays <ArrowRight className="w-4 h-4" />
            </Link>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
            {HOTELS.slice(0, 4).map((hotel) => (
              <Link
                key={hotel.id}
                to={`/hotels/${hotel.id}`}
                className="group bg-white rounded-2xl border border-slate-200 overflow-hidden hover:shadow-md transition-all flex flex-col"
              >
                <div className="aspect-[4/3] overflow-hidden bg-slate-100">
                  <ImageWithFallback
                    src={hotel.image}
                    alt={hotel.name}
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                  />
                </div>
                <div className="p-4 flex-1 flex flex-col">
                  <p className="text-xs text-slate-500">
                    {hotel.propertyType} · {hotel.stars}-star
                  </p>
                  <h3 className="text-base font-bold text-[#0b1f3a] mt-1 group-hover:text-[#1d4ed8] transition-colors">
                    {hotel.name}
                  </h3>
                  <p className="text-xs text-slate-500 mt-1 flex items-center gap-1">
                    <MapPin className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">{hotel.city}, {hotel.locality}</span>
                  </p>
                  <div className="mt-auto pt-4 flex items-end justify-between">
                    <div>
                      <p className="text-base font-mono font-semibold tabular-nums text-[#0b1f3a]">
                        {formatINR(hotel.pricePerNightINR)}
                      </p>
                      <p className="text-[11px] text-slate-500">per night · demo fare</p>
                    </div>
                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#0b1f3a] tabular-nums">
                      <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
                      {hotel.rating}
                    </span>
                  </div>
                </div>
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* F. Popular Activities */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-20">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
          <div>
            <h2 className="text-2xl sm:text-3xl font-bold text-[#0b1f3a] tracking-tight">
              Experiences worth planning around
            </h2>
            <p className="text-slate-600 mt-1 text-sm sm:text-base">
              Guided cultural walks, coastal kayaking, and culinary tastings ready to add to your itinerary.
            </p>
          </div>
          <Link
            to="/activities"
            className="text-sm font-semibold text-[#1d4ed8] hover:text-[#1e40af] inline-flex items-center gap-1 whitespace-nowrap"
          >
            All activities <ArrowRight className="w-4 h-4" />
          </Link>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {ACTIVITIES.slice(0, 3).map((act) => (
            <Link
              key={act.id}
              to="/activities"
              className="group flex flex-col bg-white rounded-2xl border border-slate-200 overflow-hidden hover:shadow-md transition-all"
            >
              <div className="aspect-[4/3] overflow-hidden bg-slate-100">
                <ImageWithFallback
                  src={act.image}
                  alt={act.title}
                  className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                />
              </div>
              <div className="p-5 flex-1 flex flex-col">
                <p className="text-xs text-slate-500">
                  {act.category} · {act.destinationName} · {act.bestTime}
                </p>
                <h3 className="text-base font-bold text-[#0b1f3a] mt-1 group-hover:text-[#1d4ed8] transition-colors">
                  {act.title}
                </h3>
                <p className="text-sm text-slate-600 mt-1.5 line-clamp-2 flex-1">
                  {act.description}
                </p>
                <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-sm">
                  <span className="inline-flex items-center gap-1 text-slate-500">
                    <Clock className="w-3.5 h-3.5" /> {act.durationHours} hrs
                  </span>
                  <span className="font-mono font-semibold tabular-nums text-[#0b1f3a]">
                    {formatINR(act.priceINR)}
                  </span>
                </div>
              </div>
            </Link>
          ))}
        </div>
      </section>

      {/* G & H. Why Choose YatraSaathi AI & How It Works */}
      <section className="bg-[#0b1f3a] text-white py-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="max-w-2xl mb-12">
            <h2 className="text-3xl sm:text-4xl font-bold tracking-tight">
              How YatraSaathi AI keeps every journey on budget
            </h2>
            <p className="text-slate-300 mt-3 text-base leading-relaxed">
              Built for real multi-modal trips—combining flights, trains, buses, ferries, stays, and shared group expenses in one coherent workspace.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-8 border-t border-white/15 pt-10">
            {[
              {
                num: '01.',
                title: 'Set your real constraints',
                body: 'Start with a firm INR budget, origin, travel style, food preference, and pace—or let Surprise Me propose a route.',
              },
              {
                num: '02.',
                title: 'Compare every transport mode',
                body: 'Weigh direct flights against overnight trains, Volvo sleepers, rental cars, and ferries without jumping between five tabs.',
              },
              {
                num: '03.',
                title: 'Refine, save, and split',
                body: 'Swap hotels, edit daily activities, check remaining budget instantly, and settle group expenses cleanly in one view.',
              },
            ].map((step) => (
              <div key={step.num} className="space-y-3">
                <p className="font-mono text-sky-400 text-lg font-medium">{step.num}</p>
                <h3 className="text-xl font-semibold text-white">{step.title}</h3>
                <p className="text-sm text-slate-300 leading-relaxed">{step.body}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* I. Sample Testimonials */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-20">
        <div className="mb-10">
          <h2 className="text-2xl sm:text-3xl font-bold text-[#0b1f3a] tracking-tight">
            Traveler perspectives
          </h2>
          <p className="text-sm text-slate-500 mt-1">
            Sample traveler reviews illustrating the YatraSaathi AI experience.
          </p>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {TESTIMONIALS.map((t) => (
            <blockquote
              key={t.id}
              className="p-6 rounded-2xl bg-[#f7f9fc] border border-slate-200/80 flex flex-col justify-between"
            >
              <p className="text-sm sm:text-base text-slate-700 leading-relaxed">
                “{t.quote}”
              </p>
              <footer className="mt-5 pt-4 border-t border-slate-200/80">
                <p className="text-sm font-semibold text-[#0b1f3a]">{t.name}</p>
                <p className="text-xs text-slate-500 mt-0.5">
                  {t.role} · {t.trip}
                </p>
              </footer>
            </blockquote>
          ))}
        </div>
      </section>

      {/* J. Demonstration Offers Strip */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pb-20">
        <div className="rounded-2xl border border-slate-200 bg-gradient-to-r from-[#eff6ff] to-white p-8 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="space-y-2 max-w-2xl">
            <p className="text-xs font-medium text-[#1d4ed8] inline-flex items-center gap-1.5">
              <Tag className="w-3.5 h-3.5" /> Demonstration Travel Offers
            </p>
            <h2 className="text-2xl font-bold text-[#0b1f3a]">
              Sample savings on flights, boutique stays, and group activities
            </h2>
            <p className="text-sm text-slate-600">
              Explore {OFFERS.length} demonstration promo codes including{' '}
              <span className="font-mono font-semibold text-[#0b1f3a]">{OFFERS[0].code}</span> and{' '}
              <span className="font-mono font-semibold text-[#0b1f3a]">{OFFERS[1].code}</span>.
            </p>
          </div>
          <Link to="/offers">
            <Button variant="primary" size="md">
              View All Offers
              <ArrowRight className="w-4 h-4" />
            </Button>
          </Link>
        </div>
      </section>
    </div>
  );
}
