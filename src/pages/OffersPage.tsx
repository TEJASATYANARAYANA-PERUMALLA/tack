import React, { useState } from 'react';
import { Copy, Check, Tag } from 'lucide-react';
import { OFFERS } from '../data/demoData';
import { formatINR } from '../utils/calculations';
import { useApp } from '../context/AppContext';
import { Button } from '../components/ui/Button';

export function OffersPage() {
  const { showToast } = useApp();
  const [category, setCategory] = useState('All');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const filtered = OFFERS.filter((o) => category === 'All' || o.category === category);

  const copyCode = async (id: string, code: string) => {
    try {
      await navigator.clipboard.writeText(code);
    } catch {
      // Fallback toast still confirms
    }
    setCopiedId(id);
    showToast(`Copied sample code ${code}.`, 'success');
    setTimeout(() => setCopiedId(null), 1800);
  };

  return (
    <div className="bg-[#f7f9fc] min-h-screen pb-20">
      <div className="bg-white border-b border-slate-200 py-12">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <p className="text-sm font-medium text-[#1d4ed8]">Travel Offers · Demonstration promo codes</p>
          <h1 className="text-3xl sm:text-4xl font-bold text-[#0b1f3a] tracking-tight mt-1">
            Sample deals and seasonal rules
          </h1>
          <p className="text-sm text-slate-600 mt-2 max-w-2xl">
            All promotional offers below are demonstration rules for the frontend phase. No live payment discounts are applied.
          </p>
          <div className="mt-6 flex flex-wrap gap-1.5">
            {['All', 'Flights', 'Hotels', 'Trains & Buses', 'Packages'].map((cat) => (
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

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-10 grid grid-cols-1 md:grid-cols-2 gap-6">
        {filtered.map((offer) => (
          <article key={offer.id} className="bg-white rounded-2xl border border-slate-200 p-6 flex flex-col justify-between gap-5">
            <div>
              <p className="text-xs font-medium text-[#1d4ed8] inline-flex items-center gap-1.5">
                <Tag className="w-3.5 h-3.5" /> {offer.category} · Valid till {offer.validTill}
              </p>
              <h2 className="text-xl font-bold text-[#0b1f3a] mt-2">{offer.title}</h2>
              <p className="text-base font-semibold text-emerald-700 mt-1">{offer.discountLabel}</p>
              <p className="text-sm text-slate-600 mt-2 leading-relaxed">{offer.description}</p>
              <p className="text-xs text-slate-500 mt-3">
                Min. sample booking: {formatINR(offer.minBookingINR)} · {offer.terms}
              </p>
            </div>
            <div className="pt-4 border-t border-slate-100 flex items-center justify-between gap-3">
              <div className="px-3.5 py-2 rounded-lg bg-slate-50 border border-dashed border-slate-300 font-mono text-sm font-semibold text-[#0b1f3a]">
                {offer.code}
              </div>
              <Button size="sm" variant="outline" onClick={() => copyCode(offer.id, offer.code)}>
                {copiedId === offer.id ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />}
                {copiedId === offer.id ? 'Copied' : 'Copy Code'}
              </Button>
            </div>
          </article>
        ))}
      </div>
    </div>
  );
}
