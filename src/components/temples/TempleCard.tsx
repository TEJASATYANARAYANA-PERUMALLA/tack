import { Link } from 'react-router-dom';
import { MapPin, ArrowRight, Compass, ExternalLink } from 'lucide-react';

export interface TempleCardItem {
  slug: string;
  name: string;
  heritageType: string;
  heritageLabel: string;
  stateName: string;
  city: string;
  district: string;
  deity?: string;
  tradition: string;
  shortIntro: string;
  bestSeason: string;
  isFamous: boolean;
  isHiddenGem: boolean;
  tourismSourceUrl: string;
  tourismSourceName: string;
}

interface TempleCardProps {
  item: TempleCardItem;
}

export function TempleCard({ item }: TempleCardProps) {
  return (
    <article className="group flex flex-col bg-white rounded-2xl border border-slate-200/90 hover:border-[#1d4ed8]/40 hover:shadow-md transition-all p-5 h-full">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-[#1d4ed8] truncate">
            {item.heritageLabel}
            {item.isHiddenGem ? ' · Offbeat' : item.isFamous ? ' · Major' : ''}
          </p>
          <Link to={`/temples/${encodeURIComponent(item.slug)}`}>
            <h3 className="text-base font-bold text-[#0b1f3a] mt-1 leading-snug group-hover:text-[#1d4ed8] transition-colors">
              {item.name}
            </h3>
          </Link>
        </div>
      </div>

      <p className="text-xs font-medium text-slate-600 flex items-center gap-1.5 mt-2">
        <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" />
        <span className="truncate">
          {item.city}, {item.district} · {item.stateName}
        </span>
      </p>

      {(item.deity || item.tradition) && (
        <p className="text-xs text-slate-500 mt-1 flex items-center gap-1.5">
          <Compass className="w-3.5 h-3.5 text-slate-400 shrink-0" />
          <span className="truncate">{item.deity || item.tradition}</span>
        </p>
      )}

      <p className="text-sm text-slate-600 mt-3 leading-relaxed line-clamp-3 flex-1">
        {item.shortIntro}
      </p>

      <div className="mt-4 pt-3.5 border-t border-slate-100 flex items-center justify-between gap-2">
        <div className="text-[11px] text-slate-500 truncate">
          {item.bestSeason ? `Best: ${item.bestSeason}` : item.tourismSourceName}
        </div>
        <div className="flex items-center gap-3 shrink-0">
          <a
            href={item.tourismSourceUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="text-xs text-slate-500 hover:text-[#0b1f3a] inline-flex items-center gap-1"
            title={`Source: ${item.tourismSourceName}`}
            aria-label={`Official tourism source for ${item.name}`}
          >
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
          <Link
            to={`/temples/${encodeURIComponent(item.slug)}`}
            className="inline-flex items-center gap-1 min-h-[36px] text-xs font-semibold text-[#1d4ed8] hover:underline"
          >
            Explore <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>
      </div>
    </article>
  );
}
