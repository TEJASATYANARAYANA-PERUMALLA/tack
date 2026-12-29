import { useEffect, useState } from 'react';
import {
  Play,
  ExternalLink,
  ShieldCheck,
  AlertTriangle,
  Film,
  Globe,
  RefreshCw,
  Info,
} from 'lucide-react';
import { apiClient } from '../../services/apiClient';
import {
  VIDEO_CATEGORIES,
  VIDEO_LANGUAGES,
  EXPLICIT_PROVIDER_STATE_LABELS,
  type ExplicitProviderState,
} from '../../data/videoCategories';
import { VideoPlayerModal, type PlayableVideoItem } from './VideoPlayerModal';

interface DestinationVideoExplorerProps {
  destination: string;
  initialCategory?: string;
  compact?: boolean;
  heading?: string;
}

interface ProviderReportItem {
  provider: 'youtube' | 'vimeo' | 'wikimedia_commons' | 'internet_archive' | 'official_tourism';
  name: string;
  status: string;
  cacheHit: boolean;
  resultCount: number;
  message: string;
}

function shortProviderName(provider: string): string {
  switch (provider) {
    case 'wikimedia_commons':
      return 'Wikimedia';
    case 'internet_archive':
      return 'Open Archive';
    case 'official_tourism':
      return 'Official Portals';
    case 'youtube':
      return 'YouTube';
    case 'vimeo':
      return 'Vimeo';
    default:
      return provider;
  }
}

function statusTone(status: string): string {
  switch (status) {
    case 'CONNECTED_AND_TESTED':
      return 'bg-emerald-50 text-emerald-800 border-emerald-200';
    case 'CONFIGURED_NOT_TESTED':
      return 'bg-sky-50 text-sky-800 border-sky-200';
    case 'QUOTA_EXCEEDED':
      return 'bg-amber-50 text-amber-800 border-amber-200';
    case 'NO_VERIFIED_RESULTS':
      return 'bg-slate-50 text-slate-700 border-slate-200';
    case 'PROVIDER_UNAVAILABLE':
      return 'bg-rose-50 text-rose-800 border-rose-200';
    default:
      return 'bg-amber-50 text-amber-900 border-amber-200';
  }
}

export function DestinationVideoExplorer({
  destination,
  initialCategory = 'complete-travel-guide',
  compact = false,
  heading,
}: DestinationVideoExplorerProps) {
  const [category, setCategory] = useState(initialCategory);
  const [language, setLanguage] = useState('en');
  const [providerFilter, setProviderFilter] = useState<
    'all' | 'youtube' | 'vimeo' | 'wikimedia_commons' | 'internet_archive'
  >('all');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [videos, setVideos] = useState<PlayableVideoItem[]>([]);
  const [providers, setProviders] = useState<ProviderReportItem[]>([]);
  const [primaryStatus, setPrimaryStatus] = useState<string>('MISSING_CREDENTIALS');
  const [destMeta, setDestMeta] = useState<{
    name: string;
    stateOrCountry: string;
    officialTourismBoardUrl: string | null;
    officialTourismBoardName: string | null;
  } | null>(null);
  const [activeVideo, setActiveVideo] = useState<PlayableVideoItem | null>(null);
  const [reloadTick, setReloadTick] = useState(0);
  const [failedThumbs, setFailedThumbs] = useState<Set<string>>(() => new Set());

  useEffect(() => {
    const cleanDest = destination.trim();
    if (!cleanDest) return;
    let cancelled = false;
    setLoading(true);
    setError(null);

    apiClient
      .searchDestinationVideos({
        destination: cleanDest,
        category,
        language,
        provider: providerFilter,
      })
      .then((res) => {
        if (cancelled) return;
        setVideos(res.videos);
        setProviders(res.providers);
        setPrimaryStatus(res.primaryStatus);
        setDestMeta({
          name: res.destination.name,
          stateOrCountry: res.destination.stateOrCountry,
          officialTourismBoardUrl: res.destination.officialTourismBoardUrl,
          officialTourismBoardName: res.destination.officialTourismBoardName,
        });
      })
      .catch((err) => {
        if (cancelled) return;
        setError(err instanceof Error ? err.message : 'Unable to load destination videos.');
        setVideos([]);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [destination, category, language, providerFilter, reloadTick]);

  const ytReport = providers.find((p) => p.provider === 'youtube');
  const featuredVideo =
    videos.find((v) => v.thumbnailUrl && v.provider === 'youtube') ??
    videos.find((v) => v.thumbnailUrl && v.provider !== 'internet_archive') ??
    videos[0] ??
    null;
  const gridVideos = featuredVideo ? videos.filter((v) => v.id !== featuredVideo.id) : [];

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-lg sm:text-xl font-bold text-slate-900 flex items-center gap-2">
            <Film className="w-5 h-5 text-indigo-600" />
            {heading ?? `Travel Videos · ${destMeta?.name || destination}`}
          </h2>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
            Verified high-quality 4K &amp; HD travel guides, aerial drone films, and scenic open-licensed clips.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={language}
            onChange={(e) => setLanguage(e.target.value)}
            aria-label="Video language"
            className="text-xs font-medium bg-white border border-slate-200 rounded-lg px-2.5 py-1.5 text-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-500/30"
          >
            {VIDEO_LANGUAGES.map((l) => (
              <option key={l.code} value={l.code}>
                {l.label}
              </option>
            ))}
          </select>

          <select
            value={providerFilter}
            onChange={(e) =>
              setProviderFilter(
                e.target.value as 'all' | 'youtube' | 'vimeo' | 'wikimedia_commons' | 'internet_archive'
              )
            }
            aria-label="Video provider"
            className="text-xs font-medium bg-white border border-slate-200 rounded-lg px-2.5 py-1.5 text-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-500/30"
          >
            <option value="all">Best HD Sources</option>
            <option value="youtube">YouTube (4K / HD)</option>
            <option value="wikimedia_commons">Wikimedia Commons (HD)</option>
            <option value="internet_archive">Internet Archive (Open)</option>
            <option value="vimeo">Vimeo</option>
          </select>

          <button
            type="button"
            onClick={() => setReloadTick((n) => n + 1)}
            className="inline-flex items-center gap-1 text-xs font-medium bg-white border border-slate-200 hover:bg-slate-50 rounded-lg px-2.5 py-1.5 text-slate-700"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </div>
      </div>

      {/* 18 Category Filters */}
      <div className="flex gap-2 overflow-x-auto pb-1.5 no-scrollbar">
        {VIDEO_CATEGORIES.map((c) => {
          const active = c.slug === category;
          return (
            <button
              key={c.slug}
              type="button"
              onClick={() => setCategory(c.slug)}
              className={`shrink-0 text-xs font-medium px-3 py-1.5 rounded-full border transition-colors ${
                active
                  ? 'bg-indigo-600 text-white border-indigo-600 shadow-sm'
                  : 'bg-white text-slate-600 border-slate-200 hover:border-indigo-300 hover:text-indigo-700'
              }`}
            >
              {c.label}
            </button>
          );
        })}
      </div>

      {/* Honest Provider Status Bar */}
      {providers.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 text-[11px]">
          {providers.map((p) => {
            const label =
              EXPLICIT_PROVIDER_STATE_LABELS[p.status as ExplicitProviderState] ?? p.status;
            return (
              <span
                key={p.provider}
                title={p.message}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border font-medium ${statusTone(p.status)}`}
              >
                <span className="font-semibold">{shortProviderName(p.provider)}:</span>
                <span>{label}</span>
                {p.resultCount > 0 && <span className="opacity-75">({p.resultCount})</span>}
              </span>
            );
          })}
          {destMeta?.officialTourismBoardUrl && (
            <a
              href={destMeta.officialTourismBoardUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-indigo-200 bg-indigo-50 text-indigo-800 font-semibold hover:bg-indigo-100"
            >
              <Globe className="w-3 h-3" />
              {destMeta.officialTourismBoardName || 'Official Tourism Board'}
              <ExternalLink className="w-3 h-3" />
            </a>
          )}
        </div>
      )}

      {/* Calm optional tip when open videos are already playing, full notice when zero videos exist */}
      {ytReport && (ytReport.status === 'MISSING_CREDENTIALS' || ytReport.status === 'QUOTA_EXCEEDED') && (
        videos.length > 0 ? (
          <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-[11px] text-slate-600">
            <Info className="w-3.5 h-3.5 text-indigo-500 shrink-0" />
            <span>
              Playing free open-licensed videos now. To also include live YouTube creator guides, add your own{' '}
              <code className="bg-white border border-slate-200 px-1 rounded text-slate-800">YOUTUBE_API_KEY</code> in AI Studio Secrets.
            </span>
          </div>
        ) : (
          <div className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50/80 px-4 py-3 text-xs text-amber-950">
            <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
            <div className="space-y-0.5">
              <p className="font-semibold">
                {ytReport.status === 'MISSING_CREDENTIALS'
                  ? 'YouTube Data API v3: Optional Key Not Added Yet'
                  : 'YouTube Data API v3: Quota Exceeded'}
              </p>
              <p className="text-amber-900/90">
                No free open-licensed videos matched this exact search yet. Try popular hubs like Munnar, Jaipur, Paris, Bali, Tokyo, Goa, or Ladakh — or add your own <code className="bg-white border border-amber-200 px-1 rounded">YOUTUBE_API_KEY</code> in AI Studio Secrets for full YouTube search.
              </p>
            </div>
          </div>
        )
      )}

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-800">
          {error}
        </div>
      )}

      {/* Loading Skeleton */}
      {loading && (
        <div className={`grid gap-4 ${compact ? 'sm:grid-cols-2 lg:grid-cols-3' : 'md:grid-cols-2 lg:grid-cols-3'}`}>
          {[1, 2, 3].map((n) => (
            <div key={n} className="rounded-2xl border border-slate-200 bg-white overflow-hidden animate-pulse">
              <div className="aspect-video bg-slate-200" />
              <div className="p-3.5 space-y-2">
                <div className="h-3.5 bg-slate-200 rounded w-3/4" />
                <div className="h-3 bg-slate-100 rounded w-1/2" />
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Featured + Grid */}
      {!loading && featuredVideo && (
        <div className="space-y-5">
          {!compact && (
            <button
              type="button"
              onClick={() => setActiveVideo(featuredVideo)}
              className="group w-full text-left grid md:grid-cols-5 rounded-2xl overflow-hidden border border-slate-200 bg-white shadow-sm hover:shadow-md transition-shadow"
            >
              <div className="md:col-span-3 relative aspect-video bg-slate-900 overflow-hidden">
                {featuredVideo.thumbnailUrl && !failedThumbs.has(featuredVideo.id) ? (
                  <img
                    src={featuredVideo.thumbnailUrl}
                    alt={featuredVideo.title}
                    className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-300"
                    loading="lazy"
                    onError={() =>
                      setFailedThumbs((prev) => {
                        const next = new Set(prev);
                        next.add(featuredVideo.id);
                        return next;
                      })
                    }
                  />
                ) : (
                  <div className="w-full h-full bg-gradient-to-br from-slate-800 via-indigo-900 to-slate-900 flex flex-col items-center justify-center text-white/90 gap-2 p-4">
                    <Film className="w-10 h-10 opacity-80" />
                    <span className="text-xs font-medium uppercase tracking-wider opacity-80">
                      {featuredVideo.provider === 'wikimedia_commons' ? 'Open-License Video Clip' : 'Featured Video'}
                    </span>
                  </div>
                )}
                <div className="absolute inset-0 bg-gradient-to-t from-black/35 via-transparent to-transparent flex items-center justify-center">
                  <span className="w-14 h-14 rounded-full bg-white/95 text-indigo-700 flex items-center justify-center shadow-xl group-hover:scale-105 transition-transform">
                    <Play className="w-6 h-6 fill-current ml-0.5" />
                  </span>
                </div>
                {featuredVideo.duration && (
                  <span className="absolute bottom-3 right-3 text-[11px] font-bold tracking-wide bg-black/80 text-white px-2.5 py-0.5 rounded-md">
                    {featuredVideo.duration}
                  </span>
                )}
              </div>
              <div className="md:col-span-2 p-5 flex flex-col justify-between gap-3">
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-[11px] font-semibold text-indigo-700 bg-indigo-50 px-2 py-0.5 rounded uppercase">
                      {shortProviderName(featuredVideo.provider)}
                    </span>
                    {(featuredVideo.duration === '4K' || /4k/i.test(featuredVideo.title)) && (
                      <span className="text-[11px] font-bold text-slate-900 bg-amber-100 border border-amber-200 px-2 py-0.5 rounded uppercase">
                        4K Ultra HD
                      </span>
                    )}
                    {featuredVideo.isOfficialVerified && (
                      <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded">
                        <ShieldCheck className="w-3 h-3" /> Official Verified
                      </span>
                    )}
                  </div>
                  <h3 className="text-base sm:text-lg font-bold text-slate-900 line-clamp-2 group-hover:text-indigo-700 transition-colors">
                    {featuredVideo.title}
                  </h3>
                  {featuredVideo.description && (
                    <p className="text-xs text-slate-600 line-clamp-3 leading-relaxed">
                      {featuredVideo.description}
                    </p>
                  )}
                </div>
                <div className="text-xs text-slate-500 space-y-1">
                  <p className="font-medium text-slate-800">{featuredVideo.channelName}</p>
                  {featuredVideo.license && <p className="text-[11px]">{featuredVideo.license}</p>}
                </div>
              </div>
            </button>
          )}

          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {(compact ? videos : gridVideos).map((v) => (
              <div
                key={v.id}
                className="group rounded-2xl border border-slate-200 bg-white overflow-hidden shadow-sm hover:shadow-md transition-shadow flex flex-col"
              >
                <button
                  type="button"
                  onClick={() => setActiveVideo(v)}
                  className="relative aspect-video bg-slate-900 overflow-hidden text-left"
                >
                  {v.thumbnailUrl && !failedThumbs.has(v.id) ? (
                    <img
                      src={v.thumbnailUrl}
                      alt={v.title}
                      className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
                      loading="lazy"
                      onError={() =>
                        setFailedThumbs((prev) => {
                          const next = new Set(prev);
                          next.add(v.id);
                          return next;
                        })
                      }
                    />
                  ) : (
                    <div className="w-full h-full bg-gradient-to-br from-slate-800 to-indigo-950 flex flex-col items-center justify-center text-white/85 gap-1.5">
                      <Film className="w-8 h-8 opacity-80" />
                      <span className="text-[11px] uppercase tracking-wider opacity-75">
                        {v.provider === 'wikimedia_commons' ? 'Wikimedia Video' : v.provider}
                      </span>
                    </div>
                  )}
                  <div className="absolute inset-0 bg-gradient-to-t from-black/30 via-transparent to-transparent flex items-center justify-center opacity-95 group-hover:opacity-100">
                    <span className="w-11 h-11 rounded-full bg-white/95 text-indigo-700 flex items-center justify-center shadow-lg group-hover:scale-105 transition-transform">
                      <Play className="w-5 h-5 fill-current ml-0.5" />
                    </span>
                  </div>
                  {v.duration && (
                    <span className="absolute bottom-2 right-2 text-[11px] font-bold bg-black/80 text-white px-2 py-0.5 rounded">
                      {v.duration}
                    </span>
                  )}
                </button>
                <div className="p-3.5 flex flex-col flex-1 justify-between gap-2">
                  <div>
                    <div className="flex flex-wrap items-center gap-1.5 mb-1">
                      <span className="text-[10px] font-semibold uppercase text-slate-600 bg-slate-100 px-1.5 py-0.5 rounded">
                        {shortProviderName(v.provider)}
                      </span>
                      {(v.duration === '4K' || /4k/i.test(v.title)) && (
                        <span className="text-[10px] font-bold uppercase text-slate-900 bg-amber-100 px-1.5 py-0.5 rounded">
                          4K
                        </span>
                      )}
                      {v.isOfficialVerified && (
                        <span className="inline-flex items-center gap-0.5 text-[10px] font-semibold text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded">
                          <ShieldCheck className="w-3 h-3" /> Official
                        </span>
                      )}
                    </div>
                    <h4 className="text-sm font-bold text-slate-900 line-clamp-2 group-hover:text-indigo-700">
                      {v.title}
                    </h4>
                  </div>
                  <div className="flex items-center justify-between gap-2 pt-1 border-t border-slate-100">
                    <span className="text-[11px] text-slate-500 truncate">{v.channelName}</span>
                    <a
                      href={v.originalVideoUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-[11px] font-semibold text-indigo-600 hover:underline inline-flex items-center gap-0.5 shrink-0"
                    >
                      Source <ExternalLink className="w-3 h-3" />
                    </a>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Honest Empty State */}
      {!loading && videos.length === 0 && !error && (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-slate-50/70 px-6 py-10 text-center space-y-2">
          <Info className="w-8 h-8 text-slate-400 mx-auto" />
          <h3 className="text-sm font-bold text-slate-800">
            No verified embedded videos available yet ({EXPLICIT_PROVIDER_STATE_LABELS[primaryStatus as ExplicitProviderState] ?? primaryStatus})
          </h3>
          <p className="text-xs text-slate-600 max-w-md mx-auto">
            {providerFilter === 'vimeo' ? (
              <>
                YatraSaathi AI never displays fabricated videos. Configure{' '}
                <code className="bg-white border border-slate-200 px-1 rounded">VIMEO_ACCESS_TOKEN</code>{' '}
                in server Secrets for Vimeo results, or switch to <strong>All Sources</strong>{' '}
                (Wikimedia Commons &amp; Internet Archive work without API keys).
              </>
            ) : (
              <>
                YatraSaathi AI never displays fabricated videos. Configure{' '}
                <code className="bg-white border border-slate-200 px-1 rounded">YOUTUBE_API_KEY</code>{' '}
                in server Secrets for full global YouTube travel guides, or try another destination name.
              </>
            )}
          </p>
        </div>
      )}

      <VideoPlayerModal video={activeVideo} onClose={() => setActiveVideo(null)} />
    </section>
  );
}
