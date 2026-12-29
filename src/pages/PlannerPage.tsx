import React, { useState, useMemo, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  Cell,
} from 'recharts';
import {
  Compass,
  Plane,
  TrainFront,
  BusFront,
  CarFront,
  Ship,
  Building2,
  Plus,
  Trash2,
  RefreshCw,
  Bookmark,
  Share2,
  SlidersHorizontal,
  Utensils,
  MapPin,
  Clock,
  Shuffle,
  Check,
  AlertTriangle,
} from 'lucide-react';
import type {
  Trip,
  TripPlanRequest,
  TripType,
  TransportMode,
  TravelStyle,
  TravelPace,
  AccommodationPref,
  FoodPref,
  TimeOfDay,
  ItineraryActivity,
} from '../types/travel';
import { GLOBAL_CITIES, DESTINATIONS } from '../data/demoData';
import { generateDemoTripPlan } from '../services/travelService';
import { calculateTripBudget, calculateNightsBetween, formatINR } from '../utils/calculations';
import { SUPPORTED_CURRENCIES, convertCurrencyAmount, formatCurrency, type SupportedCurrency } from '../utils/currency';
import { useApp } from '../context/AppContext';
import { Button } from '../components/ui/Button';
import { ImageWithFallback } from '../components/ui/ImageWithFallback';
import { TripMateMap } from '../components/maps/TripMateMap';
import { PlacesAutocompleteInput } from '../components/maps/PlacesAutocompleteInput';
import { Modal } from '../components/ui/Modal';
import { WeatherCard } from '../components/weather/WeatherCard';

const TRANSPORT_MODES: Array<{ id: TransportMode; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'flight', label: 'Flights', icon: Plane },
  { id: 'train', label: 'Trains', icon: TrainFront },
  { id: 'bus', label: 'Buses', icon: BusFront },
  { id: 'car', label: 'Car Rental', icon: CarFront },
  { id: 'ferry', label: 'Ferries', icon: Ship },
];

const INTEREST_OPTIONS = [
  'Heritage',
  'Beaches',
  'Mountains',
  'Local Food',
  'Photography',
  'Adventure',
  'Wellness',
  'Family Fun',
  'Shopping',
  'Nightlife',
];

const DEFAULT_REQUEST: TripPlanRequest = {
  origin: 'Bengaluru',
  destination: 'Jaipur',
  surpriseMe: false,
  totalBudgetINR: 48000,
  budgetCurrency: 'INR',
  tripType: 'round_trip',
  additionalDestinations: [],
  days: 4,
  nights: 3,
  departureDate: '2027-01-14',
  returnDate: '2027-01-17',
  adults: 2,
  children: 0,
  preferredTransport: ['flight', 'train'],
  accommodationPref: 'Boutique Hotel',
  foodPref: 'Vegetarian',
  interests: ['Heritage', 'Local Food', 'Photography'],
  travelStyle: 'Standard',
  travelPace: 'Balanced',
};

export function PlannerPage() {
  const [searchParams] = useSearchParams();
  const { savedTrips, saveTrip, setShareTripTarget, showToast, displayCurrency, fxSnapshot } = useApp();
  const [extraStopInput, setExtraStopInput] = useState('');

  const [request, setRequest] = useState<TripPlanRequest>(() => {
    const destParam = searchParams.get('destination');
    return destParam ? { ...DEFAULT_REQUEST, destination: destParam } : DEFAULT_REQUEST;
  });

  const [activeTrip, setActiveTrip] = useState<Trip | null>(null);
  const [viewMode, setViewMode] = useState<'form' | 'result'>('form');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [selectedDay, setSelectedDay] = useState<number>(1);
  const [addModalOpen, setAddModalOpen] = useState(false);
  const [weatherStopQuery, setWeatherStopQuery] = useState<string | null>(null);
  const [weatherPreviewDest, setWeatherPreviewDest] = useState<string>(() => {
    const destParam = searchParams.get('destination');
    return destParam ? destParam.trim() : DEFAULT_REQUEST.destination;
  });

  useEffect(() => {
    if (request.surpriseMe) return;
    const clean = request.destination.trim();
    if (clean.length < 2) return;
    const t = window.setTimeout(() => setWeatherPreviewDest(clean), 500);
    return () => window.clearTimeout(t);
  }, [request.destination, request.surpriseMe]);

  useEffect(() => {
    setWeatherStopQuery(null);
  }, [selectedDay, activeTrip?.id]);

  const [newAct, setNewAct] = useState<{
    dayNumber: number;
    timeOfDay: TimeOfDay;
    time: string;
    title: string;
    location: string;
    category: ItineraryActivity['category'];
    costINR: number;
  }>({
    dayNumber: 1,
    timeOfDay: 'Evening',
    time: '06:30 PM',
    title: '',
    location: '',
    category: 'Cultural',
    costINR: 450,
  });

  // Load saved trip if query param ?tripId=...
  useEffect(() => {
    const tripId = searchParams.get('tripId');
    if (tripId) {
      const found = savedTrips.find((t) => t.id === tripId);
      if (found) {
        setActiveTrip(found);
        setViewMode('result');
        setSelectedDay(1);
      }
    }
  }, [searchParams, savedTrips]);

  const budget = useMemo(() => {
    if (!activeTrip) return null;
    return calculateTripBudget({
      totalBudgetINR: activeTrip.totalBudgetINR,
      transportFarePerPersonINR: activeTrip.selectedTransport.farePerPersonINR,
      hotelPricePerNightINR: activeTrip.selectedHotel.pricePerNightINR,
      hotelTaxesPerNightINR: activeTrip.selectedHotel.taxesPerNightINR,
      nights: activeTrip.nights,
      adults: activeTrip.adults,
      children: activeTrip.children,
      itinerary: activeTrip.itinerary,
      roundTrip: activeTrip.tripType !== 'one_way',
    });
  }, [activeTrip]);

  const chartData = useMemo(() => {
    if (!budget) return [];
    return [
      { name: 'Transport', value: budget.transport, color: '#0b1f3a' },
      { name: 'Stay', value: budget.accommodation, color: '#1d4ed8' },
      { name: 'Food', value: budget.food, color: '#0284c7' },
      { name: 'Activities', value: budget.activities, color: '#0f766e' },
      { name: 'Local', value: budget.localTransit, color: '#64748b' },
    ];
  }, [budget]);

  const mapPins = useMemo(() => {
    if (!activeTrip) return [];
    return activeTrip.itinerary.flatMap((d) =>
      d.activities.map((a) => ({
        id: a.id,
        label: a.title,
        sublabel: `${a.time} · ${a.location}`,
        day: d.dayNumber,
        x: a.mapX,
        y: a.mapY,
        costLabel: a.estimatedCostINR > 0 ? formatINR(a.estimatedCostINR) : 'Included',
      }))
    );
  }, [activeTrip]);

  const mapStops = useMemo(() => {
    if (!activeTrip) return [];
    const hotelStop = activeTrip.selectedHotel
      ? [
          {
            id: `hotel-${activeTrip.selectedHotel.id}`,
            query: `${activeTrip.selectedHotel.name}, ${activeTrip.destinationName}`,
            label: activeTrip.selectedHotel.name,
            category: 'hotel' as const,
            sublabel: `${activeTrip.selectedHotel.propertyType} · ${activeTrip.selectedHotel.locality}`,
            costLabel: `${formatINR(activeTrip.selectedHotel.pricePerNightINR)}/nt`,
          },
        ]
      : [];
    const activityStops = activeTrip.itinerary.flatMap((d) =>
      d.activities.map((a) => ({
        id: a.id,
        query: `${a.title}, ${a.location || activeTrip.destinationName}, ${activeTrip.destinationName}`,
        label: a.title,
        category: 'itinerary' as const,
        day: d.dayNumber,
        sublabel: `${a.time} · ${a.location}`,
        costLabel: a.estimatedCostINR > 0 ? formatINR(a.estimatedCostINR) : 'Included',
      }))
    );
    return [...hotelStop, ...activityStops];
  }, [activeTrip]);

  const handleDateChange = (field: 'departureDate' | 'returnDate', value: string) => {
    setRequest((prev) => {
      const next = { ...prev, [field]: value };
      const nights = calculateNightsBetween(next.departureDate, next.returnDate);
      return { ...next, nights, days: nights + 1 };
    });
  };

  const toggleTransport = (mode: TransportMode) => {
    setRequest((prev) => {
      const exists = prev.preferredTransport.includes(mode);
      const next = exists
        ? prev.preferredTransport.filter((m) => m !== mode)
        : [...prev.preferredTransport, mode];
      return { ...prev, preferredTransport: next };
    });
  };

  const toggleInterest = (interest: string) => {
    setRequest((prev) => {
      const exists = prev.interests.includes(interest);
      return {
        ...prev,
        interests: exists
          ? prev.interests.filter((i) => i !== interest)
          : [...prev.interests, interest],
      };
    });
  };

  const handleGenerate = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!request.origin.trim()) {
      setError('Please enter your starting location.');
      return;
    }
    if (!request.surpriseMe && !request.destination.trim()) {
      setError('Please choose a destination or enable Surprise Me.');
      return;
    }
    if (request.totalBudgetINR < 5000) {
      setError('Please enter a trip budget of at least ₹5,000.');
      return;
    }
    if (request.preferredTransport.length === 0) {
      setError('Select at least one preferred transport mode.');
      return;
    }
    setError('');
    setLoading(true);
    try {
      const res = await generateDemoTripPlan(request);
      if (res.data) {
        setActiveTrip(res.data);
        setSelectedDay(1);
        setViewMode('result');
        showToast('Demo itinerary generated from sample data.', 'success');
      } else {
        setError(res.error || 'Could not generate demo plan.');
      }
    } finally {
      setLoading(false);
    }
  };

  const handleSwapTransport = (transportId: string) => {
    if (!activeTrip) return;
    const all = [activeTrip.selectedTransport, ...activeTrip.alternativeTransports];
    const next = all.find((t) => t.id === transportId);
    if (!next) return;
    setActiveTrip({
      ...activeTrip,
      selectedTransport: next,
      alternativeTransports: all.filter((t) => t.id !== next.id),
    });
    showToast(`Switched transport to ${next.title}.`, 'info');
  };

  const handleSwapHotel = (hotelId: string) => {
    if (!activeTrip) return;
    const all = [activeTrip.selectedHotel, ...activeTrip.alternativeHotels];
    const next = all.find((h) => h.id === hotelId);
    if (!next) return;
    setActiveTrip({
      ...activeTrip,
      selectedHotel: next,
      alternativeHotels: all.filter((h) => h.id !== next.id),
    });
    showToast(`Updated stay to ${next.name}.`, 'info');
  };

  const handleRemoveActivity = (dayNumber: number, activityId: string) => {
    if (!activeTrip) return;
    setActiveTrip({
      ...activeTrip,
      itinerary: activeTrip.itinerary.map((d) =>
        d.dayNumber === dayNumber
          ? { ...d, activities: d.activities.filter((a) => a.id !== activityId) }
          : d
      ),
    });
    showToast('Activity removed and budget recalculated.', 'info');
  };

  const handleAddActivity = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeTrip || !newAct.title.trim()) return;
    const added: ItineraryActivity = {
      id: `custom-${Date.now()}`,
      timeOfDay: newAct.timeOfDay,
      time: newAct.time,
      title: newAct.title.trim(),
      location: newAct.location.trim() || activeTrip.destinationName,
      category: newAct.category,
      durationHours: 2,
      estimatedCostINR: Math.max(0, Number(newAct.costINR) || 0),
      notes: 'Added during demo session.',
      mapX: 35 + Math.floor(Math.random() * 45),
      mapY: 30 + Math.floor(Math.random() * 40),
    };
    setActiveTrip({
      ...activeTrip,
      itinerary: activeTrip.itinerary.map((d) =>
        d.dayNumber === newAct.dayNumber
          ? { ...d, activities: [...d.activities, added] }
          : d
      ),
    });
    setAddModalOpen(false);
    setNewAct((p) => ({ ...p, title: '', location: '' }));
    showToast(`Added "${added.title}" to Day ${added.id ? newAct.dayNumber : 1}.`, 'success');
  };

  if (loading) {
    return (
      <div className="max-w-4xl mx-auto px-4 sm:px-6 py-24 text-center">
        <div className="w-14 h-14 mx-auto rounded-2xl bg-[#eff6ff] text-[#1d4ed8] flex items-center justify-center mb-5">
          <Compass className="w-7 h-7 animate-spin" style={{ animationDuration: '2.2s' }} />
        </div>
        <h2 className="text-2xl font-bold text-[#0b1f3a]">Building your sample trip plan…</h2>
        <p className="text-sm text-slate-600 mt-2 max-w-md mx-auto">
          Balancing transport fares, stay rates, and daily pacing inside your {formatINR(request.totalBudgetINR)} budget.
          This uses simulated frontend demonstration data—no live AI model is connected yet.
        </p>
      </div>
    );
  }

  if (viewMode === 'result' && activeTrip && budget) {
    const activeDayObj = activeTrip.itinerary.find((d) => d.dayNumber === selectedDay) || activeTrip.itinerary[0];
    const allTransports = [activeTrip.selectedTransport, ...activeTrip.alternativeTransports];
    const allHotels = [activeTrip.selectedHotel, ...activeTrip.alternativeHotels];

    return (
      <div className="bg-[#f7f9fc] min-h-screen pb-20">
        {/* Trip Overview Hero */}
        <section className="relative h-[300px] sm:h-[340px] flex items-end overflow-hidden bg-[#0b1f3a]">
          <ImageWithFallback
            src={activeTrip.heroImage}
            alt={activeTrip.destinationName}
            className="absolute inset-0 w-full h-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#061326]/90 via-[#061326]/45 to-transparent" />
          <div className="relative z-10 max-w-7xl mx-auto w-full px-4 sm:px-6 lg:px-8 pb-8 flex flex-col lg:flex-row lg:items-end justify-between gap-4">
            <div>
              <p className="text-xs font-medium text-sky-200 mb-1.5">
                Demonstration Itinerary · Simulated sample data (no live AI connected)
              </p>
              <h1 className="text-3xl sm:text-4xl font-bold text-white tracking-tight">
                {activeTrip.title}
              </h1>
              <p className="text-sm text-slate-200 mt-2">
                {activeTrip.origin} → {activeTrip.destinationName} · {activeTrip.departureDate} to {activeTrip.returnDate} · {activeTrip.days} Days / {activeTrip.nights} Nights · {activeTrip.adults} {activeTrip.adults === 1 ? 'Adult' : 'Adults'}{activeTrip.children ? `, ${activeTrip.children} ${activeTrip.children === 1 ? 'Child' : 'Children'}` : ''}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <Button variant="outline" size="sm" onClick={() => setViewMode('form')}>
                <SlidersHorizontal className="w-3.5 h-3.5" />
                Edit Details
              </Button>
              <Button variant="outline" size="sm" onClick={() => handleGenerate()}>
                <RefreshCw className="w-3.5 h-3.5" />
                Regenerate
              </Button>
              <Button variant="outline" size="sm" onClick={() => setShareTripTarget(activeTrip)}>
                <Share2 className="w-3.5 h-3.5" />
                Share
              </Button>
              <Button variant="primary" size="sm" onClick={() => saveTrip(activeTrip)}>
                <Bookmark className="w-3.5 h-3.5" />
                Save Trip
              </Button>
            </div>
          </div>
        </section>

        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-8 grid grid-cols-1 lg:grid-cols-12 gap-8">
          {/* Left main column: Transport, Hotel, Day Itinerary, Map */}
          <div className="lg:col-span-8 space-y-8">
            {activeTrip.internationalNotes && activeTrip.internationalNotes.length > 0 && (
              <section className="bg-[#eff6ff]/70 rounded-2xl border border-blue-200 p-5 space-y-2">
                <h2 className="text-sm font-bold text-[#0b1f3a]">International planning checklist</h2>
                <ul className="space-y-1 text-xs text-slate-700 list-disc pl-4">
                  {activeTrip.internationalNotes.map((note, idx) => (
                    <li key={idx}>{note}</li>
                  ))}
                  {typeof activeTrip.emergencyReserveINR === 'number' && (
                    <li>
                      Suggested 10% emergency reserve: <strong className="font-mono">{formatINR(activeTrip.emergencyReserveINR)}</strong>
                    </li>
                  )}
                </ul>
              </section>
            )}
            {/* Transport Options */}
            <section className="bg-white rounded-2xl border border-slate-200 p-6">
              <div className="flex items-center justify-between mb-4">
                <div>
                  <h2 className="text-lg font-bold text-[#0b1f3a]">Transportation options</h2>
                  <p className="text-xs text-slate-500">Select an option to recalculate your round-trip estimate (demo fares).</p>
                </div>
              </div>
              <div className="space-y-3">
                {allTransports.map((t) => {
                  const selected = t.id === activeTrip.selectedTransport.id;
                  return (
                    <div
                      key={t.id}
                      className={`p-4 rounded-xl border transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
                        selected ? 'border-[#1d4ed8] bg-[#eff6ff]/40' : 'border-slate-200 hover:border-slate-300'
                      }`}
                    >
                      <div>
                        <p className="text-xs text-slate-500 uppercase tracking-wide font-medium">
                          {t.mode} · {t.provider} · {t.classLabel}
                        </p>
                        <p className="text-sm font-semibold text-[#0b1f3a] mt-0.5">{t.title}</p>
                        <p className="text-xs text-slate-600 mt-1">
                          {t.departureTime} – {t.arrivalTime} · {t.durationLabel} · {t.stopsLabel} · {t.availabilityLabel}
                        </p>
                      </div>
                      <div className="flex items-center gap-4 shrink-0">
                        <div className="text-right">
                          <p className="text-base font-mono font-semibold tabular-nums text-[#0b1f3a]">
                            {formatINR(t.farePerPersonINR)}
                          </p>
                          <p className="text-[11px] text-slate-500">per person, one-way</p>
                        </div>
                        <Button
                          size="sm"
                          variant={selected ? 'secondary' : 'outline'}
                          onClick={() => handleSwapTransport(t.id)}
                          disabled={selected}
                        >
                          {selected ? <><Check className="w-3.5 h-3.5" /> Selected</> : 'Choose'}
                        </Button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>

            {/* Hotel Recommendation & Swap */}
            <section className="bg-white rounded-2xl border border-slate-200 p-6">
              <div className="mb-4">
                <h2 className="text-lg font-bold text-[#0b1f3a]">Accommodation recommendations</h2>
                <p className="text-xs text-slate-500">Replace your stay to test budget impact across {activeTrip.nights} night(s).</p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {allHotels.map((h) => {
                  const selected = h.id === activeTrip.selectedHotel.id;
                  return (
                    <div
                      key={h.id}
                      className={`rounded-xl border overflow-hidden flex flex-col ${
                        selected ? 'border-[#1d4ed8] ring-1 ring-[#1d4ed8]/30' : 'border-slate-200'
                      }`}
                    >
                      <div className="aspect-[16/9] bg-slate-100 overflow-hidden">
                        <ImageWithFallback src={h.image} alt={h.name} className="w-full h-full object-cover" />
                      </div>
                      <div className="p-4 flex-1 flex flex-col">
                        <p className="text-xs text-slate-500">
                          {h.propertyType} · {h.stars}-star · Rated {h.rating}
                        </p>
                        <h3 className="text-sm font-bold text-[#0b1f3a] mt-0.5">{h.name}</h3>
                        <p className="text-xs text-slate-500 mt-0.5">{h.locality}</p>
                        <div className="mt-auto pt-3 flex items-center justify-between">
                          <div>
                            <p className="text-sm font-mono font-semibold tabular-nums text-[#0b1f3a]">
                              {formatINR(h.pricePerNightINR)}<span className="font-sans font-normal text-xs text-slate-500">/night</span>
                            </p>
                          </div>
                          <Button
                            size="sm"
                            variant={selected ? 'secondary' : 'outline'}
                            disabled={selected}
                            onClick={() => handleSwapHotel(h.id)}
                          >
                            {selected ? 'Selected' : 'Use Stay'}
                          </Button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>

            {/* Daily Itinerary Editor */}
            <section className="bg-white rounded-2xl border border-slate-200 p-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-5">
                <div>
                  <h2 className="text-lg font-bold text-[#0b1f3a]">Daily itinerary</h2>
                  <p className="text-xs text-slate-500">Add or remove stops to tune schedule and remaining budget.</p>
                </div>
                <Button
                  size="sm"
                  variant="primary"
                  onClick={() => {
                    setNewAct((p) => ({ ...p, dayNumber: activeDayObj.dayNumber }));
                    setAddModalOpen(true);
                  }}
                >
                  <Plus className="w-4 h-4" />
                  Add Activity
                </Button>
              </div>

              {/* Day Tabs */}
              <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-3 mb-5 border-b border-slate-100">
                {activeTrip.itinerary.map((d) => (
                  <button
                    key={d.dayNumber}
                    type="button"
                    onClick={() => setSelectedDay(d.dayNumber)}
                    className={`px-4 py-2 rounded-lg text-sm font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                      selectedDay === d.dayNumber
                        ? 'bg-[#0b1f3a] text-white'
                        : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                    }`}
                  >
                    Day {d.dayNumber}
                  </button>
                ))}
              </div>

              {activeDayObj && (
                <div className="space-y-5">
                  <div>
                    <p className="text-xs font-medium text-[#1d4ed8]">{activeDayObj.dateLabel}</p>
                    <h3 className="text-xl font-bold text-[#0b1f3a] mt-0.5">{activeDayObj.title}</h3>
                    <p className="text-sm text-slate-600 mt-1">{activeDayObj.summary}</p>
                  </div>

                  {/* Activities */}
                  <div className="space-y-3">
                    {activeDayObj.activities.map((act) => (
                      <div
                        key={act.id}
                        className="p-4 rounded-xl border border-slate-200 bg-slate-50/50 flex flex-col sm:flex-row sm:items-start justify-between gap-3"
                      >
                        <div className="space-y-1">
                          <p className="text-xs text-slate-500 flex items-center gap-2 flex-wrap">
                            <span className="font-semibold text-[#0b1f3a]">{act.timeOfDay}</span>
                            <span>·</span>
                            <span className="inline-flex items-center gap-1"><Clock className="w-3 h-3" /> {act.time}</span>
                            <span>·</span>
                            <span>{act.category}</span>
                          </p>
                          <p className="text-sm font-semibold text-[#0b1f3a]">{act.title}</p>
                          <p className="text-xs text-slate-600 inline-flex items-center gap-1">
                            <MapPin className="w-3 h-3 text-slate-400" /> {act.location}
                          </p>
                          <p className="text-xs text-slate-500">{act.notes}</p>
                        </div>
                        <div className="flex sm:flex-col items-center sm:items-end justify-between gap-2 shrink-0">
                          <span className="text-sm font-mono font-semibold tabular-nums text-[#0b1f3a]">
                            {act.estimatedCostINR > 0 ? `${formatINR(act.estimatedCostINR)}/ea` : 'Free'}
                          </span>
                          <button
                            type="button"
                            onClick={() => handleRemoveActivity(activeDayObj.dayNumber, act.id)}
                            aria-label={`Remove ${act.title}`}
                            className="inline-flex items-center gap-1 text-xs text-red-600 hover:bg-red-50 px-2 py-1 rounded-md cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" /> Remove
                          </button>
                        </div>
                      </div>
                    ))}
                    {activeDayObj.activities.length === 0 && (
                      <p className="text-sm text-slate-500 py-6 text-center border border-dashed border-slate-200 rounded-xl">
                        No activities scheduled for Day {activeDayObj.dayNumber}. Click "Add Activity" to plan this day.
                      </p>
                    )}
                  </div>

                  {/* Dining & Local Transport */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
                    <div className="p-4 rounded-xl bg-[#f7f9fc] border border-slate-200/80">
                      <p className="text-xs font-semibold text-[#0b1f3a] flex items-center gap-1.5 mb-2.5">
                        <Utensils className="w-3.5 h-3.5 text-[#1d4ed8]" /> Dining suggestions (sample)
                      </p>
                      <div className="space-y-2 text-xs">
                        {activeDayObj.diningSuggestions.map((d) => (
                          <div key={d.meal} className="flex items-start justify-between gap-2">
                            <div>
                              <p className="font-semibold text-[#0b1f3a]">{d.meal}: {d.restaurant}</p>
                              <p className="text-slate-500">{d.cuisine}</p>
                            </div>
                            <span className="font-mono tabular-nums text-slate-700 shrink-0">
                              {formatINR(d.estimatedCostINR)}/ea
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>

                    <div className="p-4 rounded-xl bg-[#f7f9fc] border border-slate-200/80">
                      <p className="text-xs font-semibold text-[#0b1f3a] flex items-center gap-1.5 mb-2">
                        <CarFront className="w-3.5 h-3.5 text-[#1d4ed8]" /> Local transport tip
                      </p>
                      <p className="text-xs text-slate-600 leading-relaxed">{activeDayObj.localTransportTip}</p>
                      <p className="text-xs font-mono font-semibold tabular-nums text-[#0b1f3a] mt-3">
                        Est. daily transit: {formatINR(activeDayObj.localTransportCostINR)}
                      </p>
                    </div>
                  </div>
                </div>
              )}
            </section>

            {/* Live Weather for Trip Destination & Selected Day Itinerary Stops */}
            <section className="space-y-3">
              {activeDayObj && activeDayObj.activities.length > 0 && (
                <div className="bg-white rounded-2xl border border-slate-200 px-4 py-3 flex flex-wrap items-center gap-2">
                  <span className="text-xs font-semibold text-[#0b1f3a] mr-1">
                    Day {activeDayObj.dayNumber} stop weather:
                  </span>
                  <button
                    type="button"
                    onClick={() => setWeatherStopQuery(null)}
                    className={`px-3 py-1 rounded-lg text-xs font-medium border transition-colors cursor-pointer ${
                      weatherStopQuery === null
                        ? 'bg-[#0b1f3a] text-white border-[#0b1f3a]'
                        : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    {activeTrip.destinationName}
                  </button>
                  {activeDayObj.activities.map((stop) => {
                    const q = stop.location && stop.location.trim().length >= 2
                      ? `${stop.location}, ${activeTrip.destinationName}`
                      : activeTrip.destinationName;
                    const active = weatherStopQuery === q;
                    return (
                      <button
                        key={stop.id}
                        type="button"
                        onClick={() => setWeatherStopQuery(q)}
                        className={`px-3 py-1 rounded-lg text-xs font-medium border transition-colors max-w-[200px] truncate cursor-pointer ${
                          active
                            ? 'bg-[#1d4ed8] text-white border-[#1d4ed8]'
                            : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                        }`}
                        title={`Check weather near ${stop.title}`}
                      >
                        {stop.location || stop.title}
                      </button>
                    );
                  })}
                </div>
              )}
              <WeatherCard
                query={weatherStopQuery || activeTrip.destinationName}
                locationName={weatherStopQuery ? undefined : activeTrip.destinationName}
                heading={
                  weatherStopQuery
                    ? `Itinerary Stop Weather · Day ${selectedDay}`
                    : `Trip Destination Weather · ${activeTrip.destinationName}`
                }
                variant="compact"
              />
            </section>

            {/* Interactive Route Map */}
            <TripMateMap
              title={`${activeTrip.destinationName} Route · Day ${selectedDay}`}
              stops={mapStops}
              fallbackPins={mapPins}
              selectedDay={selectedDay}
              enableRouting
              enableNearbyDiscovery
              autoComputeRoute
            />
          </div>

          {/* Right column: Sticky Budget Breakdown */}
          <aside className="lg:col-span-4 space-y-6">
            <div className="lg:sticky lg:top-22 bg-white rounded-2xl border border-slate-200 p-6 space-y-5">
              <div>
                <p className="text-xs text-slate-500">Live budget estimator (INR)</p>
                <div className="flex items-baseline justify-between mt-1">
                  <span className="text-2xl font-mono font-bold tabular-nums text-[#0b1f3a]">
                    {formatINR(budget.totalEstimated)}
                  </span>
                  <span className="text-xs text-slate-500 tabular-nums">
                    of {formatINR(activeTrip.totalBudgetINR)}
                  </span>
                </div>
                <div className="mt-3 h-2.5 rounded-full bg-slate-100 overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-300 ${
                      budget.isOverBudget ? 'bg-red-600' : 'bg-[#1d4ed8]'
                    }`}
                    style={{ width: `${Math.min(100, budget.utilizationPct)}%` }}
                  />
                </div>
                <div
                  className={`mt-2.5 flex items-center justify-between text-xs font-medium ${
                    budget.isOverBudget ? 'text-red-700' : 'text-emerald-700'
                  }`}
                >
                  <span className="inline-flex items-center gap-1">
                    {budget.isOverBudget && <AlertTriangle className="w-3.5 h-3.5" />}
                    {budget.isOverBudget ? 'Over budget by' : 'Remaining budget'}
                  </span>
                  <span className="font-mono font-semibold tabular-nums">
                    {formatINR(Math.abs(budget.remainingBudget))}
                  </span>
                </div>
              </div>

              <div className="h-[190px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={chartData} layout="vertical" margin={{ left: 0, right: 16, top: 4, bottom: 4 }}>
                    <XAxis type="number" hide />
                    <YAxis
                      type="category"
                      dataKey="name"
                      width={68}
                      tick={{ fontSize: 12, fill: '#334155' }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <Tooltip
                      formatter={(value) => formatINR(Number(value))}
                      contentStyle={{ borderRadius: 10, borderColor: '#e2e8f0', fontSize: 12 }}
                    />
                    <Bar dataKey="value" radius={[0, 6, 6, 0]} barSize={18}>
                      {chartData.map((entry) => (
                        <Cell key={entry.name} fill={entry.color} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>

              <div className="border-t border-slate-100 pt-4 space-y-2.5 text-sm">
                <div className="flex justify-between">
                  <span className="text-slate-600">Round-trip transport</span>
                  <span className="font-mono tabular-nums font-medium">{formatINR(budget.transport)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-600">Stay ({activeTrip.nights} nt incl. est. tax)</span>
                  <span className="font-mono tabular-nums font-medium">{formatINR(budget.accommodation)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-600">Food & dining</span>
                  <span className="font-mono tabular-nums font-medium">{formatINR(budget.food)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-600">Activities</span>
                  <span className="font-mono tabular-nums font-medium">{formatINR(budget.activities)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-600">Local transit</span>
                  <span className="font-mono tabular-nums font-medium">{formatINR(budget.localTransit)}</span>
                </div>
              </div>

              <div className="pt-3 border-t border-slate-100 text-xs text-slate-500 space-y-1">
                <p><strong className="text-[#0b1f3a]">Style:</strong> {activeTrip.travelStyle} · {activeTrip.travelPace} pace</p>
                <p><strong className="text-[#0b1f3a]">Dining:</strong> {activeTrip.foodPref}</p>
                <p><strong className="text-[#0b1f3a]">Interests:</strong> {activeTrip.interests.join(', ')}</p>
              </div>
            </div>
          </aside>
        </div>

        {/* Add Activity Modal */}
        <Modal
          open={addModalOpen}
          onClose={() => setAddModalOpen(false)}
          title="Add custom activity"
          subtitle="Budget updates automatically based on traveler count."
        >
          <form onSubmit={handleAddActivity} className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Day</label>
                <select
                  value={newAct.dayNumber}
                  onChange={(e) => setNewAct((p) => ({ ...p, dayNumber: Number(e.target.value) }))}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                >
                  {activeTrip.itinerary.map((d) => (
                    <option key={d.dayNumber} value={d.dayNumber}>Day {d.dayNumber}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Time of day</label>
                <select
                  value={newAct.timeOfDay}
                  onChange={(e) => setNewAct((p) => ({ ...p, timeOfDay: e.target.value as TimeOfDay }))}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                >
                  <option value="Morning">Morning</option>
                  <option value="Afternoon">Afternoon</option>
                  <option value="Evening">Evening</option>
                </select>
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Activity title *</label>
              <input
                required
                value={newAct.title}
                onChange={(e) => setNewAct((p) => ({ ...p, title: e.target.value }))}
                placeholder="e.g., Local pottery workshop"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Location</label>
                <input
                  value={newAct.location}
                  onChange={(e) => setNewAct((p) => ({ ...p, location: e.target.value }))}
                  placeholder="Neighborhood or landmark"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Est. cost per person (INR)</label>
                <input
                  type="number"
                  min={0}
                  value={newAct.costINR}
                  onChange={(e) => setNewAct((p) => ({ ...p, costINR: Number(e.target.value) }))}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" onClick={() => setAddModalOpen(false)}>Cancel</Button>
              <Button type="submit" variant="primary">Add to Day {newAct.dayNumber}</Button>
            </div>
          </form>
        </Modal>
      </div>
    );
  }

  return (
    <div className="bg-[#f7f9fc] min-h-screen py-12">
      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="mb-8">
          <p className="text-sm font-medium text-[#1d4ed8]">AI Budget-Based Trip Planner · India-Wide & Global</p>
          <h1 className="text-3xl sm:text-4xl font-bold text-[#0b1f3a] tracking-tight mt-1">
            Plan your trip around your budget
          </h1>
          <p className="text-slate-600 mt-2 text-sm sm:text-base max-w-2xl">
            Enter any city, district, hill station, or hidden gem across all 28 Indian states & 8 UTs—or any international destination worldwide. Nearest verified transport hubs are paired automatically with estimated budget breakdowns.
          </p>
        </div>

        <form onSubmit={handleGenerate} className="space-y-6">
          {/* Section 1: Route & Dates */}
          <div className="bg-white rounded-2xl border border-slate-200 p-6 sm:p-8 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-base font-bold text-[#0b1f3a]">01. Route, Dates & Travelers</h2>
              <div className="flex flex-wrap gap-1.5">
                {([
                  { id: 'round_trip', label: 'Round-trip' },
                  { id: 'one_way', label: 'One-way' },
                  { id: 'multi_city', label: 'Multi-city' },
                  { id: 'open_jaw', label: 'Open-jaw' },
                ] as Array<{ id: TripType; label: string }>).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setRequest((p) => ({ ...p, tripType: opt.id }))}
                    className={`px-3 py-1 rounded-lg text-xs font-medium border transition-colors cursor-pointer ${
                      (request.tripType || 'round_trip') === opt.id
                        ? 'bg-[#0b1f3a] text-white border-[#0b1f3a]'
                        : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label htmlFor="pl-origin" className="block text-sm font-medium text-slate-700 mb-1.5">
                  Starting location (worldwide) *
                </label>
                <PlacesAutocompleteInput
                  id="pl-origin"
                  fallbackListId="pl-cities"
                  value={request.origin}
                  onChange={(val) => setRequest((p) => ({ ...p, origin: val }))}
                  onPlaceSelect={(place) =>
                    setRequest((p) => ({
                      ...p,
                      origin: place.city || place.name,
                      originCountry: place.country || p.originCountry,
                    }))
                  }
                  includedPrimaryTypes={['locality', 'airport', 'train_station']}
                  className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg focus:border-[#1d4ed8] focus:outline-none"
                  placeholder="e.g., Bengaluru, London, Dubai, Tokyo"
                />
              </div>
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label htmlFor="pl-dest" className="text-sm font-medium text-slate-700">
                    Destination (domestic or international)
                  </label>
                  <button
                    type="button"
                    onClick={() => setRequest((p) => ({ ...p, surpriseMe: !p.surpriseMe }))}
                    className={`inline-flex items-center gap-1 text-xs font-medium cursor-pointer ${
                      request.surpriseMe ? 'text-[#1d4ed8]' : 'text-slate-500 hover:text-[#0b1f3a]'
                    }`}
                  >
                    <Shuffle className="w-3.5 h-3.5" />
                    {request.surpriseMe ? 'Surprise Me Enabled' : 'Surprise Me'}
                  </button>
                </div>
                <PlacesAutocompleteInput
                  id="pl-dest"
                  fallbackListId="pl-dests"
                  disabled={request.surpriseMe}
                  value={request.surpriseMe ? 'We will pick a global destination' : request.destination}
                  onChange={(val) => setRequest((p) => ({ ...p, destination: val }))}
                  onPlaceSelect={(place) =>
                    setRequest((p) => ({
                      ...p,
                      destination: place.city || place.name,
                      destinationCountry: place.country || p.destinationCountry,
                    }))
                  }
                  className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg focus:border-[#1d4ed8] focus:outline-none disabled:bg-slate-100 disabled:text-slate-500"
                  placeholder="e.g., Araku Valley, Lambasingi, Munnar, Shillong, Tokyo, Paris"
                />
              </div>
            </div>

            {!request.surpriseMe && weatherPreviewDest.trim().length >= 2 && (
              <WeatherCard
                query={weatherPreviewDest}
                locationName={weatherPreviewDest}
                heading={`Live Weather Preview · ${weatherPreviewDest}`}
                variant="compact"
              />
            )}

            {(request.tripType === 'multi_city' || request.tripType === 'open_jaw') && (
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5">
                <p className="text-xs font-semibold text-[#0b1f3a]">Additional stops (multi-city / open-jaw)</p>
                <div className="flex flex-wrap gap-2">
                  {(request.additionalDestinations || []).map((stop, idx) => (
                    <span
                      key={`${stop}-${idx}`}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white border border-slate-300 text-xs font-medium text-[#0b1f3a]"
                    >
                      {stop}
                      <button
                        type="button"
                        aria-label={`Remove ${stop}`}
                        onClick={() =>
                          setRequest((p) => ({
                            ...p,
                            additionalDestinations: (p.additionalDestinations || []).filter((_, i) => i !== idx),
                          }))
                        }
                        className="text-slate-400 hover:text-red-600 cursor-pointer"
                      >
                        ×
                      </button>
                    </span>
                  ))}
                </div>
                <div className="flex gap-2">
                  <div className="flex-1">
                    <PlacesAutocompleteInput
                      value={extraStopInput}
                      onChange={setExtraStopInput}
                      onPlaceSelect={(place) => {
                        const label = place.city || place.name;
                        setRequest((p) => ({
                          ...p,
                          additionalDestinations: [...(p.additionalDestinations || []), label].slice(0, 6),
                        }));
                        setExtraStopInput('');
                      }}
                      fallbackListId="pl-cities"
                      placeholder="Add another city (e.g., Kyoto, Zurich, Rome)"
                      className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:border-[#1d4ed8] focus:outline-none"
                    />
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      const trimmed = extraStopInput.trim();
                      if (!trimmed) return;
                      setRequest((p) => ({
                        ...p,
                        additionalDestinations: [...(p.additionalDestinations || []), trimmed].slice(0, 6),
                      }));
                      setExtraStopInput('');
                    }}
                  >
                    <Plus className="w-3.5 h-3.5" /> Add
                  </Button>
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div>
                <label htmlFor="pl-dep" className="block text-sm font-medium text-slate-700 mb-1.5">
                  Departure date
                </label>
                <input
                  id="pl-dep"
                  type="date"
                  value={request.departureDate}
                  onChange={(e) => handleDateChange('departureDate', e.target.value)}
                  className="w-full px-3 py-2.5 text-sm border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label htmlFor="pl-ret" className="block text-sm font-medium text-slate-700 mb-1.5">
                  Return date
                </label>
                <input
                  id="pl-ret"
                  type="date"
                  value={request.returnDate}
                  onChange={(e) => handleDateChange('returnDate', e.target.value)}
                  className="w-full px-3 py-2.5 text-sm border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label htmlFor="pl-adults" className="block text-sm font-medium text-slate-700 mb-1.5">
                  Adults
                </label>
                <input
                  id="pl-adults"
                  type="number"
                  min={1}
                  max={12}
                  value={request.adults}
                  onChange={(e) => setRequest((p) => ({ ...p, adults: Math.max(1, Number(e.target.value)) }))}
                  className="w-full px-3 py-2.5 text-sm border border-slate-300 rounded-lg font-mono tabular-nums"
                />
              </div>
              <div>
                <label htmlFor="pl-children" className="block text-sm font-medium text-slate-700 mb-1.5">
                  Children
                </label>
                <input
                  id="pl-children"
                  type="number"
                  min={0}
                  max={8}
                  value={request.children}
                  onChange={(e) => setRequest((p) => ({ ...p, children: Math.max(0, Number(e.target.value)) }))}
                  className="w-full px-3 py-2.5 text-sm border border-slate-300 rounded-lg font-mono tabular-nums"
                />
              </div>
            </div>
            <p className="text-xs text-slate-500">
              Trip duration: <strong className="text-[#0b1f3a]">{request.days} Days / {request.nights} Nights</strong>
            </p>
          </div>

          {/* Section 2: Budget & Travel Style */}
          <div className="bg-white rounded-2xl border border-slate-200 p-6 sm:p-8 space-y-6">
            <h2 className="text-base font-bold text-[#0b1f3a]">02. Budget, Style & Pace</h2>
            <div>
              <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                <label htmlFor="pl-budget" className="text-sm font-medium text-slate-700">
                  Total trip budget (INR)
                </label>
                <div className="flex items-center gap-2">
                  <span className="text-lg font-mono font-bold tabular-nums text-[#1d4ed8]">
                    {formatINR(request.totalBudgetINR)}
                  </span>
                </div>
              </div>
              <div className="flex flex-col sm:flex-row gap-4 items-center">
                <input
                  type="range"
                  min={15000}
                  max={500000}
                  step={5000}
                  value={Math.min(500000, Math.max(15000, request.totalBudgetINR))}
                  onChange={(e) => setRequest((p) => ({ ...p, totalBudgetINR: Number(e.target.value) }))}
                  className="w-full accent-[#1d4ed8]"
                  aria-label="Adjust trip budget slider"
                />
                <input
                  id="pl-budget"
                  type="number"
                  min={5000}
                  step={1000}
                  value={request.totalBudgetINR}
                  onChange={(e) => setRequest((p) => ({ ...p, totalBudgetINR: Number(e.target.value) }))}
                  className="w-full sm:w-40 px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono tabular-nums"
                />
              </div>
              {(request.budgetCurrency || 'INR') !== 'INR' && (
                <p className="text-[11px] text-slate-500 mt-1.5">
                  Approx.{' '}
                  <strong className="font-mono text-[#0b1f3a]">
                    {formatCurrency(
                      convertCurrencyAmount({
                        amount: request.totalBudgetINR,
                        from: 'INR',
                        to: request.budgetCurrency || 'INR',
                        ratesFromInr: fxSnapshot.rates,
                      }),
                      request.budgetCurrency || 'INR'
                    )}
                  </strong>{' '}
                  ({fxSnapshot.source === 'live' ? `live FX via ${fxSnapshot.provider}` : 'estimated reference rate — not live'}). Final supplier charges may differ.
                </p>
              )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div>
                <p className="text-sm font-medium text-slate-700 mb-2">Travel style</p>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {(['Budget', 'Standard', 'Premium', 'Luxury'] as TravelStyle[]).map((style) => (
                    <button
                      key={style}
                      type="button"
                      onClick={() => setRequest((p) => ({ ...p, travelStyle: style }))}
                      className={`py-2.5 px-3 text-sm font-medium rounded-lg border transition-colors cursor-pointer ${
                        request.travelStyle === style
                          ? 'bg-[#0b1f3a] text-white border-[#0b1f3a]'
                          : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      {style}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <p className="text-sm font-medium text-slate-700 mb-2">Travel pace</p>
                <div className="grid grid-cols-3 gap-2">
                  {(['Relaxed', 'Balanced', 'Packed'] as TravelPace[]).map((pace) => (
                    <button
                      key={pace}
                      type="button"
                      onClick={() => setRequest((p) => ({ ...p, travelPace: pace }))}
                      className={`py-2.5 px-3 text-sm font-medium rounded-lg border transition-colors cursor-pointer ${
                        request.travelPace === pace
                          ? 'bg-[#1d4ed8] text-white border-[#1d4ed8]'
                          : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      {pace}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* Section 3: Preferences & Interests */}
          <div className="bg-white rounded-2xl border border-slate-200 p-6 sm:p-8 space-y-6">
            <h2 className="text-base font-bold text-[#0b1f3a]">03. Transport, Stay & Interests</h2>

            <div>
              <p className="text-sm font-medium text-slate-700 mb-2">Preferred transport modes</p>
              <div className="flex flex-wrap gap-2">
                {TRANSPORT_MODES.map(({ id, label, icon: Icon }) => {
                  const selected = request.preferredTransport.includes(id);
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => toggleTransport(id)}
                      className={`inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg border transition-colors cursor-pointer ${
                        selected
                          ? 'bg-[#eff6ff] text-[#1d4ed8] border-[#1d4ed8]'
                          : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      <Icon className="w-4 h-4" />
                      {label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label htmlFor="pl-acc" className="block text-sm font-medium text-slate-700 mb-1.5">
                  Accommodation preference
                </label>
                <select
                  id="pl-acc"
                  value={request.accommodationPref}
                  onChange={(e) => setRequest((p) => ({ ...p, accommodationPref: e.target.value as AccommodationPref }))}
                  className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg bg-white"
                >
                  {['Hostel / Homestay', 'Boutique Hotel', '3-Star Hotel', '4-Star Resort', '5-Star Luxury'].map((opt) => (
                    <option key={opt} value={opt}>{opt}</option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="pl-food" className="block text-sm font-medium text-slate-700 mb-1.5">
                  Food preference
                </label>
                <select
                  id="pl-food"
                  value={request.foodPref}
                  onChange={(e) => setRequest((p) => ({ ...p, foodPref: e.target.value as FoodPref }))}
                  className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg bg-white"
                >
                  {['Any', 'Vegetarian', 'Vegan', 'Local Street & Regional', 'Fine Dining', 'Halal / Jain Friendly'].map((opt) => (
                    <option key={opt} value={opt}>{opt}</option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <p className="text-sm font-medium text-slate-700 mb-2">Travel interests</p>
              <div className="flex flex-wrap gap-2">
                {INTEREST_OPTIONS.map((interest) => {
                  const selected = request.interests.includes(interest);
                  return (
                    <button
                      key={interest}
                      type="button"
                      onClick={() => toggleInterest(interest)}
                      className={`px-3.5 py-1.5 text-sm font-medium rounded-lg border transition-colors cursor-pointer ${
                        selected
                          ? 'bg-[#0b1f3a] text-white border-[#0b1f3a]'
                          : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      {interest}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {error && (
            <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-sm text-red-700">
              {error}
            </div>
          )}

          <div className="flex flex-col sm:flex-row items-center justify-between gap-4 pt-2">
            <p className="text-xs text-slate-500">
              Simulated planning response · Demonstration results only (no real AI API connected yet).
            </p>
            <Button type="submit" size="lg" className="w-full sm:w-auto px-8">
              <Compass className="w-4.5 h-4.5" />
              Generate My Trip
            </Button>
          </div>
        </form>

        <datalist id="pl-cities">
          {GLOBAL_CITIES.map((c) => <option key={c} value={c} />)}
        </datalist>
        <datalist id="pl-dests">
          {DESTINATIONS.map((d) => <option key={d.id} value={d.name} />)}
        </datalist>
      </div>
    </div>
  );
}
