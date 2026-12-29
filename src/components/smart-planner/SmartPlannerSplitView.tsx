import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  Clock,
  Home,
  List,
  MapPin,
  RefreshCw,
  Sun,
} from 'lucide-react';
import type { SmartItineraryItemDTO, SmartPlanResponseDTO } from '../../services/smartPlannerApi';
import { SMART_DAY_COLORS, SmartItineraryMap } from './SmartItineraryMap';

interface SmartPlannerSplitViewProps {
  plan: SmartPlanResponseDTO;
  dayNumbers: number[];
  selectedDay: number | 'all';
  onSelectDay: (day: number | 'all') => void;
  onQuickReplan: (
    changeType: 'weather_replan' | 'preference_change' | 'budget_change' | 'time_change',
    targetDay?: number,
    targetItemId?: string,
    reason?: string
  ) => void;
  onOpenRag: () => void;
}

function formatInr(amount: number): string {
  return `₹${Math.round(amount).toLocaleString('en-IN')}`;
}

export function SmartPlannerSplitView({
  plan,
  dayNumbers,
  selectedDay,
  onSelectDay,
  onQuickReplan,
  onOpenRag,
}: SmartPlannerSplitViewProps) {
  const [activeStopId, setActiveStopId] = useState<string | null>(null);
  const [mobilePane, setMobilePane] = useState<'list' | 'map'>('list');
  const cardRefs = useRef<Record<string, HTMLDivElement | null>>({});

  // Build global stop numbers matching the pins plotted on the map
  const pinIndexById = useMemo(() => {
    const visibleStops = plan.items
      .filter(
        (it) =>
          it.status !== 'skipped' &&
          it.slot !== 'Food' &&
          it.slot !== 'Transport' &&
          it.slot !== 'Stay' &&
          (selectedDay === 'all' || it.dayNumber === selectedDay) &&
          typeof it.lat === 'number' &&
          typeof it.lng === 'number' &&
          Number.isFinite(it.lat) &&
          Number.isFinite(it.lng)
      )
      .sort((a, b) => a.dayNumber - b.dayNumber || a.sortOrder - b.sortOrder);
    const map = new Map<string, number>();
    visibleStops.forEach((s, idx) => map.set(s.id, idx + 1));
    return map;
  }, [plan.items, selectedDay]);

  // Clear selection when switching days or generating a new plan
  useEffect(() => {
    setActiveStopId(null);
  }, [selectedDay, plan.tripId, plan.destination]);

  const handleSelectFromMap = (itemId: string) => {
    setActiveStopId(itemId);
    const el = cardRefs.current[itemId];
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  };

  const handleSelectFromCard = (item: SmartItineraryItemDTO) => {
    if (item.status === 'skipped' || item.lat == null || item.lng == null) return;
    setActiveStopId((prev) => (prev === item.id ? null : item.id));
  };

  const totalDistanceKm = useMemo(() => {
    const relevant = plan.items.filter(
      (i) =>
        i.status !== 'skipped' &&
        (selectedDay === 'all' || i.dayNumber === selectedDay) &&
        i.distanceFromPrevKm != null
    );
    return Number(relevant.reduce((acc, i) => acc + (i.distanceFromPrevKm ?? 0), 0).toFixed(1));
  }, [plan.items, selectedDay]);

  return (
    <div className="space-y-4">
      {/* Compact Day Filter & Mobile Toggle Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg">
          <button
            type="button"
            onClick={() => onSelectDay('all')}
            className={`px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap transition-colors cursor-pointer ${
              selectedDay === 'all'
                ? 'bg-white text-[#0b1f3a] shadow-sm'
                : 'text-slate-600 hover:text-[#0b1f3a]'
            }`}
          >
            All Days
          </button>
          {dayNumbers.map((d) => (
            <button
              key={d}
              type="button"
              onClick={() => onSelectDay(d)}
              className={`px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap transition-colors cursor-pointer tabular-nums inline-flex items-center gap-1.5 ${
                selectedDay === d
                  ? 'bg-white text-[#0b1f3a] shadow-sm'
                  : 'text-slate-600 hover:text-[#0b1f3a]'
              }`}
            >
              <span
                className="w-2 h-2 rounded-full"
                style={{ backgroundColor: SMART_DAY_COLORS[(d - 1) % SMART_DAY_COLORS.length] }}
                aria-hidden="true"
              />
              Day {d}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-3 text-xs text-slate-500">
          <span className="hidden sm:inline tabular-nums">
            {pinIndexById.size} pinned stop(s)
            {totalDistanceKm > 0 ? ` · ~${totalDistanceKm} km` : ''}
          </span>
          <span className="hidden md:inline">Estimates only</span>

          {/* Mobile List / Map Switch */}
          <div className="flex lg:hidden items-center gap-1 p-1 bg-slate-100 rounded-lg">
            <button
              type="button"
              onClick={() => setMobilePane('list')}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-medium cursor-pointer ${
                mobilePane === 'list' ? 'bg-white text-[#0b1f3a] shadow-sm' : 'text-slate-600'
              }`}
            >
              <List className="w-3.5 h-3.5" />
              List
            </button>
            <button
              type="button"
              onClick={() => setMobilePane('map')}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-medium cursor-pointer ${
                mobilePane === 'map' ? 'bg-white text-[#0b1f3a] shadow-sm' : 'text-slate-600'
              }`}
            >
              <MapPin className="w-3.5 h-3.5" />
              Map
            </button>
          </div>
        </div>
      </div>

      {/* Desktop Split View: Scrollable Itinerary (left) + Sticky Live Map (right) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        <div
          className={`lg:col-span-6 space-y-4 lg:max-h-[600px] lg:overflow-y-auto lg:pr-1 ${
            mobilePane === 'map' ? 'hidden lg:block' : 'block'
          }`}
        >
          {dayNumbers
            .filter((d) => selectedDay === 'all' || selectedDay === d)
            .map((dayNum) => {
              const dayItems = plan.items
                .filter((i) => i.dayNumber === dayNum)
                .sort((a, b) => a.sortOrder - b.sortOrder);
              const sightseeing = dayItems.filter(
                (i) => i.slot !== 'Food' && i.slot !== 'Transport' && i.slot !== 'Stay'
              );
              const ops = dayItems.filter(
                (i) => i.slot === 'Food' || i.slot === 'Transport' || i.slot === 'Stay'
              );
              const dayColor = SMART_DAY_COLORS[(dayNum - 1) % SMART_DAY_COLORS.length];

              return (
                <section key={dayNum} className="border border-slate-200 rounded-xl overflow-hidden bg-white">
                  <div className="bg-slate-50 px-3.5 py-2.5 border-b border-slate-200 flex items-center justify-between gap-2">
                    <h3 className="text-xs font-bold text-[#0b1f3a] flex items-center gap-2">
                      <span
                        className="w-2.5 h-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: dayColor }}
                        aria-hidden="true"
                      />
                      Day {dayNum}
                      <span className="font-normal text-slate-500 tabular-nums">
                        {(() => {
                          const count = sightseeing.filter((s) => s.status !== 'skipped').length;
                          return `· ${count} ${count === 1 ? 'stop' : 'stops'}`;
                        })()}
                      </span>
                    </h3>
                    <button
                      type="button"
                      onClick={() =>
                        onQuickReplan(
                          'weather_replan',
                          dayNum,
                          undefined,
                          `Rain fallback for Day ${dayNum}`
                        )
                      }
                      className="inline-flex items-center gap-1 text-[11px] font-medium text-sky-700 hover:text-sky-900 whitespace-nowrap cursor-pointer"
                    >
                      <RefreshCw className="w-3 h-3" />
                      Rain swap
                    </button>
                  </div>

                  <div className="divide-y divide-slate-100">
                    {sightseeing.map((item) => {
                      const pinNumber = pinIndexById.get(item.id);
                      const isActive = activeStopId === item.id;
                      const isSkipped = item.status === 'skipped';
                      const canPin = !isSkipped && item.lat != null && item.lng != null;

                      return (
                        <div
                          key={item.id}
                          ref={(node) => {
                            cardRefs.current[item.id] = node;
                          }}
                          className={`p-3.5 transition-colors ${
                            isSkipped
                              ? 'bg-slate-50/70 opacity-60'
                              : isActive
                              ? 'bg-[#eff6ff]/80 ring-1 ring-inset ring-[#1d4ed8]/30'
                              : item.status === 'replaced'
                              ? 'bg-amber-50/40 hover:bg-amber-50/70'
                              : 'bg-white hover:bg-slate-50/80'
                          }`}
                        >
                          <div className="flex items-start justify-between gap-3">
                            <div className="flex items-start gap-2.5 flex-1 min-w-0">
                              <button
                                type="button"
                                disabled={!canPin}
                                onClick={() => handleSelectFromCard(item)}
                                title={canPin ? `Focus pin #${pinNumber ?? ''} on map` : 'No coordinates'}
                                aria-label={
                                  canPin
                                    ? `Focus ${item.title} on map (Pin ${pinNumber})`
                                    : `${item.title} (no map pin)`
                                }
                                className={`w-6 h-6 rounded-full text-[11px] font-bold text-white flex items-center justify-center shrink-0 mt-0.5 tabular-nums transition-transform ${
                                  canPin
                                    ? 'cursor-pointer hover:scale-110'
                                    : 'opacity-40 cursor-default'
                                } ${isActive ? 'scale-110 ring-2 ring-[#0b1f3a]' : ''}`}
                                style={{ backgroundColor: isSkipped ? '#94a3b8' : dayColor }}
                              >
                                {pinNumber ?? '–'}
                              </button>

                              <div className="flex-1 min-w-0 space-y-1">
                                <button
                                  type="button"
                                  onClick={() => handleSelectFromCard(item)}
                                  className="text-left w-full cursor-pointer group"
                                >
                                  <p
                                    className={`text-[13px] font-semibold leading-snug group-hover:text-[#1d4ed8] transition-colors ${
                                      isSkipped ? 'line-through text-slate-500' : 'text-[#0b1f3a]'
                                    }`}
                                  >
                                    {item.title}
                                  </p>
                                </button>

                                {/* Zero-pill clean metadata line */}
                                <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11px] text-slate-500">
                                  <span className="font-medium text-[#1d4ed8]">{item.slot}</span>
                                  <span aria-hidden="true">·</span>
                                  <span className="inline-flex items-center gap-0.5 text-slate-600">
                                    {item.indoor ? (
                                      <Home className="w-3 h-3 text-indigo-600" />
                                    ) : (
                                      <Sun className="w-3 h-3 text-amber-600" />
                                    )}
                                    {item.indoor ? 'Indoor' : 'Outdoor'}
                                  </span>
                                  <span aria-hidden="true">·</span>
                                  <span className="capitalize">{item.category}</span>
                                  <span aria-hidden="true">·</span>
                                  <span className="inline-flex items-center gap-0.5 tabular-nums">
                                    <Clock className="w-3 h-3" />
                                    {item.durationMinutes}m
                                  </span>
                                  {item.status === 'replaced' && (
                                    <>
                                      <span aria-hidden="true">·</span>
                                      <span className="font-semibold text-amber-700">Replaced</span>
                                    </>
                                  )}
                                </div>

                                <p className="text-xs text-slate-600 leading-relaxed line-clamp-2">
                                  {item.description}
                                </p>

                                {item.distanceFromPrevKm != null && (
                                  <p className="text-[11px] text-blue-700 tabular-nums">
                                    {item.distanceFromPrevKm} km from prev ·{' '}
                                    {item.distanceSource === 'road' ? 'Road (OSRM)' : 'Est. straight-line'}
                                    {item.travelMinutesFromPrev != null
                                      ? ` (~${item.travelMinutesFromPrev} min)`
                                      : ''}
                                  </p>
                                )}
                              </div>
                            </div>

                            <div className="text-right shrink-0 space-y-1">
                              <p className="text-xs font-mono font-bold tabular-nums text-[#0b1f3a]">
                                {item.costInr === 0 ? 'Free' : formatInr(item.costInr)}
                              </p>
                              <p className="text-[10px] text-slate-400">
                                {item.costScope === 'per_person' ? '/person' : 'group'}
                              </p>
                              {!isSkipped && (
                                <div className="flex flex-col items-end gap-0.5 pt-1">
                                  {!item.indoor && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        onQuickReplan(
                                          'weather_replan',
                                          item.dayNumber,
                                          item.id,
                                          `Replace outdoor stop "${item.title}" with indoor alternative`
                                        )
                                      }
                                      className="text-[11px] text-sky-700 hover:underline font-medium cursor-pointer"
                                    >
                                      Indoor swap
                                    </button>
                                  )}
                                  <button
                                    type="button"
                                    onClick={() =>
                                      onQuickReplan(
                                        'time_change',
                                        item.dayNumber,
                                        item.id,
                                        `Skip "${item.title}"`
                                      )
                                    }
                                    className="text-[11px] text-slate-400 hover:text-rose-600 hover:underline cursor-pointer"
                                  >
                                    Skip
                                  </button>
                                </div>
                              )}
                            </div>
                          </div>
                        </div>
                      );
                    })}

                    {ops.length > 0 && (
                      <div className="bg-slate-50/70 px-3.5 py-2.5 grid grid-cols-1 sm:grid-cols-3 gap-2">
                        {ops.map((op) => (
                          <div
                            key={op.id}
                            className="text-[11px] leading-snug"
                          >
                            <span className="font-semibold text-slate-700">{op.slot}</span>
                            <span className="text-slate-400"> · </span>
                            <span className="font-mono text-[#0b1f3a] tabular-nums">
                              {formatInr(op.costInr)}
                            </span>
                            <p className="text-slate-500 truncate">{op.title}</p>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </section>
              );
            })}

          {plan.ragSources.length > 0 && (
            <div className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="text-slate-700 flex items-center gap-1.5">
                <BookOpen className="w-3.5 h-3.5 text-[#1d4ed8]" />
                <strong className="tabular-nums">{plan.ragSources.length}</strong> RAG knowledge chunk(s) cited
              </span>
              <button
                type="button"
                onClick={onOpenRag}
                className="font-semibold text-[#1d4ed8] hover:underline cursor-pointer whitespace-nowrap"
              >
                Inspect RAG Sources →
              </button>
            </div>
          )}
        </div>

        {/* Sticky Live Synced Map */}
        <div
          className={`lg:col-span-6 lg:sticky lg:top-20 space-y-2 ${
            mobilePane === 'list' ? 'hidden lg:block' : 'block'
          }`}
        >
          <SmartItineraryMap
            items={plan.items}
            selectedDay={selectedDay}
            activeItemId={activeStopId}
            onSelectStop={handleSelectFromMap}
            heightClass="h-[460px] lg:h-[540px]"
          />
          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 px-0.5">
            <span>Click any numbered stop or map pin to sync and inspect details.</span>
            <span>{plan.osrmNote}</span>
          </div>
        </div>
      </div>
    </div>
  );
}
