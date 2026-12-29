import { useEffect, useState } from 'react';
import { useParams, useSearchParams, Link } from 'react-router-dom';
import { ShieldCheck, ShieldAlert, ArrowLeft } from 'lucide-react';
import { apiClient } from '../services/apiClient';

export function TicketVerifyPage() {
  const { code } = useParams<{ code: string }>();
  const [searchParams] = useSearchParams();
  const sig = searchParams.get('sig') ?? undefined;

  const [loading, setLoading] = useState(true);
  const [result, setResult] = useState<{
    valid: boolean;
    ticketCode: string;
    versionNumber?: number;
    isSuperseded?: boolean;
    supersededByTicketCode?: string | null;
    reissueReason?: string | null;
    voidedAt?: string | null;
    documentKind?: string;
    issuerType?: string;
    status?: string;
    signatureChecked?: string;
    issuedAt?: string;
    bookingReference?: string | null;
    category?: string | null;
    bookingStatus?: string | null;
    travelDate?: string | null;
    provider?: string | null;
    message?: string;
  } | null>(null);

  useEffect(() => {
    if (!code) return;
    setLoading(true);
    apiClient
      .verifyTicketPublic(code, sig)
      .then((res) => setResult(res))
      .catch((err) =>
        setResult({
          valid: false,
          ticketCode: code,
          message: err instanceof Error ? err.message : 'Unable to verify ticket code.',
        })
      )
      .finally(() => setLoading(false));
  }, [code, sig]);

  return (
    <div className="bg-[#f7f9fc] min-h-[calc(100vh-4rem)] py-16 px-4">
      <div className="max-w-xl mx-auto bg-white rounded-2xl border border-slate-200 p-8 space-y-5">
        <Link to="/" className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-[#1d4ed8]">
          <ArrowLeft className="w-3.5 h-3.5" /> YatraSaathi AI Home
        </Link>

        {loading ? (
          <div className="py-10 text-center text-sm text-slate-500">Verifying ticket authenticity...</div>
        ) : result?.valid ? (
          <>
            <div className="flex items-center gap-3 text-emerald-700">
              <ShieldCheck className="w-10 h-10 shrink-0" />
              <div>
                <h1 className="text-xl font-bold text-[#0b1f3a]">Verified YatraSaathi Document</h1>
                <p className="text-xs font-mono text-emerald-700">
                  {result.ticketCode} · v{result.versionNumber ?? 1} (ACTIVE)
                </p>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3 text-xs bg-slate-50 rounded-xl p-4 border border-slate-200">
              <div><span className="text-slate-500 block">Booking Reference</span><span className="font-mono font-bold text-[#0b1f3a]">{result.bookingReference ?? '—'}</span></div>
              <div><span className="text-slate-500 block">Document Type</span><span className="font-semibold text-[#0b1f3a]">{result.documentKind ?? '—'}</span></div>
              <div><span className="text-slate-500 block">Issuer</span><span className="font-semibold text-[#0b1f3a]">{result.issuerType === 'OFFICIAL_PROVIDER' ? 'Official Provider-Issued' : 'YatraSaathi Summary'}</span></div>
              <div><span className="text-slate-500 block">Status</span><span className="font-semibold text-emerald-700">{result.status ?? 'ISSUED'} (v{result.versionNumber ?? 1})</span></div>
              <div><span className="text-slate-500 block">Category</span><span className="font-semibold text-[#0b1f3a]">{result.category ?? '—'}</span></div>
              <div><span className="text-slate-500 block">Travel Date</span><span className="font-semibold text-[#0b1f3a]">{result.travelDate ?? '—'}</span></div>
              <div><span className="text-slate-500 block">Provider</span><span className="font-semibold text-[#0b1f3a]">{result.provider ?? '—'}</span></div>
              <div><span className="text-slate-500 block">QR Signature</span><span className="font-semibold text-[#0b1f3a]">{result.signatureChecked ?? '—'}</span></div>
            </div>
            <p className="text-[11px] text-slate-500">
              For privacy protection, passenger names, contact details, and identity documents are never exposed on public verification pages.
            </p>
          </>
        ) : result?.isSuperseded ? (
          <div className="space-y-4">
            <div className="flex items-center gap-3 text-amber-700">
              <ShieldAlert className="w-10 h-10 shrink-0" />
              <div>
                <h1 className="text-xl font-bold text-[#0b1f3a]">Superseded Ticket — Do Not Use</h1>
                <p className="text-xs font-mono text-amber-800">
                  {result.ticketCode} · v{result.versionNumber ?? 1} (SUPERSEDED)
                </p>
              </div>
            </div>
            <div className="rounded-xl bg-amber-50 border border-amber-200 p-4 text-xs text-amber-950 space-y-1.5">
              <p className="font-semibold">
                A newer version of this ticket was reissued. Do not present this older copy for boarding or check-in.
              </p>
              {result.voidedAt && (
                <p>Superseded on: {new Date(result.voidedAt).toLocaleString()}</p>
              )}
              {result.supersededByTicketCode && (
                <p className="pt-1">
                  Active replacement:{' '}
                  <Link
                    to={`/tickets/verify/${encodeURIComponent(result.supersededByTicketCode)}`}
                    className="font-mono font-bold text-[#1d4ed8] underline"
                  >
                    {result.supersededByTicketCode}
                  </Link>
                </p>
              )}
            </div>
          </div>
        ) : (
          <div className="space-y-3">
            <div className="flex items-center gap-3 text-rose-700">
              <ShieldAlert className="w-10 h-10 shrink-0" />
              <div>
                <h1 className="text-xl font-bold text-[#0b1f3a]">Verification Failed</h1>
                <p className="text-xs font-mono text-rose-700">{result?.ticketCode ?? code}</p>
              </div>
            </div>
            <p className="text-sm text-slate-600">
              {result?.message ?? 'This code could not be matched to an active issued YatraSaathi ticket or voucher.'}
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
