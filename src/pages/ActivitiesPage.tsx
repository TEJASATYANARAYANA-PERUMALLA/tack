import React, { useState, useMemo } from 'react';
import { Clock, Star, Heart, Check, MapPin } from 'lucide-react';
import { ACTIVITIES } from '../data/demoData';
import type { Activity } from '../types/travel';
import { formatINR } from '../utils/calculations';
import { useApp } from '../context/AppContext';
import { ImageWithFallback } from '../components/ui/ImageWithFallback';
import { Button } from '../components/ui/Button';
import { Modal } from '../components/ui/Modal';
import { TripMateMap } from '../components/maps/TripMateMap';

const ACT_CATS: Array<'All' | Activity['category']> = ['All', 'Adventure', 'Cultural', 'Family', 'Food & Drink', 'Nature'];

export function ActivitiesPage() {
  const { favoriteIds, toggleFavorite, addBooking, user } = useApp();
  const [category, setCategory] = useState<'All' | Activity['category']>('All');
  const [mapActivity, setMapActivity] = useState<Activity | null>(null);

  const filtered = useMemo(
    () => ACTIVITIES.filter((a) => category === 'All' || a.category === category),
    [category]
  );

  return (
    <div className="bg-[#f7f9fc] min-h-screen pb-20">
      <div className="bg-white border-b border-slate-200 py-12">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <p className="text-sm font-medium text-[#1d4ed8]">Activities & Experiences · Sample catalog</p>
          <h1 className="text-3xl sm:text-4xl font-bold text-[#0b1f3a] tracking-tight mt-1">
            Curated things to do
          </h1>
          <div className="mt-6 flex flex-wrap gap-1.5">
            {ACT_CATS.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCategory(cat)}
                className={`px-4 py-2 text-sm font-medium rounded-lg transition-colors cursor-pointer ${
                  category === cat ? 'bg-[#0b1f3a] text-white' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-10 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {filtered.map((act) => {
          const isFav = favoriteIds.includes(act.id);
          return (
            <article key={act.id} className="bg-white rounded-2xl border border-slate-200 overflow-hidden flex flex-col hover:shadow-md transition-shadow">
              <div className="relative aspect-[4/3] bg-slate-100">
                <ImageWithFallback src={act.image} alt={act.title} className="w-full h-full object-cover" />
                <button
                  type="button"
                  onClick={() => toggleFavorite(act.id, act.title)}
                  aria-label={isFav ? `Remove ${act.title} from saved` : `Save ${act.title}`}
                  className="absolute top-3 right-3 w-8 h-8 rounded-full bg-white/90 flex items-center justify-center shadow-sm cursor-pointer"
                >
                  <Heart className={`w-4 h-4 ${isFav ? 'fill-red-500 text-red-500' : 'text-slate-600'}`} />
                </button>
              </div>
              <div className="p-5 flex-1 flex flex-col">
                <p className="text-xs text-slate-500">{act.category} · {act.destinationName} · Best: {act.bestTime}</p>
                <h2 className="text-lg font-bold text-[#0b1f3a] mt-1">{act.title}</h2>
                <p className="text-sm text-slate-600 mt-1.5 flex-1">{act.description}</p>
                <p className="text-xs text-slate-500 mt-3">{act.highlights.join(' · ')}</p>
                <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
                  <div>
                    <p className="text-base font-mono font-bold tabular-nums text-[#0b1f3a]">{formatINR(act.priceINR)}</p>
                    <p className="text-[11px] text-slate-500 flex items-center gap-2">
                      <span className="inline-flex items-center gap-0.5"><Clock className="w-3 h-3" /> {act.durationHours}h</span>
                      <span className="inline-flex items-center gap-0.5"><Star className="w-3 h-3 fill-amber-400 text-amber-400" /> {act.rating}</span>
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setMapActivity(act)}
                      aria-label={`View ${act.title} on map`}
                      className="inline-flex items-center gap-1 px-2.5 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors cursor-pointer"
                    >
                      <MapPin className="w-3.5 h-3.5 text-[#1d4ed8]" /> Map
                    </button>
                    <Button
                      size="sm"
                      onClick={() =>
                        addBooking({
                          type: 'Activity',
                          title: act.title,
                          subtitle: `${act.destinationName} · ${act.durationHours} hours`,
                          travelDate: '2027-01-15',
                          travelers: 2,
                          totalAmountINR: act.priceINR * 2,
                          status: 'Pending',
                          provider: 'Local Experience Partner (Demo)',
                          customerName: user?.name || 'Guest Traveler',
                          details: { Category: act.category, BestTime: act.bestTime },
                        })
                      }
                    >
                      <Check className="w-3.5 h-3.5" /> Add Demo
                    </Button>
                  </div>
                </div>
              </div>
            </article>
          );
        })}
      </div>

      <Modal
        open={Boolean(mapActivity)}
        onClose={() => setMapActivity(null)}
        title={mapActivity ? `${mapActivity.title} · ${mapActivity.destinationName}` : 'Activity Map'}
        maxWidthClass="max-w-3xl"
      >
        {mapActivity && (
          <TripMateMap
            title={mapActivity.destinationName}
            stops={[
              {
                id: mapActivity.id,
                query: `${mapActivity.title}, ${mapActivity.destinationName}`,
                label: mapActivity.title,
                category: 'attraction',
                sublabel: `${mapActivity.category} · ${mapActivity.durationHours}h`,
                costLabel: formatINR(mapActivity.priceINR),
              },
            ]}
            fallbackPins={[
              {
                id: mapActivity.id,
                label: mapActivity.title,
                sublabel: mapActivity.destinationName,
                x: 50,
                y: 48,
                costLabel: formatINR(mapActivity.priceINR),
              },
            ]}
            heightClass="h-[360px]"
            enableNearbyDiscovery
            autoComputeRoute={false}
          />
        )}
      </Modal>
    </div>
  );
}
