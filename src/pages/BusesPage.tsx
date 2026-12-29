import React, { useState, useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import { BusFront, Star, Check, ShieldCheck } from 'lucide-react';
import { BUSES } from '../data/demoData';
import type { Bus, BusSeat } from '../types/travel';
import { calculateBusSeatTotal, formatINR } from '../utils/calculations';
import { useApp } from '../context/AppContext';
import { Button } from '../components/ui/Button';
import { Modal } from '../components/ui/Modal';
import { EmptyState } from '../components/ui/EmptyState';
import { PlacesAutocompleteInput, type SelectedPlaceInfo } from '../components/maps/PlacesAutocompleteInput';
import { UniversalTransportPanel } from '../components/transport/UniversalTransportPanel';
import { TransportModeTabs } from '../components/transport/TransportModeTabs';

export function BusesPage() {
  const [params] = useSearchParams();
  const { addBooking, user, showToast } = useApp();

  const [origin, setOrigin] = useState(params.get('from') || '');
  const [destination, setDestination] = useState(params.get('to') || '');
  const [originHint, setOriginHint] = useState<SelectedPlaceInfo | null>(null);
  const [destinationHint, setDestinationHint] = useState<SelectedPlaceInfo | null>(null);
  const [journeyDate, setJourneyDate] = useState(params.get('date') || '2027-01-14');
  const [acFilter, setAcFilter] = useState<'all' | 'ac' | 'non-ac'>('all');
  const [layoutFilter, setLayoutFilter] = useState<'all' | Bus['layoutType']>('all');

  const [seatBus, setSeatBus] = useState<Bus | null>(null);
  const [selectedSeats, setSelectedSeats] = useState<BusSeat[]>([]);
  const [boardingPoint, setBoardingPoint] = useState('');
  const [droppingPoint, setDroppingPoint] = useState('');

  const filtered = useMemo(() => {
    const o = origin.trim().toLowerCase();
    const d = destination.trim().toLowerCase();
    return BUSES.filter((b) => {
      if (o && !b.origin.toLowerCase().includes(o)) return false;
      if (d && !b.destination.toLowerCase().includes(d)) return false;
      if (acFilter === 'ac' && !b.ac) return false;
      if (acFilter === 'non-ac' && b.ac) return false;
      if (layoutFilter !== 'all' && b.layoutType !== layoutFilter) return false;
      return true;
    });
  }, [origin, destination, acFilter, layoutFilter]);

  const openSeatPicker = (bus: Bus) => {
    setSeatBus(bus);
    setSelectedSeats([]);
    setBoardingPoint(bus.boardingPoints[0]?.name || '');
    setDroppingPoint(bus.droppingPoints[0]?.name || '');
  };

  const toggleSeat = (seat: BusSeat) => {
    if (seat.status === 'booked') return;
    setSelectedSeats((prev) => {
      const exists = prev.some((s) => s.id === seat.id);
      if (exists) return prev.filter((s) => s.id !== seat.id);
      if (prev.length >= 6) {
        showToast('Maximum 6 seats per demo booking.', 'info');
        return prev;
      }
      return [...prev, seat];
    });
  };

  const seatTotals = useMemo(() => calculateBusSeatTotal(selectedSeats), [selectedSeats]);

  const confirmBusBooking = () => {
    if (!seatBus || selectedSeats.length === 0) return;
    addBooking({
      type: 'Bus',
      title: seatBus.operator,
      subtitle: `${seatBus.origin} → ${seatBus.destination} · Seats ${selectedSeats.map((s) => s.label).join(', ')}`,
      travelDate: journeyDate,
      travelers: selectedSeats.length,
      totalAmountINR: seatTotals.totalINR,
      status: 'Pending',
      provider: `${seatBus.operator} (Demo)`,
      customerName: user?.name || 'Guest Traveler',
      details: {
        BusType: seatBus.busType,
        Boarding: boardingPoint,
        Dropping: droppingPoint,
        GSTIncluded: formatINR(seatTotals.taxINR),
      },
    });
    setSeatBus(null);
  };

  return (
    <div className="bg-[#f7f9fc] min-h-screen pb-20">
      <div className="bg-[#0b1f3a] text-white py-10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <TransportModeTabs active="buses" from={origin} to={destination} date={journeyDate} />
          <p className="text-xs text-sky-200 font-medium mb-1">Buses · Interactive seat selection (demo inventory)</p>
          <h1 className="text-3xl font-bold tracking-tight">Search buses</h1>

          <div className="mt-6 bg-white rounded-2xl p-5 text-[#0b1f3a] shadow-lg grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
            <div>
              <label className="block text-xs text-slate-500 mb-1">Origin city or town</label>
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
                placeholder="e.g., Hyderabad, Bengaluru, Chennai"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:border-[#1d4ed8] focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-500 mb-1">Destination</label>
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
                placeholder="e.g., Coorg, Ooty, Mahabaleshwar"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:border-[#1d4ed8] focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-500 mb-1">Journey date</label>
              <input
                type="date"
                value={journeyDate}
                onChange={(e) => setJourneyDate(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-500 mb-1">Cooling</label>
              <select
                value={acFilter}
                onChange={(e) => setAcFilter(e.target.value as 'all' | 'ac' | 'non-ac')}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                <option value="all">AC & Non-AC</option>
                <option value="ac">AC only</option>
                <option value="non-ac">Non-AC only</option>
              </select>
            </div>
            <div>
              <label className="block text-xs text-slate-500 mb-1">Layout</label>
              <select
                value={layoutFilter}
                onChange={(e) => setLayoutFilter(e.target.value as 'all' | Bus['layoutType'])}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                <option value="all">Sleeper & Seater</option>
                <option value="Sleeper">Sleeper</option>
                <option value="Seater">Seater</option>
                <option value="Sleeper + Seater">Sleeper + Seater</option>
              </select>
            </div>
          </div>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-8 space-y-6">
        <div className="bg-white border border-slate-200 rounded-xl p-4 flex items-start gap-2.5 text-xs text-slate-700">
          <ShieldCheck className="w-4 h-4 text-[#1d4ed8] shrink-0 mt-0.5" />
          <p>
            <strong className="text-[#0b1f3a]">Bus Partner APIs:</strong> Authorized adapters for redBus and AbhiBus are ready (<span className="font-mono text-slate-600">PROVIDER_NOT_CONFIGURED</span>). No automated scraping or CAPTCHA bypass is used. Live seat layouts and tickets activate once supplier credentials are approved; cards below are Demo only.
          </p>
        </div>

        <UniversalTransportPanel
          origin={origin}
          destination={destination}
          originHint={originHint}
          destinationHint={destinationHint}
          focusMode="bus"
          title="All-India Bus Terminal & Last-Mile Intelligence"
        />

        <div className="flex items-center justify-between">
          <p className="text-sm text-slate-600">
            Showing <strong className="text-[#0b1f3a] tabular-nums">{filtered.length}</strong> sample bus operator(s)
          </p>
          {(origin || destination || acFilter !== 'all' || layoutFilter !== 'all') && (
            <button
              type="button"
              onClick={() => { setOrigin(''); setDestination(''); setAcFilter('all'); setLayoutFilter('all'); }}
              className="text-xs font-medium text-[#1d4ed8] hover:underline cursor-pointer"
            >
              Clear filters
            </button>
          )}
        </div>

        {filtered.length === 0 ? (
          <EmptyState
            title="No buses found for those filters"
            description="Reset filters to explore all demonstration Volvo and intercity routes."
            actionLabel="Show all sample buses"
            onAction={() => { setOrigin(''); setDestination(''); setAcFilter('all'); setLayoutFilter('all'); }}
            icon={<BusFront className="w-6 h-6" />}
          />
        ) : (
          filtered.map((bus) => (
            <article
              key={bus.id}
              className="bg-white rounded-2xl border border-slate-200 p-5 hover:shadow-md transition-shadow flex flex-col md:flex-row md:items-center justify-between gap-5"
            >
              <div className="space-y-2 flex-1">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500">
                  <span className="inline-flex items-center gap-1 font-semibold text-[#0b1f3a]">
                    <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" /> {bus.rating}
                  </span>
                  <span>·</span>
                  <span>{bus.ac ? 'AC' : 'Non-AC'}</span>
                  <span>·</span>
                  <span>{bus.layoutType}</span>
                  <span>·</span>
                  <span>{bus.seatsAvailable} seats left (demo)</span>
                </div>
                <h2 className="text-lg font-bold text-[#0b1f3a]">{bus.operator}</h2>
                <p className="text-xs text-slate-500">{bus.busType}</p>
                <div className="flex flex-wrap items-center gap-4 pt-1 text-sm">
                  <span className="font-mono font-bold tabular-nums text-[#0b1f3a]">{bus.departureTime}</span>
                  <span className="text-xs text-slate-500">{bus.origin} → {bus.destination} · {bus.durationLabel}</span>
                  <span className="font-mono font-bold tabular-nums text-[#0b1f3a]">{bus.arrivalTime}</span>
                </div>
                <p className="text-xs text-slate-500 pt-1">
                  Amenities: {bus.amenities.join(' · ')}
                </p>
              </div>
              <div className="flex md:flex-col items-center md:items-end justify-between gap-2 shrink-0 border-t md:border-t-0 md:border-l border-slate-100 pt-3 md:pt-0 md:pl-6">
                <div className="md:text-right">
                  <p className="text-xs text-slate-500">Starts from</p>
                  <p className="text-xl font-mono font-bold tabular-nums text-[#0b1f3a]">
                    {formatINR(bus.baseFareINR)}
                  </p>
                </div>
                <Button size="sm" onClick={() => openSeatPicker(bus)}>
                  Select Seats
                </Button>
              </div>
            </article>
          ))
        )}
      </div>

      {/* Interactive Seat Selector Modal */}
      <Modal
        open={Boolean(seatBus)}
        onClose={() => setSeatBus(null)}
        title={seatBus ? `Select seats · ${seatBus.operator}` : 'Select seats'}
        subtitle="Click available seats to toggle selection. Demonstration seat map only."
        maxWidthClass="max-w-3xl"
      >
        {seatBus && (
          <div className="grid grid-cols-1 md:grid-cols-12 gap-6">
            <div className="md:col-span-7 space-y-5">
              {/* Legend */}
              <div className="flex flex-wrap items-center gap-4 text-xs text-slate-600">
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-4 h-4 rounded border border-slate-300 bg-white" /> Available
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-4 h-4 rounded bg-[#1d4ed8]" /> Selected
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-4 h-4 rounded bg-slate-200" /> Booked
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-4 h-4 rounded border border-pink-400 bg-pink-50" /> Ladies
                </span>
              </div>

              {(['Lower', 'Upper'] as const).map((deck) => {
                const deckSeats = seatBus.seatMap.filter((s) => s.deck === deck);
                if (deckSeats.length === 0) return null;
                return (
                  <div key={deck} className="p-4 rounded-xl bg-slate-50 border border-slate-200">
                    <p className="text-xs font-semibold text-[#0b1f3a] mb-3">{deck} Deck</p>
                    <div className="grid grid-cols-5 gap-2">
                      {deckSeats.map((seat) => {
                        const isSelected = selectedSeats.some((s) => s.id === seat.id);
                        const style =
                          seat.status === 'booked'
                            ? 'bg-slate-200 text-slate-400 cursor-not-allowed border-transparent'
                            : isSelected
                            ? 'bg-[#1d4ed8] text-white border-[#1d4ed8]'
                            : seat.status === 'ladies'
                            ? 'bg-pink-50 text-pink-800 border-pink-300 hover:bg-pink-100'
                            : 'bg-white text-[#0b1f3a] border-slate-300 hover:border-[#1d4ed8]';
                        return (
                          <button
                            key={seat.id}
                            type="button"
                            disabled={seat.status === 'booked'}
                            onClick={() => toggleSeat(seat)}
                            aria-label={`Seat ${seat.label}, ${seat.status}, ${formatINR(seat.priceINR)}`}
                            className={`py-2 px-1 rounded-lg border text-xs font-mono font-medium transition-colors cursor-pointer ${style}`}
                          >
                            <div>{seat.label}</div>
                            <div className="text-[10px] opacity-80">₹{seat.priceINR}</div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="md:col-span-5 space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Boarding point</label>
                <select
                  value={boardingPoint}
                  onChange={(e) => setBoardingPoint(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                >
                  {seatBus.boardingPoints.map((bp) => (
                    <option key={bp.name} value={`${bp.name} (${bp.time})`}>{bp.name} · {bp.time}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Dropping point</label>
                <select
                  value={droppingPoint}
                  onChange={(e) => setDroppingPoint(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                >
                  {seatBus.droppingPoints.map((dp) => (
                    <option key={dp.name} value={`${dp.name} (${dp.time})`}>{dp.name} · {dp.time}</option>
                  ))}
                </select>
              </div>

              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2 text-sm">
                <div className="flex justify-between">
                  <span className="text-slate-600">Selected seats</span>
                  <span className="font-mono font-medium text-[#0b1f3a]">
                    {selectedSeats.length > 0 ? selectedSeats.map((s) => s.label).join(', ') : 'None'}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-600">Subtotal</span>
                  <span className="font-mono tabular-nums">{formatINR(seatTotals.subtotalINR)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-600">Est. GST (5%)</span>
                  <span className="font-mono tabular-nums">{formatINR(seatTotals.taxINR)}</span>
                </div>
                <div className="flex justify-between pt-2 border-t border-slate-200 font-bold text-[#0b1f3a]">
                  <span>Total (demo)</span>
                  <span className="font-mono tabular-nums">{formatINR(seatTotals.totalINR)}</span>
                </div>
              </div>

              <Button
                fullWidth
                disabled={selectedSeats.length === 0}
                onClick={confirmBusBooking}
              >
                <Check className="w-4 h-4" />
                Confirm {selectedSeats.length || ''} Seat{selectedSeats.length === 1 ? '' : 's'}
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
