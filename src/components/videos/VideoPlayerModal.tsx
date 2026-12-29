import { useEffect } from 'react';
import { X, ExternalLink, ShieldCheck, PlayCircle, AlertCircle, ArrowLeft } from 'lucide-react';
import { isAllowedEmbedIframeUrl, isAllowedMediaUrl } from '../../data/videoCategories';

export interface PlayableVideoItem {
  id: string;
  provider: 'youtube' | 'vimeo' | 'wikimedia_commons' | 'internet_archive' | 'official_tourism';
  providerVideoId: string;
  title: string;
  description: string;
  thumbnailUrl?: string;
  originalVideoUrl: string;
  embedUrl: string | null;
  mediaType: 'iframe' | 'html5_video' | 'external_link';
  channelName: string;
  channelUrl: string;
  category: string;
  duration: string;
  license: string;
  isOfficialVerified: boolean;
}

interface VideoPlayerModalProps {
  video: PlayableVideoItem | null;
  onClose: () => void;
  returnLabel?: string;
}

export function VideoPlayerModal({ video, onClose, returnLabel = 'Back to Results' }: VideoPlayerModalProps) {
  useEffect(() => {
    if (!video) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [video, onClose]);

  if (!video) return null;

  const canRenderIframe =
    video.mediaType === 'iframe' && isAllowedEmbedIframeUrl(video.embedUrl);
  const canRenderHtml5 =
    video.mediaType === 'html5_video' &&
    Boolean(video.embedUrl) &&
    isAllowedMediaUrl(video.embedUrl, 'wikimedia_commons');
  const safeOriginalUrl = isAllowedMediaUrl(video.originalVideoUrl)
    ? video.originalVideoUrl
    : '#';

  const providerLabel =
    video.provider === 'youtube'
      ? 'YouTube'
      : video.provider === 'vimeo'
        ? 'Vimeo'
        : video.provider === 'internet_archive'
          ? 'Internet Archive'
          : video.provider === 'wikimedia_commons'
            ? 'Wikimedia Commons'
            : 'Official Portal';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/85 backdrop-blur-sm p-3 sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-label={video.title}
      onClick={onClose}
    >
      <div
        className="w-full max-w-4xl max-h-[94vh] flex flex-col bg-white rounded-2xl shadow-2xl overflow-hidden border border-slate-200"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Always-visible top navigation & exit bar */}
        <div className="flex items-center justify-between gap-3 px-4 sm:px-5 py-3 border-b border-slate-200 bg-slate-50">
          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center gap-1.5 min-h-[40px] px-3 py-1.5 rounded-xl bg-white border border-slate-200 text-xs sm:text-sm font-semibold text-[#0b1f3a] hover:bg-slate-100 transition-colors cursor-pointer shrink-0"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back</span>
          </button>

          <div className="min-w-0 flex-1 text-center hidden sm:block">
            <p className="text-xs font-semibold text-[#0b1f3a] truncate">{video.title}</p>
            <p className="text-[11px] text-slate-500">
              {providerLabel}
              {video.duration ? ` · ${video.duration}` : ''}
              {video.isOfficialVerified ? ' · Official Verified' : ''}
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center gap-1.5 min-h-[40px] px-3 py-1.5 rounded-xl bg-[#0b1f3a] text-white text-xs sm:text-sm font-semibold hover:bg-slate-800 transition-colors cursor-pointer shrink-0"
            aria-label="Close video player"
          >
            <span>Close Video</span>
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="bg-black aspect-video w-full relative shrink-0">
          {canRenderIframe && video.embedUrl ? (
            <iframe
              src={video.embedUrl}
              title={video.title}
              className="w-full h-full border-0"
              allow="accelerometer; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
              referrerPolicy="strict-origin-when-cross-origin"
              allowFullScreen
            />
          ) : canRenderHtml5 && video.embedUrl ? (
            <video
              controls
              playsInline
              preload="metadata"
              className="w-full h-full object-contain bg-black"
            >
              <source src={video.embedUrl} />
              Your browser does not support embedded video playback.
            </video>
          ) : (
            <div className="w-full h-full flex flex-col items-center justify-center text-white/90 px-6 text-center gap-3">
              <AlertCircle className="w-10 h-10 text-amber-400" />
              <p className="text-sm font-medium">
                Embedded playback is unavailable for this video. Watch it directly on {providerLabel}.
              </p>
              {safeOriginalUrl !== '#' && (
                <a
                  href={safeOriginalUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-white text-slate-900 text-xs font-semibold hover:bg-slate-100"
                >
                  <PlayCircle className="w-4 h-4" /> Open on {providerLabel}
                </a>
              )}
            </div>
          )}
        </div>

        <div className="p-4 sm:p-5 space-y-3 bg-white overflow-y-auto">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0 flex-1 space-y-1">
              <h3 className="text-sm sm:text-base font-bold text-[#0b1f3a] sm:hidden">
                {video.title}
              </h3>
              <p className="text-xs sm:text-sm text-slate-600 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                <span className="font-semibold text-[#0b1f3a]">{video.channelName}</span>
                {video.isOfficialVerified && (
                  <span className="inline-flex items-center gap-1 text-emerald-700 font-medium">
                    · <ShieldCheck className="w-3.5 h-3.5" /> Official Verified
                  </span>
                )}
                {video.license && (
                  <span className="text-slate-500">· {video.license}</span>
                )}
              </p>
              {video.description && (
                <p className="text-xs text-slate-600 leading-relaxed line-clamp-3">
                  {video.description}
                </p>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 py-2 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-semibold text-[#0b1f3a] transition-colors cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Exit Player · {returnLabel}
            </button>

            {safeOriginalUrl !== '#' && (
              <a
                href={safeOriginalUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 min-h-[40px] px-4 py-2 rounded-xl bg-[#1d4ed8] text-white text-xs font-semibold hover:bg-[#1e40af] transition-colors"
              >
                Watch on {providerLabel} <ExternalLink className="w-3.5 h-3.5" />
              </a>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
