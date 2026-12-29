import { Plane, Train, Bus, Building2, Ship, Car, Compass, ShieldCheck, AlertTriangle } from 'lucide-react';
import type { TicketTheme } from '../../services/walletClient';

export interface DigitalTicketCardProps {
  reference: string;
  type: string;
  title: string;
  subtitle?: string;
  provider: string;
  travelDate: string;
  travelDateTime?: string;
  seatsOrRooms?: string;
  status: string;
  paymentStatus?: string;
  isDemo?: boolean;
  ticketCode?: string | null;
  pnr?: string | null;
  issuerType?: string | null;
  totalAmountInr?: number;
  currency?: string;
  theme?: TicketTheme;
  details?: Record<string, string>;
}

function resolveStyle(theme: TicketTheme | undefined, type: string) {
  const t = type.toLowerCase();
  const chosen =
    theme && theme !== 'auto'
      ? theme
      : t.includes('flight')
      ? 'airline'
      : t.includes('train')
      ? 'rail'
      : t.includes('hotel') || t.includes('resort') || t.includes('homestay')
      ? 'hotel'
      : 'yatrasaathi';

  switch (chosen) {
    case 'airline':
      return {
        header: 'bg-[#0f2942] text-white border-b-4 border-[#0284c7]',
        accent: 'text-[#0284c7]',
        surface: 'border-sky-200',
        label: 'Airline-Style E-Ticket',
      };
    case 'rail':
      return {
        header: 'bg-[#1e293b] text-white border-b-4 border-[#4f46e5]',
        accent: 'text-[#4f46e5]',
        surface: 'border-indigo-200',
        label: 'IRCTC-Inspired Summary',
      };
    case 'hotel':
      return {
        header: 'bg-[#0f3d3e] text-white border-b-4 border-[#0f766e]',
        accent: 'text-[#0f766e]',
        surface: 'border-teal-200',
        label: 'Hospitality Voucher',
      };
    case 'minimal':
      return {
        header: 'bg-zinc-900 text-white border-b-4 border-zinc-500',
        accent: 'text-zinc-700',
        surface: 'border-zinc-200',
        label: 'Minimal Digital Pass',
      };
    case 'yatrasaathi':
    default:
      return {
        header: 'bg-[#0b1f3a] text-white border-b-4 border-[#c28b2c]',
        accent: 'text-[#1d4ed8]',
        surface: 'border-slate-200',
        label: 'YatraSaathi AI Branded',
      };
  }
}

function categoryIcon(type: string) {
  const s = type.toLowerCase();
  if (s.includes('flight')) return <Plane className="w-5 h-5" />;
  if (s.includes('train')) return <Train className="w-5 h-5" />;
  if (s.includes('bus')) return <Bus className="w-5 h-5" />;
  if (s.includes('hotel') || s.includes('resort') || s.includes('homestay')) return <Building2 className="w-5 h-5" />;
  if (s.includes('ferry') || s.includes('cruise')) return <Ship className="w-5 h-5" />;
  if (s.includes('car') || s.includes('taxi')) return <Car className="w-5 h-5" />;
  return <Compass className="w-5 h-5" />;
}

export function DigitalTicketCard(props: DigitalTicketCardProps) {
  const style = resolveStyle(props.theme, props.type);
  const isOfficial = props.issuerType === 'OFFICIAL_PROVIDER';
  const currency = (props.currency || 'INR').toUpperCase();

  return (
    <div className={`rounded-2xl overflow-hidden bg-white border ${style.surface} shadow-sm print:shadow-none`}>
      <div className={`px-5 py-4 flex flex-wrap items-center justify-between gap-3 ${style.header}`}>
        <div className="flex items-center gap-3">
          <div className="p-2 rounded-xl bg-white/10">{categoryIcon(props.type)}</div>
          <div>
            <p className="text-[11px] uppercase tracking-wider text-white/75 font-semibold">
              YatraSaathi AI · {style.label}
            </p>
            <h3 className="text-base sm:text-lg font-bold leading-snug">{props.title}</h3>
          </div>
        </div>
        <div className="text-right">
          <span className="inline-block text-[11px] font-bold px-2.5 py-1 rounded-md bg-white/15 uppercase tracking-wide">
            {props.isDemo ? `DEMO • ${props.status}` : props.status}
          </span>
          <p className="text-[11px] font-mono text-white/80 mt-1">{props.reference}</p>
        </div>
      </div>

      <div className="p-5 space-y-4">
        {props.isDemo ? (
          <div className="flex items-start gap-2 rounded-xl bg-amber-50 border border-amber-200 px-3 py-2 text-xs text-amber-900">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-700" />
            <span>
              <strong>Demo / Sandbox Booking:</strong> Not an official reservation or valid boarding/check-in credential.
            </span>
          </div>
        ) : (
          <div className="flex items-center gap-2 rounded-xl bg-emerald-50 border border-emerald-200 px-3 py-2 text-xs text-emerald-900">
            <ShieldCheck className="w-4 h-4 shrink-0 text-emerald-700" />
            <span>
              {isOfficial
                ? 'Official provider-issued document'
                : 'YatraSaathi AI booking summary — confirm carrier/property credentials before travel'}
            </span>
          </div>
        )}

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
          <div className="rounded-xl bg-slate-50 border border-slate-100 p-3">
            <p className="text-[10px] uppercase tracking-wide text-slate-500 font-semibold">Provider</p>
            <p className="font-bold text-[#0b1f3a] mt-0.5 truncate">{props.provider}</p>
          </div>
          <div className="rounded-xl bg-slate-50 border border-slate-100 p-3">
            <p className="text-[10px] uppercase tracking-wide text-slate-500 font-semibold">Date / Time</p>
            <p className="font-bold text-[#0b1f3a] mt-0.5 truncate">{props.travelDateTime || props.travelDate}</p>
          </div>
          <div className="rounded-xl bg-slate-50 border border-slate-100 p-3">
            <p className="text-[10px] uppercase tracking-wide text-slate-500 font-semibold">PNR / Conf #</p>
            <p className="font-mono font-bold text-[#0b1f3a] mt-0.5 truncate">{props.pnr || 'Pending'}</p>
          </div>
          <div className="rounded-xl bg-slate-50 border border-slate-100 p-3">
            <p className="text-[10px] uppercase tracking-wide text-slate-500 font-semibold">Seat / Room</p>
            <p className="font-bold text-[#0b1f3a] mt-0.5 truncate">{props.seatsOrRooms || 'Not assigned'}</p>
          </div>
        </div>

        {props.subtitle && (
          <p className="text-xs text-slate-600">{props.subtitle}</p>
        )}

        {props.details && Object.keys(props.details).length > 0 && (
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 pt-2 border-t border-slate-100 text-xs">
            {Object.entries(props.details)
              .filter(([k, v]) => k && v && !/secret|token|password|card|cvv|pan/i.test(k))
              .slice(0, 6)
              .map(([k, v]) => (
                <div key={k}>
                  <span className="text-[10px] uppercase text-slate-400 font-semibold block">
                    {k.replace(/[_-]+/g, ' ')}
                  </span>
                  <span className="text-[#0b1f3a] font-medium">{String(v)}</span>
                </div>
              ))}
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-dashed border-slate-200 text-xs">
          <div className="text-slate-500">
            {props.ticketCode && (
              <span className="font-mono text-[#0b1f3a] font-semibold mr-3">Code: {props.ticketCode}</span>
            )}
            {props.paymentStatus && <span>Payment: {props.paymentStatus}</span>}
          </div>
          {typeof props.totalAmountInr === 'number' && (
            <span className={`font-mono font-bold text-sm ${style.accent}`}>
              {currency} {props.totalAmountInr.toLocaleString(currency === 'INR' ? 'en-IN' : 'en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </span>
          )}
        </div>
      </div>
    </div>
  );
}
