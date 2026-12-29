import React from 'react';
import { useParams, Link, useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowLeft, Heart, Utensils, MapPin, Compass, Star, Globe, ExternalLink, ShieldAlert, Film } from 'lucide-react';
import { DESTINATIONS, HOTELS, ACTIVITIES } from '../data/demoData';
import { INDIA_DESTINATION_CATALOG, getCatalogImage } from '../data/indiaCatalog';
import { findTravelInfoByQuery } from '../data/travelInfo';
import { formatINR } from '../utils/calculations';
import { useApp } from '../context/AppContext';
import { ImageWithFallback } from '../components/ui/ImageWithFallback';
import { Button } from '../components/ui/Button';
import { TripMateMap } from '../components/maps/TripMateMap';
import { DestinationVideoExplorer } from '../components/videos/DestinationVideoExplorer';
import { WeatherCard } from '../components/weather/WeatherCard';

export function DestinationDetailPage() {
  const { id } = useParams();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { favoriteIds, toggleFavorite } = useApp();

  const demoMatch = DESTINATIONS.find((d) => d.id === id);
  const catalogMatch = !demoMatch
    ? INDIA_DESTINATION_CATALOG.find((c) => c.slug === id)
    : undefined;
  const fallbackName = searchParams.get('q')?.trim() || (id ? id.replace(/-/g, ' ') : 'Jaipur');

  const dest = demoMatch
    ? demoMatch
    : catalogMatch
      ? {
          id: catalogMatch.slug,
          name: catalogMatch.name,
          stateOrCountry: `${catalogMatch.district}, ${catalogMatch.stateName}`,
          region: catalogMatch.stateName,
          country: 'India',
          countryCode: 'IN',
          tagline: catalogMatch.summary,
          description: catalogMatch.summary,
          image: getCatalogImage(catalogMatch),
          avgDailyBudgetINR: catalogMatch.avgDailyBudgetINR,
          bestTimeToVisit: catalogMatch.bestTime,
          idealDurationDays: 3,
          rating: 4.5,
          reviewCount: 0,
          highlights: catalogMatch.categories,
          attractions: [
            {
              name: `${catalogMatch.name} Town Center`,
              type: catalogMatch.categories[0] || 'Sightseeing',
              duration: '2–3 hrs',
              entryFeeINR: 0,
            },
          ],
          restaurants: [],
          mapCenter: { lat: catalogMatch.lat, lng: catalogMatch.lng },
        }
      : {
          ...DESTINATIONS[0],
          id: id || 'custom-destination',
          name: fallbackName,
          stateOrCountry: 'Global Destination',
          region: 'Dynamic Lookup',
          description: `Explore live maps, nearby attractions, and verified travel videos for ${fallbackName}.`,
        };

  const isFav = favoriteIds.includes(dest.id);
  const localHotels = HOTELS.filter((h) => h.destinationId === dest.id);
  const localActivities = ACTIVITIES.filter((a) => a.destinationId === dest.id);
  const travelInfo = findTravelInfoByQuery(dest.countryCode || dest.country || dest.name);

  const mapPins = dest.attractions.map((a, idx) => ({
    id: `da-${idx}`,
    label: a.name,
    sublabel: `${a.type} · ${a.duration}`,
    x: 24 + ((idx * 19) % 58),
    y: 25 + ((idx * 17) % 52),
    costLabel: a.entryFeeINR > 0 ? formatINR(a.entryFeeINR) : 'Free entry',
  }));

  const mapStops = [
    ...dest.attractions.map((a, idx) => ({
      id: `da-${idx}`,
      query: `${a.name}, ${dest.name}`,
      label: a.name,
      category: 'attraction' as const,
      sublabel: `${a.type} · ${a.duration}`,
      costLabel: a.entryFeeINR > 0 ? formatINR(a.entryFeeINR) : 'Free entry',
    })),
    ...dest.restaurants.slice(0, 2).map((r, idx) => ({
      id: `dr-${idx}`,
      query: `${r.name}, ${dest.name}`,
      label: r.name,
      category: 'restaurant' as const,
      sublabel: r.cuisine,
      costLabel: `~${formatINR(r.avgCostINR)}/ea`,
    })),
    ...localHotels.slice(0, 1).map((h) => ({
      id: `dh-${h.id}`,
      query: `${h.name}, ${h.city}`,
      label: h.name,
      category: 'hotel' as const,
      sublabel: `${h.propertyType} · ${h.locality}`,
      costLabel: `${formatINR(h.pricePerNightINR)}/nt`,
    })),
  ];

  return (
    <div className="bg-[#f7f9fc] min-h-screen pb-20">
      <div className="relative h-[340px] flex items-end bg-[#0b1f3a]">
        <ImageWithFallback src={dest.image} alt={dest.name} className="absolute inset-0 w-full h-full object-cover" />
        <div className="absolute inset-0 bg-gradient-to-t from-[#061326]/90 via-[#061326]/40 to-transparent" />
        <div className="relative z-10 max-w-7xl mx-auto w-full px-4 sm:px-6 lg:px-8 pb-8 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <Link to="/explore" className="inline-flex items-center gap-1.5 text-xs text-sky-200 hover:text-white mb-2">
              <ArrowLeft className="w-3.5 h-3.5" /> All destinations
            </Link>
            <h1 className="text-3xl sm:text-5xl font-bold text-white tracking-tight">{dest.name}</h1>
            <p className="text-sm text-slate-200 mt-1.5">
              {dest.stateOrCountry} · {dest.region} · Best time: {dest.bestTimeToVisit} · Rated {dest.rating}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <Button variant="outline" size="sm" onClick={() => toggleFavorite(dest.id, dest.name)}>
              <Heart className={`w-4 h-4 ${isFav ? 'fill-red-500 text-red-500' : ''}`} />
              {isFav ? 'Saved' : 'Save'}
            </Button>
            <Button variant="outline" size="sm" onClick={() => navigate(`/videos?q=${encodeURIComponent(dest.name)}`)}>
              <Film className="w-4 h-4" /> Videos
            </Button>
            <Button size="sm" onClick={() => navigate(`/planner?destination=${encodeURIComponent(dest.name)}`)}>
              <Compass className="w-4 h-4" /> Plan Trip Here
            </Button>
          </div>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-10 grid grid-cols-1 lg:grid-cols-12 gap-8">
        <div className="lg:col-span-8 space-y-8">
          <section className="bg-white rounded-2xl border border-slate-200 p-6">
            <h2 className="text-xl font-bold text-[#0b1f3a] mb-2">Overview</h2>
            <p className="text-sm text-slate-600 leading-relaxed">{dest.description}</p>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 mt-5 pt-5 border-t border-slate-100 text-sm">
              <div><p className="text-xs text-slate-500">Avg. daily budget</p><p className="font-mono font-bold text-[#0b1f3a] mt-0.5">{formatINR(dest.avgDailyBudgetINR)}</p></div>
              <div><p className="text-xs text-slate-500">Ideal duration</p><p className="font-semibold text-[#0b1f3a] mt-0.5">{dest.idealDurationDays} days</p></div>
              <div><p className="text-xs text-slate-500">Best season</p><p className="font-semibold text-[#0b1f3a] mt-0.5">{dest.bestTimeToVisit}</p></div>
            </div>
          </section>

          <WeatherCard
            lat={catalogMatch?.lat}
            lng={catalogMatch?.lng}
            query={dest.name}
            locationName={dest.name}
            country={dest.country}
            heading="Live Destination Weather"
            variant="full"
          />

          {travelInfo && (
            <section className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-xl font-bold text-[#0b1f3a] inline-flex items-center gap-2">
                  <Globe className="w-5 h-5 text-[#1d4ed8]" /> Travel Essentials · {travelInfo.country}
                </h2>
                <span className="text-[11px] font-medium text-amber-800 bg-amber-50 border border-amber-200 px-2.5 py-0.5 rounded-full">
                  Reference guide · Reviewed {travelInfo.lastReviewed}
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-100">
                  <p className="text-slate-500">Local currency</p>
                  <p className="font-bold text-[#0b1f3a] mt-0.5">{travelInfo.localCurrency}</p>
                </div>
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-100">
                  <p className="text-slate-500">Timezone</p>
                  <p className="font-semibold text-[#0b1f3a] mt-0.5">{travelInfo.timezone}</p>
                </div>
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-100">
                  <p className="text-slate-500">Languages</p>
                  <p className="font-semibold text-[#0b1f3a] mt-0.5">{travelInfo.primaryLanguages.join(', ')}</p>
                </div>
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-100">
                  <p className="text-slate-500">Emergency contacts</p>
                  <p className="font-semibold text-[#0b1f3a] mt-0.5">{travelInfo.emergencyContacts}</p>
                </div>
              </div>
              <div className="space-y-2.5 text-sm text-slate-600">
                <p><strong className="text-[#0b1f3a]">Visa &amp; Entry:</strong> {travelInfo.visaGuidance}</p>
                <p><strong className="text-[#0b1f3a]">Passport Validity:</strong> {travelInfo.passportValidity}</p>
                <p><strong className="text-[#0b1f3a]">Local Transit:</strong> {travelInfo.localTransitSummary}</p>
                <p><strong className="text-[#0b1f3a]">Weather Overview:</strong> {travelInfo.weatherOverview}</p>
                <p><strong className="text-[#0b1f3a]">Customs &amp; Etiquette:</strong> {travelInfo.customsAndEtiquette}</p>
              </div>
              <div className="p-3.5 rounded-xl bg-[#eff6ff]/70 border border-blue-100 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-slate-700">
                <span className="inline-flex items-start gap-2">
                  <ShieldAlert className="w-4 h-4 text-[#1d4ed8] shrink-0 mt-0.5" />
                  <span>
                    Verify current entry rules before booking — YatraSaathi AI does not guarantee visa approval. Official source: <strong>{travelInfo.officialSourceName}</strong>.
                  </span>
                </span>
                <a
                  href={travelInfo.officialSourceUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 font-semibold text-[#1d4ed8] hover:underline shrink-0"
                >
                  Official portal <ExternalLink className="w-3 h-3" />
                </a>
              </div>
            </section>
          )}

          <section className="bg-white rounded-2xl border border-slate-200 p-6">
            <h2 className="text-xl font-bold text-[#0b1f3a] mb-4">Top attractions (sample guide)</h2>
            <div className="divide-y divide-slate-100">
              {dest.attractions.map((a) => (
                <div key={a.name} className="py-3.5 flex items-center justify-between gap-4">
                  <div>
                    <p className="text-sm font-semibold text-[#0b1f3a] flex items-center gap-2">
                      <MapPin className="w-4 h-4 text-[#1d4ed8]" /> {a.name}
                    </p>
                    <p className="text-xs text-slate-500 mt-0.5 pl-6">{a.type} · Typical visit {a.duration}</p>
                  </div>
                  <span className="text-sm font-mono tabular-nums text-slate-700 shrink-0">
                    {a.entryFeeINR > 0 ? formatINR(a.entryFeeINR) : 'Free'}
                  </span>
                </div>
              ))}
            </div>
          </section>

          <section className="bg-white rounded-2xl border border-slate-200 p-6">
            <h2 className="text-xl font-bold text-[#0b1f3a] mb-4 inline-flex items-center gap-2">
              <Utensils className="w-5 h-5 text-[#1d4ed8]" /> Restaurants & food suggestions
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {dest.restaurants.map((r) => (
                <div key={r.name} className="p-4 rounded-xl bg-slate-50 border border-slate-200/80">
                  <div className="flex justify-between gap-2">
                    <h3 className="text-sm font-bold text-[#0b1f3a]">{r.name}</h3>
                    <span className="text-xs font-mono tabular-nums text-slate-600">{formatINR(r.avgCostINR)}/ea</span>
                  </div>
                  <p className="text-xs text-slate-500 mt-0.5">{r.cuisine}</p>
                  <p className="text-xs text-slate-700 mt-2">Must try: {r.specialty}</p>
                </div>
              ))}
            </div>
          </section>

          <TripMateMap
            title={`${dest.name} Key Stops & Nearby`}
            stops={mapStops}
            fallbackPins={mapPins}
            enableRouting
            enableNearbyDiscovery
            autoComputeRoute={false}
          />

          <div className="bg-white rounded-2xl border border-slate-200 p-6">
            <DestinationVideoExplorer
              destination={dest.name}
              heading={`${dest.name} Travel Videos`}
            />
          </div>
        </div>

        <aside className="lg:col-span-4 space-y-6">
          <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
            <h3 className="text-base font-bold text-[#0b1f3a]">Recommended stays</h3>
            {localHotels.length > 0 ? (
              localHotels.map((h) => (
                <Link key={h.id} to={`/hotels/${h.id}`} className="flex gap-3 group">
                  <div className="w-20 h-16 rounded-lg overflow-hidden shrink-0 bg-slate-100">
                    <ImageWithFallback src={h.image} alt={h.name} className="w-full h-full object-cover" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-[#0b1f3a] truncate group-hover:text-[#1d4ed8]">{h.name}</p>
                    <p className="text-xs text-slate-500 flex items-center gap-1 mt-0.5">
                      <Star className="w-3 h-3 fill-amber-400 text-amber-400" /> {h.rating} · {h.propertyType}
                    </p>
                    <p className="text-xs font-mono font-semibold text-[#0b1f3a] mt-1">{formatINR(h.pricePerNightINR)}/nt</p>
                  </div>
                </Link>
              ))
            ) : (
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200/80 space-y-2.5">
                <p className="text-xs text-slate-600 leading-relaxed">
                  No sample partner stays are pre-loaded for {dest.name} yet. Use <strong className="text-[#0b1f3a]">Nearby → Hotels</strong> on the map to discover live places nearby.
                </p>
                <Link to="/hotels" className="inline-block text-xs font-semibold text-[#1d4ed8] hover:underline">
                  Browse all sample stays →
                </Link>
              </div>
            )}
          </div>

          {localActivities.length > 0 && (
            <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
              <h3 className="text-base font-bold text-[#0b1f3a]">Featured experiences</h3>
              {localActivities.map((a) => (
                <div key={a.id} className="p-3 rounded-xl bg-slate-50 border border-slate-100">
                  <p className="text-sm font-semibold text-[#0b1f3a]">{a.title}</p>
                  <p className="text-xs text-slate-500 mt-0.5">{a.category} · {a.durationHours} hrs · {formatINR(a.priceINR)}</p>
                </div>
              ))}
              <Link to="/activities" className="block text-center text-xs font-semibold text-[#1d4ed8] hover:underline pt-1">
                Browse all activities
              </Link>
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
