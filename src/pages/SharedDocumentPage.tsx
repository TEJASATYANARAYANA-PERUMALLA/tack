import { useEffect, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { ShieldCheck, AlertTriangle, Clock, Printer } from 'lucide-react';
import { Button } from '../components/ui/Button';
import { DigitalTicketCard } from '../components/wallet/DigitalTicketCard';
import { walletClient } from '../services/walletClient';

export function SharedDocumentPage() {
  const { token } = useParams<{ token: string }>();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [meta, setMeta] = useState<{
    label: string;
    scope: string;
    expiresAt: string;
    viewOnly: true;
  } | null>(null);
  const [items, setItems] = useState<Array<Record<string, unknown>>>([]);

  useEffect(() => {
    if (!token) return;
    let active = true;
    setLoading(true);
    setError(null);
    walletClient
      .resolveSharedPublic(token)
      .then((res) => {
        if (!active) return;
        setMeta(res.meta);
        setItems(res.items);
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : 'Unable to open shared link.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [token]);

  return (
    <div className="bg-[#f7f9fc] min-h-[calc(100vh-4rem)] py-10">
      <div className="max-w-3xl mx-auto px-4 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-[#1d4ed8] flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4" /> YatraSaathi AI · View-Only Shared Pass
            </p>
            <h1 className="text-2xl font-bold text-[#0b1f3a] mt-1">
              {meta?.label || 'Shared Travel Document'}
            </h1>
            {meta?.expiresAt && (
              <p className="text-xs text-slate-500 flex items-center gap-1 mt-0.5">
                <Clock className="w-3.5 h-3.5" /> Link expires: {new Date(meta.expiresAt).toLocaleString()}
              </p>
            )}
          </div>
          {meta && (
            <Button size="sm" variant="outline" onClick={() => window.print()}>
              <Printer className="w-3.5 h-3.5 mr-1.5" /> Print
            </Button>
          )}
        </div>

        {loading ? (
          <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center text-sm text-slate-500">
            Verifying share link...
          </div>
        ) : error ? (
          <div className="bg-white rounded-2xl border border-rose-200 p-8 text-center space-y-3">
            <AlertTriangle className="w-10 h-10 text-rose-500 mx-auto" />
            <h2 className="text-lg font-bold text-[#0b1f3a]">Link Unavailable</h2>
            <p className="text-sm text-slate-600">{error}</p>
            <Link to="/" className="inline-block text-sm font-semibold text-[#1d4ed8] hover:underline">
              Return to YatraSaathi AI
            </Link>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="rounded-xl bg-blue-50 border border-blue-200 px-4 py-2.5 text-xs text-blue-900">
              Shared securely in view-only mode. Contact details, payment IDs, and unshared bookings are automatically hidden.
            </div>
            {items.map((item, idx) =>
              item['kind'] === 'trip' ? (
                <div key={idx} className="bg-white rounded-2xl border border-slate-200 p-6 space-y-2">
                  <h2 className="text-lg font-bold text-[#0b1f3a]">{String(item['title'])}</h2>
                  <p className="text-sm text-slate-600">
                    {String(item['origin'])} → {String(item['destinationName'])} · {String(item['departureDate'])} to {String(item['returnDate'])} ({String(item['days'])} days)
                  </p>
                  <p className="text-xs font-semibold text-emerald-700">Status: {String(item['status'])}</p>
                  {Array.isArray(item['itineraryHighlights']) && item['itineraryHighlights'].length > 0 && (
                    <ul className="list-disc pl-5 text-xs text-slate-600 space-y-1 pt-2">
                      {(item['itineraryHighlights'] as string[]).map((h, i) => (
                        <li key={i}>{h}</li>
                      ))}
                    </ul>
                  )}
                </div>
              ) : (
                <DigitalTicketCard
                  key={idx}
                  reference={String(item['reference'] ?? '')}
                  type={String(item['type'] ?? 'Travel')}
                  title={String(item['title'] ?? '')}
                  subtitle={String(item['subtitle'] ?? '')}
                  provider={String(item['provider'] ?? '')}
                  travelDate={String(item['travelDate'] ?? '')}
                  travelDateTime={String(item['travelDateTime'] ?? '')}
                  seatsOrRooms={String(item['seatsOrRooms'] ?? '')}
                  status={String(item['status'] ?? '')}
                  paymentStatus={String(item['paymentStatus'] ?? '')}
                  isDemo={Boolean(item['isDemo'])}
                  ticketCode={item['ticketCode'] ? String(item['ticketCode']) : null}
                  pnr={item['pnr'] ? String(item['pnr']) : null}
                  issuerType={item['issuerType'] ? String(item['issuerType']) : null}
                />
              )
            )}
          </div>
        )}
      </div>
    </div>
  );
}
