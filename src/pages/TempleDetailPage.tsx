import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Compass,
  ExternalLink,
  Film,
  MapPin,
  Plane,
  Play,
  TrainFront,
  Calendar,
  Landmark,
} from 'lucide-react';
import { apiClient } from '../services/apiClient';
import { TripMateMap } from '../components/maps/TripMateMap';
import { WeatherCard } from '../components/weather/WeatherCard';
import { VideoPlayerModal, type PlayableVideoItem } from '../components/videos/VideoPlayerModal';

type DetailPayload = Awaited<ReturnType<typeof apiClient.getTempleOrSacredDetail>>;
type VideoPayload = Awaited<ReturnType<typeof apiClient.getTempleVideos>>;

export function TempleDetailPage() {
  const { slug = '' } = useParams();
  const navigate = useNavigate();

  const [detail, setDetail] = useState<DetailPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [videoCategory, setVideoCategory] = useState('temple-overview');
  const [videoData, setVideoData] = useState<VideoPayload | null>(null);
  const [videoLoading, setVideoLoading] = useState(false);
  const [playingVideo, setPlayingVideo] = useState<PlayableVideoItem | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    apiClient
      .getTempleOrSacredDetail(slug)
      .then((res) => {
        if (active) setDetail(res);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : 'Unable to load temple details.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [slug]);

  useEffect(() => {
    if (!slug) return;
    let active = true;
    setVideoLoading(true);
    apiClient
      .getTempleVideos(slug, videoCategory)
      .then((res) => {
        if (active) setVideoData(res);
      })
      .catch(() => {
        if (active) setVideoData(null);
      })
      .finally(() => {
        if (active) setVideoLoading(false);
      });
    return () => {
      active = false;
    };
  }, [slug, videoCategory]);

  if (loading) {
    return (
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-5">
        <div className="h-10 w-32 bg-slate-200 rounded-xl animate-pulse" />
        <div className="h-56 bg-slate-200 rounded-3xl animate-pulse" />
        <div className="h-72 bg-slate-200 rounded-2xl animate-pulse" />
      </div>
    );
  }

  if (error || !detail) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-12 text-center space-y-4">
        <h1 className="text-xl font-bold text-[#0b1f3a]">Temple or sacred site not found</h1>
        <p className="text-sm text-slate-600">{error || 'This link may be outdated.'}</p>
        <Link
          to="/temples"
          className="inline-flex items-center gap-2 min-h-[44px] px-4 py-2 rounded-xl bg-[#1d4ed8] text-white text-sm font-semibold"
        >
          <ArrowLeft className="w-4 h-4" /> Back to Temples of India
        </Link>
      </div>
    );
  }

  const { item, stateInfo, relatedInState, videoCategories } = detail;
  const mapsDirectionsUrl = `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(`${item.lat},${item.lng}`)}`;

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-10 space-y-8">
      {/* Top Back Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => (window.history.length > 1 ? navigate(-1) : navigate('/temples'))}
          className="inline-flex items-center gap-1.5 min-h-[44px] px-3.5 py-2 rounded-xl bg-white border border-slate-200 text-sm font-semibold text-[#0b1f3a] hover:bg-slate-50 cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" /> Back
        </button>
        <Link
          to={`/temples?state=${encodeURIComponent(item.stateCode)}`}
          className="text-sm font-semibold text-[#1d4ed8] hover:underline"
        >
          More in {item.stateName}
        </Link>
      </div>

      {/* Hero Info Card */}
      <section className="rounded-3xl bg-[#0b1f3a] text-white p-6 sm:p-10 space-y-5">
        <div className="space-y-2">
          <p className="text-xs font-semibold uppercase tracking-widest text-blue-200 flex items-center gap-1.5">
            <Landmark className="w-3.5 h-3.5" />
            {item.heritageLabel} · {item.stateName}
          </p>
          <h1
            className="text-2xl sm:text-4xl font-extrabold tracking-tight"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            {item.name}
          </h1>
          <p className="text-sm text-blue-100/90 flex flex-wrap items-center gap-x-3 gap-y-1">
            <span className="inline-flex items-center gap-1">
              <MapPin className="w-4 h-4" /> {item.city}, {item.district}, {item.stateName}
            </span>
            {item.aliases.length > 0 && (
              <span className="text-blue-200/80">Also known as: {item.aliases.join(', ')}</span>
            )}
          </p>
        </div>

        <p className="text-sm sm:text-base text-blue-50/95 leading-relaxed max-w-3xl">
          {item.shortIntro}
        </p>

        <div className="flex flex-wrap gap-2.5 pt-2">
          <Link
            to={`/planner?destination=${encodeURIComponent(`${item.city}, ${item.stateName}`)}`}
            className="inline-flex items-center gap-1.5 min-h-[44px] px-4 py-2 rounded-xl bg-[#1d4ed8] hover:bg-blue-600 text-white text-sm font-semibold transition-colors"
          >
            <Compass className="w-4 h-4" /> Plan Pilgrimage Trip
          </Link>
          <a
            href={mapsDirectionsUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 min-h-[44px] px-4 py-2 rounded-xl bg-white/15 hover:bg-white/25 text-white text-sm font-semibold border border-white/20 transition-colors"
          >
            Get Directions <ExternalLink className="w-3.5 h-3.5" />
          </a>
          {item.officialWebsiteUrl && (
            <a
              href={item.officialWebsiteUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 min-h-[44px] px-4 py-2 rounded-xl bg-white text-[#0b1f3a] hover:bg-blue-50 text-sm font-semibold transition-colors"
            >
              Official Trust Site <ExternalLink className="w-3.5 h-3.5" />
            </a>
          )}
        </div>
      </section>

      {/* Main Details Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 space-y-6">
          <article className="bg-white rounded-2xl border border-slate-200 p-6 space-y-5">
            <div>
              <h2 className="text-lg font-bold text-[#0b1f3a]">History & Heritage</h2>
              <p className="text-sm text-slate-600 leading-relaxed mt-2">
                {item.history || 'Refer to the official tourism source below for detailed archival records.'}
              </p>
            </div>
            {item.architecture && (
              <div className="pt-4 border-t border-slate-100">
                <h2 className="text-lg font-bold text-[#0b1f3a]">Architecture</h2>
                <p className="text-sm text-slate-600 leading-relaxed mt-2">{item.architecture}</p>
              </div>
            )}
            <div className="pt-4 border-t border-slate-100">
              <p className="text-xs text-slate-500">
                Visitor timings, darshan queues, and dress guidelines change seasonally — confirm directly on{' '}
                {item.officialWebsiteUrl ? (
                  <a href={item.officialWebsiteUrl} target="_blank" rel="noopener noreferrer" className="text-[#1d4ed8] underline">
                    the official temple website
                  </a>
                ) : (
                  <a href={item.tourismSourceUrl} target="_blank" rel="noopener noreferrer" className="text-[#1d4ed8] underline">
                    {item.tourismSourceName}
                  </a>
                )}
                . We do not publish unverified ticket prices or timings.
              </p>
            </div>
          </article>

          <WeatherCard
            lat={item.lat}
            lng={item.lng}
            locationName={item.city || item.name}
            admin1={item.stateName}
            country="India"
            heading="Live Local Weather"
            variant="compact"
          />

          {/* Interactive Google Map */}
          <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between gap-2">
              <h2 className="text-base font-bold text-[#0b1f3a]">Location & Interactive Map</h2>
              <span className="text-xs text-slate-500 font-mono tabular-nums">
                {item.lat.toFixed(4)}° N, {item.lng.toFixed(4)}° E
              </span>
            </div>
            <TripMateMap
              title={item.name}
              stops={[
                {
                  id: item.slug,
                  query: `${item.name} ${item.city} ${item.stateName} India`,
                  label: item.name,
                  category: 'attraction',
                  sublabel: `${item.city}, ${item.stateName}`,
                },
              ]}
              heightClass="h-[360px]"
              enableNearbyDiscovery={true}
            />
          </div>
        </div>

        {/* Right Fact Sidebar */}
        <aside className="space-y-4">
          <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
            <h2 className="text-sm font-bold uppercase tracking-wide text-[#0b1f3a]">Quick Facts</h2>
            <dl className="space-y-3 text-sm">
              <div>
                <dt className="text-xs text-slate-500">Deity / Tradition</dt>
                <dd className="font-semibold text-[#0b1f3a] mt-0.5">{item.deity || item.tradition}</dd>
              </div>
              {item.bestSeason && (
                <div>
                  <dt className="text-xs text-slate-500 flex items-center gap-1">
                    <Calendar className="w-3.5 h-3.5" /> Best Season
                  </dt>
                  <dd className="font-medium text-slate-800 mt-0.5">{item.bestSeason}</dd>
                </div>
              )}
              {item.festivalsJson.length > 0 && (
                <div>
                  <dt className="text-xs text-slate-500">Major Festivals</dt>
                  <dd className="text-slate-700 mt-0.5">{item.festivalsJson.join(' · ')}</dd>
                </div>
              )}
              {item.pilgrimageCircuitsJson.length > 0 && (
                <div>
                  <dt className="text-xs text-slate-500">Pilgrimage Circuits</dt>
                  <dd className="text-slate-700 mt-0.5">{item.pilgrimageCircuitsJson.join(' · ')}</dd>
                </div>
              )}
              {item.nearestAirport && (
                <div>
                  <dt className="text-xs text-slate-500 flex items-center gap-1">
                    <Plane className="w-3.5 h-3.5" /> Nearest Airport
                  </dt>
                  <dd className="text-slate-700 mt-0.5">{item.nearestAirport}</dd>
                </div>
              )}
              {item.nearestRailway && (
                <div>
                  <dt className="text-xs text-slate-500 flex items-center gap-1">
                    <TrainFront className="w-3.5 h-3.5" /> Nearest Railway
                  </dt>
                  <dd className="text-slate-700 mt-0.5">{item.nearestRailway}</dd>
                </div>
              )}
            </dl>
            <div className="pt-3 border-t border-slate-100 space-y-2">
              <a
                href={item.tourismSourceUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center justify-between text-xs font-semibold text-[#1d4ed8] hover:underline"
              >
                <span>Source: {item.tourismSourceName}</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
              {stateInfo && (
                <a
                  href={stateInfo.tourismPortalUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center justify-between text-xs font-medium text-slate-600 hover:text-[#0b1f3a]"
                >
                  <span>{stateInfo.tourismBoardName}</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              )}
            </div>
          </div>

          {item.nearbyAttractionsJson.length > 0 && (
            <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-2.5">
              <h2 className="text-sm font-bold uppercase tracking-wide text-[#0b1f3a]">Nearby Attractions</h2>
              <ul className="space-y-1.5 text-sm text-slate-700">
                {item.nearbyAttractionsJson.map((n) => (
                  <li key={n} className="flex items-center gap-2">
                    <span className="w-1.5 h-1.5 rounded-full bg-[#1d4ed8] shrink-0" />
                    <span>{n}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {relatedInState.length > 0 && (
            <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-2.5">
              <h2 className="text-sm font-bold uppercase tracking-wide text-[#0b1f3a]">
                Also in {item.stateName}
              </h2>
              <div className="space-y-2">
                {relatedInState.map((r) => (
                  <Link
                    key={r.slug}
                    to={`/temples/${encodeURIComponent(r.slug)}`}
                    className="block p-2.5 rounded-xl bg-slate-50 hover:bg-blue-50 transition-colors"
                  >
                    <p className="text-xs font-bold text-[#0b1f3a]">{r.name}</p>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      {r.city} · {r.deity}
                    </p>
                  </Link>
                ))}
              </div>
            </div>
          )}
        </aside>
      </div>

      {/* Auto-Discovered Videos Section */}
      <section className="bg-white rounded-3xl border border-slate-200 p-6 sm:p-8 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-xl font-bold text-[#0b1f3a] flex items-center gap-2">
              <Film className="w-5 h-5 text-[#1d4ed8]" /> Videos & Virtual Guides
            </h2>
            <p className="text-xs sm:text-sm text-slate-600 mt-1">
              {videoData?.youtubeApiConfigured
                ? 'Live YouTube Data API v3 results paired with verified HD travel guides.'
                : 'Showing live-verified HD/4K videos plus direct YouTube search link (live YouTube Data API key not configured on server).'}
            </p>
          </div>
          {videoData?.youtubeSearchUrl && (
            <a
              href={videoData.youtubeSearchUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 py-2 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-semibold text-[#0b1f3a]"
            >
              Search on YouTube <ExternalLink className="w-3.5 h-3.5" />
            </a>
          )}
        </div>

        {/* 10 Temple Video Categories */}
        <div className="flex items-center gap-2 overflow-x-auto pb-1">
          {videoCategories.map((cat) => (
            <button
              key={cat.slug}
              type="button"
              onClick={() => setVideoCategory(cat.slug)}
              className={`min-h-[38px] px-3.5 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                videoCategory === cat.slug
                  ? 'bg-[#1d4ed8] text-white'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              {cat.label}
            </button>
          ))}
        </div>

        {videoLoading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {[1, 2, 3].map((i) => (
              <div key={i} className="aspect-video rounded-2xl bg-slate-200 animate-pulse" />
            ))}
          </div>
        ) : videoData && videoData.videos.length > 0 ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {videoData.videos.map((v) => (
              <button
                key={v.id}
                type="button"
                onClick={() => setPlayingVideo(v)}
                className="group text-left rounded-2xl border border-slate-200 overflow-hidden bg-white hover:border-[#1d4ed8]/50 hover:shadow-md transition-all cursor-pointer flex flex-col"
              >
                <div className="relative aspect-video bg-slate-900 overflow-hidden">
                  {v.thumbnailUrl && (
                    <img
                      src={v.thumbnailUrl}
                      alt={v.title}
                      loading="lazy"
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                    />
                  )}
                  <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/15 to-transparent flex items-center justify-center">
                    <span className="w-12 h-12 rounded-full bg-white/95 text-[#0b1f3a] flex items-center justify-center shadow-lg group-hover:scale-110 transition-transform">
                      <Play className="w-5 h-5 fill-[#0b1f3a] ml-0.5" />
                    </span>
                  </div>
                </div>
                <div className="p-3.5 space-y-1 flex-1">
                  <h3 className="text-sm font-bold text-[#0b1f3a] line-clamp-2 group-hover:text-[#1d4ed8]">
                    {v.title}
                  </h3>
                  <p className="text-xs text-slate-500">
                    {v.channelName}
                    {v.duration ? ` · ${v.duration}` : ''}
                  </p>
                </div>
              </button>
            ))}
          </div>
        ) : (
          <div className="rounded-2xl bg-slate-50 border border-slate-200 p-6 text-center space-y-3">
            <p className="text-sm text-slate-700">
              No embedded HD video is cached yet for <strong>{item.name}</strong>.
            </p>
            {videoData?.youtubeSearchUrl && (
              <a
                href={videoData.youtubeSearchUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 min-h-[44px] px-4 py-2 rounded-xl bg-[#1d4ed8] text-white text-sm font-semibold hover:bg-[#1e40af]"
              >
                Open “{videoData.generatedQuery}” on YouTube <ExternalLink className="w-4 h-4" />
              </a>
            )}
          </div>
        )}
      </section>

      <VideoPlayerModal
        video={playingVideo}
        onClose={() => setPlayingVideo(null)}
        returnLabel="Return to Temple Details"
      />
    </div>
  );
}
