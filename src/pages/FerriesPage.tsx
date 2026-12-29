import React, { useState, useMemo, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Ship, Check, ExternalLink, Compass } from 'lucide-react';
import { FERRIES } from '../data/demoData';
import { formatINR } from '../utils/calculations';
import { useApp } from '../context/AppContext';
import { apiClient } from '../services/apiClient';
import { Button } from '../components/ui/Button';
import { TransportModeTabs } from '../components/transport/TransportModeTabs';

type FerryRouteItem = Awaited<ReturnType<typeof apiClient.getFerryRoutes>>['routes'][number];

export function FerriesPage() {
  const [params] = useSearchParams();
  const { addBooking, user } = useApp();
  const [departurePort, setDeparturePort] = useState(params.get('from') || '');
  const [arrivalPort, setArrivalPort] = useState(params.get('to') || '');
  const [travelDate, setTravelDate] = useState(params.get('date') || '2027-01-14');
  const [passengers, setPassengers] = useState(Number(params.get('guests')) || 2);
  const [refRoutes, setRefRoutes] = useState<FerryRouteItem[]>([]);
  const [refLiveStatus, setRefLiveStatus] = useState('PROVIDER_NOT_CONFIGURED');

  useEffect(() => {
    let active = true;
    apiClient.getFerryRoutes()
      .then((res) => {
        if (!active) return;
        setRefRoutes(res.routes);
        setRefLiveStatus(res.liveBookingStatus);
      })
      .catch(() => { /* keep graceful empty state */ });
    return () => { active = false; };
  }, []);

  const filteredRefRoutes = useMemo(() => {
    const dep = departurePort.trim().toLowerCase();
    const arr = arrivalPort.trim().toLowerCase();
    return refRoutes.filter((r) => {
      if (dep && !r.departurePortName.toLowerCase().includes(dep) && !r.regionName.toLowerCase().includes(dep)) return false;
      if (arr && !r.arrivalPortName.toLowerCase().includes(arr) && !r.regionName.toLowerCase().includes(arr)) return false;
      return true;
    });
  }, [refRoutes, departurePort, arrivalPort]);

  const filtered = useMemo(() => {
    const dep = departurePort.trim().toLowerCase();
    const arr = arrivalPort.trim().toLowerCase();
    return FERRIES.filter((f) => {
      if (dep && !f.departurePort.toLowerCase().includes(dep)) return false;
      if (arr && !f.arrivalPort.toLowerCase().includes(arr)) return false;
      return true;
    });
  }, [departurePort, arrivalPort]);

  return (
    <div className="bg-[#f7f9fc] min-h-screen pb-20">
      <div className="bg-[#0b1f3a] text-white py-10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <TransportModeTabs active="ferries" from={departurePort} to={arrivalPort} date={travelDate} guests={passengers} />
          <p className="text-xs text-sky-200 font-medium mb-1">Ferries · Verified coastal & island reference routes + demo schedules</p>
          <h1 className="text-3xl font-bold tracking-tight">Search ferries</h1>

          <div className="mt-6 bg-white rounded-2xl p-5 text-[#0b1f3a] shadow-lg grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div>
              <label className="block text-xs text-slate-500 mb-1">Departure port or region</label>
              <input
                value={departurePort}
                onChange={(e) => setDeparturePort(e.target.value)}
                placeholder="e.g., Port Blair, Kochi, Mumbai"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-500 mb-1">Arrival port or island</label>
              <input
                value={arrivalPort}
                onChange={(e) => setArrivalPort(e.target.value)}
                placeholder="e.g., Havelock, Kavaratti, Mandwa"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-500 mb-1">Travel date</label>
              <input
                type="date"
                value={travelDate}
                onChange={(e) => setTravelDate(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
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
        {/* Verified Reference Ferry Corridors (separated from demo booking cards) */}
        <section className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 pb-3">
            <div className="flex items-start gap-2.5">
              <Compass className="w-5 h-5 text-[#1d4ed8] shrink-0 mt-0.5" />
              <div>
                <h2 className="text-base font-bold text-[#0b1f3a]">Verified Coastal & Island Ferry Reference Routes</h2>
                <p className="text-xs text-slate-500">
                  Official corridor references across Andaman, Lakshadweep, Goa, Kerala, Maharashtra & Assam. No fabricated live sailings or fares.
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <span className="px-2 py-0.5 text-[10px] font-mono font-semibold rounded border bg-blue-50 text-blue-700 border-blue-200">
                VERIFIED_REFERENCE_DATA
              </span>
              <span className="px-2 py-0.5 text-[10px] font-mono font-semibold rounded border bg-slate-100 text-slate-700 border-slate-200">
                {refLiveStatus}
              </span>
            </div>
          </div>

          {filteredRefRoutes.length === 0 ? (
            <p className="text-xs text-slate-500">
              No verified coastal ferry corridor matches the current filter. Clear the port inputs to view all {refRoutes.length} corridors.
            </p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {filteredRefRoutes.map((route) => (
                <div key={route.routeSlug} className="p-4 rounded-xl border border-slate-200 bg-slate-50/70 space-y-1.5">
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-sm font-bold text-[#0b1f3a]">
                      {route.departurePortName} → {route.arrivalPortName}
                    </p>
                    <span className="text-[10px] font-mono text-slate-500 shrink-0">{route.stateCode}</span>
                  </div>
                  <p className="text-xs font-medium text-[#1d4ed8]">{route.regionName}</p>
                  {route.knownOperators.length > 0 && (
                    <p className="text-[11px] text-slate-700">
                      <strong>Operators (ref.):</strong> {route.knownOperators.join(', ')}
                    </p>
                  )}
                  <p className="text-xs text-slate-600">{route.seasonalNotes}</p>
                  <p className="text-[11px] text-slate-500">{route.bookingConditions}</p>
                  <div className="pt-1 flex items-center justify-between gap-2 text-[11px]">
                    <span className="text-slate-500">Live booking: <span className="font-mono">{route.liveBookingStatus}</span></span>
                    <a
                      href={route.officialInfoUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-[#1d4ed8] font-semibold inline-flex items-center gap-1 hover:underline"
                    >
                      Official info <ExternalLink className="w-3 h-3" />
                    </a>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        <div className="flex items-center justify-between">
          <h2 className="text-sm font-bold text-[#0b1f3a]">Sample Ferry Crossings (Demo Inventory)</h2>
          <p className="text-xs text-slate-500">Showing {filtered.length} demo vessel(s)</p>
        </div>

        <div className="space-y-4">
        {filtered.map((ferry) => (
          <article key={ferry.id} className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-100 pb-4">
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-xl bg-[#eff6ff] text-[#1d4ed8] flex items-center justify-center shrink-0">
                  <Ship className="w-5 h-5" />
                </div>
                <div>
                  <p className="text-xs text-slate-500">{ferry.operator} · {ferry.frequency}</p>
                  <h2 className="text-lg font-bold text-[#0b1f3a]">{ferry.vesselName}</h2>
                  <p className="text-xs text-slate-600 mt-0.5">{ferry.departurePort} → {ferry.arrivalPort}</p>
                </div>
              </div>
              <div className="flex items-center gap-6 text-sm shrink-0">
                <div>
                  <p className="font-mono font-bold tabular-nums text-[#0b1f3a]">{ferry.departureTime}</p>
                  <p className="text-xs text-slate-500">Departs</p>
                </div>
                <span className="text-xs font-mono text-slate-500">{ferry.durationLabel}</span>
                <div className="text-right">
                  <p className="font-mono font-bold tabular-nums text-[#0b1f3a]">{ferry.arrivalTime}</p>
                  <p className="text-xs text-slate-500">Arrives</p>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {ferry.classOptions.map((opt) => (
                <div key={opt.name} className="p-4 rounded-xl border border-slate-200 bg-slate-50/50 flex flex-col justify-between gap-3">
                  <div className="flex items-start justify-between">
                    <div>
                      <p className="text-sm font-bold text-[#0b1f3a]">{opt.name}</p>
                      <p className="text-xs text-slate-500">{opt.seatsLeft} seats left (demo)</p>
                    </div>
                    <span className="font-mono font-bold tabular-nums text-[#0b1f3a]">
                      {formatINR(opt.fareINR)}
                    </span>
                  </div>
                  <Button
                    size="sm"
                    variant="outline"
                    fullWidth
                    onClick={() =>
                      addBooking({
                        type: 'Ferry',
                        title: `${ferry.vesselName} · ${opt.name}`,
                        subtitle: `${ferry.departurePort} → ${ferry.arrivalPort}`,
                        travelDate,
                        travelers: passengers,
                        totalAmountINR: opt.fareINR * passengers,
                        status: 'Pending',
                        provider: ferry.operator,
                        customerName: user?.name || 'Guest Traveler',
                        details: { Departure: ferry.departureTime, Duration: ferry.durationLabel },
                      })
                    }
                  >
                    <Check className="w-3.5 h-3.5" /> Book {formatINR(opt.fareINR * passengers)}
                  </Button>
                </div>
              ))}
            </div>
          </article>
        ))}
        </div>
      </div>
    </div>
  );
}
