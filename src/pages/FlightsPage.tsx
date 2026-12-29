import React, { useState, useMemo } from 'react';
import { useSearchParams, useNavigate } from 'react-router-dom';
import { Plane, SlidersHorizontal, ArrowRight, Check, ShieldCheck } from 'lucide-react';
import { FLIGHTS, INDIAN_CITIES } from '../data/demoData';
import { sortFlights, formatINR } from '../utils/calculations';
import type { Flight } from '../types/travel';
import { useApp } from '../context/AppContext';
import { apiClient } from '../services/apiClient';
import { Button } from '../components/ui/Button';
import { Modal } from '../components/ui/Modal';
import { EmptyState } from '../components/ui/EmptyState';
import { PlacesAutocompleteInput, type SelectedPlaceInfo } from '../components/maps/PlacesAutocompleteInput';
import { UniversalTransportPanel } from '../components/transport/UniversalTransportPanel';
import { TransportModeTabs } from '../components/transport/TransportModeTabs';

export function FlightsPage() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const { addBooking, user, showToast } = useApp();

  const [tripType, setTripType] = useState<'one-way' | 'round-trip' | 'multi-city'>('round-trip');
  const [origin, setOrigin] = useState(params.get('from') || '');
  const [destination, setDestination] = useState(params.get('to') || '');
  const [originHint, setOriginHint] = useState<SelectedPlaceInfo | null>(null);
  const [destinationHint, setDestinationHint] = useState<SelectedPlaceInfo | null>(null);
  const [departDate, setDepartDate] = useState(params.get('date') || '2027-01-14');
  const [returnDate, setReturnDate] = useState('2027-01-18');
  const [passengers, setPassengers] = useState(Number(params.get('guests')) || 2);
  const [cabin, setCabin] = useState<'All' | Flight['cabinClass']>('All');
  const [sortBy, setSortBy] = useState<'recommended' | 'cheapest' | 'fastest'>('recommended');
  const [nonStopOnly, setNonStopOnly] = useState(false);
  const [refundableOnly, setRefundableOnly] = useState(false);
  const [maxPrice, setMaxPrice] = useState(15000);
  const [selectedFlight, setSelectedFlight] = useState<Flight | null>(null);

  const filtered = useMemo(() => {
    const o = origin.trim().toLowerCase();
    const d = destination.trim().toLowerCase();
    const list = FLIGHTS.filter((f) => {
      if (o && !f.origin.toLowerCase().includes(o) && !f.originCode.toLowerCase().includes(o)) return false;
      if (d && !f.destination.toLowerCase().includes(d) && !f.destinationCode.toLowerCase().includes(d)) return false;
      if (cabin !== 'All' && f.cabinClass !== cabin) return false;
      if (nonStopOnly && f.stops > 0) return false;
      if (refundableOnly && !f.refundable) return false;
      if (f.priceINR > maxPrice) return false;
      return true;
    });
    return sortFlights(list, sortBy);
  }, [origin, destination, cabin, nonStopOnly, refundableOnly, maxPrice, sortBy]);

  const handleConfirmBooking = async () => {
    if (!selectedFlight) return;
    const multiplier = tripType === 'round-trip' ? 2 : 1;
    const title = `${selectedFlight.origin} (${selectedFlight.originCode}) → ${selectedFlight.destination} (${selectedFlight.destinationCode})`;
    const subtitle = `${selectedFlight.airline} · ${selectedFlight.flightNumber} · ${selectedFlight.cabinClass} (${tripType})`;
    const travelDate = tripType === 'round-trip' ? `${departDate} – ${returnDate}` : departDate;
    const baseAmountInr = selectedFlight.priceINR * passengers * multiplier;
    const details = {
      Departure: selectedFlight.departureTime,
      Arrival: selectedFlight.arrivalTime,
      Stops: selectedFlight.stops === 0 ? 'Non-stop' : `${selectedFlight.stops} stop`,
      Baggage: selectedFlight.baggage,
    };

    try {
      const draft = await apiClient.createCheckoutDraft({
        category: 'Flight',
        title,
        subtitle,
        travelDate,
        travelers: passengers,
        baseAmountInr,
        providerName: selectedFlight.airline,
        customerName: user?.name || 'Traveler',
        details,
      });
      setSelectedFlight(null);
      navigate(draft.checkoutPath);
    } catch {
      addBooking({
        type: 'Flight',
        title,
        subtitle,
        travelDate,
        travelers: passengers,
        totalAmountINR: baseAmountInr,
        status: 'Pending',
        provider: `${selectedFlight.airline} (Awaiting live provider)`,
        customerName: user?.name || 'Guest Traveler',
        details,
      });
      showToast('Sign in to create a server-backed checkout session. Saved as Pending draft.');
      setSelectedFlight(null);
    }
  };

  const resetFilters = () => {
    setOrigin('');
    setDestination('');
    setCabin('All');
    setNonStopOnly(false);
    setRefundableOnly(false);
    setMaxPrice(15000);
  };

  return (
    <div className="bg-[#f7f9fc] min-h-screen pb-20">
      <div className="bg-[#0b1f3a] text-white py-10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <TransportModeTabs active="flights" from={origin} to={destination} date={departDate} guests={passengers} />
          <p className="text-xs text-sky-200 font-medium mb-1">Flights · Demonstration schedules and fares</p>
          <h1 className="text-3xl font-bold tracking-tight">Search flights</h1>

          <div className="mt-6 bg-white rounded-2xl p-5 text-[#0b1f3a] shadow-lg">
            <div className="flex flex-wrap items-center gap-2 mb-4">
              {([
                { id: 'one-way', label: 'One-way' },
                { id: 'round-trip', label: 'Round-trip' },
                { id: 'multi-city', label: 'Multi-city' },
              ] as const).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setTripType(t.id)}
                  className={`px-3.5 py-1.5 text-xs font-medium rounded-lg transition-colors cursor-pointer ${
                    tripType === t.id ? 'bg-[#0b1f3a] text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
              <div>
                <label className="block text-xs text-slate-500 mb-1">From</label>
                <PlacesAutocompleteInput
                  value={origin}
                  onChange={(val) => {
                    setOrigin(val);
                    setOriginHint(null);
                  }}
                  onPlaceSelect={(place) => {
                    setOrigin(place.city || place.name);
                    setOriginHint(place);
                  }}
                  fallbackListId="fl-cities"
                  placeholder="Any city or airport"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:border-[#1d4ed8] focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-500 mb-1">To</label>
                <PlacesAutocompleteInput
                  value={destination}
                  onChange={(val) => {
                    setDestination(val);
                    setDestinationHint(null);
                  }}
                  onPlaceSelect={(place) => {
                    setDestination(place.city || place.name);
                    setDestinationHint(place);
                  }}
                  fallbackListId="fl-cities"
                  placeholder="e.g., Shillong, Leh, Tokyo"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:border-[#1d4ed8] focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-500 mb-1">Departure</label>
                <input
                  type="date"
                  value={departDate}
                  onChange={(e) => setDepartDate(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
              {tripType === 'round-trip' ? (
                <div>
                  <label className="block text-xs text-slate-500 mb-1">Return</label>
                  <input
                    type="date"
                    value={returnDate}
                    onChange={(e) => setReturnDate(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
              ) : (
                <div>
                  <label className="block text-xs text-slate-500 mb-1">Extra leg</label>
                  <input
                    disabled={tripType !== 'multi-city'}
                    placeholder={tripType === 'multi-city' ? 'Add city (demo)' : 'Not applicable'}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg disabled:bg-slate-50 disabled:text-slate-400"
                  />
                </div>
              )}
              <div>
                <label className="block text-xs text-slate-500 mb-1">Passengers</label>
                <select
                  value={passengers}
                  onChange={(e) => setPassengers(Number(e.target.value))}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                >
                  {[1, 2, 3, 4, 5, 6].map((n) => (
                    <option key={n} value={n}>{n} Pax</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs text-slate-500 mb-1">Cabin class</label>
                <select
                  value={cabin}
                  onChange={(e) => setCabin(e.target.value as 'All' | Flight['cabinClass'])}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                >
                  <option value="All">All cabins</option>
                  <option value="Economy">Economy</option>
                  <option value="Premium Economy">Premium Economy</option>
                  <option value="Business">Business</option>
                </select>
              </div>
            </div>
            <datalist id="fl-cities">
              {INDIAN_CITIES.map((c) => <option key={c} value={c} />)}
            </datalist>
          </div>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-6 space-y-4">
        <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col md:flex-row md:items-center justify-between gap-3 text-xs text-slate-700">
          <div className="flex items-start gap-2.5">
            <ShieldCheck className="w-4 h-4 text-[#1d4ed8] shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold text-[#0b1f3a]">
                Flight Supplier Status: Duffel & Amadeus Adapters Ready · <span className="font-mono text-slate-600">PROVIDER_NOT_CONFIGURED</span>
              </p>
              <p className="text-slate-500 mt-0.5">
                Live ticketing follows the 9-step authorized workflow: Search → Compare → Select → Revalidate → Conditions → Confirm → Book/Redirect → Verify → Save. Sample schedules below are clearly labeled Demo.
              </p>
            </div>
          </div>
        </div>
        {origin.trim().length >= 2 && destination.trim().length >= 2 && (
          <UniversalTransportPanel
            origin={origin}
            destination={destination}
            originHint={originHint}
            destinationHint={destinationHint}
            focusMode="flight"
            title="Nearest Airport & Multi-Modal Connection Intelligence"
            compact
          />
        )}
      </div>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-8 grid grid-cols-1 lg:grid-cols-12 gap-8">
        {/* Filters */}
        <aside className="lg:col-span-3 space-y-5">
          <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-5">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-[#0b1f3a] inline-flex items-center gap-2">
                <SlidersHorizontal className="w-4 h-4" /> Filters
              </h2>
              <button
                type="button"
                onClick={resetFilters}
                className="text-xs text-[#1d4ed8] hover:underline cursor-pointer"
              >
                Reset
              </button>
            </div>

            <div className="space-y-2.5 text-sm">
              <label className="flex items-center gap-2.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={nonStopOnly}
                  onChange={(e) => setNonStopOnly(e.target.checked)}
                  className="rounded accent-[#1d4ed8]"
                />
                <span>Non-stop flights only</span>
              </label>
              <label className="flex items-center gap-2.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={refundableOnly}
                  onChange={(e) => setRefundableOnly(e.target.checked)}
                  className="rounded accent-[#1d4ed8]"
                />
                <span>Refundable fares only</span>
              </label>
            </div>

            <div>
              <div className="flex justify-between text-xs mb-1.5">
                <span className="text-slate-600">Max fare per person</span>
                <span className="font-mono tabular-nums font-semibold text-[#0b1f3a]">{formatINR(maxPrice)}</span>
              </div>
              <input
                type="range"
                min={3500}
                max={15000}
                step={500}
                value={maxPrice}
                onChange={(e) => setMaxPrice(Number(e.target.value))}
                className="w-full accent-[#1d4ed8]"
              />
            </div>
          </div>
        </aside>

        {/* Results */}
        <div className="lg:col-span-9 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <p className="text-sm text-slate-600">
              Showing <strong className="text-[#0b1f3a] tabular-nums">{filtered.length}</strong> sample flight(s)
            </p>
            <div className="flex items-center gap-1 p-1 bg-white border border-slate-200 rounded-lg">
              {([
                { id: 'recommended', label: 'Recommended' },
                { id: 'cheapest', label: 'Cheapest' },
                { id: 'fastest', label: 'Fastest' },
              ] as const).map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => setSortBy(s.id)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                    sortBy === s.id ? 'bg-[#0b1f3a] text-white' : 'text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  {s.label}
                </button>
              ))}
            </div>
          </div>

          {filtered.length === 0 ? (
            <EmptyState
              title="No matching demo flights"
              description="Try clearing city filters or increasing the maximum fare slider to view all sample routes."
              actionLabel="Show all sample flights"
              onAction={resetFilters}
              icon={<Plane className="w-6 h-6" />}
            />
          ) : (
            <div className="space-y-3">
              {filtered.map((flight) => (
                <article
                  key={flight.id}
                  className="bg-white rounded-2xl border border-slate-200 p-5 hover:shadow-md transition-shadow flex flex-col md:flex-row md:items-center justify-between gap-5"
                >
                  <div className="flex-1 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5">
                        <div className="w-9 h-9 rounded-lg bg-[#eff6ff] text-[#1d4ed8] font-mono text-xs font-bold flex items-center justify-center shrink-0">
                          {flight.airlineCode}
                        </div>
                        <div>
                          <p className="text-sm font-bold text-[#0b1f3a]">
                            {flight.airline} <span className="font-mono text-xs font-normal text-slate-500">· {flight.flightNumber}</span>
                          </p>
                          <p className="text-xs text-slate-500">
                            {flight.cabinClass} · {flight.refundable ? 'Refundable' : 'Non-refundable'} · {flight.baggage}
                          </p>
                        </div>
                      </div>
                    </div>

                    <div className="grid grid-cols-3 gap-4 items-center max-w-lg">
                      <div>
                        <p className="text-lg font-mono font-bold tabular-nums text-[#0b1f3a]">{flight.departureTime}</p>
                        <p className="text-xs text-slate-500">{flight.origin} ({flight.originCode})</p>
                      </div>
                      <div className="text-center">
                        <p className="text-xs font-mono text-slate-500">{flight.durationLabel}</p>
                        <div className="my-1 h-px bg-slate-300 relative flex items-center justify-center">
                          <ArrowRight className="w-3.5 h-3.5 text-slate-400 bg-white px-0.5" />
                        </div>
                        <p className="text-[11px] font-medium text-slate-600">
                          {flight.stops === 0 ? 'Non-stop' : `${flight.stops} stop (${flight.stopCity})`}
                        </p>
                      </div>
                      <div className="text-right">
                        <p className="text-lg font-mono font-bold tabular-nums text-[#0b1f3a]">{flight.arrivalTime}</p>
                        <p className="text-xs text-slate-500">{flight.destination} ({flight.destinationCode})</p>
                      </div>
                    </div>
                  </div>

                  <div className="flex md:flex-col items-center md:items-end justify-between gap-2 pt-3 md:pt-0 border-t md:border-t-0 md:border-l border-slate-100 md:pl-6 shrink-0">
                    <div className="md:text-right">
                      <p className="text-xl font-mono font-bold tabular-nums text-[#0b1f3a]">
                        {formatINR(flight.priceINR)}
                      </p>
                      <p className="text-[11px] text-slate-500">demo fare / person</p>
                      <p className="text-[11px] text-amber-700 font-medium mt-0.5">
                        {flight.seatsLeft} seats left (sample)
                      </p>
                    </div>
                    <Button size="sm" onClick={() => setSelectedFlight(flight)}>
                      Select Flight
                    </Button>
                  </div>
                </article>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Confirm Demo Booking Modal */}
      <Modal
        open={Boolean(selectedFlight)}
        onClose={() => setSelectedFlight(null)}
        title="Confirm demo flight selection"
        subtitle="Creates a local sample booking record in My Bookings. No real payment is processed."
      >
        {selectedFlight && (
          <div className="space-y-4">
            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-1.5 text-sm">
              <p className="font-bold text-[#0b1f3a]">{selectedFlight.airline} ({selectedFlight.flightNumber})</p>
              <p className="text-slate-600">{selectedFlight.origin} → {selectedFlight.destination} · {selectedFlight.departureTime} – {selectedFlight.arrivalTime}</p>
              <p className="text-xs text-slate-500">{tripType} · {passengers} traveler(s) · {selectedFlight.cabinClass}</p>
            </div>
            <div className="flex justify-between text-sm pt-2 border-t border-slate-100">
              <span className="text-slate-600">Estimated total (demo)</span>
              <span className="font-mono font-bold tabular-nums text-lg text-[#0b1f3a]">
                {formatINR(selectedFlight.priceINR * passengers * (tripType === 'round-trip' ? 2 : 1))}
              </span>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button variant="outline" onClick={() => setSelectedFlight(null)}>Cancel</Button>
              <Button onClick={handleConfirmBooking}>
                <Check className="w-4 h-4" /> Confirm Demo Booking
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
