import React, { useState, useMemo, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import { TrainFront, Check, ExternalLink, ShieldAlert, Search, Loader2 } from 'lucide-react';
import { TRAINS } from '../data/demoData';
import { formatINR } from '../utils/calculations';
import { useApp } from '../context/AppContext';
import { apiClient } from '../services/apiClient';
import { Button } from '../components/ui/Button';
import { EmptyState } from '../components/ui/EmptyState';
import { PlacesAutocompleteInput, type SelectedPlaceInfo } from '../components/maps/PlacesAutocompleteInput';
import { UniversalTransportPanel } from '../components/transport/UniversalTransportPanel';
import { TransportModeTabs } from '../components/transport/TransportModeTabs';

export function TrainsPage() {
  const [params] = useSearchParams();
  const { addBooking, user } = useApp();
  const [origin, setOrigin] = useState(params.get('from') || '');
  const [destination, setDestination] = useState(params.get('to') || '');
  const [originHint, setOriginHint] = useState<SelectedPlaceInfo | null>(null);
  const [destinationHint, setDestinationHint] = useState<SelectedPlaceInfo | null>(null);
  const [journeyDate, setJourneyDate] = useState(params.get('date') || '2027-01-14');
  const [classFilter, setClassFilter] = useState('All');
  const [passengers, setPassengers] = useState(Number(params.get('guests')) || 2);
  const [railPolicy, setRailPolicy] = useState<Awaited<ReturnType<typeof apiClient.getRailPolicy>> | null>(null);
  const [pnrInput, setPnrInput] = useState('');
  const [enquiryFromCode, setEnquiryFromCode] = useState('SC');
  const [enquiryToCode, setEnquiryToCode] = useState('VSKP');
  const [enquiryFeedback, setEnquiryFeedback] = useState<string | null>(null);
  const [enquiryBusy, setEnquiryBusy] = useState(false);

  useEffect(() => {
    let active = true;
    apiClient.getRailPolicy()
      .then((res) => { if (active) setRailPolicy(res); })
      .catch(() => { /* keep graceful fallback copy */ });
    return () => { active = false; };
  }, []);

  const handleTrainsEnquiry = async () => {
    setEnquiryBusy(true);
    setEnquiryFeedback(null);
    try {
      const res = await apiClient.railEnquiryTrains({ fromCode: enquiryFromCode.trim().toUpperCase(), toCode: enquiryToCode.trim().toUpperCase(), date: journeyDate });
      setEnquiryFeedback(res.message || res.error || `Enquiry status: ${res.dataSourceStatus || 'PROVIDER_NOT_CONFIGURED'} (Enquiry only — booking prohibited under TIES).`);
    } catch (err) {
      setEnquiryFeedback(err instanceof Error ? err.message : 'TIES enquiry service is not configured yet.');
    } finally {
      setEnquiryBusy(false);
    }
  };

  const handlePnrEnquiry = async () => {
    if (pnrInput.trim().length < 6) {
      setEnquiryFeedback('Enter a valid 10-digit PNR number to query the TIES enquiry adapter.');
      return;
    }
    setEnquiryBusy(true);
    setEnquiryFeedback(null);
    try {
      const res = await apiClient.railEnquiryPnr({ pnrNumber: pnrInput.trim() });
      setEnquiryFeedback(res.message || res.error || `PNR enquiry status: ${res.dataSourceStatus || 'PROVIDER_NOT_CONFIGURED'}.`);
    } catch (err) {
      setEnquiryFeedback(err instanceof Error ? err.message : 'PNR enquiry adapter is not configured yet.');
    } finally {
      setEnquiryBusy(false);
    }
  };

  const filtered = useMemo(() => {
    const o = origin.trim().toLowerCase();
    const d = destination.trim().toLowerCase();
    return TRAINS.filter((t) => {
      if (o && !t.originStation.toLowerCase().includes(o) && !t.originCode.toLowerCase().includes(o)) return false;
      if (d && !t.destinationStation.toLowerCase().includes(d) && !t.destinationCode.toLowerCase().includes(d)) return false;
      if (classFilter !== 'All' && !t.classes.some((c) => c.code === classFilter)) return false;
      return true;
    });
  }, [origin, destination, classFilter]);

  const statusColor = (status: string) => {
    if (status === 'Available') return 'text-emerald-700';
    if (status === 'Filling Fast' || status === 'RAC') return 'text-amber-700';
    return 'text-red-700';
  };

  return (
    <div className="bg-[#f7f9fc] min-h-screen pb-20">
      <div className="bg-[#0b1f3a] text-white py-10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <TransportModeTabs active="trains" from={origin} to={destination} date={journeyDate} guests={passengers} />
          <p className="text-xs text-sky-200 font-medium mb-1">Trains · Sample schedules and availability status</p>
          <h1 className="text-3xl font-bold tracking-tight">Search trains</h1>

          <div className="mt-6 bg-white rounded-2xl p-5 text-[#0b1f3a] shadow-lg grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
            <div>
              <label className="block text-xs text-slate-500 mb-1">From city or station</label>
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
                placeholder="e.g., Hyderabad, Vijayawada, Bengaluru"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:border-[#1d4ed8] focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-500 mb-1">To city, hill station, or station</label>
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
                placeholder="e.g., Araku Valley, Lambasingi, Munnar"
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
              <label className="block text-xs text-slate-500 mb-1">Travel class</label>
              <select
                value={classFilter}
                onChange={(e) => setClassFilter(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                <option value="All">All classes</option>
                <option value="1A">AC First (1A)</option>
                <option value="2A">AC 2 Tier (2A)</option>
                <option value="3A">AC 3 Tier (3A)</option>
                <option value="CC">Chair Car (CC)</option>
                <option value="EC">Exec. Chair (EC)</option>
                <option value="SL">Sleeper (SL)</option>
              </select>
            </div>
            <div>
              <label className="block text-xs text-slate-500 mb-1">Passengers</label>
              <select
                value={passengers}
                onChange={(e) => setPassengers(Number(e.target.value))}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                {[1, 2, 3, 4, 5, 6].map((n) => (
                  <option key={n} value={n}>{n} Passenger(s)</option>
                ))}
              </select>
            </div>
          </div>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-8 space-y-6">
        <UniversalTransportPanel
          origin={origin}
          destination={destination}
          originHint={originHint}
          destinationHint={destinationHint}
          focusMode="train"
          title="All-India Rail & Nearest Station Intelligence"
        />

        {/* IRCTC TIES Policy v2.1: Strictly separated Enquiry vs Booking */}
        <section className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="text-[11px] font-semibold text-[#1d4ed8]">IRCTC TIES Policy Edition 2025 · v2.1</p>
                <h2 className="text-base font-bold text-[#0b1f3a]">Train Information Enquiry (Enquiry Only)</h2>
              </div>
              <span className="px-2 py-0.5 text-[10px] font-mono font-semibold rounded border bg-slate-100 text-slate-700 border-slate-200 shrink-0">
                {railPolicy?.enquiry.status || 'PROVIDER_NOT_CONFIGURED'}
              </span>
            </div>
            <p className="text-xs text-slate-600">
              Under {railPolicy?.policy.title || 'IRCTC TIES Policy'} ({railPolicy?.policy.edition || 'Edition 2025'}, {railPolicy?.policy.version || 'Version 2.1'}, effective {railPolicy?.policy.effectiveDate || '2025-09-20'}), API access covers enquiry data only — ticket booking is strictly prohibited.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <input
                value={enquiryFromCode}
                onChange={(e) => setEnquiryFromCode(e.target.value.toUpperCase())}
                placeholder="From code (SC)"
                aria-label="Origin station code"
                className="px-3 py-2 text-xs font-mono border border-slate-300 rounded-lg"
              />
              <input
                value={enquiryToCode}
                onChange={(e) => setEnquiryToCode(e.target.value.toUpperCase())}
                placeholder="To code (VSKP)"
                aria-label="Destination station code"
                className="px-3 py-2 text-xs font-mono border border-slate-300 rounded-lg"
              />
              <Button size="sm" variant="outline" disabled={enquiryBusy} onClick={() => void handleTrainsEnquiry()}>
                {enquiryBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Search className="w-3.5 h-3.5" />} Check TIES
              </Button>
            </div>
            <div className="flex gap-2">
              <input
                value={pnrInput}
                onChange={(e) => setPnrInput(e.target.value)}
                placeholder="Enter 10-digit PNR for enquiry check"
                aria-label="PNR number"
                className="flex-1 px-3 py-2 text-xs font-mono border border-slate-300 rounded-lg"
              />
              <Button size="sm" variant="outline" disabled={enquiryBusy} onClick={() => void handlePnrEnquiry()}>
                PNR Status
              </Button>
            </div>
            {enquiryFeedback && (
              <p className="text-xs bg-slate-50 border border-slate-200 rounded-lg p-2.5 text-slate-700">
                {enquiryFeedback}
              </p>
            )}
            <a
              href={railPolicy?.policy.policyUrl || 'https://contents.irctc.co.in/en/TIES_Policy.pdf'}
              target="_blank"
              rel="noopener noreferrer"
              className="text-xs font-medium text-[#1d4ed8] inline-flex items-center gap-1 hover:underline"
            >
              Read official IRCTC TIES Policy v2.1 (PDF) <ExternalLink className="w-3 h-3" />
            </a>
          </div>

          <div className="bg-amber-50/70 rounded-2xl border border-amber-200 p-5 flex flex-col justify-between gap-4">
            <div className="space-y-2.5">
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-start gap-2">
                  <ShieldAlert className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                  <div>
                    <p className="text-[11px] font-semibold text-amber-800">Separate Booking Authorization Required</p>
                    <h2 className="text-base font-bold text-[#0b1f3a]">Indian Railways Ticket Booking</h2>
                  </div>
                </div>
                <span className="px-2 py-0.5 text-[10px] font-mono font-semibold rounded border bg-white text-amber-800 border-amber-300 shrink-0">
                  {railPolicy?.booking.status || 'TRAIN_BOOKING_NOT_CONFIGURED'}
                </span>
              </div>
              <p className="text-xs text-amber-950 leading-relaxed">
                {railPolicy?.booking.message || 'Live Indian Railways ticket booking is NOT permitted through TIES. It requires separate IRCTC Principal Service Provider or authorized booking partner approval.'}
              </p>
              <p className="text-[11px] text-amber-900">
                YatraSaathi AI never accepts rail ticket payments or fabricates PNR numbers without an authorized live booking provider. Sample express rows below are labeled Demo only.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <a
                href={railPolicy?.booking.externalAuthorizedBookingUrl || 'https://www.irctc.co.in/'}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-[#0b1f3a] text-white hover:bg-[#16345c] transition-colors"
              >
                Book on Official IRCTC <ExternalLink className="w-3.5 h-3.5" />
              </a>
            </div>
          </div>
        </section>

        <div className="flex items-center justify-between">
          <p className="text-sm text-slate-600">
            Showing <strong className="text-[#0b1f3a] tabular-nums">{filtered.length}</strong> sample train service(s)
          </p>
          {(origin || destination || classFilter !== 'All') && (
            <button
              type="button"
              onClick={() => { setOrigin(''); setDestination(''); setClassFilter('All'); }}
              className="text-xs font-medium text-[#1d4ed8] hover:underline cursor-pointer"
            >
              Clear filters
            </button>
          )}
        </div>

        {filtered.length === 0 ? (
          <EmptyState
            title="No sample trains match that query"
            description="Clear your station filters to inspect all demonstration express routes."
            actionLabel="Show all sample trains"
            onAction={() => { setOrigin(''); setDestination(''); setClassFilter('All'); }}
            icon={<TrainFront className="w-6 h-6" />}
          />
        ) : (
          filtered.map((train) => (
            <article key={train.id} className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-100 pb-4">
                <div>
                  <p className="text-xs font-mono text-slate-500">
                    #{train.trainNumber} · Runs {train.runsOn}
                  </p>
                  <h2 className="text-lg font-bold text-[#0b1f3a] mt-0.5">{train.trainName}</h2>
                </div>
                <div className="flex items-center gap-6 text-sm">
                  <div>
                    <p className="text-base font-mono font-bold tabular-nums text-[#0b1f3a]">{train.departureTime}</p>
                    <p className="text-xs text-slate-500">{train.originStation} ({train.originCode})</p>
                  </div>
                  <div className="text-center text-xs text-slate-500 font-mono">
                    {train.durationLabel}
                  </div>
                  <div className="text-right">
                    <p className="text-base font-mono font-bold tabular-nums text-[#0b1f3a]">{train.arrivalTime}</p>
                    <p className="text-xs text-slate-500">{train.destinationStation} ({train.destinationCode})</p>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {train.classes.map((cls) => (
                  <div
                    key={cls.code}
                    className="p-4 rounded-xl border border-slate-200 bg-slate-50/50 flex flex-col justify-between gap-3"
                  >
                    <div className="flex items-start justify-between">
                      <div>
                        <p className="text-sm font-bold text-[#0b1f3a]">
                          {cls.code} · {cls.label}
                        </p>
                        <p className={`text-xs font-medium mt-0.5 ${statusColor(cls.availability)}`}>
                          {cls.availability}
                          {cls.seatsCount > 0 ? ` · ${cls.seatsCount} seats (sample)` : ''}
                        </p>
                      </div>
                      <p className="text-base font-mono font-bold tabular-nums text-[#0b1f3a]">
                        {formatINR(cls.fareINR)}
                      </p>
                    </div>
                    <Button
                      size="sm"
                      variant={cls.availability === 'Waitlist' ? 'outline' : 'primary'}
                      fullWidth
                      onClick={() =>
                        addBooking({
                          type: 'Train',
                          title: `${train.trainName} (${train.trainNumber})`,
                          subtitle: `${train.originStation} → ${train.destinationStation} · ${cls.code}`,
                          travelDate: journeyDate,
                          travelers: passengers,
                          totalAmountINR: cls.fareINR * passengers,
                          status: cls.availability === 'Waitlist' ? 'Pending' : 'Confirmed',
                          provider: 'Indian Rail (Demo)',
                          customerName: user?.name || 'Guest Traveler',
                          details: {
                            Departure: train.departureTime,
                            Arrival: train.arrivalTime,
                            Class: cls.label,
                            Status: `${cls.availability} (demo)`,
                          },
                        })
                      }
                    >
                      <Check className="w-3.5 h-3.5" />
                      {cls.availability === 'Waitlist' ? 'Join Demo Waitlist' : 'Book Demo Ticket'}
                    </Button>
                  </div>
                ))}
              </div>
            </article>
          ))
        )}
      </div>
    </div>
  );
}
