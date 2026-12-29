import React, { useState } from 'react';
import { ChevronDown, Mail, MessageSquare, CheckCircle2 } from 'lucide-react';
import { FAQ_ITEMS } from '../data/demoData';
import { Button } from '../components/ui/Button';
import { useApp } from '../context/AppContext';

export function HelpPage() {
  const { showToast } = useApp();
  const [openIdx, setOpenIdx] = useState<number | null>(0);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [message, setMessage] = useState('');
  const [submitted, setSubmitted] = useState(false);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !email.includes('@') || message.trim().length < 8) {
      showToast('Please enter your name, valid email, and a short message.', 'error');
      return;
    }
    setSubmitted(true);
    showToast('Demo support request logged locally.', 'success');
  };

  return (
    <div className="bg-[#f7f9fc] min-h-screen pb-20">
      <div className="bg-white border-b border-slate-200 py-12">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8">
          <p className="text-sm font-medium text-[#1d4ed8]">Help Center</p>
          <h1 className="text-3xl sm:text-4xl font-bold text-[#0b1f3a] tracking-tight mt-1">
            Answers & prototype guide
          </h1>
          <p className="text-sm text-slate-600 mt-2 max-w-2xl">
            Frequently asked questions about the YatraSaathi AI frontend prototype, sample data behavior, and planned backend architecture.
          </p>
        </div>
      </div>

      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 pt-10 grid grid-cols-1 lg:grid-cols-12 gap-8">
        <div className="lg:col-span-7 space-y-3">
          {FAQ_ITEMS.map((item, idx) => {
            const isOpen = openIdx === idx;
            return (
              <div key={item.q} className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
                <button
                  type="button"
                  onClick={() => setOpenIdx(isOpen ? null : idx)}
                  aria-expanded={isOpen}
                  className="w-full flex items-center justify-between gap-4 px-5 py-4 text-left font-semibold text-sm text-[#0b1f3a] hover:bg-slate-50 cursor-pointer"
                >
                  <span>{item.q}</span>
                  <ChevronDown className={`w-4 h-4 shrink-0 text-slate-500 transition-transform ${isOpen ? 'rotate-180' : ''}`} />
                </button>
                {isOpen && (
                  <div className="px-5 pb-4 text-sm text-slate-600 leading-relaxed border-t border-slate-100 pt-3">
                    {item.a}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        <aside className="lg:col-span-5">
          <div className="bg-white rounded-2xl border border-slate-200 p-6">
            <h2 className="text-lg font-bold text-[#0b1f3a] inline-flex items-center gap-2">
              <MessageSquare className="w-4.5 h-4.5 text-[#1d4ed8]" /> Send demo feedback
            </h2>
            <p className="text-xs text-slate-500 mt-1">
              Validates form inputs locally; no email is transmitted in this phase.
            </p>

            {submitted ? (
              <div className="mt-6 p-5 rounded-xl bg-emerald-50 border border-emerald-200 text-center space-y-2">
                <CheckCircle2 className="w-8 h-8 text-emerald-600 mx-auto" />
                <p className="text-sm font-semibold text-emerald-900">Feedback recorded locally</p>
                <p className="text-xs text-emerald-700">Thank you for reviewing the YatraSaathi AI prototype.</p>
                <Button size="sm" variant="outline" onClick={() => { setSubmitted(false); setName(''); setEmail(''); setMessage(''); }}>
                  Send another
                </Button>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="mt-5 space-y-4">
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">Full name</label>
                  <input
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Your name"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">Email</label>
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="name@example.com"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">Message</label>
                  <textarea
                    rows={4}
                    value={message}
                    onChange={(e) => setMessage(e.target.value)}
                    placeholder="Share a note or feature request..."
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg resize-none"
                  />
                </div>
                <Button type="submit" fullWidth>
                  <Mail className="w-4 h-4" /> Submit Message
                </Button>
              </form>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}
