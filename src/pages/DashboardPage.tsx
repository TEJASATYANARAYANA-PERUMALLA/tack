import React, { useState, useMemo, useEffect } from 'react';
import { Link, useSearchParams, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  Map,
  Ticket,
  Wallet,
  Users,
  FileText,
  Heart,
  Bell,
  Settings,
  Plus,
  Trash2,
  ArrowRight,
  Share2,
  Edit3,
  Download,
  UserPlus,
  MapPin,
} from 'lucide-react';
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip } from 'recharts';
import { useApp } from '../context/AppContext';
import { apiClient } from '../services/apiClient';
import { changeCurrentUserPassword, mapFirebaseAuthError } from '../lib/firebase';
import { DESTINATIONS, HOTELS, ACTIVITIES } from '../data/demoData';
import { calculateTripBudget, calculateGroupBalances, formatINR } from '../utils/calculations';
import type { Booking, Expense, TravelDocument, Trip } from '../types/travel';
import { Button } from '../components/ui/Button';
import { ImageWithFallback } from '../components/ui/ImageWithFallback';
import { Modal } from '../components/ui/Modal';
import { EmptyState } from '../components/ui/EmptyState';
import { TripMateMap } from '../components/maps/TripMateMap';

type DashTab =
  | 'overview'
  | 'trips'
  | 'bookings'
  | 'budget'
  | 'group'
  | 'documents'
  | 'saved'
  | 'notifications'
  | 'settings';

const NAV_ITEMS: Array<{ id: DashTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'trips', label: 'My Trips & Editor', icon: Map },
  { id: 'bookings', label: 'My Bookings', icon: Ticket },
  { id: 'budget', label: 'Budget Manager', icon: Wallet },
  { id: 'group', label: 'Group Travel & Split', icon: Users },
  { id: 'documents', label: 'Travel Documents', icon: FileText },
  { id: 'saved', label: 'Saved Places', icon: Heart },
  { id: 'notifications', label: 'Notifications', icon: Bell },
  { id: 'settings', label: 'Preferences & Profile', icon: Settings },
];

export function DashboardPage() {
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const {
    user,
    isFirebaseAuthenticated,
    emailVerified,
    authProviderIds,
    resendVerification,
    refreshVerification,
    logoutSession,
    openAuthModal,
    updateUserProfile,
    savedTrips,
    deleteTrip,
    setShareTripTarget,
    bookings,
    cancelBooking,
    favoriteIds,
    toggleFavorite,
    notifications,
    markNotificationRead,
    markAllNotificationsRead,
    groupTrips,
    createGroupTrip,
    addGroupMember,
    addGroupExpense,
    deleteGroupExpense,
    showToast,
  } = useApp();

  const initialTab = (params.get('tab') as DashTab) || 'overview';
  const [tab, setTab] = useState<DashTab>(NAV_ITEMS.some((n) => n.id === initialTab) ? initialTab : 'overview');
  const [selectedBooking, setSelectedBooking] = useState<Booking | null>(null);
  const [mapTrip, setMapTrip] = useState<Trip | null>(null);
  const [mapTripDay, setMapTripDay] = useState<number | null>(null);

  // Group travel local modals/forms
  const [activeGroupId, setActiveGroupId] = useState<string>(groupTrips[0]?.id || '');
  const [newGroupOpen, setNewGroupOpen] = useState(false);
  const [groupForm, setGroupForm] = useState({ title: '', destination: '', dates: '20 Mar – 23 Mar 2027', budget: 50000 });
  const [memberName, setMemberName] = useState('');
  const [memberEmail, setMemberEmail] = useState('');
  const [expenseOpen, setExpenseOpen] = useState(false);
  const [expenseForm, setExpenseForm] = useState<{
    title: string;
    category: Expense['category'];
    amountINR: number;
    paidByMemberId: string;
    splitAmongMemberIds: string[];
  }>({
    title: '',
    category: 'Food',
    amountINR: 1500,
    paidByMemberId: '',
    splitAmongMemberIds: [],
  });

  // Profile form state
  const [profileName, setProfileName] = useState(user?.name || '');
  const [profileCity, setProfileCity] = useState(user?.city || '');
  const [profilePhone, setProfilePhone] = useState(user?.phone || '');
  const [mealPref, setMealPref] = useState(user?.preferences.mealPreference || 'Vegetarian');

  const [docs, setDocs] = useState<TravelDocument[]>([]);
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);
  const [deleteConfirmText, setDeleteConfirmText] = useState('');
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [pwBusy, setPwBusy] = useState(false);
  const [notifPrefs, setNotifPrefs] = useState<{
    bookingUpdates: boolean;
    paymentUpdates: boolean;
    travelReminders: boolean;
    safetyAlerts: boolean;
    documentExpiry: boolean;
    groupInvitations: boolean;
    priceAlerts: boolean;
    emailEnabled: boolean;
    pushEnabled: boolean;
  } | null>(null);
  const [notifDelivery, setNotifDelivery] = useState<{ inApp: string; email: string; push: string } | null>(null);

  useEffect(() => {
    if (!isFirebaseAuthenticated) {
      setDocs([]);
      return;
    }
    void apiClient
      .getDocuments()
      .then((res) => {
        setDocs(res.documents);
      })
      .catch(() => {});
    void apiClient
      .getNotificationPreferences()
      .then((res) => {
        const p = res.preferences;
        setNotifPrefs({
          bookingUpdates: Boolean(p?.bookingUpdates ?? true),
          paymentUpdates: Boolean(p?.paymentUpdates ?? true),
          travelReminders: Boolean(p?.travelReminders ?? true),
          safetyAlerts: Boolean(p?.safetyAlerts ?? true),
          documentExpiry: Boolean(p?.documentExpiry ?? true),
          groupInvitations: Boolean(p?.groupInvitations ?? true),
          priceAlerts: Boolean(p?.priceAlerts ?? false),
          emailEnabled: Boolean(p?.emailEnabled ?? false),
          pushEnabled: Boolean(p?.pushEnabled ?? false),
        });
        setNotifDelivery(res.deliveryStatus);
      })
      .catch(() => {});
  }, [isFirebaseAuthenticated]);

  useEffect(() => {
    const t = params.get('tab') as DashTab;
    if (t && NAV_ITEMS.some((n) => n.id === t)) setTab(t);
  }, [params]);

  const switchTab = (next: DashTab) => {
    setTab(next);
    setParams({ tab: next });
  };

  const activeGroup = groupTrips.find((g) => g.id === activeGroupId) || groupTrips[0] || null;
  const groupCalc = useMemo(() => {
    if (!activeGroup) return { totalSpentINR: 0, balances: [], settlements: [] };
    return calculateGroupBalances(activeGroup.members, activeGroup.expenses);
  }, [activeGroup]);

  const totalBookingValue = useMemo(
    () => bookings.filter((b) => b.status !== 'Cancelled' && b.status !== 'Refunded').reduce((s, b) => s + b.totalAmountINR, 0),
    [bookings]
  );

  const budgetChartData = useMemo(() => {
    return savedTrips.map((t) => {
      const b = calculateTripBudget({
        totalBudgetINR: t.totalBudgetINR,
        transportFarePerPersonINR: t.selectedTransport.farePerPersonINR,
        hotelPricePerNightINR: t.selectedHotel.pricePerNightINR,
        hotelTaxesPerNightINR: t.selectedHotel.taxesPerNightINR,
        nights: t.nights,
        adults: t.adults,
        children: t.children,
        itinerary: t.itinerary,
      });
      return {
        name: t.destinationName,
        Budget: t.totalBudgetINR,
        Estimated: b.totalEstimated,
      };
    });
  }, [savedTrips]);

  const savedDestinations = DESTINATIONS.filter((d) => favoriteIds.includes(d.id));
  const savedHotels = HOTELS.filter((h) => favoriteIds.includes(h.id));
  const savedActs = ACTIVITIES.filter((a) => favoriteIds.includes(a.id));

  const openExpenseModal = () => {
    if (!activeGroup) return;
    setExpenseForm({
      title: '',
      category: 'Food',
      amountINR: 1500,
      paidByMemberId: activeGroup.members[0]?.id || '',
      splitAmongMemberIds: activeGroup.members.map((m) => m.id),
    });
    setExpenseOpen(true);
  };

  const handleAddExpense = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeGroup || !expenseForm.title.trim() || expenseForm.amountINR <= 0 || expenseForm.splitAmongMemberIds.length === 0) {
      showToast('Enter title, positive amount, and at least one participant.', 'error');
      return;
    }
    addGroupExpense(activeGroup.id, {
      title: expenseForm.title.trim(),
      category: expenseForm.category,
      amountINR: Number(expenseForm.amountINR),
      paidByMemberId: expenseForm.paidByMemberId,
      splitAmongMemberIds: expenseForm.splitAmongMemberIds,
      date: new Date().toISOString().slice(0, 10),
    });
    setExpenseOpen(false);
  };

  const handleAddMember = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeGroup || !memberName.trim()) return;
    const initials = memberName
      .trim()
      .split(' ')
      .map((p) => p[0])
      .join('')
      .toUpperCase()
      .slice(0, 2);
    addGroupMember(activeGroup.id, {
      name: memberName.trim(),
      email: memberEmail.trim() || `${memberName.trim().toLowerCase().replace(/\s+/g, '.')}@example.com`,
      role: 'Member',
      avatarInitials: initials || 'MB',
      contributedINR: 0,
    });
    setMemberName('');
    setMemberEmail('');
  };

  const handleCreateGroup = (e: React.FormEvent) => {
    e.preventDefault();
    if (!groupForm.title.trim() || !groupForm.destination.trim()) return;
    createGroupTrip(groupForm.title.trim(), groupForm.destination.trim(), groupForm.dates, Number(groupForm.budget) || 50000);
    setNewGroupOpen(false);
    setGroupForm({ title: '', destination: '', dates: '20 Mar – 23 Mar 2027', budget: 50000 });
  };

  return (
    <div className="bg-[#f7f9fc] min-h-screen pb-20">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-8">
        {/* Welcome bar */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-slate-200 mb-6">
          <div>
            <p className="text-xs font-medium text-[#1d4ed8]">Traveler Dashboard · Demo Session</p>
            <h1 className="text-2xl sm:text-3xl font-bold text-[#0b1f3a] tracking-tight mt-0.5">
              Welcome back, {user ? user.name.split(' ')[0] : 'Guest'}
            </h1>
            <p className="text-xs text-slate-500 mt-1">
              Manage saved trips, bookings, budgets, group splits, and travel preferences locally.
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {!user && (
              <Button variant="outline" size="sm" onClick={() => openAuthModal('login')}>
                Sign In Demo
              </Button>
            )}
            <Button size="sm" onClick={() => navigate('/planner')}>
              <Plus className="w-4 h-4" /> New Trip Plan
            </Button>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Sidebar Navigation */}
          <aside className="lg:col-span-3">
            <nav
              className="bg-white rounded-2xl border border-slate-200 p-2 flex lg:flex-col gap-1 overflow-x-auto no-scrollbar"
              aria-label="Dashboard sections"
            >
              {NAV_ITEMS.map(({ id, label, icon: Icon }) => {
                const active = tab === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => switchTab(id)}
                    className={`flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl text-sm font-medium whitespace-nowrap transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#eff6ff] text-[#1d4ed8]'
                        : 'text-slate-600 hover:bg-slate-50 hover:text-[#0b1f3a]'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    {label}
                  </button>
                );
              })}
            </nav>
          </aside>

          {/* Main Dashboard Panel */}
          <div className="lg:col-span-9 space-y-6">
            {tab === 'overview' && (
              <>
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                  {[
                    { label: 'Saved Trips', value: String(savedTrips.length), sub: 'Local demo plans' },
                    { label: 'Active Bookings', value: String(bookings.filter((b) => b.status === 'Confirmed').length), sub: 'Sample references' },
                    { label: 'Planned Spend', value: formatINR(totalBookingValue), sub: 'Demo booking total' },
                    { label: 'Saved Places', value: String(favoriteIds.length), sub: 'Destinations & stays' },
                  ].map((stat) => (
                    <div key={stat.label} className="bg-white rounded-2xl border border-slate-200 p-5">
                      <p className="text-xs text-slate-500">{stat.label}</p>
                      <p className="text-2xl font-mono font-bold tabular-nums text-[#0b1f3a] mt-1">{stat.value}</p>
                      <p className="text-[11px] text-slate-400 mt-1">{stat.sub}</p>
                    </div>
                  ))}
                </div>

                {/* Upcoming Trips */}
                <div className="bg-white rounded-2xl border border-slate-200 p-6">
                  <div className="flex items-center justify-between mb-4">
                    <h2 className="text-lg font-bold text-[#0b1f3a]">Upcoming trips</h2>
                    <button type="button" onClick={() => switchTab('trips')} className="text-xs font-semibold text-[#1d4ed8] hover:underline cursor-pointer">
                      View all
                    </button>
                  </div>
                  <div className="space-y-3">
                    {savedTrips.slice(0, 2).map((trip) => (
                      <div key={trip.id} className="p-4 rounded-xl border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                        <div className="flex items-center gap-4">
                          <div className="w-20 h-14 rounded-lg overflow-hidden shrink-0 bg-slate-100">
                            <ImageWithFallback src={trip.heroImage} alt={trip.destinationName} className="w-full h-full object-cover" />
                          </div>
                          <div>
                            <p className="text-xs text-slate-500">{trip.status} · {trip.departureDate} – {trip.returnDate}</p>
                            <h3 className="text-sm font-bold text-[#0b1f3a]">{trip.title}</h3>
                            <p className="text-xs text-slate-600">{trip.days}D/{trip.nights}N · Budget {formatINR(trip.totalBudgetINR)}</p>
                          </div>
                        </div>
                        <Link to={`/planner?tripId=${trip.id}`} className="inline-flex items-center gap-1 text-sm font-semibold text-[#1d4ed8] hover:underline whitespace-nowrap">
                          Open Editor <ArrowRight className="w-3.5 h-3.5" />
                        </Link>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Recent Bookings */}
                <div className="bg-white rounded-2xl border border-slate-200 p-6">
                  <div className="flex items-center justify-between mb-4">
                    <h2 className="text-lg font-bold text-[#0b1f3a]">Recent bookings (sample)</h2>
                    <button type="button" onClick={() => switchTab('bookings')} className="text-xs font-semibold text-[#1d4ed8] hover:underline cursor-pointer">
                      Manage bookings
                    </button>
                  </div>
                  <div className="divide-y divide-slate-100">
                    {bookings.slice(0, 3).map((b) => (
                      <div key={b.id} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-sm">
                        <div>
                          <p className="font-semibold text-[#0b1f3a]">{b.title}</p>
                          <p className="text-xs text-slate-500">{b.type} · Ref {b.reference} · {b.travelDate}</p>
                        </div>
                        <div className="flex items-center gap-4">
                          <span className="text-xs font-medium text-slate-700">{b.status}</span>
                          <span className="font-mono font-semibold tabular-nums text-[#0b1f3a]">{formatINR(b.totalAmountINR)}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </>
            )}

            {tab === 'trips' && (
              <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-5">
                <div className="flex items-center justify-between">
                  <div>
                    <h2 className="text-xl font-bold text-[#0b1f3a]">My Trips & Itinerary Editor</h2>
                    <p className="text-xs text-slate-500">Edit activities, swap stays, or recalculate budget inside the planner.</p>
                  </div>
                  <Button size="sm" onClick={() => navigate('/planner')}>
                    <Plus className="w-4 h-4" /> Create Trip
                  </Button>
                </div>

                {savedTrips.length === 0 ? (
                  <EmptyState
                    title="No saved trips yet"
                    description="Generate your first budget-based itinerary in the Trip Planner and save it here."
                    actionLabel="Open Trip Planner"
                    onAction={() => navigate('/planner')}
                  />
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {savedTrips.map((trip) => (
                      <article key={trip.id} className="rounded-xl border border-slate-200 overflow-hidden flex flex-col">
                        <div className="aspect-[16/9] bg-slate-100 overflow-hidden">
                          <ImageWithFallback src={trip.heroImage} alt={trip.destinationName} className="w-full h-full object-cover" />
                        </div>
                        <div className="p-4 flex-1 flex flex-col">
                          <p className="text-xs text-slate-500">{trip.status} · Saved {trip.savedAt}</p>
                          <h3 className="text-base font-bold text-[#0b1f3a] mt-0.5">{trip.title}</h3>
                          <p className="text-xs text-slate-600 mt-1">
                            {trip.origin} → {trip.destinationName} · {trip.days}D/{trip.nights}N · {formatINR(trip.totalBudgetINR)}
                          </p>
                          <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
                            <div className="flex items-center gap-1.5">
                              <Link to={`/planner?tripId=${trip.id}`}>
                                <Button size="sm" variant="primary"><Edit3 className="w-3.5 h-3.5" /> Edit Itinerary</Button>
                              </Link>
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() => {
                                  setMapTrip(trip);
                                  setMapTripDay(null);
                                }}
                              >
                                <MapPin className="w-3.5 h-3.5 text-[#1d4ed8]" /> Map
                              </Button>
                            </div>
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => setShareTripTarget(trip)}
                                aria-label={`Share ${trip.title}`}
                                className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"
                              >
                                <Share2 className="w-4 h-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => deleteTrip(trip.id)}
                                aria-label={`Delete ${trip.title}`}
                                className="p-2 rounded-lg text-red-600 hover:bg-red-50 cursor-pointer"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>
                          </div>
                        </div>
                      </article>
                    ))}
                  </div>
                )}
              </div>
            )}

            {tab === 'bookings' && (
              <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="text-xl font-bold text-[#0b1f3a]">My Bookings</h2>
                    <p className="text-xs text-slate-500">Quick browser overview. Open the full Bookings & E-Tickets portal for server-verified reservations, PDF tickets, and refunds.</p>
                  </div>
                  <Link to="/bookings" className="text-xs font-semibold text-white bg-[#0b1f3a] hover:bg-[#14335e] px-3.5 py-2 rounded-lg">
                    Open Bookings & E-Tickets
                  </Link>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-sm text-left">
                    <thead>
                      <tr className="border-b border-slate-200 text-xs text-slate-500">
                        <th className="py-3 pr-4 font-medium">Reference</th>
                        <th className="py-3 pr-4 font-medium">Item</th>
                        <th className="py-3 pr-4 font-medium">Date</th>
                        <th className="py-3 pr-4 font-medium">Status</th>
                        <th className="py-3 pr-4 font-medium text-right">Amount</th>
                        <th className="py-3 font-medium text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {bookings.map((b) => (
                        <tr key={b.id} className="hover:bg-slate-50">
                          <td className="py-3.5 pr-4 font-mono text-xs text-slate-600 whitespace-nowrap">{b.reference}</td>
                          <td className="py-3.5 pr-4">
                            <p className="font-semibold text-[#0b1f3a]">{b.title}</p>
                            <p className="text-xs text-slate-500">{b.type} · {b.subtitle}</p>
                          </td>
                          <td className="py-3.5 pr-4 text-xs text-slate-600 whitespace-nowrap">{b.travelDate}</td>
                          <td className="py-3.5 pr-4 text-xs font-medium whitespace-nowrap">
                            <span
                              className={
                                b.status === 'Confirmed'
                                  ? 'text-emerald-700'
                                  : b.status === 'Pending'
                                  ? 'text-amber-700'
                                  : 'text-slate-500'
                              }
                            >
                              {b.status}
                            </span>
                          </td>
                          <td className="py-3.5 pr-4 font-mono tabular-nums font-semibold text-right whitespace-nowrap">
                            {formatINR(b.totalAmountINR)}
                          </td>
                          <td className="py-3.5 text-right whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() => setSelectedBooking(b)}
                              className="text-xs font-semibold text-[#1d4ed8] hover:underline cursor-pointer"
                            >
                              Details
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {tab === 'budget' && (
              <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-6">
                <div>
                  <h2 className="text-xl font-bold text-[#0b1f3a]">Budget Manager</h2>
                  <p className="text-xs text-slate-500">Compare target budgets against live itinerary estimates across saved trips.</p>
                </div>
                {budgetChartData.length > 0 ? (
                  <div className="h-[260px] w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={budgetChartData}>
                        <XAxis dataKey="name" tick={{ fontSize: 12, fill: '#334155' }} />
                        <YAxis tickFormatter={(v) => `₹${Math.round(v / 1000)}k`} tick={{ fontSize: 12, fill: '#64748b' }} />
                        <Tooltip formatter={(val) => formatINR(Number(val))} />
                        <Bar dataKey="Budget" fill="#0b1f3a" radius={[6, 6, 0, 0]} />
                        <Bar dataKey="Estimated" fill="#1d4ed8" radius={[6, 6, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                ) : (
                  <p className="text-sm text-slate-500">Save a trip from the planner to track its budget here.</p>
                )}
              </div>
            )}

            {tab === 'group' && (
              <div className="space-y-6">
                <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-5">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <h2 className="text-xl font-bold text-[#0b1f3a]">Group Travel & Expense Splitting</h2>
                      <p className="text-xs text-slate-500">Demo-session state only · No shared backend accounts connected.</p>
                    </div>
                    <div className="flex items-center gap-2">
                      <select
                        value={activeGroup?.id || ''}
                        onChange={(e) => setActiveGroupId(e.target.value)}
                        className="px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
                      >
                        {groupTrips.map((g) => <option key={g.id} value={g.id}>{g.title}</option>)}
                      </select>
                      <Button size="sm" onClick={() => setNewGroupOpen(true)}>
                        <Plus className="w-3.5 h-3.5" /> New Group
                      </Button>
                    </div>
                  </div>

                  {activeGroup && (
                    <>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 p-4 rounded-xl bg-slate-50 border border-slate-200/80">
                        <div>
                          <p className="text-xs text-slate-500">Destination & Dates</p>
                          <p className="text-sm font-bold text-[#0b1f3a] mt-0.5">{activeGroup.destination}</p>
                          <p className="text-xs text-slate-500">{activeGroup.dates}</p>
                        </div>
                        <div>
                          <p className="text-xs text-slate-500">Total Group Spend</p>
                          <p className="text-xl font-mono font-bold tabular-nums text-[#0b1f3a] mt-0.5">
                            {formatINR(groupCalc.totalSpentINR)}
                          </p>
                          <p className="text-xs text-slate-500">Budget {formatINR(activeGroup.budgetINR)}</p>
                        </div>
                        <div className="flex items-center sm:justify-end">
                          <Button size="sm" variant="primary" onClick={openExpenseModal}>
                            <Plus className="w-3.5 h-3.5" /> Add Expense
                          </Button>
                        </div>
                      </div>

                      {/* Members & Add Member */}
                      <div className="space-y-3">
                        <h3 className="text-sm font-bold text-[#0b1f3a]">Members & Net Balances</h3>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          {groupCalc.balances.map((b) => {
                            const member = activeGroup.members.find((m) => m.id === b.memberId);
                            return (
                              <div key={b.memberId} className="p-3.5 rounded-xl border border-slate-200 flex items-center justify-between gap-3">
                                <div className="flex items-center gap-3">
                                  <span className="w-9 h-9 rounded-full bg-[#0b1f3a] text-white text-xs font-semibold flex items-center justify-center shrink-0">
                                    {member?.avatarInitials || 'TM'}
                                  </span>
                                  <div>
                                    <p className="text-sm font-semibold text-[#0b1f3a]">{b.name}</p>
                                    <p className="text-xs text-slate-500 tabular-nums">
                                      Paid {formatINR(b.paidINR)} · Share {formatINR(b.shareINR)}
                                    </p>
                                  </div>
                                </div>
                                <span
                                  className={`text-xs font-mono font-bold tabular-nums ${
                                    b.netBalanceINR > 0
                                      ? 'text-emerald-700'
                                      : b.netBalanceINR < 0
                                      ? 'text-red-700'
                                      : 'text-slate-500'
                                  }`}
                                >
                                  {b.netBalanceINR > 0 ? `+${formatINR(b.netBalanceINR)}` : formatINR(b.netBalanceINR)}
                                </span>
                              </div>
                            );
                          })}
                        </div>

                        <form onSubmit={handleAddMember} className="flex flex-col sm:flex-row gap-2 pt-1">
                          <input
                            value={memberName}
                            onChange={(e) => setMemberName(e.target.value)}
                            placeholder="Add sample member name"
                            className="flex-1 px-3 py-2 text-sm border border-slate-300 rounded-lg"
                          />
                          <input
                            value={memberEmail}
                            onChange={(e) => setMemberEmail(e.target.value)}
                            placeholder="Email (optional)"
                            className="flex-1 px-3 py-2 text-sm border border-slate-300 rounded-lg"
                          />
                          <Button type="submit" variant="outline" size="sm">
                            <UserPlus className="w-4 h-4" /> Add Member
                          </Button>
                        </form>
                      </div>

                      {/* Minimal Settlements */}
                      {groupCalc.settlements.length > 0 && (
                        <div className="p-4 rounded-xl bg-[#eff6ff] border border-blue-200 space-y-2">
                          <h3 className="text-sm font-bold text-[#0b1f3a]">Suggested minimal settlements</h3>
                          {groupCalc.settlements.map((s, idx) => (
                            <p key={idx} className="text-sm text-slate-700">
                              <strong>{s.fromName}</strong> pays <strong>{s.toName}</strong>{' '}
                              <span className="font-mono font-bold tabular-nums text-[#1d4ed8]">{formatINR(s.amountINR)}</span>
                            </p>
                          ))}
                        </div>
                      )}

                      {/* Expense List */}
                      <div className="space-y-2">
                        <h3 className="text-sm font-bold text-[#0b1f3a]">Shared expenses</h3>
                        <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
                          {activeGroup.expenses.map((exp) => {
                            const payer = activeGroup.members.find((m) => m.id === exp.paidByMemberId)?.name || 'Member';
                            return (
                              <div key={exp.id} className="px-4 py-3 bg-white flex items-center justify-between gap-4 text-sm">
                                <div>
                                  <p className="font-semibold text-[#0b1f3a]">{exp.title}</p>
                                  <p className="text-xs text-slate-500">
                                    {exp.category} · Paid by {payer} · Split {exp.splitAmongMemberIds.length} ways · {exp.date}
                                  </p>
                                </div>
                                <div className="flex items-center gap-3 shrink-0">
                                  <span className="font-mono font-semibold tabular-nums text-[#0b1f3a]">
                                    {formatINR(exp.amountINR)}
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => deleteGroupExpense(activeGroup.id, exp.id)}
                                    aria-label={`Delete expense ${exp.title}`}
                                    className="text-red-500 hover:bg-red-50 p-1.5 rounded-md cursor-pointer"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              </div>
                            );
                          })}
                          {activeGroup.expenses.length === 0 && (
                            <p className="p-6 text-center text-sm text-slate-500">No expenses logged yet. Click "Add Expense" to begin splitting.</p>
                          )}
                        </div>
                      </div>
                    </>
                  )}
                </div>
              </div>
            )}

            {tab === 'documents' && (
              <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
                <div>
                  <h2 className="text-xl font-bold text-[#0b1f3a]">Travel Documents</h2>
                  <p className="text-xs text-slate-500">
                    Metadata-only vault. Binary uploads require private encrypted object storage (only PDF, PNG, JPG, WebP ≤10 MB; short-lived signed download URLs, never public links).
                  </p>
                </div>
                <div className="divide-y divide-slate-100">
                  {docs.map((doc) => (
                    <div key={doc.id} className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div>
                        <p className="text-sm font-semibold text-[#0b1f3a]">{doc.title}</p>
                        <p className="text-xs text-slate-500">
                          {doc.category} · {doc.tripName} · Ref {doc.reference} · {doc.fileSize}
                        </p>
                      </div>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => showToast(`Metadata only: "${doc.title}" has no private file attached yet.`, 'info')}
                      >
                        <Download className="w-3.5 h-3.5" /> Signed URL
                      </Button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {tab === 'saved' && (
              <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-6">
                <div>
                  <h2 className="text-xl font-bold text-[#0b1f3a]">Saved Places</h2>
                  <p className="text-xs text-slate-500">Your bookmarked destinations, stays, and activities.</p>
                </div>
                {savedDestinations.length === 0 && savedHotels.length === 0 && savedActs.length === 0 ? (
                  <EmptyState title="No saved places yet" description="Tap the heart icon on any destination, hotel, or activity to save it here." />
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    {savedDestinations.map((d) => (
                      <div key={d.id} className="p-3 rounded-xl border border-slate-200 flex items-center justify-between gap-3">
                        <Link to={`/explore/${d.id}`} className="flex items-center gap-3 min-w-0">
                          <ImageWithFallback src={d.image} alt={d.name} className="w-16 h-12 rounded-lg object-cover shrink-0" />
                          <div className="min-w-0">
                            <p className="text-sm font-semibold text-[#0b1f3a] truncate">{d.name}</p>
                            <p className="text-xs text-slate-500">Destination · {d.region}</p>
                          </div>
                        </Link>
                        <button type="button" onClick={() => toggleFavorite(d.id, d.name)} className="text-xs text-red-600 hover:underline shrink-0 cursor-pointer">
                          Remove
                        </button>
                      </div>
                    ))}
                    {savedHotels.map((h) => (
                      <div key={h.id} className="p-3 rounded-xl border border-slate-200 flex items-center justify-between gap-3">
                        <Link to={`/hotels/${h.id}`} className="flex items-center gap-3 min-w-0">
                          <ImageWithFallback src={h.image} alt={h.name} className="w-16 h-12 rounded-lg object-cover shrink-0" />
                          <div className="min-w-0">
                            <p className="text-sm font-semibold text-[#0b1f3a] truncate">{h.name}</p>
                            <p className="text-xs text-slate-500">Stay · {h.city}</p>
                          </div>
                        </Link>
                        <button type="button" onClick={() => toggleFavorite(h.id, h.name)} className="text-xs text-red-600 hover:underline shrink-0 cursor-pointer">
                          Remove
                        </button>
                      </div>
                    ))}
                    {savedActs.map((a) => (
                      <div key={a.id} className="p-3 rounded-xl border border-slate-200 flex items-center justify-between gap-3">
                        <div className="flex items-center gap-3 min-w-0">
                          <ImageWithFallback src={a.image} alt={a.title} className="w-16 h-12 rounded-lg object-cover shrink-0" />
                          <div className="min-w-0">
                            <p className="text-sm font-semibold text-[#0b1f3a] truncate">{a.title}</p>
                            <p className="text-xs text-slate-500">Activity · {a.destinationName}</p>
                          </div>
                        </div>
                        <button type="button" onClick={() => toggleFavorite(a.id, a.title)} className="text-xs text-red-600 hover:underline shrink-0 cursor-pointer">
                          Remove
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {tab === 'notifications' && (
              <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="text-xl font-bold text-[#0b1f3a]">Notifications</h2>
                  <button type="button" onClick={markAllNotificationsRead} className="text-xs font-semibold text-[#1d4ed8] hover:underline cursor-pointer">
                    Mark all read
                  </button>
                </div>
                <div className="divide-y divide-slate-100">
                  {notifications.length === 0 ? (
                    <p className="text-sm text-slate-500 py-4">No notifications right now.</p>
                  ) : (
                    notifications.map((n) => (
                      <button
                        key={n.id}
                        type="button"
                        onClick={() => markNotificationRead(n.id)}
                        className={`w-full text-left py-4 px-3 rounded-lg transition-colors cursor-pointer ${n.read ? '' : 'bg-[#eff6ff]/60'}`}
                      >
                        <p className="text-sm font-semibold text-[#0b1f3a]">{n.title}</p>
                        <p className="text-xs text-slate-600 mt-0.5">{n.message}</p>
                        <p className="text-[11px] text-slate-400 mt-1">{n.timestamp}</p>
                      </button>
                    ))
                  )}
                </div>

                {isFirebaseAuthenticated && notifPrefs && (
                  <div className="pt-5 border-t border-slate-200 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="text-base font-bold text-[#0b1f3a]">Notification Preferences</h3>
                      {notifDelivery && (
                        <p className="text-[11px] text-slate-500">
                          In-App: <strong>{notifDelivery.inApp}</strong> · Email: <strong>{notifDelivery.email}</strong> · Push: <strong>{notifDelivery.push}</strong>
                        </p>
                      )}
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-sm">
                      {(
                        [
                          ['bookingUpdates', 'Booking updates'],
                          ['paymentUpdates', 'Payment & refund updates'],
                          ['travelReminders', 'Travel reminders'],
                          ['safetyAlerts', 'Safety alerts'],
                          ['documentExpiry', 'Document expiry reminders'],
                          ['groupInvitations', 'Group invitations'],
                          ['priceAlerts', 'Price alerts'],
                        ] as const
                      ).map(([key, label]) => (
                        <label
                          key={key}
                          className="flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-lg bg-slate-50 border border-slate-200 cursor-pointer"
                        >
                          <span className="text-xs font-medium text-[#0b1f3a]">{label}</span>
                          <input
                            type="checkbox"
                            checked={Boolean(notifPrefs[key])}
                            onChange={async (e) => {
                              const next = e.target.checked;
                              setNotifPrefs((prev) => (prev ? { ...prev, [key]: next } : prev));
                              try {
                                await apiClient.updateNotificationPreferences({ [key]: next });
                                showToast('Notification preference updated.');
                              } catch {
                                setNotifPrefs((prev) => (prev ? { ...prev, [key]: !next } : prev));
                                showToast('Could not save preference.', 'error');
                              }
                            }}
                            className="rounded border-slate-300"
                          />
                        </label>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            {tab === 'settings' && (
              <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-5">
                <div>
                  <h2 className="text-xl font-bold text-[#0b1f3a]">Preferences & Account Settings</h2>
                  <p className="text-xs text-slate-500">
                    {isFirebaseAuthenticated
                      ? 'Changes are saved securely to your PostgreSQL account.'
                      : 'Sign in with Firebase Auth to persist changes to your account.'}
                  </p>
                </div>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (!user) { openAuthModal('login'); return; }
                    updateUserProfile({
                      name: profileName,
                      city: profileCity,
                      phone: profilePhone,
                      preferences: { ...user.preferences, mealPreference: mealPref },
                    });
                  }}
                  className="grid grid-cols-1 sm:grid-cols-2 gap-4"
                >
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">Full name</label>
                    <input value={profileName} onChange={(e) => setProfileName(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg" />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">Home city</label>
                    <input value={profileCity} onChange={(e) => setProfileCity(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg" />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">Phone (sample)</label>
                    <input value={profilePhone} onChange={(e) => setProfilePhone(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg" />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">Default meal preference</label>
                    <select
                      value={mealPref}
                      onChange={(e) => setMealPref(e.target.value as typeof mealPref)}
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                    >
                      {['Any', 'Vegetarian', 'Vegan', 'Local Street & Regional', 'Fine Dining', 'Halal / Jain Friendly'].map((m) => (
                        <option key={m} value={m}>{m}</option>
                      ))}
                    </select>
                  </div>
                  <div className="sm:col-span-2 pt-2">
                    <Button type="submit">{isFirebaseAuthenticated ? 'Save Preferences' : 'Save Demo Preferences'}</Button>
                  </div>
                </form>

                {isFirebaseAuthenticated && user && (
                  <div className="pt-5 border-t border-slate-200 space-y-4">
                    <div>
                      <h3 className="text-base font-bold text-[#0b1f3a]">Privacy, Sessions &amp; Account Security</h3>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Role: <strong>{user.canonicalRole ?? user.role.toUpperCase()}</strong> · Email verified:{' '}
                        <strong>{emailVerified ? 'Yes' : 'Not verified'}</strong> · Account status:{' '}
                        <strong>{user.accountStatus ?? 'ACTIVE'}</strong>
                      </p>
                      <p className="text-xs text-slate-500 mt-1">
                        Sign-in providers:{' '}
                        <strong>
                          {authProviderIds.length > 0
                            ? authProviderIds
                                .map((id) => (id === 'google.com' ? 'Google' : id === 'password' ? 'Email & Password' : id))
                                .join(', ')
                            : 'Authenticated session'}
                        </strong>
                      </p>
                    </div>

                    {!emailVerified && (
                      <div className="p-3.5 rounded-xl border border-amber-200 bg-amber-50/80 flex flex-wrap items-center justify-between gap-3">
                        <p className="text-xs text-amber-900">
                          Your email address is not yet verified. Verify it to protect sensitive account actions.
                        </p>
                        <div className="flex flex-wrap gap-2">
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={async () => {
                              try {
                                await resendVerification();
                              } catch (err) {
                                showToast(mapFirebaseAuthError(err), 'error');
                              }
                            }}
                          >
                            Resend Verification
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={async () => {
                              try {
                                const ok = await refreshVerification();
                                showToast(ok ? 'Email verified!' : 'Not verified yet. Check your inbox.', ok ? 'success' : 'info');
                              } catch (err) {
                                showToast(mapFirebaseAuthError(err), 'error');
                              }
                            }}
                          >
                            Check Status
                          </Button>
                        </div>
                      </div>
                    )}

                    {authProviderIds.includes('password') && (
                      <form
                        className="p-4 rounded-xl border border-slate-200 bg-slate-50/70 space-y-3"
                        onSubmit={async (e) => {
                          e.preventDefault();
                          setPwBusy(true);
                          try {
                            await changeCurrentUserPassword(currentPassword, newPassword);
                            setCurrentPassword('');
                            setNewPassword('');
                            showToast('Password updated successfully.', 'success');
                          } catch (err) {
                            showToast(mapFirebaseAuthError(err), 'error');
                          } finally {
                            setPwBusy(false);
                          }
                        }}
                      >
                        <h4 className="text-xs font-bold text-[#0b1f3a] uppercase tracking-wider">Change Password</h4>
                        <div className="grid sm:grid-cols-2 gap-3">
                          <input
                            type="password"
                            autoComplete="current-password"
                            value={currentPassword}
                            onChange={(e) => setCurrentPassword(e.target.value)}
                            placeholder="Current password"
                            aria-label="Current password"
                            className="px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg text-[#0b1f3a]"
                          />
                          <input
                            type="password"
                            autoComplete="new-password"
                            value={newPassword}
                            onChange={(e) => setNewPassword(e.target.value)}
                            placeholder="New password (min 12 chars)"
                            aria-label="New password"
                            className="px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg text-[#0b1f3a]"
                          />
                        </div>
                        <Button type="submit" size="sm" variant="outline" disabled={pwBusy || !currentPassword || !newPassword}>
                          {pwBusy ? 'Updating...' : 'Update Password'}
                        </Button>
                      </form>
                    )}

                    <div className="flex flex-wrap gap-3">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={async () => {
                          try {
                            const data = await apiClient.exportAccountData();
                            const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
                            const url = URL.createObjectURL(blob);
                            const a = document.createElement('a');
                            a.href = url;
                            a.download = 'tripmate-account-export.json';
                            a.click();
                            URL.revokeObjectURL(url);
                            showToast('Your account data export has been downloaded.', 'success');
                          } catch (err) {
                            showToast(err instanceof Error ? err.message : 'Export failed.', 'error');
                          }
                        }}
                      >
                        <Download className="w-3.5 h-3.5" /> Export My Data (JSON)
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={async () => {
                          try {
                            await logoutSession();
                            navigate('/login');
                          } catch (err) {
                            showToast(err instanceof Error ? err.message : 'Could not revoke sessions.', 'error');
                          }
                        }}
                      >
                        Revoke All Sessions &amp; Sign Out
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => setDeleteConfirmOpen((v) => !v)}
                      >
                        Request Account Deletion
                      </Button>
                    </div>
                    {deleteConfirmOpen && (
                      <div className="p-4 rounded-xl border border-red-200 bg-red-50/70 space-y-3">
                        <p className="text-xs text-red-900 font-medium">
                          Type <strong>DELETE MY ACCOUNT</strong> below to revoke recorded sessions and submit a deletion request.
                        </p>
                        <div className="flex flex-wrap items-center gap-2">
                          <input
                            type="text"
                            value={deleteConfirmText}
                            onChange={(e) => setDeleteConfirmText(e.target.value)}
                            placeholder="DELETE MY ACCOUNT"
                            aria-label="Account deletion confirmation phrase"
                            className="px-3 py-1.5 text-xs bg-white border border-red-300 rounded-lg text-[#0b1f3a]"
                          />
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={async () => {
                              if (deleteConfirmText !== 'DELETE MY ACCOUNT') {
                                showToast('Please type DELETE MY ACCOUNT exactly to confirm.', 'info');
                                return;
                              }
                              try {
                                const res = await apiClient.requestAccountDeletion('DELETE MY ACCOUNT');
                                setDeleteConfirmOpen(false);
                                setDeleteConfirmText('');
                                showToast(res.message, 'info');
                              } catch (err) {
                                showToast(err instanceof Error ? err.message : 'Deletion request failed.', 'error');
                              }
                            }}
                          >
                            Confirm Request
                          </Button>
                          <button
                            type="button"
                            onClick={() => {
                              setDeleteConfirmOpen(false);
                              setDeleteConfirmText('');
                            }}
                            className="text-xs text-slate-600 hover:underline px-2 cursor-pointer"
                          >
                            Cancel
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Booking Details Modal */}
      <Modal
        open={Boolean(selectedBooking)}
        onClose={() => setSelectedBooking(null)}
        title={selectedBooking ? `Booking ${selectedBooking.reference}` : 'Booking Details'}
        subtitle="Demonstration booking record · No live reservation connected."
      >
        {selectedBooking && (
          <div className="space-y-4 text-sm">
            <div>
              <p className="font-bold text-[#0b1f3a] text-base">{selectedBooking.title}</p>
              <p className="text-slate-600">{selectedBooking.subtitle}</p>
            </div>
            <div className="grid grid-cols-2 gap-3 p-4 rounded-xl bg-slate-50 border border-slate-200 text-xs">
              <div><span className="text-slate-500">Type:</span> <strong className="text-[#0b1f3a]">{selectedBooking.type}</strong></div>
              <div><span className="text-slate-500">Status:</span> <strong className="text-[#0b1f3a]">{selectedBooking.status}</strong></div>
              <div><span className="text-slate-500">Travel Date:</span> <strong className="text-[#0b1f3a]">{selectedBooking.travelDate}</strong></div>
              <div><span className="text-slate-500">Travelers:</span> <strong className="text-[#0b1f3a]">{selectedBooking.travelers}</strong></div>
              {Object.entries(selectedBooking.details).map(([k, v]) => (
                <div key={k}><span className="text-slate-500">{k}:</span> <strong className="text-[#0b1f3a]">{v}</strong></div>
              ))}
            </div>
            <div className="flex justify-between items-center pt-2 border-t border-slate-100">
              <span className="font-mono font-bold text-lg text-[#0b1f3a]">{formatINR(selectedBooking.totalAmountINR)}</span>
              <div className="flex gap-2">
                {selectedBooking.status === 'Confirmed' && (
                  <Button
                    size="sm"
                    variant="danger"
                    onClick={() => {
                      cancelBooking(selectedBooking.id);
                      setSelectedBooking(null);
                    }}
                  >
                    Cancel Demo Booking
                  </Button>
                )}
                <Button size="sm" variant="outline" onClick={() => setSelectedBooking(null)}>Close</Button>
              </div>
            </div>
          </div>
        )}
      </Modal>

      {/* New Group Modal */}
      <Modal open={newGroupOpen} onClose={() => setNewGroupOpen(false)} title="Create group trip">
        <form onSubmit={handleCreateGroup} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Group trip name</label>
            <input required value={groupForm.title} onChange={(e) => setGroupForm((p) => ({ ...p, title: e.target.value }))} placeholder="e.g., Coorg Long Weekend" className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Destination</label>
              <input required value={groupForm.destination} onChange={(e) => setGroupForm((p) => ({ ...p, destination: e.target.value }))} placeholder="Coorg" className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg" />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Group budget (INR)</label>
              <input type="number" min={5000} value={groupForm.budget} onChange={(e) => setGroupForm((p) => ({ ...p, budget: Number(e.target.value) }))} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono" />
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Dates label</label>
            <input value={groupForm.dates} onChange={(e) => setGroupForm((p) => ({ ...p, dates: e.target.value }))} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg" />
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setNewGroupOpen(false)}>Cancel</Button>
            <Button type="submit">Create Group</Button>
          </div>
        </form>
      </Modal>

      {/* Add Expense Modal */}
      <Modal open={expenseOpen} onClose={() => setExpenseOpen(false)} title="Add group expense">
        {activeGroup && (
          <form onSubmit={handleAddExpense} className="space-y-4">
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Expense title</label>
              <input required value={expenseForm.title} onChange={(e) => setExpenseForm((p) => ({ ...p, title: e.target.value }))} placeholder="e.g., Dinner at coastal cafe" className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg" />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Category</label>
                <select value={expenseForm.category} onChange={(e) => setExpenseForm((p) => ({ ...p, category: e.target.value as Expense['category'] }))} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white">
                  {['Transport', 'Stay', 'Food', 'Activities', 'Shopping', 'Other'].map((c) => <option key={c} value={c}>{c}</option>)}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Amount (INR)</label>
                <input type="number" min={1} required value={expenseForm.amountINR} onChange={(e) => setExpenseForm((p) => ({ ...p, amountINR: Number(e.target.value) }))} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono" />
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Paid by</label>
              <select value={expenseForm.paidByMemberId} onChange={(e) => setExpenseForm((p) => ({ ...p, paidByMemberId: e.target.value }))} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white">
                {activeGroup.members.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
              </select>
            </div>
            <div>
              <p className="text-xs font-medium text-slate-600 mb-1.5">Split evenly among</p>
              <div className="flex flex-wrap gap-2">
                {activeGroup.members.map((m) => {
                  const checked = expenseForm.splitAmongMemberIds.includes(m.id);
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() =>
                        setExpenseForm((p) => ({
                          ...p,
                          splitAmongMemberIds: checked
                            ? p.splitAmongMemberIds.filter((x) => x !== m.id)
                            : [...p.splitAmongMemberIds, m.id],
                        }))
                      }
                      className={`px-3 py-1.5 text-xs rounded-lg border font-medium cursor-pointer ${
                        checked ? 'bg-[#0b1f3a] text-white border-[#0b1f3a]' : 'bg-white text-slate-600 border-slate-200'
                      }`}
                    >
                      {m.name}
                    </button>
                  );
                })}
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setExpenseOpen(false)}>Cancel</Button>
              <Button type="submit">Log Expense</Button>
            </div>
          </form>
        )}
      </Modal>

      <Modal
        open={Boolean(mapTrip)}
        onClose={() => setMapTrip(null)}
        title={mapTrip ? `${mapTrip.title} · Trip Map` : 'Trip Map'}
        maxWidthClass="max-w-4xl"
      >
        {mapTrip && (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setMapTripDay(null)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer ${
                  mapTripDay === null
                    ? 'bg-[#0b1f3a] text-white'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                All Days
              </button>
              {mapTrip.itinerary.map((d) => (
                <button
                  key={d.dayNumber}
                  type="button"
                  onClick={() => setMapTripDay(d.dayNumber)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer ${
                    mapTripDay === d.dayNumber
                      ? 'bg-[#1d4ed8] text-white'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  Day {d.dayNumber}
                </button>
              ))}
            </div>
            <TripMateMap
              title={`${mapTrip.destinationName}${mapTripDay ? ` · Day ${mapTripDay}` : ' · Full Itinerary'}`}
              stops={[
                ...(mapTrip.selectedHotel
                  ? [
                      {
                        id: `hotel-${mapTrip.selectedHotel.id}`,
                        query: `${mapTrip.selectedHotel.name}, ${mapTrip.destinationName}`,
                        label: mapTrip.selectedHotel.name,
                        category: 'hotel' as const,
                        sublabel: mapTrip.selectedHotel.locality,
                        costLabel: `${formatINR(mapTrip.selectedHotel.pricePerNightINR)}/nt`,
                      },
                    ]
                  : []),
                ...mapTrip.itinerary.flatMap((d) =>
                  d.activities.map((a) => ({
                    id: a.id,
                    query: `${a.title}, ${a.location || mapTrip.destinationName}, ${mapTrip.destinationName}`,
                    label: a.title,
                    category: 'itinerary' as const,
                    day: d.dayNumber,
                    sublabel: `${a.time} · ${a.location}`,
                    costLabel: a.estimatedCostINR > 0 ? formatINR(a.estimatedCostINR) : 'Included',
                  }))
                ),
              ]}
              fallbackPins={mapTrip.itinerary.flatMap((d) =>
                d.activities.map((a) => ({
                  id: a.id,
                  label: a.title,
                  sublabel: `${a.time} · ${a.location}`,
                  day: d.dayNumber,
                  x: a.mapX,
                  y: a.mapY,
                  costLabel: a.estimatedCostINR > 0 ? formatINR(a.estimatedCostINR) : 'Included',
                }))
              )}
              selectedDay={mapTripDay}
              heightClass="h-[380px]"
              enableRouting
              enableNearbyDiscovery
              autoComputeRoute
            />
          </div>
        )}
      </Modal>
    </div>
  );
}
