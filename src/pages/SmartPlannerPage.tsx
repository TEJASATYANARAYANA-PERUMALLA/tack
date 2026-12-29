import React, { useEffect, useMemo, useState } from 'react';
import {
  Sparkles,
  CloudRain,
  MapPin,
  Wallet,
  Calendar,
  CheckCircle2,
  AlertTriangle,
  Copy,
  Check,
  Download,
  Send,
  History,
  Users,
  ShieldCheck,
  BookOpen,
  Wrench,
  Trash2,
  Umbrella,
  Sun,
  Code2,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { Button } from '../components/ui/Button';
import { SmartPlannerSplitView } from '../components/smart-planner/SmartPlannerSplitView';
import { SmartPlannerSkeleton } from '../components/smart-planner/SmartPlannerSkeleton';
import { RagKnowledgeSourcesPanel } from '../components/smart-planner/RagKnowledgeSourcesPanel';
import {
  smartPlannerApi,
  type SmartAgentReplyDTO,
  type SmartBudgetBucket,
  type SmartGroupSummaryDTO,
  type SmartPlanResponseDTO,
  type SmartProposedChangeDTO,
} from '../services/smartPlannerApi';

const INTEREST_OPTIONS = [
  'Beaches',
  'History',
  'Food',
  'Culture',
  'Temples',
  'Museums',
  'Nature',
  'Shopping',
];

const DEFAULT_FEATURED_CITIES = [
  'Visakhapatnam',
  'Varanasi',
  'Kochi',
  'Goa',
  'Jaipur',
  'Hyderabad',
  'Mumbai',
  'Bengaluru',
  'New Delhi',
  'Udaipur',
];

const QUICK_PROMPTS = [
  'It might rain on Day 1, replace the beach visit with indoor places.',
  'Replace beaches with history and culture spots.',
  'Lower the budget to ₹6,500.',
  'Skip the afternoon stop on Day 2.',
];

function formatInr(amount: number): string {
  return `₹${Math.round(amount).toLocaleString('en-IN')}`;
}

export function SmartPlannerPage() {
  const { user, showToast, openAuthModal } = useApp();

  // Form state (preloaded with Visakhapatnam hackathon demo defaults)
  const [destination, setDestination] = useState('Visakhapatnam');
  const [startDate, setStartDate] = useState('');
  const [days, setDays] = useState(3);
  const [travelers, setTravelers] = useState(1);
  const [budgetInr, setBudgetInr] = useState(8000);
  const [pace, setPace] = useState<'relaxed' | 'balanced' | 'packed'>('balanced');
  const [interests, setInterests] = useState<string[]>(['Beaches', 'History', 'Food', 'Culture']);
  const [constraints, setConstraints] = useState('');

  // Loaded plan state
  const [plan, setPlan] = useState<SmartPlanResponseDTO | null>(null);
  const [savedTrips, setSavedTrips] = useState<
    Array<{
      id: string;
      title: string;
      destination: string;
      days: number;
      budgetInr: number;
      totalCostInr: number;
      withinBudget: boolean;
      replanned: boolean;
    }>
  >([]);
  const [featuredCities, setFeaturedCities] = useState<string[]>(DEFAULT_FEATURED_CITIES);
  const [generating, setGenerating] = useState(false);
  const [loadingTrip, setLoadingTrip] = useState(false);
  const [selectedDay, setSelectedDay] = useState<number | 'all'>('all');
  const [activeTab, setActiveTab] = useState<
    'itinerary' | 'budget' | 'agent' | 'rag' | 'history' | 'group' | 'json'
  >('itinerary');

  // Agent & replan confirmation state
  const [agentInput, setAgentInput] = useState('');
  const [agentLoading, setAgentLoading] = useState(false);
  const [agentThread, setAgentThread] = useState<
    Array<{ role: 'user' | 'assistant'; text: string; meta?: SmartAgentReplyDTO }>
  >([]);
  const [pendingProposal, setPendingProposal] = useState<SmartProposedChangeDTO | null>(null);
  const [applyingChange, setApplyingChange] = useState(false);

  // JSON copy state
  const [copiedJson, setCopiedJson] = useState(false);

  // Group travel state
  const [groupData, setGroupData] = useState<SmartGroupSummaryDTO | null>(null);
  const [newCompanionName, setNewCompanionName] = useState('');
  const [expenseTitle, setExpenseTitle] = useState('');
  const [expenseAmount, setExpenseAmount] = useState('');
  const [expensePayer, setExpensePayer] = useState('');
  const [expenseCategory, setExpenseCategory] = useState<SmartBudgetBucket>('food');
  const [expenseScope, setExpenseScope] = useState<'equal' | 'personal'>('equal');

  useEffect(() => {
    smartPlannerApi
      .getCatalog()
      .then((res) => {
        if (res.destinations.length > 0) {
          setFeaturedCities(res.destinations.map((d) => d.name));
        }
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!user) {
      setSavedTrips([]);
      return;
    }
    smartPlannerApi
      .listTrips()
      .then((res) => setSavedTrips(res.trips))
      .catch(() => {});
  }, [user]);

  useEffect(() => {
    if (plan?.tripId && user && activeTab === 'group') {
      smartPlannerApi
        .getGroupSummary(plan.tripId)
        .then((res) => {
          setGroupData(res);
          if (!expensePayer && res.companions.length > 0) {
            setExpensePayer(res.companions[0].displayName);
          }
        })
        .catch(() => {});
    }
  }, [plan?.tripId, user, activeTab, expensePayer]);

  const toggleInterest = (label: string) => {
    setInterests((prev) =>
      prev.includes(label) ? prev.filter((item) => item !== label) : [...prev, label]
    );
  };

  const applyVizagDemo = () => {
    setDestination('Visakhapatnam');
    setDays(3);
    setTravelers(1);
    setBudgetInr(8000);
    setPace('balanced');
    setInterests(['Beaches', 'History', 'Food', 'Culture']);
    setConstraints('');
  };

  const handleGenerate = async (
    e?: React.FormEvent,
    override?: {
      destination: string;
      days: number;
      travelers: number;
      budgetInr: number;
      pace: 'relaxed' | 'balanced' | 'packed';
      interests: string[];
      constraints: string;
    }
  ) => {
    e?.preventDefault();
    const targetDest = (override?.destination ?? destination).trim();
    const targetDays = override?.days ?? days;
    const targetTravelers = override?.travelers ?? travelers;
    const targetBudget = override?.budgetInr ?? budgetInr;
    const targetPace = override?.pace ?? pace;
    const targetInterests = override?.interests ?? interests;
    const targetConstraints = override?.constraints ?? constraints;

    if (!targetDest) {
      showToast('Please enter a destination city.', 'error');
      return;
    }
    setGenerating(true);
    setPendingProposal(null);
    setAgentThread([]);
    try {
      const result = await smartPlannerApi.generate({
        destination: targetDest,
        startDate,
        days: targetDays,
        travelers: targetTravelers,
        budgetInr: targetBudget,
        interests: targetInterests.length > 0 ? targetInterests : ['History', 'Culture', 'Food'],
        pace: targetPace,
        constraints: targetConstraints,
        saveToAccount: Boolean(user),
      });
      setPlan(result);
      setSelectedDay('all');
      setActiveTab('itinerary');
      if (user && result.persisted) {
        const list = await smartPlannerApi.listTrips().catch(() => null);
        if (list) setSavedTrips(list.trips);
        showToast('Smart trip created and saved to your account.', 'success');
      } else {
        showToast('Smart itinerary generated using RAG, Weather & MCP tools.', 'success');
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to generate plan.', 'error');
    } finally {
      setGenerating(false);
    }
  };

  const handleLoadSavedTrip = async (tripId: string) => {
    setLoadingTrip(true);
    try {
      const loaded = await smartPlannerApi.getTrip(tripId);
      setPlan(loaded);
      setDestination(loaded.destination);
      setDays(loaded.days);
      setTravelers(loaded.travelers);
      setBudgetInr(loaded.budgetInr);
      setPendingProposal(null);
      setActiveTab('itinerary');
      showToast(`Loaded "${loaded.title}".`, 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not load trip.', 'error');
    } finally {
      setLoadingTrip(false);
    }
  };

  const handleDeleteSavedTrip = async (tripId: string) => {
    try {
      await smartPlannerApi.deleteTrip(tripId);
      setSavedTrips((prev) => prev.filter((t) => t.id !== tripId));
      if (plan?.tripId === tripId) setPlan(null);
      showToast('Trip removed.', 'info');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not delete trip.', 'error');
    }
  };

  const handleQuickReplan = async (
    changeType: 'weather_replan' | 'preference_change' | 'budget_change' | 'time_change',
    targetDay?: number,
    targetItemId?: string,
    reason?: string
  ) => {
    if (!plan) return;
    try {
      const preview =
        plan.tripId && user
          ? await smartPlannerApi.replanSavedTrip(plan.tripId, {
              changeType,
              targetDay,
              targetItemId,
              reason: reason ?? `Quick ${changeType.replace(/_/g, ' ')}`,
              previewOnly: true,
            })
          : await smartPlannerApi.replanPreviewStateless({
              destination: plan.destination,
              days: plan.days,
              travelers: plan.travelers,
              budgetInr: plan.budgetInr,
              items: plan.items,
              changeType,
              targetDay,
              targetItemId,
              reason: reason ?? `Quick ${changeType.replace(/_/g, ' ')}`,
            });
      setPendingProposal(preview);
      setActiveTab('agent');
      showToast('Review the Before/After preview and confirm to apply.', 'info');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not prepare replan.', 'error');
    }
  };

  const handleAskAgent = async (promptOverride?: string) => {
    const msg = (promptOverride ?? agentInput).trim();
    if (!msg || !plan) return;
    setAgentInput('');
    setAgentThread((prev) => [...prev, { role: 'user', text: msg }]);
    setAgentLoading(true);
    try {
      const res = await smartPlannerApi.askAgent({
        message: msg,
        tripId: plan.tripId ?? undefined,
        destination: plan.destination,
        days: plan.days,
        travelers: plan.travelers,
        budgetInr: plan.budgetInr,
        items: plan.items,
      });
      setAgentThread((prev) => [...prev, { role: 'assistant', text: res.reply, meta: res }]);
      if (res.proposedChange) {
        setPendingProposal(res.proposedChange);
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Agent request failed.', 'error');
    } finally {
      setAgentLoading(false);
    }
  };

  const handleConfirmProposal = async () => {
    if (!plan || !pendingProposal) return;
    setApplyingChange(true);
    try {
      if (plan.tripId && user) {
        const applied = await smartPlannerApi.replanSavedTrip(plan.tripId, {
          changeType: pendingProposal.changeType,
          targetDay: pendingProposal.affectedDays[0],
          newBudgetInr: pendingProposal.newBudgetInr,
          reason: pendingProposal.reason || 'Confirmed AI replan',
          previewOnly: false,
        });
        setPlan((prev) =>
          prev
            ? {
                ...prev,
                items: applied.updatedItems,
                budget: applied.budget,
                budgetInr: applied.budget.budgetInr,
                replanned: true,
                changes: applied.changes ?? prev.changes,
                hackathonJson: applied.hackathonJson,
                mcpToolsUsed: [...prev.mcpToolsUsed, ...(applied.mcpToolsUsed ?? [])],
              }
            : prev
        );
        showToast('Changes confirmed and saved to PostgreSQL.', 'success');
      } else {
        // Stateless session apply for unsigned hackathon preview
        const nowRecord = {
          id: `local-${Date.now()}`,
          changeType: pendingProposal.changeType,
          affectedDaysJson: pendingProposal.affectedDays,
          reason: pendingProposal.reason,
          summary: pendingProposal.summary,
          createdAt: new Date().toISOString(),
        };
        setPlan((prev) =>
          prev
            ? {
                ...prev,
                items: pendingProposal.updatedItems,
                budget: pendingProposal.budget,
                budgetInr: pendingProposal.budget.budgetInr,
                replanned: true,
                changes: [nowRecord, ...prev.changes],
                hackathonJson: {
                  ...prev.hackathonJson,
                  total_cost_inr: pendingProposal.budget.total_cost_inr,
                  within_budget: pendingProposal.budget.within_budget,
                  replanned: true,
                  days: Array.from({ length: prev.days }, (_, idx) => {
                    const d = idx + 1;
                    return {
                      day: d,
                      activities: pendingProposal.updatedItems
                        .filter(
                          (it) =>
                            it.dayNumber === d &&
                            it.slot !== 'Food' &&
                            it.slot !== 'Transport' &&
                            it.slot !== 'Stay'
                        )
                        .map((a) => ({
                          slot: a.slot,
                          title: a.title,
                          category: a.category,
                          indoor: a.indoor,
                          duration_minutes: a.durationMinutes,
                          estimated_cost_inr: a.costInr,
                          cost_scope: a.costScope,
                          distance_km: a.distanceFromPrevKm,
                          distance_source: a.distanceSource,
                          status: a.status,
                        })),
                    };
                  }),
                },
              }
            : prev
        );
        showToast('Changes applied to your active session preview. Sign in to persist across reloads.', 'success');
      }
      setPendingProposal(null);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to apply replan.', 'error');
    } finally {
      setApplyingChange(false);
    }
  };

  const jsonString = useMemo(
    () => (plan ? JSON.stringify(plan.hackathonJson, null, 2) : ''),
    [plan]
  );

  const handleCopyJson = async () => {
    try {
      await navigator.clipboard.writeText(jsonString);
      setCopiedJson(true);
      setTimeout(() => setCopiedJson(false), 1800);
      showToast('Structured trip JSON copied.', 'success');
    } catch {
      showToast('Could not copy automatically.', 'info');
    }
  };

  const handleDownloadJson = () => {
    if (!plan) return;
    const blob = new Blob([jsonString], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `yatrasaathi-${plan.destination.toLowerCase().replace(/\s+/g, '-')}-${plan.days}d.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleAddCompanion = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!plan?.tripId || !newCompanionName.trim()) return;
    try {
      await smartPlannerApi.addCompanion(plan.tripId, { displayName: newCompanionName.trim() });
      setNewCompanionName('');
      const refreshed = await smartPlannerApi.getGroupSummary(plan.tripId);
      setGroupData(refreshed);
      showToast('Companion added.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to add companion.', 'error');
    }
  };

  const handleAddExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!plan?.tripId || !expenseTitle.trim() || !Number(expenseAmount) || !expensePayer.trim()) return;
    try {
      await smartPlannerApi.addExpense(plan.tripId, {
        paidByName: expensePayer.trim(),
        title: expenseTitle.trim(),
        category: expenseCategory,
        amountInr: Number(expenseAmount),
        splitScope: expenseScope,
      });
      setExpenseTitle('');
      setExpenseAmount('');
      const refreshed = await smartPlannerApi.getGroupSummary(plan.tripId);
      setGroupData(refreshed);
      showToast('Expense logged and split updated.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to add expense.', 'error');
    }
  };

  const dayNumbers = useMemo(() => {
    if (!plan) return [];
    return Array.from({ length: plan.days }, (_, i) => i + 1);
  }, [plan]);

  return (
    <div className="bg-slate-50 min-h-[calc(100vh-4rem)] pb-16">
      {/* Compact Header Banner */}
      <section className="bg-[#0b1f3a] text-white py-6">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="max-w-2xl">
            <p className="text-xs text-sky-200 font-medium mb-1">
              YatraSaathi AI · {featuredCities.length} Indian Cities · RAG, Weather &amp; MCP
            </p>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">
              Smart AI Trip Planner
            </h1>
            <p className="text-slate-300 text-sm mt-1 leading-relaxed">
              Grounded itineraries with synced MapLibre routing, live Open-Meteo forecasts, deterministic INR budgets, and rain-safe replanning.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={applyVizagDemo}
              className="px-3.5 py-2 rounded-lg bg-white/10 hover:bg-white/20 border border-white/20 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer"
            >
              Load Vizag Defaults
            </button>
            <Button
              variant="primary"
              size="md"
              onClick={() => {
                applyVizagDemo();
                void handleGenerate(undefined, {
                  destination: 'Visakhapatnam',
                  days: 3,
                  travelers: 1,
                  budgetInr: 8000,
                  pace: 'balanced',
                  interests: ['Beaches', 'History', 'Food', 'Culture'],
                  constraints: '',
                });
              }}
              disabled={generating}
            >
              <Sparkles className="w-4 h-4" />
              {generating ? 'Planning...' : 'Run Vizag Demo'}
            </Button>
          </div>
        </div>
      </section>

      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 pt-5 grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Left Sidebar: Compact Trip Form & Saved Trips */}
        <aside className="lg:col-span-3 space-y-4">
          <form
            onSubmit={(e) => void handleGenerate(e)}
            className="bg-white rounded-xl border border-slate-200 p-4 space-y-3.5"
          >
            <h2 className="text-sm font-bold text-[#0b1f3a] flex items-center gap-1.5">
              <Calendar className="w-4 h-4 text-[#1d4ed8]" />
              Plan Your Trip
            </h2>

            <div>
              <label htmlFor="sp-dest" className="block text-xs font-semibold text-slate-700 mb-1">
                Destination
              </label>
              <input
                id="sp-dest"
                type="text"
                value={destination}
                onChange={(e) => setDestination(e.target.value)}
                placeholder="e.g., Visakhapatnam, Varanasi, Kochi"
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 focus:border-[#1d4ed8] focus:outline-none"
                required
              />
              <div className="flex flex-wrap gap-1 mt-2">
                {featuredCities.map((city) => (
                  <button
                    key={city}
                    type="button"
                    onClick={() => setDestination(city)}
                    className={`px-2 py-0.5 rounded-md text-[11px] font-medium border transition-colors cursor-pointer ${
                      destination.toLowerCase() === city.toLowerCase()
                        ? 'bg-[#eff6ff] border-[#1d4ed8] text-[#1d4ed8]'
                        : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    {city}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="sp-days" className="block text-xs font-semibold text-slate-700 mb-1">
                  Days (1–10)
                </label>
                <input
                  id="sp-days"
                  type="number"
                  min={1}
                  max={10}
                  value={days}
                  onChange={(e) => setDays(Math.max(1, Math.min(10, Number(e.target.value) || 1)))}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 focus:border-[#1d4ed8] focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="sp-travelers" className="block text-xs font-semibold text-slate-700 mb-1">
                  Travelers
                </label>
                <input
                  id="sp-travelers"
                  type="number"
                  min={1}
                  max={20}
                  value={travelers}
                  onChange={(e) => setTravelers(Math.max(1, Math.min(20, Number(e.target.value) || 1)))}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 focus:border-[#1d4ed8] focus:outline-none"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="sp-budget" className="block text-xs font-semibold text-slate-700 mb-1">
                  Total Budget (INR)
                </label>
                <input
                  id="sp-budget"
                  type="number"
                  min={500}
                  step={500}
                  value={budgetInr}
                  onChange={(e) => setBudgetInr(Math.max(500, Number(e.target.value) || 500))}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 focus:border-[#1d4ed8] focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="sp-pace" className="block text-xs font-semibold text-slate-700 mb-1">
                  Pace
                </label>
                <select
                  id="sp-pace"
                  value={pace}
                  onChange={(e) => setPace(e.target.value as 'relaxed' | 'balanced' | 'packed')}
                  className="w-full px-2.5 py-2 text-sm rounded-lg border border-slate-300 bg-white focus:border-[#1d4ed8] focus:outline-none"
                >
                  <option value="relaxed">Relaxed (2/d)</option>
                  <option value="balanced">Balanced (3/d)</option>
                  <option value="packed">Packed (4/d)</option>
                </select>
              </div>
            </div>

            <div>
              <label htmlFor="sp-date" className="block text-xs font-semibold text-slate-700 mb-1">
                Start Date (optional)
              </label>
              <input
                id="sp-date"
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 focus:border-[#1d4ed8] focus:outline-none"
              />
            </div>

            <div>
              <span className="block text-xs font-semibold text-slate-700 mb-1.5">Interests</span>
              <div className="flex flex-wrap gap-1.5">
                {INTEREST_OPTIONS.map((tag) => {
                  const active = interests.includes(tag);
                  return (
                    <button
                      key={tag}
                      type="button"
                      onClick={() => toggleInterest(tag)}
                      className={`px-2.5 py-1 rounded-full text-xs font-medium border transition-colors cursor-pointer ${
                        active
                          ? 'bg-[#0b1f3a] border-[#0b1f3a] text-white'
                          : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      {tag}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <label htmlFor="sp-constraints" className="block text-xs font-semibold text-slate-700 mb-1">
                Constraints (optional)
              </label>
              <input
                id="sp-constraints"
                type="text"
                value={constraints}
                onChange={(e) => setConstraints(e.target.value)}
                placeholder="e.g., avoid beaches, indoor only"
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 focus:border-[#1d4ed8] focus:outline-none"
              />
            </div>

            <Button type="submit" fullWidth size="lg" disabled={generating}>
              <Sparkles className="w-4 h-4" />
              {generating ? 'Generating Smart Plan...' : 'Generate Smart Itinerary'}
            </Button>

            <p className="text-[11px] text-slate-500 leading-relaxed flex items-start gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
              Planning workspace only — never charges cards or creates fake bookings. All INR costs are labeled estimates.
            </p>
          </form>

          {/* Saved Trips List */}
          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-sm font-bold text-[#0b1f3a]">My Saved Smart Trips</h3>
              {!user && (
                <button
                  type="button"
                  onClick={() => openAuthModal('login')}
                  className="text-xs font-semibold text-[#1d4ed8] hover:underline cursor-pointer"
                >
                  Sign in to save
                </button>
              )}
            </div>
            {user && savedTrips.length === 0 && (
              <p className="text-xs text-slate-500">
                No saved Smart Planner trips yet. Generate one above to persist it to PostgreSQL.
              </p>
            )}
            {user && savedTrips.length > 0 && (
              <ul className="space-y-2">
                {savedTrips.map((t) => (
                  <li
                    key={t.id}
                    className={`p-3 rounded-xl border text-xs flex items-center justify-between gap-2 ${
                      plan?.tripId === t.id
                        ? 'bg-[#eff6ff] border-[#1d4ed8]/40'
                        : 'bg-slate-50 border-slate-200'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => void handleLoadSavedTrip(t.id)}
                      className="text-left flex-1 min-w-0 cursor-pointer"
                    >
                      <p className="font-semibold text-[#0b1f3a] truncate">{t.title}</p>
                      <p className="text-slate-500 mt-0.5">
                        {t.days}d · Est. {formatInr(t.totalCostInr)} / {formatInr(t.budgetInr)}
                        {t.replanned ? ' · Replanned' : ''}
                      </p>
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDeleteSavedTrip(t.id)}
                      aria-label={`Delete ${t.title}`}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
            {!user && (
              <p className="text-xs text-slate-500 leading-relaxed">
                Preview mode works immediately without login. Sign in to save trips, change history, and group splits permanently in PostgreSQL.
              </p>
            )}
          </div>
        </aside>

        {/* Main Panel: Split-View Workspace */}
        <main className="lg:col-span-9 space-y-4">
          {generating || loadingTrip ? (
            <SmartPlannerSkeleton />
          ) : !plan ? (
            <div className="bg-white rounded-xl border border-dashed border-slate-300 p-8 text-center space-y-4">
              <div className="w-11 h-11 rounded-xl bg-[#eff6ff] text-[#1d4ed8] flex items-center justify-center mx-auto">
                <MapPin className="w-5 h-5" />
              </div>
              <div className="space-y-1.5">
                <h2 className="text-lg font-bold text-[#0b1f3a]">Ready to build your synced itinerary</h2>
                <p className="text-sm text-slate-600 max-w-xl mx-auto leading-relaxed">
                  Select any of our <strong>{featuredCities.length} curated Indian cities</strong> (including Visakhapatnam, Varanasi, Kochi, Goa, Jaipur, Hyderabad, Mumbai, Bengaluru, New Delhi, and Udaipur) for a split-view itinerary synced to live MapLibre pins, RAG citations, Open-Meteo weather, and rain-safe replanning.
                </p>
              </div>
              <div className="flex flex-wrap justify-center gap-2">
                <Button variant="primary" size="md" onClick={() => void handleGenerate()} disabled={generating}>
                  <Sparkles className="w-4 h-4" />
                  Generate {destination || 'Visakhapatnam'} Plan
                </Button>
                <button
                  type="button"
                  onClick={() => {
                    setDestination('Varanasi');
                    setDays(3);
                    setTravelers(1);
                    setBudgetInr(7500);
                    setPace('balanced');
                    setInterests(['Temples', 'History', 'Food', 'Culture']);
                    setConstraints('');
                    void handleGenerate(undefined, {
                      destination: 'Varanasi',
                      days: 3,
                      travelers: 1,
                      budgetInr: 7500,
                      pace: 'balanced',
                      interests: ['Temples', 'History', 'Food', 'Culture'],
                      constraints: '',
                    });
                  }}
                  className="px-4 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-[#0b1f3a] cursor-pointer"
                >
                  Try Varanasi (3d · ₹7,500)
                </button>
              </div>
            </div>
          ) : (
            <>
              {/* Compact Summary Strip + Live Weather */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="md:col-span-2 bg-white rounded-xl border border-slate-200 p-4 flex flex-col justify-between gap-3">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <h2 className="text-lg font-bold text-[#0b1f3a]">{plan.title}</h2>
                      <p className="text-xs text-slate-500 mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 tabular-nums">
                        <span>{plan.days} Days</span>
                        <span aria-hidden="true">·</span>
                        <span>{plan.travelers} Traveler(s)</span>
                        <span aria-hidden="true">·</span>
                        <span className="capitalize">{plan.pace} pace</span>
                        {plan.replanned && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="font-semibold text-amber-700">Replanned</span>
                          </>
                        )}
                        <span aria-hidden="true">·</span>
                        <span
                          className={`inline-flex items-center gap-1 font-semibold ${
                            plan.budget.within_budget ? 'text-emerald-700' : 'text-rose-700'
                          }`}
                        >
                          {plan.budget.within_budget ? (
                            <CheckCircle2 className="w-3.5 h-3.5" />
                          ) : (
                            <AlertTriangle className="w-3.5 h-3.5" />
                          )}
                          {plan.budget.within_budget ? 'Within Budget' : 'Over Budget'}
                        </span>
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="text-[11px] text-slate-500">Estimated Total</p>
                      <p className="text-xl font-bold font-mono tabular-nums text-[#0b1f3a]">
                        {formatInr(plan.budget.total_cost_inr)}
                      </p>
                      <p className="text-[11px] text-slate-500 tabular-nums">
                        Target {formatInr(plan.budgetInr)} ·{' '}
                        {plan.budget.remaining_budget_inr >= 0
                          ? `${formatInr(plan.budget.remaining_budget_inr)} left`
                          : `${formatInr(Math.abs(plan.budget.remaining_budget_inr))} over`}
                      </p>
                    </div>
                  </div>
                  <div className="pt-2.5 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
                    <span className="flex items-center gap-1.5 tabular-nums">
                      <Wrench className="w-3.5 h-3.5 text-[#1d4ed8]" />
                      {plan.mcpToolsUsed.length} MCP tool call(s) · {plan.ragSources.length} RAG citation(s)
                    </span>
                    <span>
                      Distances:{' '}
                      <strong className="text-slate-700">
                        {plan.distanceSource === 'road' ? 'Road (OSRM)' : 'Straight-line estimate'}
                      </strong>
                    </span>
                  </div>
                </div>

                {/* Live Weather Card */}
                <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5 flex flex-col justify-between">
                  <div>
                    <div className="flex items-center justify-between">
                      <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide">
                        Live Weather
                      </p>
                      {plan.weather.rainRisk ? (
                        <CloudRain className="w-4 h-4 text-sky-600" />
                      ) : (
                        <Sun className="w-4 h-4 text-amber-500" />
                      )}
                    </div>
                    {plan.weather.available ? (
                      <>
                        <p className="text-2xl font-bold text-[#0b1f3a] mt-1">
                          {plan.weather.temperatureC != null ? `${plan.weather.temperatureC}°C` : '—'}
                        </p>
                        <p className="text-xs text-slate-700 font-medium">{plan.weather.condition}</p>
                        <p className="text-[11px] text-slate-500 mt-1">
                          Source: {plan.weather.provider}
                        </p>
                      </>
                    ) : (
                      <p className="text-xs text-slate-600 mt-2">
                        {plan.weather.note ?? 'Live forecast temporarily unavailable.'}
                      </p>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      void handleQuickReplan(
                        'weather_replan',
                        1,
                        undefined,
                        'Rain contingency — replace outdoor stops on Day 1 with indoor alternatives'
                      )
                    }
                    className="mt-3 w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg bg-sky-50 hover:bg-sky-100 text-sky-800 text-xs font-semibold border border-sky-200 cursor-pointer"
                  >
                    <Umbrella className="w-3.5 h-3.5" />
                    Replan Day 1 for Rain
                  </button>
                </div>
              </div>

              {/* Navigation Tabs (Single-Row, Split Itinerary & Map default) */}
              <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
                <div
                  className="flex flex-nowrap sm:flex-wrap overflow-x-auto no-scrollbar border-b border-slate-200 px-2 pt-1.5 gap-1"
                  role="tablist"
                >
                  {[
                    { id: 'itinerary', label: 'Itinerary & Map', icon: MapPin },
                    { id: 'budget', label: 'Budget', icon: Wallet },
                    { id: 'agent', label: 'AI Agent', icon: Sparkles },
                    { id: 'rag', label: `RAG (${plan.ragSources.length})`, icon: BookOpen },
                    { id: 'history', label: `History (${plan.changes.length})`, icon: History },
                    { id: 'group', label: 'Group', icon: Users },
                    { id: 'json', label: 'JSON', icon: Code2 },
                  ].map((tab) => {
                    const Icon = tab.icon;
                    const active = activeTab === tab.id;
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        role="tab"
                        aria-selected={active}
                        onClick={() => setActiveTab(tab.id as typeof activeTab)}
                        className={`flex items-center gap-1.5 px-3 py-2 text-xs font-medium whitespace-nowrap shrink-0 rounded-t-lg border-b-2 cursor-pointer transition-colors ${
                          active
                            ? 'text-[#1d4ed8] border-[#1d4ed8] bg-[#eff6ff]/60'
                            : 'text-slate-600 border-transparent hover:text-[#0b1f3a] hover:bg-slate-50'
                        }`}
                      >
                        <Icon className="w-3.5 h-3.5" />
                        {tab.label}
                      </button>
                    );
                  })}
                </div>

                <div className="p-4">
                  {/* TAB: SPLIT-VIEW ITINERARY + SYNCED LIVE MAP */}
                  {activeTab === 'itinerary' && (
                    <SmartPlannerSplitView
                      plan={plan}
                      dayNumbers={dayNumbers}
                      selectedDay={selectedDay}
                      onSelectDay={setSelectedDay}
                      onQuickReplan={(changeType, targetDay, targetItemId, reason) =>
                        void handleQuickReplan(changeType, targetDay, targetItemId, reason)
                      }
                      onOpenRag={() => setActiveTab('rag')}
                    />
                  )}

                  {/* TAB: RAG KNOWLEDGE SOURCES */}
                  {activeTab === 'rag' && (
                    <RagKnowledgeSourcesPanel
                      planSources={plan.ragSources}
                      agentSources={agentThread.flatMap((m) => m.meta?.ragSources ?? [])}
                      destination={plan.destination}
                    />
                  )}

                  {/* TAB: BUDGET */}
                  {activeTab === 'budget' && (
                    <div className="space-y-5">
                      <div className="flex flex-wrap items-center justify-between gap-3 p-4 rounded-xl bg-slate-50 border border-slate-200">
                        <div>
                          <p className="text-xs font-semibold text-slate-500 uppercase">
                            Programmatic Budget Engine (Estimates Only)
                          </p>
                          <p className="text-2xl font-bold font-mono text-[#0b1f3a] mt-0.5">
                            {formatInr(plan.budget.total_cost_inr)}
                          </p>
                          <p className="text-xs text-slate-600 mt-0.5">
                            Per person: <strong>{formatInr(plan.budget.per_person_cost_inr)}</strong> · Target:{' '}
                            <strong>{formatInr(plan.budget.budgetInr)}</strong>
                          </p>
                        </div>
                        <div className="text-right">
                          <span
                            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold ${
                              plan.budget.within_budget
                                ? 'bg-emerald-100 text-emerald-800'
                                : 'bg-rose-100 text-rose-800'
                            }`}
                          >
                            {plan.budget.within_budget ? (
                              <CheckCircle2 className="w-4 h-4" />
                            ) : (
                              <AlertTriangle className="w-4 h-4" />
                            )}
                            {plan.budget.within_budget
                              ? `${formatInr(plan.budget.remaining_budget_inr)} remaining`
                              : `${formatInr(Math.abs(plan.budget.remaining_budget_inr))} over target`}
                          </span>
                        </div>
                      </div>

                      <div className="space-y-3">
                        {[
                          { label: 'Transportation (group)', value: plan.budget.transportation, color: 'bg-blue-600' },
                          { label: 'Accommodation (group)', value: plan.budget.accommodation, color: 'bg-indigo-600' },
                          { label: 'Food & Dining (per traveler × count)', value: plan.budget.food, color: 'bg-emerald-600' },
                          { label: 'Entry Tickets & Activities', value: plan.budget.entry_tickets_activities, color: 'bg-amber-500' },
                          { label: 'Other / Buffer', value: plan.budget.other, color: 'bg-slate-500' },
                        ].map((row) => {
                          const pct =
                            plan.budget.total_cost_inr > 0
                              ? Math.min(100, Math.round((row.value / plan.budget.total_cost_inr) * 100))
                              : 0;
                          return (
                            <div key={row.label} className="space-y-1">
                              <div className="flex items-center justify-between text-xs">
                                <span className="font-medium text-slate-700">{row.label}</span>
                                <span className="font-mono font-semibold text-[#0b1f3a]">
                                  {formatInr(row.value)} ({pct}%)
                                </span>
                              </div>
                              <div className="h-2.5 rounded-full bg-slate-100 overflow-hidden">
                                <div
                                  className={`h-full rounded-full ${row.color}`}
                                  style={{ width: `${pct}%` }}
                                />
                              </div>
                            </div>
                          );
                        })}
                      </div>

                      <p className="text-xs text-slate-500 bg-amber-50 border border-amber-200 rounded-xl p-3 leading-relaxed">
                        {plan.budget.note}
                      </p>
                    </div>
                  )}

                  {/* TAB: AI AGENT & DYNAMIC REPLANNING */}
                  {activeTab === 'agent' && (
                    <div className="space-y-5">
                      <div className="flex flex-wrap gap-2">
                        {QUICK_PROMPTS.map((qp) => (
                          <button
                            key={qp}
                            type="button"
                            onClick={() => void handleAskAgent(qp)}
                            disabled={agentLoading}
                            className="px-3 py-1.5 rounded-lg bg-slate-50 hover:bg-[#eff6ff] border border-slate-200 hover:border-[#1d4ed8]/40 text-xs text-slate-700 cursor-pointer transition-colors"
                          >
                            {qp}
                          </button>
                        ))}
                      </div>

                      {pendingProposal && (
                        <div className="rounded-xl border-2 border-amber-300 bg-amber-50/70 p-4 space-y-3">
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <p className="text-xs font-bold uppercase tracking-wide text-amber-800">
                                Review Proposed Change Before Saving
                              </p>
                              <p className="text-sm font-semibold text-[#0b1f3a] mt-1">
                                {pendingProposal.summary}
                              </p>
                              <p className="text-xs text-slate-600 mt-1">
                                Affected day(s):{' '}
                                <strong>
                                  {pendingProposal.affectedDays.length > 0
                                    ? `Day ${pendingProposal.affectedDays.join(', ')}`
                                    : 'Budget totals only'}
                                </strong>{' '}
                                · New estimated total:{' '}
                                <strong>{formatInr(pendingProposal.budget.total_cost_inr)}</strong>
                              </p>
                            </div>
                          </div>

                          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                            <div className="bg-white border border-slate-200 rounded-lg p-3">
                              <p className="font-bold text-slate-600 mb-1.5">Before</p>
                              <ul className="space-y-1">
                                {pendingProposal.beforeSnapshot
                                  .filter((b) => pendingProposal.affectedDays.includes(b.dayNumber) && b.slot !== 'Food' && b.slot !== 'Transport' && b.slot !== 'Stay')
                                  .map((b) => (
                                    <li key={b.id} className="text-slate-600">
                                      D{b.dayNumber} {b.slot}: <span className="font-medium text-slate-800">{b.title}</span>
                                    </li>
                                  ))}
                              </ul>
                            </div>
                            <div className="bg-white border border-emerald-200 rounded-lg p-3">
                              <p className="font-bold text-emerald-700 mb-1.5">After</p>
                              <ul className="space-y-1">
                                {pendingProposal.afterSnapshot
                                  .filter((a) => pendingProposal.affectedDays.includes(a.dayNumber) && a.slot !== 'Food' && a.slot !== 'Transport' && a.slot !== 'Stay')
                                  .map((a) => (
                                    <li key={a.id} className="text-slate-700">
                                      D{a.dayNumber} {a.slot}:{' '}
                                      <span className="font-semibold text-emerald-800">{a.title}</span>{' '}
                                      {a.status === 'replaced' && '(Replaced)'}
                                      {a.status === 'skipped' && '(Skipped)'}
                                    </li>
                                  ))}
                              </ul>
                            </div>
                          </div>

                          <div className="flex flex-wrap gap-2">
                            <Button
                              variant="primary"
                              size="sm"
                              onClick={() => void handleConfirmProposal()}
                              disabled={applyingChange}
                            >
                              <CheckCircle2 className="w-4 h-4" />
                              {applyingChange ? 'Applying...' : 'Confirm & Apply Changes'}
                            </Button>
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => setPendingProposal(null)}
                            >
                              Cancel
                            </Button>
                          </div>
                        </div>
                      )}

                      <div className="space-y-3 max-h-[340px] overflow-y-auto pr-1">
                        {agentThread.length === 0 && !pendingProposal && (
                          <p className="text-xs text-slate-500 p-4 rounded-xl bg-slate-50 border border-slate-200">
                            Ask the YatraSaathi AI Travel Agent to check weather, cite local RAG knowledge, or modify your itinerary (e.g., rain contingency, swap beaches for history, lower budget). Every significant update asks for your confirmation first.
                          </p>
                        )}
                        {agentThread.map((msg, i) => (
                          <div
                            key={i}
                            className={`rounded-xl p-3.5 text-sm leading-relaxed ${
                              msg.role === 'user'
                                ? 'bg-[#0b1f3a] text-white ml-8'
                                : 'bg-slate-50 border border-slate-200 text-slate-800 mr-8'
                            }`}
                          >
                            <p className="whitespace-pre-line">{msg.text}</p>
                            {msg.meta && (
                              <div className="mt-2 pt-2 border-t border-slate-200 flex flex-wrap gap-2 text-[10px] text-slate-500">
                                <span>Model: {msg.meta.model}</span>
                                <span>· MCP tools: {msg.meta.mcpToolsUsed.map((t) => t.toolName).join(', ')}</span>
                                <span>· RAG refs: {msg.meta.ragSources.length}</span>
                              </div>
                            )}
                          </div>
                        ))}
                      </div>

                      <form
                        onSubmit={(e) => {
                          e.preventDefault();
                          void handleAskAgent();
                        }}
                        className="flex gap-2"
                      >
                        <input
                          type="text"
                          value={agentInput}
                          onChange={(e) => setAgentInput(e.target.value)}
                          placeholder="Ask to replan for rain, swap stops, lower budget..."
                          className="flex-1 px-3.5 py-2.5 text-sm rounded-xl border border-slate-300 focus:border-[#1d4ed8] focus:outline-none"
                        />
                        <Button type="submit" disabled={agentLoading || !agentInput.trim()}>
                          <Send className="w-4 h-4" />
                          {agentLoading ? 'Thinking...' : 'Send'}
                        </Button>
                      </form>
                    </div>
                  )}

                  {/* TAB: HISTORY */}
                  {activeTab === 'history' && (
                    <div className="space-y-3">
                      {plan.changes.length === 0 ? (
                        <p className="text-sm text-slate-500 p-4 rounded-xl bg-slate-50 border border-slate-200">
                          No replan history logged yet. Apply a rain or preference replan to record a before/after audit entry.
                        </p>
                      ) : (
                        plan.changes.map((ch) => (
                          <div key={ch.id} className="p-4 rounded-xl border border-slate-200 bg-slate-50 space-y-1">
                            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                              <span className="font-bold text-[#1d4ed8] uppercase tracking-wide">
                                {ch.changeType.replace(/_/g, ' ')}
                              </span>
                              <span className="text-slate-500">
                                {new Date(ch.createdAt).toLocaleString('en-IN')}
                              </span>
                            </div>
                            <p className="text-sm font-semibold text-[#0b1f3a]">{ch.summary}</p>
                            <p className="text-xs text-slate-600">
                              Reason: {ch.reason} · Affected day(s):{' '}
                              {Array.isArray(ch.affectedDaysJson) && ch.affectedDaysJson.length > 0
                                ? ch.affectedDaysJson.join(', ')
                                : 'All / Budget'}
                            </p>
                          </div>
                        ))
                      )}
                    </div>
                  )}

                  {/* TAB: GROUP TRAVEL BONUS */}
                  {activeTab === 'group' && (
                    <div className="space-y-5">
                      {!user || !plan.tripId ? (
                        <div className="p-5 rounded-xl bg-slate-50 border border-slate-200 text-sm text-slate-700 space-y-3">
                          <p>
                            Sign in and save your trip to manage companions, log shared expenses, and compute automatic who-owes-whom settlements in PostgreSQL.
                          </p>
                          {!user && (
                            <Button variant="primary" size="sm" onClick={() => openAuthModal('login')}>
                              Sign in to enable Group Split
                            </Button>
                          )}
                        </div>
                      ) : (
                        <>
                          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            <form onSubmit={handleAddCompanion} className="p-4 rounded-xl border border-slate-200 space-y-3">
                              <h4 className="text-xs font-bold text-[#0b1f3a] uppercase">Add Companion</h4>
                              <div className="flex gap-2">
                                <input
                                  type="text"
                                  value={newCompanionName}
                                  onChange={(e) => setNewCompanionName(e.target.value)}
                                  placeholder="e.g., Priya"
                                  className="flex-1 px-3 py-2 text-sm rounded-lg border border-slate-300"
                                />
                                <Button type="submit" size="sm">Add</Button>
                              </div>
                              <ul className="text-xs text-slate-600 space-y-1">
                                {(groupData?.companions ?? []).map((c) => (
                                  <li key={c.id}>• {c.displayName} ({c.role})</li>
                                ))}
                              </ul>
                            </form>

                            <form onSubmit={handleAddExpense} className="p-4 rounded-xl border border-slate-200 space-y-2.5">
                              <h4 className="text-xs font-bold text-[#0b1f3a] uppercase">Log Shared Expense</h4>
                              <input
                                type="text"
                                value={expenseTitle}
                                onChange={(e) => setExpenseTitle(e.target.value)}
                                placeholder="Expense title (e.g., Auto & lunch)"
                                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300"
                              />
                              <div className="grid grid-cols-2 gap-2">
                                <input
                                  type="number"
                                  min={1}
                                  value={expenseAmount}
                                  onChange={(e) => setExpenseAmount(e.target.value)}
                                  placeholder="Amount ₹"
                                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300"
                                />
                                <input
                                  type="text"
                                  value={expensePayer}
                                  onChange={(e) => setExpensePayer(e.target.value)}
                                  placeholder="Paid by"
                                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300"
                                />
                              </div>
                              <div className="grid grid-cols-2 gap-2">
                                <select
                                  value={expenseCategory}
                                  onChange={(e) => setExpenseCategory(e.target.value as SmartBudgetBucket)}
                                  className="px-2 py-2 text-xs rounded-lg border border-slate-300 bg-white"
                                >
                                  <option value="food">Food</option>
                                  <option value="transportation">Transportation</option>
                                  <option value="accommodation">Accommodation</option>
                                  <option value="entry_tickets_activities">Tickets/Activities</option>
                                  <option value="other">Other</option>
                                </select>
                                <select
                                  value={expenseScope}
                                  onChange={(e) => setExpenseScope(e.target.value as 'equal' | 'personal')}
                                  className="px-2 py-2 text-xs rounded-lg border border-slate-300 bg-white"
                                >
                                  <option value="equal">Split equally</option>
                                  <option value="personal">Personal only</option>
                                </select>
                              </div>
                              <Button type="submit" size="sm" fullWidth>Log Expense</Button>
                            </form>
                          </div>

                          {groupData && (
                            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3 text-xs">
                              <div className="flex flex-wrap gap-4">
                                <span>Total Spent: <strong>{formatInr(groupData.summary.totalSpentInr)}</strong></span>
                                <span>Equal Share / Person: <strong>{formatInr(groupData.summary.equalSharePerPersonInr)}</strong></span>
                              </div>
                              {groupData.summary.settlements.length > 0 && (
                                <div className="space-y-1">
                                  <p className="font-bold text-[#0b1f3a]">Who Pays Whom:</p>
                                  {groupData.summary.settlements.map((s, idx) => (
                                    <p key={idx} className="text-slate-700">
                                      <strong>{s.from}</strong> → <strong>{s.to}</strong>:{' '}
                                      <span className="font-mono font-semibold text-emerald-700">
                                        {formatInr(s.amountInr)}
                                      </span>
                                    </p>
                                  ))}
                                </div>
                              )}
                            </div>
                          )}
                        </>
                      )}
                    </div>
                  )}

                  {/* TAB: JSON OUTPUT */}
                  {activeTab === 'json' && (
                    <div className="space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="text-xs text-slate-600">
                          Valid structured JSON matching the YatraSaathi hackathon schema.
                        </p>
                        <div className="flex gap-2">
                          <Button variant="outline" size="sm" onClick={() => void handleCopyJson()}>
                            {copiedJson ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                            {copiedJson ? 'Copied' : 'Copy JSON'}
                          </Button>
                          <Button variant="primary" size="sm" onClick={handleDownloadJson}>
                            <Download className="w-3.5 h-3.5" />
                            Download
                          </Button>
                        </div>
                      </div>
                      <pre className="p-4 rounded-xl bg-[#0b1f3a] text-sky-100 text-xs font-mono overflow-x-auto max-h-[420px] leading-relaxed">
                        {jsonString}
                      </pre>
                    </div>
                  )}
                </div>
              </div>
            </>
          )}
        </main>
      </div>
    </div>
  );
}
export default SmartPlannerPage;
