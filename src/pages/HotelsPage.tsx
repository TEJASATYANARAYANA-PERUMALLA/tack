import React, { useState, useMemo } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Building2, Star, Heart, MapPin, SlidersHorizontal } from 'lucide-react';
import { HOTELS } from '../data/demoData';
import type { Hotel } from '../types/travel';
import { formatINR } from '../utils/calculations';
import { useApp } from '../context/AppContext';
import { ImageWithFallback } from '../components/ui/ImageWithFallback';
import { EmptyState } from '../components/ui/EmptyState';

export function HotelsPage() {
  const [params] = useSearchParams();
  const { favoriteIds, toggleFavorite } = useApp();

  const [query, setQuery] = useState(params.get('to') || '');
  const [checkIn, setCheckIn] = useState(params.get('date') || '2027-01-14');
  const [checkOut, setCheckOut] = useState('2027-01-17');
  const [guests, setGuests] = useState(Number(params.get('guests')) || 2);
  const [maxPrice, setMaxPrice] = useState(12000);
  const [minRating, setMinRating] = useState(0);
  const [typeFilter, setTypeFilter] = useState<'All' | Hotel['propertyType']>('All');
  const [selectedFacility, setSelectedFacility] = useState<string>('');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return HOTELS.filter((h) => {
      if (q && !h.name.toLowerCase().includes(q) && !h.city.toLowerCase().includes(q) && !h.locality.toLowerCase().includes(q)) return false;
      if (h.pricePerNightINR > maxPrice) return false;
      if (h.rating < minRating) return false;
      if (typeFilter !== 'All' && h.propertyType !== typeFilter) return false;
      if (selectedFacility && !h.amenities.some((a) => a.toLowerCase().includes(selectedFacility.toLowerCase()))) return false;
      return true;
    });
  }, [query, maxPrice, minRating, typeFilter, selectedFacility]);

  const reset = () => {
    setQuery('');
    setMaxPrice(12000);
    setMinRating(0);
    setTypeFilter('All');
    setSelectedFacility('');
  };

  return (
    <div className="bg-[#f7f9fc] min-h-screen pb-20">
      <div className="bg-[#0b1f3a] text-white py-10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <p className="text-xs text-sky-200 font-medium mb-1">Hotels & Stays · Sample nightly rates in INR</p>
          <h1 className="text-3xl font-bold tracking-tight">Find your stay</h1>

          <div className="mt-6 bg-white rounded-2xl p-5 text-[#0b1f3a] shadow-lg grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div>
              <label className="block text-xs text-slate-500 mb-1">Destination or property</label>
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Jaipur, Goa, Alleppey..."
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-500 mb-1">Check-in</label>
              <input
                type="date"
                value={checkIn}
                onChange={(e) => setCheckIn(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-500 mb-1">Check-out</label>
              <input
                type="date"
                value={checkOut}
                onChange={(e) => setCheckOut(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-500 mb-1">Guests</label>
              <select
                value={guests}
                onChange={(e) => setGuests(Number(e.target.value))}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                {[1, 2, 3, 4, 5, 6].map((n) => (
                  <option key={n} value={n}>{n} Guest(s)</option>
                ))}
              </select>
            </div>
          </div>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-8 grid grid-cols-1 lg:grid-cols-12 gap-8">
        <aside className="lg:col-span-3">
          <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-5 lg:sticky lg:top-22">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-[#0b1f3a] inline-flex items-center gap-2">
                <SlidersHorizontal className="w-4 h-4" /> Filters
              </h2>
              <button type="button" onClick={reset} className="text-xs text-[#1d4ed8] hover:underline cursor-pointer">
                Reset
              </button>
            </div>

            <div>
              <div className="flex justify-between text-xs mb-1.5">
                <span className="text-slate-600">Max per night</span>
                <span className="font-mono font-semibold text-[#0b1f3a]">{formatINR(maxPrice)}</span>
              </div>
              <input
                type="range"
                min={3500}
                max={12000}
                step={500}
                value={maxPrice}
                onChange={(e) => setMaxPrice(Number(e.target.value))}
                className="w-full accent-[#1d4ed8]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1.5">Accommodation type</label>
              <select
                value={typeFilter}
                onChange={(e) => setTypeFilter(e.target.value as 'All' | Hotel['propertyType'])}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                <option value="All">All types</option>
                <option value="Hotel">Hotel</option>
                <option value="Resort">Resort</option>
                <option value="Boutique Stay">Boutique Stay</option>
                <option value="Villa">Villa</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1.5">Minimum guest rating</label>
              <select
                value={minRating}
                onChange={(e) => setMinRating(Number(e.target.value))}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                <option value={0}>Any rating</option>
                <option value={4.5}>4.5+ Excellent</option>
                <option value={4.8}>4.8+ Exceptional</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1.5">Facility</label>
              <div className="flex flex-wrap gap-1.5">
                {['Pool', 'Breakfast', 'Spa', 'Free Wi-Fi', 'Beach'].map((fac) => (
                  <button
                    key={fac}
                    type="button"
                    onClick={() => setSelectedFacility((prev) => (prev === fac ? '' : fac))}
                    className={`px-2.5 py-1 text-xs rounded-md border transition-colors cursor-pointer ${
                      selectedFacility === fac
                        ? 'bg-[#0b1f3a] text-white border-[#0b1f3a]'
                        : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    {fac}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </aside>

        <div className="lg:col-span-9 space-y-4">
          <p className="text-sm text-slate-600">
            Showing <strong className="text-[#0b1f3a] tabular-nums">{filtered.length}</strong> sample stay(s)
          </p>

          {filtered.length === 0 ? (
            <EmptyState
              title="No matching stays found"
              description="Adjust your price range, rating, or facility filters to view available demo properties."
              actionLabel="Reset filters"
              onAction={reset}
              icon={<Building2 className="w-6 h-6" />}
            />
          ) : (
            <div className="space-y-4">
              {filtered.map((hotel) => {
                const isFav = favoriteIds.includes(hotel.id);
                return (
                  <article
                    key={hotel.id}
                    className="bg-white rounded-2xl border border-slate-200 overflow-hidden hover:shadow-md transition-shadow grid grid-cols-1 md:grid-cols-12"
                  >
                    <div className="md:col-span-4 relative aspect-[4/3] md:aspect-auto bg-slate-100">
                      <Link to={`/hotels/${hotel.id}`} className="block w-full h-full">
                        <ImageWithFallback src={hotel.image} alt={hotel.name} className="w-full h-full object-cover" />
                      </Link>
                      <button
                        type="button"
                        onClick={() => toggleFavorite(hotel.id, hotel.name)}
                        aria-label={isFav ? `Remove ${hotel.name} from saved` : `Save ${hotel.name}`}
                        className="absolute top-3 right-3 w-8 h-8 rounded-full bg-white/90 flex items-center justify-center shadow-sm cursor-pointer"
                      >
                        <Heart className={`w-4 h-4 ${isFav ? 'fill-red-500 text-red-500' : 'text-slate-600'}`} />
                      </button>
                    </div>
                    <div className="md:col-span-8 p-5 flex flex-col justify-between gap-4">
                      <div>
                        <div className="flex items-start justify-between gap-3">
                          <div>
                            <p className="text-xs text-slate-500">{hotel.propertyType} · {hotel.stars}-star</p>
                            <Link to={`/hotels/${hotel.id}`}>
                              <h2 className="text-xl font-bold text-[#0b1f3a] mt-0.5 hover:text-[#1d4ed8] transition-colors">
                                {hotel.name}
                              </h2>
                            </Link>
                            <p className="text-xs text-slate-500 mt-1 flex items-center gap-1">
                              <MapPin className="w-3.5 h-3.5" /> {hotel.city} · {hotel.locality}
                            </p>
                          </div>
                          <div className="text-right shrink-0">
                            <p className="inline-flex items-center gap-1 text-sm font-bold text-[#0b1f3a] tabular-nums">
                              <Star className="w-4 h-4 fill-amber-400 text-amber-400" /> {hotel.rating}
                            </p>
                            <p className="text-[11px] text-slate-500">{hotel.reviewCount} reviews</p>
                          </div>
                        </div>
                        <p className="text-sm text-slate-600 mt-3 line-clamp-2">{hotel.description}</p>
                        <p className="text-xs text-slate-500 mt-3">{hotel.amenities.slice(0, 5).join(' · ')}</p>
                      </div>

                      <div className="flex items-end justify-between pt-3 border-t border-slate-100">
                        <div>
                          <p className="text-xl font-mono font-bold tabular-nums text-[#0b1f3a]">
                            {formatINR(hotel.pricePerNightINR)}
                          </p>
                          <p className="text-[11px] text-slate-500">
                            + {formatINR(hotel.taxesPerNightINR)} est. tax / night (demo)
                          </p>
                        </div>
                        <Link
                          to={`/hotels/${hotel.id}?checkIn=${checkIn}&checkOut=${checkOut}&guests=${guests}`}
                          className="inline-flex items-center px-4 py-2 text-sm font-medium text-white bg-[#1d4ed8] hover:bg-[#1e40af] rounded-lg transition-colors"
                        >
                          View Rooms
                        </Link>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
