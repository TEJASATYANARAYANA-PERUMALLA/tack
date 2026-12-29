import React, { useCallback, useEffect, useState } from 'react';
import {
  Users,
  Compass,
  Globe2,
  MessageSquare,
  Star,
  Award,
  Sparkles,
  Heart,
  Bookmark,
  Flag,
  Send,
  Plus,
  CheckCircle2,
  Copy,
  ShieldCheck,
  Wallet,
  Vote,
  UserPlus,
  Search,
  Lock,
  ArrowRight,
  Radio,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import {
  apiClient,
  type SocialCommunityDTO,
  type SocialFeedPostDTO,
  type SocialGroupSummaryDTO,
  type SocialGroupWorkspaceDTO,
  type SocialProfileDTO,
  type SocialReviewDTO,
  type SocialRewardsDTO,
  type SocialTravellerDTO,
} from '../services/apiClient';
import { formatINR } from '../utils/calculations';

type SocialTab = 'feed' | 'travellers' | 'communities' | 'groups' | 'reviews' | 'rewards' | 'ai';

const TABS: Array<{ id: SocialTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'feed', label: 'Explore Feed', icon: Compass },
  { id: 'travellers', label: 'Travellers', icon: Users },
  { id: 'communities', label: 'Communities', icon: Globe2 },
  { id: 'groups', label: 'Group Hub', icon: Wallet },
  { id: 'reviews', label: 'Reviews', icon: Star },
  { id: 'rewards', label: 'Rewards & Referrals', icon: Award },
  { id: 'ai', label: 'AI Social Guide', icon: Sparkles },
];

const COMMUNITY_CATEGORIES = ['All', 'Regional', 'Global', 'Budget', 'Style', 'Outdoor', 'Culture', 'Transport', 'Creative'];

export default function SocialEcosystemPage() {
  const { user, isFirebaseAuthenticated, showToast } = useApp();
  const [tab, setTab] = useState<SocialTab>('feed');

  // Public data
  const [feed, setFeed] = useState<SocialFeedPostDTO[]>([]);
  const [feedSearch, setFeedSearch] = useState('');
  const [feedLoading, setFeedLoading] = useState(false);

  const [communities, setCommunities] = useState<SocialCommunityDTO[]>([]);
  const [commCategory, setCommCategory] = useState('All');
  const [commSearch, setCommSearch] = useState('');

  const [travellers, setTravellers] = useState<SocialTravellerDTO[]>([]);
  const [travellerSearch, setTravellerSearch] = useState('');
  const [myProfile, setMyProfile] = useState<SocialProfileDTO | null>(null);
  const [profileForm, setProfileForm] = useState({
    displayName: user?.name || '',
    bio: '',
    homeCity: user?.city || '',
    homeCountry: 'India',
    travelStyle: 'cultural',
    visibility: 'PRIVATE' as 'PUBLIC' | 'PRIVATE',
    allowConnections: true,
    allowGroupInvites: true,
  });

  const [reviews, setReviews] = useState<SocialReviewDTO[]>([]);
  const [reviewSearch, setReviewSearch] = useState('');
  const [reviewForm, setReviewForm] = useState({
    entityType: 'destination' as 'destination' | 'attraction' | 'hotel' | 'restaurant' | 'activity',
    entityName: '',
    rating: 5,
    title: '',
    body: '',
    bookingId: '',
  });

  // Post composer
  const [showPostForm, setShowPostForm] = useState(false);
  const [postForm, setPostForm] = useState({
    destinationName: '',
    title: '',
    body: '',
    visibility: 'PUBLIC' as 'PUBLIC' | 'PRIVATE',
  });
  const [expandedCommentsPostId, setExpandedCommentsPostId] = useState<string | null>(null);
  const [commentsByPost, setCommentsByPost] = useState<Record<string, Array<{ id: string; body: string; createdAt: string; author: { displayName: string } }>>>({});
  const [commentDraft, setCommentDraft] = useState('');

  // Community composer
  const [showCommForm, setShowCommForm] = useState(false);
  const [commForm, setCommForm] = useState({ name: '', category: 'Regional', description: '', rules: '' });

  // Group Hub
  const [groups, setGroups] = useState<SocialGroupSummaryDTO[]>([]);
  const [selectedGroupId, setSelectedGroupId] = useState<string | null>(null);
  const [workspace, setWorkspace] = useState<SocialGroupWorkspaceDTO | null>(null);
  const [streamConnected, setStreamConnected] = useState(false);
  const [newGroupForm, setNewGroupForm] = useState({
    title: '',
    destinationName: '',
    departureDate: '2026-12-20',
    returnDate: '2026-12-24',
    days: 4,
    totalBudgetInr: 45000,
  });
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState<'Organizer' | 'Editor' | 'Member' | 'Viewer'>('Member');
  const [latestInviteToken, setLatestInviteToken] = useState<string | null>(null);
  const [acceptToken, setAcceptToken] = useState('');
  const [chatDraft, setChatDraft] = useState('');
  const [pollForm, setPollForm] = useState({ question: '', category: 'destination', option1: '', option2: '', option3: '' });
  const [expenseForm, setExpenseForm] = useState({
    title: '',
    category: 'Stay',
    amountInr: '',
    mode: 'equal' as 'equal' | 'percentage' | 'exact',
    paidByMemberId: '',
  });

  // Rewards & Referrals
  const [rewards, setRewards] = useState<SocialRewardsDTO | null>(null);
  const [referralData, setReferralData] = useState<{
    referralCode: { code: string; usesCount: number; qualifiedCount: number };
    events: Array<{ id: string; status: string; createdAt: string }>;
  } | null>(null);
  const [claimCode, setClaimCode] = useState('');

  // AI Social Guide
  const [aiPrompt, setAiPrompt] = useState('');
  const [aiReply, setAiReply] = useState<{ reply: string; model: string; ragCount: number; toolsCount: number } | null>(null);
  const [aiBusy, setAiBusy] = useState(false);

  const loadFeed = useCallback(async () => {
    setFeedLoading(true);
    try {
      const res = await apiClient.getSocialFeed({ q: feedSearch.trim() || undefined });
      setFeed(res.posts);
    } catch {
      setFeed([]);
    } finally {
      setFeedLoading(false);
    }
  }, [feedSearch]);

  const loadCommunities = useCallback(async () => {
    try {
      const res = await apiClient.getSocialCommunities({ category: commCategory, q: commSearch.trim() || undefined });
      setCommunities(res.communities);
    } catch {
      setCommunities([]);
    }
  }, [commCategory, commSearch]);

  const loadTravellers = useCallback(async () => {
    try {
      const res = await apiClient.getSocialTravellers({ q: travellerSearch.trim() || undefined });
      setTravellers(res.travellers);
    } catch {
      setTravellers([]);
    }
  }, [travellerSearch]);

  const loadReviews = useCallback(async () => {
    try {
      const res = await apiClient.getSocialReviews({ q: reviewSearch.trim() || undefined });
      setReviews(res.reviews);
    } catch {
      setReviews([]);
    }
  }, [reviewSearch]);

  const loadMyGroups = useCallback(async () => {
    if (!isFirebaseAuthenticated) return;
    try {
      const res = await apiClient.getSocialGroups();
      setGroups(res.groups);
      if (!selectedGroupId && res.groups.length > 0) {
        setSelectedGroupId(res.groups[0].id);
      }
    } catch {
      // handled silently for unauthed
    }
  }, [isFirebaseAuthenticated, selectedGroupId]);

  const loadRewardsAndReferrals = useCallback(async () => {
    if (!isFirebaseAuthenticated) return;
    try {
      const [rw, rf] = await Promise.all([apiClient.getMySocialRewards(), apiClient.getMySocialReferrals()]);
      setRewards(rw);
      setReferralData(rf);
    } catch {
      // ignore if signed out
    }
  }, [isFirebaseAuthenticated]);

  useEffect(() => {
    void loadFeed();
    void loadCommunities();
    void loadTravellers();
    void loadReviews();
  }, [loadFeed, loadCommunities, loadTravellers, loadReviews]);

  useEffect(() => {
    if (!isFirebaseAuthenticated) return;
    void apiClient.getMySocialProfile().then((res) => {
      if (res.profile) {
        setMyProfile(res.profile);
        setProfileForm({
          displayName: res.profile.displayName ?? '',
          bio: res.profile.bio ?? '',
          homeCity: res.profile.homeCity ?? '',
          homeCountry: res.profile.homeCountry ?? 'India',
          travelStyle: res.profile.travelStyle ?? 'cultural',
          visibility: res.profile.visibility === 'PUBLIC' ? 'PUBLIC' : 'PRIVATE',
          allowConnections: Boolean(res.profile.allowConnections ?? true),
          allowGroupInvites: Boolean(res.profile.allowGroupInvites ?? true),
        });
      }
    }).catch(() => {});
    void loadMyGroups();
    void loadRewardsAndReferrals();
  }, [isFirebaseAuthenticated, loadMyGroups, loadRewardsAndReferrals]);

  // Real-time SSE connection for selected group workspace
  useEffect(() => {
    if (tab !== 'groups' || !selectedGroupId || !isFirebaseAuthenticated) {
      setStreamConnected(false);
      return;
    }
    let active = true;
    let cleanup: (() => void) | null = null;

    void apiClient
      .getSocialGroupWorkspace(selectedGroupId)
      .then((snap) => {
        if (!active) return;
        setWorkspace(snap);
        if (!expenseForm.paidByMemberId && snap.members.length > 0) {
          setExpenseForm((prev) => ({ ...prev, paidByMemberId: snap.myMemberId ?? snap.members[0]?.id ?? '' }));
        }
      })
      .catch(() => {});

    void apiClient
      .connectGroupStream(
        selectedGroupId,
        (snapshot) => {
          if (!active) return;
          setStreamConnected(true);
          setWorkspace((prev) => ({
            ...snapshot,
            myRole: prev?.myRole ?? snapshot.myRole,
            myMemberId: prev?.myMemberId ?? snapshot.myMemberId,
            pendingInvites: prev?.pendingInvites ?? snapshot.pendingInvites,
          }));
        },
        () => {
          if (active) setStreamConnected(false);
        }
      )
      .then((fn) => {
        cleanup = fn;
      });

    return () => {
      active = false;
      setStreamConnected(false);
      cleanup?.();
    };
  }, [tab, selectedGroupId, isFirebaseAuthenticated]);

  const requireSignInToast = () => {
    showToast('Please sign in first to save or interact with the community.', 'info');
  };

  const handlePublishPost = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isFirebaseAuthenticated) return requireSignInToast();
    try {
      await apiClient.createSocialPost(postForm);
      showToast('Travel story published!', 'success');
      setPostForm({ destinationName: '', title: '', body: '', visibility: 'PUBLIC' });
      setShowPostForm(false);
      await loadFeed();
      void loadRewardsAndReferrals();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to publish post.', 'error');
    }
  };

  const handleReact = async (postId: string, kind: 'LIKE' | 'SAVE') => {
    if (!isFirebaseAuthenticated) return requireSignInToast();
    try {
      await apiClient.reactSocialPost(postId, kind);
      await loadFeed();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Action failed.', 'error');
    }
  };

  const handleToggleComments = async (postId: string) => {
    if (expandedCommentsPostId === postId) {
      setExpandedCommentsPostId(null);
      return;
    }
    setExpandedCommentsPostId(postId);
    try {
      const res = await apiClient.getSocialComments(postId);
      setCommentsByPost((prev) => ({ ...prev, [postId]: res.comments }));
    } catch {
      // ignore
    }
  };

  const handleAddComment = async (postId: string) => {
    if (!isFirebaseAuthenticated) return requireSignInToast();
    if (!commentDraft.trim()) return;
    try {
      await apiClient.addSocialComment(postId, commentDraft.trim());
      setCommentDraft('');
      const res = await apiClient.getSocialComments(postId);
      setCommentsByPost((prev) => ({ ...prev, [postId]: res.comments }));
      await loadFeed();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not post comment.', 'error');
    }
  };

  const handleReport = async (targetType: 'POST' | 'REVIEW' | 'USER', targetId: string) => {
    if (!isFirebaseAuthenticated) return requireSignInToast();
    try {
      await apiClient.submitSocialReport({
        targetType,
        targetId,
        reason: `Flagged by community member for moderation review (${targetType}).`,
      });
      showToast('Report sent to moderation queue.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to report content.', 'error');
    }
  };

  const handleJoinToggle = async (comm: SocialCommunityDTO) => {
    if (!isFirebaseAuthenticated) return requireSignInToast();
    try {
      if (comm.joined) await apiClient.leaveSocialCommunity(comm.id);
      else await apiClient.joinSocialCommunity(comm.id);
      await loadCommunities();
      showToast(comm.joined ? `Left ${comm.name}.` : `Joined ${comm.name}!`, 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Community update failed.', 'error');
    }
  };

  const handleCreateCommunity = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isFirebaseAuthenticated) return requireSignInToast();
    try {
      await apiClient.createSocialCommunity(commForm);
      setShowCommForm(false);
      setCommForm({ name: '', category: 'Regional', description: '', rules: '' });
      await loadCommunities();
      showToast('Community created!', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not create community.', 'error');
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isFirebaseAuthenticated) return requireSignInToast();
    try {
      const res = await apiClient.updateMySocialProfile(profileForm);
      setMyProfile(res.profile);
      await loadTravellers();
      showToast('Privacy & traveller profile saved.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to save profile.', 'error');
    }
  };

  const handleCreateGroup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isFirebaseAuthenticated) return requireSignInToast();
    try {
      const res = await apiClient.createSocialGroup(newGroupForm);
      setNewGroupForm({ title: '', destinationName: '', departureDate: '2026-12-20', returnDate: '2026-12-24', days: 4, totalBudgetInr: 45000 });
      await loadMyGroups();
      setSelectedGroupId(res.group.id);
      showToast(`Created group trip "${res.group.title}".`, 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not create group trip.', 'error');
    }
  };

  const handleCreateInvite = async () => {
    if (!selectedGroupId || !inviteEmail.trim()) return;
    try {
      const res = await apiClient.createSocialGroupInvite(selectedGroupId, inviteEmail.trim(), inviteRole);
      setLatestInviteToken(res.inviteToken);
      setInviteEmail('');
      showToast('Expiring invite generated (SHA-256 stored server-side).', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Invite failed.', 'error');
    }
  };

  const handleAcceptInvite = async () => {
    if (!isFirebaseAuthenticated) return requireSignInToast();
    if (!acceptToken.trim()) return;
    try {
      const res = await apiClient.acceptSocialGroupInvite(acceptToken.trim());
      setAcceptToken('');
      await loadMyGroups();
      setSelectedGroupId(res.tripId);
      showToast(`Joined group trip as ${res.role}!`, 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Invalid or expired invite.', 'error');
    }
  };

  const handleSendChat = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedGroupId || !chatDraft.trim()) return;
    try {
      await apiClient.sendSocialGroupMessage(selectedGroupId, chatDraft.trim());
      setChatDraft('');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to send message.', 'error');
    }
  };

  const handleCreatePoll = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedGroupId) return;
    const opts = [pollForm.option1, pollForm.option2, pollForm.option3].map((o) => o.trim()).filter(Boolean);
    if (opts.length < 2) return showToast('Enter at least 2 poll options.', 'error');
    try {
      await apiClient.createSocialGroupPoll(selectedGroupId, {
        category: pollForm.category,
        question: pollForm.question,
        options: opts,
      });
      setPollForm({ question: '', category: 'destination', option1: '', option2: '', option3: '' });
      showToast('Poll created!', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to create poll.', 'error');
    }
  };

  const handleAddExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedGroupId || !workspace || workspace.members.length === 0) return;
    const amt = Number(expenseForm.amountInr);
    if (!Number.isFinite(amt) || amt <= 0) return showToast('Enter a positive expense amount.', 'error');
    try {
      await apiClient.addSocialGroupExpense(selectedGroupId, {
        title: expenseForm.title,
        category: expenseForm.category,
        amountInr: amt,
        paidByMemberId: expenseForm.paidByMemberId || workspace.members[0].id,
        expenseDate: new Date().toISOString().slice(0, 10),
        mode: expenseForm.mode,
        participantMemberIds: workspace.members.map((m) => m.id),
      });
      setExpenseForm((prev) => ({ ...prev, title: '', amountInr: '' }));
      showToast('Shared expense added and balances recalculated.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Expense failed.', 'error');
    }
  };

  const handleConfirmSettlement = async (fromId: string, toId: string, amount: number) => {
    if (!selectedGroupId) return;
    try {
      await apiClient.recordSocialSettlement(selectedGroupId, {
        fromMemberId: fromId,
        toMemberId: toId,
        amountInr: amount,
        status: 'PAID_MANUAL_CONFIRMED',
        notes: 'Manually confirmed by group member (outside payment gateway).',
      });
      showToast('Recorded as manual settlement confirmation (not gateway-verified).', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to record settlement.', 'error');
    }
  };

  const handleSubmitReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isFirebaseAuthenticated) return requireSignInToast();
    try {
      const res = await apiClient.createSocialReview({
        entityType: reviewForm.entityType,
        entityName: reviewForm.entityName,
        rating: reviewForm.rating,
        title: reviewForm.title,
        body: reviewForm.body,
        bookingId: reviewForm.bookingId.trim() || undefined,
      });
      setReviewForm({ entityType: 'destination', entityName: '', rating: 5, title: '', body: '', bookingId: '' });
      await loadReviews();
      void loadRewardsAndReferrals();
      showToast(res.isVerifiedBooking ? 'Verified booking review published!' : 'Review published!', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Review failed.', 'error');
    }
  };

  const handleClaimReferral = async () => {
    if (!isFirebaseAuthenticated) return requireSignInToast();
    if (!claimCode.trim()) return;
    try {
      const res = await apiClient.claimSocialReferral(claimCode.trim());
      setClaimCode('');
      await loadRewardsAndReferrals();
      showToast(`Referral claimed! +${res.welcomePointsAwarded} welcome points.`, 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Referral claim rejected.', 'error');
    }
  };

  const handleAskAi = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!aiPrompt.trim()) return;
    setAiBusy(true);
    try {
      const res = await apiClient.askMcpAssistant(aiPrompt.trim());
      setAiReply({
        reply: res.reply,
        model: res.model,
        ragCount: res.ragSources.length,
        toolsCount: res.mcpToolsUsed.length,
      });
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'AI assistant unavailable.', 'error');
    } finally {
      setAiBusy(false);
    }
  };

  return (
    <div className="bg-[#f7f9fc] min-h-screen pb-20">
      {/* Header */}
      <div className="bg-[#0b1f3a] text-white py-8">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div className="space-y-1.5">
            <p className="text-xs font-medium text-sky-200 flex items-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5" /> Social Travel Ecosystem · Privacy-First Community
            </p>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">YatraSaathi Community &amp; Group Hub</h1>
            <p className="text-xs sm:text-sm text-slate-300 max-w-2xl">
              Discover traveller stories, join topic communities, coordinate group trips with live SSE chat, polls, smart expense splits, and earn verified milestone badges.
            </p>
          </div>
          <div className="flex flex-wrap gap-3 text-xs">
            <div className="bg-white/10 border border-white/15 rounded-xl px-3.5 py-2">
              <span className="text-sky-200 block">Communities</span>
              <span className="font-mono font-bold tabular-nums text-base">{communities.length}</span>
            </div>
            <div className="bg-white/10 border border-white/15 rounded-xl px-3.5 py-2">
              <span className="text-sky-200 block">Public Stories</span>
              <span className="font-mono font-bold tabular-nums text-base">{feed.length}</span>
            </div>
            <div className="bg-white/10 border border-white/15 rounded-xl px-3.5 py-2">
              <span className="text-sky-200 block">Reviews</span>
              <span className="font-mono font-bold tabular-nums text-base">{reviews.length}</span>
            </div>
          </div>
        </div>
      </div>

      {/* Tab Bar */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-6 space-y-6">
        <div className="bg-white rounded-2xl border border-slate-200 p-2 flex gap-1.5 overflow-x-auto no-scrollbar">
          {TABS.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className={`flex items-center gap-2 px-3.5 py-2.5 rounded-xl text-xs sm:text-sm font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                tab === id ? 'bg-[#0b1f3a] text-white' : 'text-slate-600 hover:bg-slate-50 hover:text-[#0b1f3a]'
              }`}
            >
              <Icon className="w-4 h-4 shrink-0" />
              {label}
            </button>
          ))}
        </div>

        {/* ==================== EXPLORE FEED ==================== */}
        {tab === 'feed' && (
          <div className="space-y-5">
            <div className="bg-white rounded-2xl border border-slate-200 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="relative flex-1 max-w-md">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  value={feedSearch}
                  onChange={(e) => setFeedSearch(e.target.value)}
                  placeholder="Search destinations or stories..."
                  className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#1d4ed8]"
                />
              </div>
              <button
                type="button"
                onClick={() => setShowPostForm((v) => !v)}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-[#1d4ed8] text-white text-sm font-semibold hover:bg-blue-800 cursor-pointer"
              >
                <Plus className="w-4 h-4" /> Share Story
              </button>
            </div>

            {showPostForm && (
              <form onSubmit={handlePublishPost} className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
                <h2 className="text-base font-bold text-[#0b1f3a]">Publish a Travel Story</h2>
                <div className="grid sm:grid-cols-2 gap-3">
                  <input
                    required
                    value={postForm.destinationName}
                    onChange={(e) => setPostForm({ ...postForm, destinationName: e.target.value })}
                    placeholder="Destination (e.g. Hampi, Kyoto)"
                    className="px-3 py-2 rounded-xl border border-slate-200 text-sm"
                  />
                  <select
                    value={postForm.visibility}
                    onChange={(e) => setPostForm({ ...postForm, visibility: e.target.value as 'PUBLIC' | 'PRIVATE' })}
                    className="px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white"
                  >
                    <option value="PUBLIC">Public (visible in Explore)</option>
                    <option value="PRIVATE">Private (only me)</option>
                  </select>
                </div>
                <input
                  required
                  value={postForm.title}
                  onChange={(e) => setPostForm({ ...postForm, title: e.target.value })}
                  placeholder="Headline for your story"
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
                />
                <textarea
                  required
                  rows={4}
                  value={postForm.body}
                  onChange={(e) => setPostForm({ ...postForm, body: e.target.value })}
                  placeholder="Share honest routes, budgets, timing tips, or memories..."
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
                />
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setShowPostForm(false)}
                    className="px-4 py-2 rounded-xl border border-slate-200 text-sm font-medium text-slate-600 cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-4 py-2 rounded-xl bg-[#0b1f3a] text-white text-sm font-semibold cursor-pointer"
                  >
                    Publish
                  </button>
                </div>
              </form>
            )}

            <p className="text-xs text-slate-500">
              Note: Community posts are user-generated travel stories and remain strictly separated from official YatraSaathi RAG guides.
            </p>

            {feedLoading ? (
              <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center text-sm text-slate-500">
                Loading community stories...
              </div>
            ) : feed.length === 0 ? (
              <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center space-y-2">
                <Compass className="w-8 h-8 text-slate-300 mx-auto" />
                <h3 className="text-base font-bold text-[#0b1f3a]">No public travel stories yet</h3>
                <p className="text-sm text-slate-500 max-w-md mx-auto">
                  We never populate the feed with fabricated posts. Sign in and publish the first real travel story to earn +20 community points!
                </p>
              </div>
            ) : (
              <div className="grid md:grid-cols-2 gap-5">
                {feed.map((post) => (
                  <article key={post.id} className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-xs font-semibold text-[#1d4ed8]">{post.destinationName}</p>
                        <h3 className="text-base font-bold text-[#0b1f3a] mt-0.5">{post.title}</h3>
                        <p className="text-xs text-slate-500">
                          {post.author.displayName} · @{post.author.username} · {new Date(post.createdAt).toLocaleDateString('en-IN')}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => void handleReport('POST', post.id)}
                        title="Report post"
                        className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
                      >
                        <Flag className="w-4 h-4" />
                      </button>
                    </div>
                    <p className="text-sm text-slate-700 whitespace-pre-line">{post.body}</p>
                    <div className="flex items-center gap-4 pt-2 border-t border-slate-100 text-xs font-semibold">
                      <button
                        type="button"
                        onClick={() => void handleReact(post.id, 'LIKE')}
                        className={`inline-flex items-center gap-1 cursor-pointer ${post.likedByMe ? 'text-rose-600' : 'text-slate-600 hover:text-rose-600'}`}
                      >
                        <Heart className="w-4 h-4" /> {post.likesCount}
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleReact(post.id, 'SAVE')}
                        className={`inline-flex items-center gap-1 cursor-pointer ${post.savedByMe ? 'text-[#1d4ed8]' : 'text-slate-600 hover:text-[#1d4ed8]'}`}
                      >
                        <Bookmark className="w-4 h-4" /> {post.savesCount}
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleToggleComments(post.id)}
                        className="inline-flex items-center gap-1 text-slate-600 hover:text-[#0b1f3a] cursor-pointer"
                      >
                        <MessageSquare className="w-4 h-4" /> {post.commentsCount}
                      </button>
                    </div>
                    {expandedCommentsPostId === post.id && (
                      <div className="pt-3 border-t border-slate-100 space-y-2.5">
                        {(commentsByPost[post.id] ?? []).map((c) => (
                          <div key={c.id} className="bg-slate-50 rounded-xl p-2.5 text-xs">
                            <span className="font-semibold text-[#0b1f3a]">{c.author.displayName}: </span>
                            <span className="text-slate-700">{c.body}</span>
                          </div>
                        ))}
                        <div className="flex gap-2">
                          <input
                            value={commentDraft}
                            onChange={(e) => setCommentDraft(e.target.value)}
                            placeholder="Write a helpful comment..."
                            className="flex-1 px-3 py-1.5 rounded-lg border border-slate-200 text-xs"
                          />
                          <button
                            type="button"
                            onClick={() => void handleAddComment(post.id)}
                            className="px-3 py-1.5 rounded-lg bg-[#0b1f3a] text-white text-xs font-semibold cursor-pointer"
                          >
                            Post
                          </button>
                        </div>
                      </div>
                    )}
                  </article>
                ))}
              </div>
            )}
          </div>
        )}

        {/* ==================== TRAVELLERS & PRIVACY PROFILE ==================== */}
        {tab === 'travellers' && (
          <div className="grid lg:grid-cols-12 gap-6">
            <div className="lg:col-span-4">
              <form onSubmit={handleSaveProfile} className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
                <h2 className="text-base font-bold text-[#0b1f3a]">My Privacy-Controlled Profile</h2>
                <p className="text-xs text-slate-500">
                  Profiles default to <strong>PRIVATE</strong>. Emails, phone numbers, and private itineraries are never exposed publicly.
                </p>
                {!isFirebaseAuthenticated ? (
                  <p className="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-xl p-3 flex items-center gap-2">
                    <Lock className="w-4 h-4 shrink-0" /> Sign in to configure your traveller profile.
                  </p>
                ) : (
                  <>
                    <input
                      required
                      value={profileForm.displayName ?? ''}
                      onChange={(e) => setProfileForm({ ...profileForm, displayName: e.target.value })}
                      placeholder="Display Name"
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
                    />
                    <div className="grid grid-cols-2 gap-2">
                      <input
                        value={profileForm.homeCity ?? ''}
                        onChange={(e) => setProfileForm({ ...profileForm, homeCity: e.target.value })}
                        placeholder="City"
                        className="px-3 py-2 rounded-xl border border-slate-200 text-sm"
                      />
                      <input
                        value={profileForm.homeCountry ?? ''}
                        onChange={(e) => setProfileForm({ ...profileForm, homeCountry: e.target.value })}
                        placeholder="Country"
                        className="px-3 py-2 rounded-xl border border-slate-200 text-sm"
                      />
                    </div>
                    <textarea
                      rows={3}
                      value={profileForm.bio ?? ''}
                      onChange={(e) => setProfileForm({ ...profileForm, bio: e.target.value })}
                      placeholder="Short travel bio..."
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
                    />
                    <select
                      value={profileForm.visibility ?? 'PRIVATE'}
                      onChange={(e) => setProfileForm({ ...profileForm, visibility: e.target.value as 'PUBLIC' | 'PRIVATE' })}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white"
                    >
                      <option value="PRIVATE">Private (hidden from discovery)</option>
                      <option value="PUBLIC">Public (discoverable by travellers)</option>
                    </select>
                    <label className="flex items-center gap-2 text-xs text-slate-700">
                      <input
                        type="checkbox"
                        checked={Boolean(profileForm.allowConnections)}
                        onChange={(e) => setProfileForm({ ...profileForm, allowConnections: e.target.checked })}
                      />
                      Allow connection requests
                    </label>
                    <label className="flex items-center gap-2 text-xs text-slate-700">
                      <input
                        type="checkbox"
                        checked={Boolean(profileForm.allowGroupInvites)}
                        onChange={(e) => setProfileForm({ ...profileForm, allowGroupInvites: e.target.checked })}
                      />
                      Allow group trip invites
                    </label>
                    <button
                      type="submit"
                      className="w-full py-2.5 rounded-xl bg-[#0b1f3a] text-white text-sm font-semibold hover:bg-slate-800 cursor-pointer"
                    >
                      {myProfile ? 'Update Profile' : 'Create Profile'}
                    </button>
                  </>
                )}
              </form>
            </div>

            <div className="lg:col-span-8 space-y-4">
              <div className="bg-white rounded-2xl border border-slate-200 p-4 flex items-center gap-2">
                <Search className="w-4 h-4 text-slate-400" />
                <input
                  value={travellerSearch}
                  onChange={(e) => setTravellerSearch(e.target.value)}
                  placeholder="Discover public travellers by city, country, or style..."
                  className="flex-1 text-sm focus:outline-none"
                />
              </div>

              {travellers.length === 0 ? (
                <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center text-sm text-slate-500">
                  No public traveller profiles yet. Only travellers who explicitly opt in to <strong>PUBLIC</strong> visibility appear here.
                </div>
              ) : (
                <div className="grid sm:grid-cols-2 gap-4">
                  {travellers.map((t) => (
                    <div key={t.userId} className="bg-white rounded-2xl border border-slate-200 p-5 space-y-2.5">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <h3 className="text-sm font-bold text-[#0b1f3a]">{t.displayName}</h3>
                          <p className="text-xs text-slate-500">@{t.username} · {[t.homeCity, t.homeCountry].filter(Boolean).join(', ') || 'Global'}</p>
                        </div>
                        <span className="text-[11px] font-semibold text-[#1d4ed8] uppercase">{t.travelStyle}</span>
                      </div>
                      {t.bio && <p className="text-xs text-slate-600">{t.bio}</p>}
                      {!t.isMe && (
                        <div className="flex gap-2 pt-2">
                          <button
                            type="button"
                            onClick={async () => {
                              if (!isFirebaseAuthenticated) return requireSignInToast();
                              await apiClient.toggleSocialFollow(t.userId);
                              await loadTravellers();
                            }}
                            className="px-3 py-1.5 rounded-lg bg-[#0b1f3a] text-white text-xs font-semibold cursor-pointer"
                          >
                            {t.isFollowing ? 'Following' : 'Follow'}
                          </button>
                          {t.allowConnections && (
                            <button
                              type="button"
                              onClick={async () => {
                                if (!isFirebaseAuthenticated) return requireSignInToast();
                                try {
                                  await apiClient.socialConnectionAction(t.userId, 'request');
                                  showToast('Connection request sent.', 'success');
                                } catch (err) {
                                  showToast(err instanceof Error ? err.message : 'Request failed.', 'error');
                                }
                              }}
                              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-semibold text-[#0b1f3a] cursor-pointer"
                            >
                              <UserPlus className="w-3.5 h-3.5" /> Connect
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* ==================== COMMUNITIES ==================== */}
        {tab === 'communities' && (
          <div className="space-y-5">
            <div className="bg-white rounded-2xl border border-slate-200 p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <div className="flex flex-wrap gap-1.5">
                {COMMUNITY_CATEGORIES.map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setCommCategory(cat)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                      commCategory === cat ? 'bg-[#0b1f3a] text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>
              <div className="flex gap-2">
                <input
                  value={commSearch}
                  onChange={(e) => setCommSearch(e.target.value)}
                  placeholder="Filter communities..."
                  className="px-3 py-1.5 rounded-xl border border-slate-200 text-xs"
                />
                <button
                  type="button"
                  onClick={() => setShowCommForm((v) => !v)}
                  className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-xl bg-[#1d4ed8] text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
                >
                  <Plus className="w-3.5 h-3.5" /> Create
                </button>
              </div>
            </div>

            {showCommForm && (
              <form onSubmit={handleCreateCommunity} className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
                <h2 className="text-sm font-bold text-[#0b1f3a]">Launch a Travel Community</h2>
                <div className="grid sm:grid-cols-2 gap-3">
                  <input
                    required
                    value={commForm.name}
                    onChange={(e) => setCommForm({ ...commForm, name: e.target.value })}
                    placeholder="Community Name"
                    className="px-3 py-2 rounded-xl border border-slate-200 text-sm"
                  />
                  <select
                    value={commForm.category}
                    onChange={(e) => setCommForm({ ...commForm, category: e.target.value })}
                    className="px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white"
                  >
                    {COMMUNITY_CATEGORIES.filter((c) => c !== 'All').map((c) => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                  </select>
                </div>
                <textarea
                  required
                  rows={2}
                  value={commForm.description}
                  onChange={(e) => setCommForm({ ...commForm, description: e.target.value })}
                  placeholder="What is this community about?"
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
                />
                <button type="submit" className="px-4 py-2 rounded-xl bg-[#0b1f3a] text-white text-xs font-semibold cursor-pointer">
                  Create Community
                </button>
              </form>
            )}

            <div className="grid md:grid-cols-2 gap-4">
              {communities.map((comm) => (
                <div key={comm.id} className="bg-white rounded-2xl border border-slate-200 p-5 flex flex-col justify-between gap-4">
                  <div className="space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-[11px] font-semibold uppercase tracking-wide text-[#1d4ed8]">{comm.category}</p>
                        <h3 className="text-base font-bold text-[#0b1f3a]">{comm.name}</h3>
                      </div>
                      <span className="font-mono text-xs text-slate-500 tabular-nums">
                        {comm.memberCount} members
                      </span>
                    </div>
                    <p className="text-sm text-slate-600">{comm.description}</p>
                    <p className="text-[11px] text-slate-500 border-l-2 border-slate-200 pl-2.5">
                      Rules: {comm.rules}
                    </p>
                  </div>
                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={() => void handleJoinToggle(comm)}
                      className={`px-4 py-2 rounded-xl text-xs font-semibold cursor-pointer ${
                        comm.joined
                          ? 'border border-slate-300 text-slate-700 hover:bg-slate-50'
                          : 'bg-[#0b1f3a] text-white hover:bg-slate-800'
                      }`}
                    >
                      {comm.joined ? 'Joined · Leave' : 'Join Community'}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* ==================== GROUP HUB (SSE, POLLS, INVITES, SPLITS) ==================== */}
        {tab === 'groups' && (
          <div className="space-y-5">
            {!isFirebaseAuthenticated ? (
              <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center space-y-2">
                <Lock className="w-8 h-8 text-[#1d4ed8] mx-auto" />
                <h2 className="text-lg font-bold text-[#0b1f3a]">Sign in to access Collaborative Group Trips</h2>
                <p className="text-sm text-slate-600 max-w-lg mx-auto">
                  Group chats, SHA-256 expiring invite links, voting polls, shared expenses, and minimum-transfer settlement calculations are strictly private to authenticated group members.
                </p>
              </div>
            ) : (
              <div className="grid lg:grid-cols-12 gap-6">
                <div className="lg:col-span-4 space-y-4">
                  <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
                    <h2 className="text-sm font-bold text-[#0b1f3a]">My Group Trips</h2>
                    {groups.length === 0 ? (
                      <p className="text-xs text-slate-500">No group trips yet. Create one below or accept an invite token.</p>
                    ) : (
                      <div className="space-y-2">
                        {groups.map((g) => (
                          <button
                            key={g.id}
                            type="button"
                            onClick={() => setSelectedGroupId(g.id)}
                            className={`w-full text-left p-3 rounded-xl border text-xs cursor-pointer ${
                              selectedGroupId === g.id
                                ? 'border-[#1d4ed8] bg-blue-50/70'
                                : 'border-slate-200 hover:bg-slate-50'
                            }`}
                          >
                            <p className="font-bold text-[#0b1f3a]">{g.title}</p>
                            <p className="text-slate-600">{g.destinationName} · {formatINR(g.totalBudgetInr)}</p>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  <form onSubmit={handleCreateGroup} className="bg-white rounded-2xl border border-slate-200 p-5 space-y-2.5">
                    <h3 className="text-sm font-bold text-[#0b1f3a]">Create Group Trip</h3>
                    <input
                      required
                      value={newGroupForm.title}
                      onChange={(e) => setNewGroupForm({ ...newGroupForm, title: e.target.value })}
                      placeholder="Trip Title (e.g. Goa Reunion)"
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs"
                    />
                    <input
                      required
                      value={newGroupForm.destinationName}
                      onChange={(e) => setNewGroupForm({ ...newGroupForm, destinationName: e.target.value })}
                      placeholder="Destination"
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs"
                    />
                    <div className="grid grid-cols-2 gap-2">
                      <input
                        type="date"
                        value={newGroupForm.departureDate}
                        onChange={(e) => setNewGroupForm({ ...newGroupForm, departureDate: e.target.value })}
                        className="px-2 py-1.5 rounded-xl border border-slate-200 text-xs"
                      />
                      <input
                        type="date"
                        value={newGroupForm.returnDate}
                        onChange={(e) => setNewGroupForm({ ...newGroupForm, returnDate: e.target.value })}
                        className="px-2 py-1.5 rounded-xl border border-slate-200 text-xs"
                      />
                    </div>
                    <input
                      type="number"
                      min={0}
                      value={newGroupForm.totalBudgetInr}
                      onChange={(e) => setNewGroupForm({ ...newGroupForm, totalBudgetInr: Number(e.target.value) })}
                      placeholder="Total budget (INR)"
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs"
                    />
                    <button type="submit" className="w-full py-2 rounded-xl bg-[#1d4ed8] text-white text-xs font-semibold cursor-pointer">
                      Create Group Hub (+25 pts)
                    </button>
                  </form>

                  <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-2.5">
                    <h3 className="text-sm font-bold text-[#0b1f3a]">Join via Invite Token</h3>
                    <div className="flex gap-2">
                      <input
                        value={acceptToken}
                        onChange={(e) => setAcceptToken(e.target.value)}
                        placeholder="Paste token..."
                        className="flex-1 px-3 py-2 rounded-xl border border-slate-200 text-xs font-mono"
                      />
                      <button
                        type="button"
                        onClick={() => void handleAcceptInvite()}
                        className="px-3 py-2 rounded-xl bg-[#0b1f3a] text-white text-xs font-semibold cursor-pointer"
                      >
                        Join
                      </button>
                    </div>
                  </div>
                </div>

                <div className="lg:col-span-8 space-y-5">
                  {!workspace ? (
                    <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center text-sm text-slate-500">
                      Select or create a group trip to open live chat, voting polls, invites, and expense splitting.
                    </div>
                  ) : (
                    <>
                      <div className="bg-white rounded-2xl border border-slate-200 p-5 flex flex-wrap items-center justify-between gap-3">
                        <div>
                          <h2 className="text-lg font-bold text-[#0b1f3a]">{workspace.trip.title}</h2>
                          <p className="text-xs text-slate-500">
                            {workspace.trip.destinationName} · Role: <strong>{workspace.myRole || 'Member'}</strong> · {workspace.members.length} members
                          </p>
                        </div>
                        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700">
                          <Radio className="w-3.5 h-3.5" /> {streamConnected ? 'Live SSE synced' : 'Refreshing'}
                        </span>
                      </div>

                      {/* Members & Invites */}
                      <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
                        <h3 className="text-sm font-bold text-[#0b1f3a]">Members &amp; Expiring Invitations</h3>
                        <div className="flex flex-wrap gap-2">
                          {workspace.members.map((m) => (
                            <div key={m.id} className="px-3 py-1.5 rounded-xl bg-slate-50 border border-slate-200 text-xs">
                              <strong className="text-[#0b1f3a]">{m.name}</strong> <span className="text-slate-500">· {m.role}</span>
                            </div>
                          ))}
                        </div>
                        {(workspace.myRole === 'Owner' || workspace.myRole === 'Organizer') && (
                          <div className="pt-2 border-t border-slate-100 flex flex-col sm:flex-row gap-2">
                            <input
                              type="email"
                              value={inviteEmail}
                              onChange={(e) => setInviteEmail(e.target.value)}
                              placeholder="Invitee email"
                              className="flex-1 px-3 py-1.5 rounded-xl border border-slate-200 text-xs"
                            />
                            <select
                              value={inviteRole}
                              onChange={(e) => setInviteRole(e.target.value as 'Organizer' | 'Editor' | 'Member' | 'Viewer')}
                              className="px-3 py-1.5 rounded-xl border border-slate-200 text-xs bg-white"
                            >
                              <option value="Member">Member</option>
                              <option value="Editor">Editor</option>
                              <option value="Organizer">Organizer</option>
                              <option value="Viewer">Viewer</option>
                            </select>
                            <button
                              type="button"
                              onClick={() => void handleCreateInvite()}
                              className="px-3.5 py-1.5 rounded-xl bg-[#0b1f3a] text-white text-xs font-semibold cursor-pointer"
                            >
                              Generate 7d Invite
                            </button>
                          </div>
                        )}
                        {latestInviteToken && (
                          <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-3 text-xs flex items-center justify-between gap-2">
                            <span className="font-mono break-all text-emerald-900">Invite token (shown once): {latestInviteToken}</span>
                            <button
                              type="button"
                              onClick={() => {
                                void navigator.clipboard?.writeText(latestInviteToken);
                                showToast('Token copied!', 'success');
                              }}
                              className="p-1.5 rounded-lg bg-white border border-emerald-300 text-emerald-800 cursor-pointer shrink-0"
                            >
                              <Copy className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        )}
                      </div>

                      {/* Real-Time Chat */}
                      <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
                        <h3 className="text-sm font-bold text-[#0b1f3a] flex items-center gap-2">
                          <MessageSquare className="w-4 h-4 text-[#1d4ed8]" /> Group Chat (SSE Real-Time)
                        </h3>
                        <div className="max-h-56 overflow-y-auto space-y-2 pr-1">
                          {workspace.messages.length === 0 ? (
                            <p className="text-xs text-slate-500">No messages yet. Coordinate hotels, flights, or meetups here.</p>
                          ) : (
                            workspace.messages.map((msg) => {
                              const sender = workspace.members.find((m) => m.userId === msg.senderUserId)?.name ?? 'Member';
                              return (
                                <div key={msg.id} className="bg-slate-50 rounded-xl p-3 text-xs">
                                  <div className="flex justify-between text-[11px] text-slate-500 mb-0.5">
                                    <strong className="text-[#0b1f3a]">{sender}</strong>
                                    <span>{new Date(msg.createdAt).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}</span>
                                  </div>
                                  <p className="text-slate-700">{msg.body}</p>
                                </div>
                              );
                            })
                          )}
                        </div>
                        <form onSubmit={handleSendChat} className="flex gap-2">
                          <input
                            value={chatDraft}
                            onChange={(e) => setChatDraft(e.target.value)}
                            placeholder="Send a message to the group..."
                            className="flex-1 px-3 py-2 rounded-xl border border-slate-200 text-xs"
                          />
                          <button type="submit" className="inline-flex items-center gap-1 px-4 py-2 rounded-xl bg-[#1d4ed8] text-white text-xs font-semibold cursor-pointer">
                            <Send className="w-3.5 h-3.5" /> Send
                          </button>
                        </form>
                      </div>

                      {/* Polls */}
                      <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
                        <h3 className="text-sm font-bold text-[#0b1f3a] flex items-center gap-2">
                          <Vote className="w-4 h-4 text-[#1d4ed8]" /> Group Voting Polls
                        </h3>
                        {workspace.polls.map((poll) => (
                          <div key={poll.id} className="border border-slate-200 rounded-xl p-4 space-y-2.5">
                            <div className="flex items-center justify-between gap-2">
                              <p className="text-sm font-semibold text-[#0b1f3a]">{poll.question}</p>
                              <span className="text-[11px] font-semibold uppercase text-slate-500">{poll.status}</span>
                            </div>
                            <div className="space-y-1.5">
                              {poll.options.map((opt) => (
                                <button
                                  key={opt.id}
                                  type="button"
                                  disabled={poll.status !== 'OPEN'}
                                  onClick={() => void apiClient.voteSocialGroupPoll(workspace.trip.id, poll.id, opt.id)}
                                  className="w-full flex items-center justify-between px-3 py-2 rounded-lg border border-slate-200 hover:border-[#1d4ed8] text-xs cursor-pointer disabled:opacity-60"
                                >
                                  <span>{opt.label}</span>
                                  <span className="font-mono font-bold text-[#0b1f3a]">{opt.voteCount} votes</span>
                                </button>
                              ))}
                            </div>
                          </div>
                        ))}
                        <form onSubmit={handleCreatePoll} className="grid sm:grid-cols-2 gap-2 pt-2 border-t border-slate-100">
                          <input
                            required
                            value={pollForm.question}
                            onChange={(e) => setPollForm({ ...pollForm, question: e.target.value })}
                            placeholder="New poll question..."
                            className="sm:col-span-2 px-3 py-1.5 rounded-xl border border-slate-200 text-xs"
                          />
                          <input
                            required
                            value={pollForm.option1}
                            onChange={(e) => setPollForm({ ...pollForm, option1: e.target.value })}
                            placeholder="Option 1"
                            className="px-3 py-1.5 rounded-xl border border-slate-200 text-xs"
                          />
                          <input
                            required
                            value={pollForm.option2}
                            onChange={(e) => setPollForm({ ...pollForm, option2: e.target.value })}
                            placeholder="Option 2"
                            className="px-3 py-1.5 rounded-xl border border-slate-200 text-xs"
                          />
                          <button type="submit" className="sm:col-span-2 py-2 rounded-xl bg-[#0b1f3a] text-white text-xs font-semibold cursor-pointer">
                            Create Poll
                          </button>
                        </form>
                      </div>

                      {/* Smart Shared Expenses & Settlement Optimizer */}
                      <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <h3 className="text-sm font-bold text-[#0b1f3a]">Shared Expenses &amp; Settlement Optimizer</h3>
                          <span className="font-mono font-bold text-sm text-[#0b1f3a]">
                            Total: {formatINR(workspace.totalGroupSpend)}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-500">
                          Settlement confirmations are recorded as <strong>PAID_MANUAL_CONFIRMED</strong> only. Real payment payouts require configured Razorpay credentials.
                        </p>

                        <form onSubmit={handleAddExpense} className="grid sm:grid-cols-4 gap-2">
                          <input
                            required
                            value={expenseForm.title}
                            onChange={(e) => setExpenseForm({ ...expenseForm, title: e.target.value })}
                            placeholder="Expense title"
                            className="px-3 py-1.5 rounded-xl border border-slate-200 text-xs"
                          />
                          <input
                            required
                            type="number"
                            min={1}
                            value={expenseForm.amountInr}
                            onChange={(e) => setExpenseForm({ ...expenseForm, amountInr: e.target.value })}
                            placeholder="Amount (INR)"
                            className="px-3 py-1.5 rounded-xl border border-slate-200 text-xs"
                          />
                          <select
                            value={expenseForm.paidByMemberId}
                            onChange={(e) => setExpenseForm({ ...expenseForm, paidByMemberId: e.target.value })}
                            className="px-3 py-1.5 rounded-xl border border-slate-200 text-xs bg-white"
                          >
                            {workspace.members.map((m) => (
                              <option key={m.id} value={m.id}>Paid by {m.name}</option>
                            ))}
                          </select>
                          <button type="submit" className="px-3 py-1.5 rounded-xl bg-[#1d4ed8] text-white text-xs font-semibold cursor-pointer">
                            Split Equally
                          </button>
                        </form>

                        {workspace.suggestedTransfers.length > 0 && (
                          <div className="space-y-2 pt-2 border-t border-slate-100">
                            <p className="text-xs font-bold text-[#0b1f3a]">Minimum-Transfer Settlement Plan</p>
                            {workspace.suggestedTransfers.map((tr, idx) => (
                              <div key={idx} className="flex flex-wrap items-center justify-between gap-2 bg-slate-50 rounded-xl p-3 text-xs">
                                <span className="flex items-center gap-1.5 text-slate-800">
                                  <strong>{tr.fromName}</strong> <ArrowRight className="w-3.5 h-3.5 text-slate-400" /> <strong>{tr.toName}</strong>
                                  <span className="font-mono font-bold text-[#0b1f3a] ml-1">{formatINR(tr.amount)}</span>
                                </span>
                                <button
                                  type="button"
                                  onClick={() => void handleConfirmSettlement(tr.fromMemberId, tr.toMemberId, tr.amount)}
                                  className="px-3 py-1 rounded-lg border border-emerald-300 bg-emerald-50 text-emerald-800 font-semibold cursor-pointer"
                                >
                                  Mark Manual Paid
                                </button>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    </>
                  )}
                </div>
              </div>
            )}
          </div>
        )}

        {/* ==================== REVIEWS ==================== */}
        {tab === 'reviews' && (
          <div className="grid lg:grid-cols-12 gap-6">
            <div className="lg:col-span-4">
              <form onSubmit={handleSubmitReview} className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
                <h2 className="text-base font-bold text-[#0b1f3a]">Write a Trusted Review</h2>
                <p className="text-xs text-slate-500">
                  The <strong>Verified Booking</strong> badge is applied server-side only when you link a genuine YatraSaathi booking you own.
                </p>
                <select
                  value={reviewForm.entityType}
                  onChange={(e) => setReviewForm({ ...reviewForm, entityType: e.target.value as 'destination' | 'attraction' | 'hotel' | 'restaurant' | 'activity' })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white"
                >
                  <option value="destination">Destination</option>
                  <option value="attraction">Attraction</option>
                  <option value="hotel">Hotel</option>
                  <option value="restaurant">Restaurant</option>
                  <option value="activity">Activity</option>
                </select>
                <input
                  required
                  value={reviewForm.entityName}
                  onChange={(e) => setReviewForm({ ...reviewForm, entityName: e.target.value })}
                  placeholder="Place name"
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
                />
                <select
                  value={reviewForm.rating}
                  onChange={(e) => setReviewForm({ ...reviewForm, rating: Number(e.target.value) })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white"
                >
                  {[5, 4, 3, 2, 1].map((n) => (
                    <option key={n} value={n}>{n} / 5 Stars</option>
                  ))}
                </select>
                <input
                  required
                  value={reviewForm.title}
                  onChange={(e) => setReviewForm({ ...reviewForm, title: e.target.value })}
                  placeholder="Summary title"
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
                />
                <textarea
                  required
                  rows={3}
                  value={reviewForm.body}
                  onChange={(e) => setReviewForm({ ...reviewForm, body: e.target.value })}
                  placeholder="Honest experience (15+ characters)..."
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
                />
                <input
                  value={reviewForm.bookingId}
                  onChange={(e) => setReviewForm({ ...reviewForm, bookingId: e.target.value })}
                  placeholder="Optional verified booking UUID"
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-mono"
                />
                <button type="submit" className="w-full py-2.5 rounded-xl bg-[#0b1f3a] text-white text-sm font-semibold cursor-pointer">
                  Submit Review
                </button>
              </form>
            </div>

            <div className="lg:col-span-8 space-y-4">
              <div className="bg-white rounded-2xl border border-slate-200 p-4 flex items-center gap-2">
                <Search className="w-4 h-4 text-slate-400" />
                <input
                  value={reviewSearch}
                  onChange={(e) => setReviewSearch(e.target.value)}
                  placeholder="Search reviews..."
                  className="flex-1 text-sm focus:outline-none"
                />
              </div>
              {reviews.length === 0 ? (
                <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center text-sm text-slate-500">
                  No traveller reviews submitted yet. Zero fabricated ratings are displayed.
                </div>
              ) : (
                reviews.map((rev) => (
                  <div key={rev.id} className="bg-white rounded-2xl border border-slate-200 p-5 space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="text-xs font-semibold text-[#1d4ed8] uppercase">{rev.entityType} · {rev.entityName}</p>
                        <h3 className="text-base font-bold text-[#0b1f3a]">{rev.title}</h3>
                      </div>
                      <div className="flex items-center gap-2">
                        {rev.isVerifiedBooking && (
                          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700">
                            <CheckCircle2 className="w-3.5 h-3.5" /> Verified Booking
                          </span>
                        )}
                        <span className="font-mono font-bold text-sm text-amber-600">{rev.rating}/5</span>
                      </div>
                    </div>
                    <p className="text-sm text-slate-700">{rev.body}</p>
                    <div className="flex items-center justify-between pt-2 border-t border-slate-100 text-xs text-slate-500">
                      <span>By {rev.author.displayName}</span>
                      <button
                        type="button"
                        onClick={() => void apiClient.markSocialReviewHelpful(rev.id).then(loadReviews)}
                        className="font-semibold text-[#0b1f3a] hover:text-[#1d4ed8] cursor-pointer"
                      >
                        Helpful ({rev.helpfulCount})
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        )}

        {/* ==================== REWARDS & REFERRALS ==================== */}
        {tab === 'rewards' && (
          <div className="space-y-5">
            {!isFirebaseAuthenticated ? (
              <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center space-y-2">
                <Award className="w-8 h-8 text-[#1d4ed8] mx-auto" />
                <h2 className="text-lg font-bold text-[#0b1f3a]">Achievement Passport &amp; Referrals</h2>
                <p className="text-sm text-slate-600 max-w-lg mx-auto">
                  Sign in to view your server-validated points ledger, earned traveller badges, and unique anti-abuse referral code. No fake cash rewards are promised.
                </p>
              </div>
            ) : (
              <div className="grid lg:grid-cols-12 gap-6">
                <div className="lg:col-span-7 space-y-4">
                  <div className="bg-white rounded-2xl border border-slate-200 p-6 flex items-center justify-between">
                    <div>
                      <p className="text-xs text-slate-500">Verified Points Balance</p>
                      <p className="text-3xl font-mono font-bold tabular-nums text-[#0b1f3a]">
                        {rewards?.totalPoints ?? 0}
                      </p>
                      <p className="text-xs text-slate-500 mt-1">{rewards?.honestyNote}</p>
                    </div>
                    <Award className="w-10 h-10 text-[#1d4ed8]" />
                  </div>
                  <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
                    <h3 className="text-sm font-bold text-[#0b1f3a]">Achievement Passport Badges</h3>
                    <div className="grid sm:grid-cols-2 gap-3">
                      {(rewards?.badges ?? []).map((b) => (
                        <div
                          key={b.code}
                          className={`p-3.5 rounded-xl border text-xs ${
                            b.earned ? 'border-emerald-300 bg-emerald-50/70' : 'border-slate-200 bg-slate-50 opacity-75'
                          }`}
                        >
                          <p className="font-bold text-[#0b1f3a] flex items-center gap-1.5">
                            {b.earned && <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />}
                            {b.label}
                          </p>
                          <p className="text-slate-600 mt-0.5">{b.criteria}</p>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="lg:col-span-5 space-y-4">
                  <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
                    <h3 className="text-sm font-bold text-[#0b1f3a]">My Referral Code</h3>
                    <p className="text-xs text-slate-500">
                      Self-referrals and duplicate claims are blocked server-side.
                    </p>
                    {referralData && (
                      <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 flex items-center justify-between">
                        <span className="font-mono font-bold text-lg text-[#0b1f3a]">
                          {referralData.referralCode.code}
                        </span>
                        <span className="text-xs text-slate-600">
                          {referralData.referralCode.qualifiedCount} qualified
                        </span>
                      </div>
                    )}
                    <div className="flex gap-2 pt-2 border-t border-slate-100">
                      <input
                        value={claimCode}
                        onChange={(e) => setClaimCode(e.target.value)}
                        placeholder="Claim a friend's code (TM-XXXXXX)"
                        className="flex-1 px-3 py-2 rounded-xl border border-slate-200 text-xs font-mono"
                      />
                      <button
                        type="button"
                        onClick={() => void handleClaimReferral()}
                        className="px-3.5 py-2 rounded-xl bg-[#0b1f3a] text-white text-xs font-semibold cursor-pointer"
                      >
                        Claim
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {/* ==================== AI SOCIAL GUIDE ==================== */}
        {tab === 'ai' && (
          <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
            <div>
              <h2 className="text-base font-bold text-[#0b1f3a] flex items-center gap-2">
                <Sparkles className="w-5 h-5 text-[#1d4ed8]" /> AI Social &amp; Group Planning Guide
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Powered by YatraSaathi’s existing Gemini + RAG + MCP orchestration layer. Only authorized context is used — never private DMs or documents.
              </p>
            </div>
            <form onSubmit={handleAskAi} className="flex flex-col sm:flex-row gap-2">
              <input
                value={aiPrompt}
                onChange={(e) => setAiPrompt(e.target.value)}
                placeholder="Ask e.g. 'Suggest a balanced 4-day group itinerary for Jaipur under ₹25,000 per person'"
                className="flex-1 px-4 py-2.5 rounded-xl border border-slate-200 text-sm"
              />
              <button
                type="submit"
                disabled={aiBusy}
                className="px-5 py-2.5 rounded-xl bg-[#1d4ed8] text-white text-sm font-semibold cursor-pointer disabled:opacity-60"
              >
                {aiBusy ? 'Thinking...' : 'Ask AI'}
              </button>
            </form>
            {aiReply && (
              <div className="bg-slate-50 rounded-xl border border-slate-200 p-4 space-y-2">
                <p className="text-sm text-slate-800 whitespace-pre-line">{aiReply.reply}</p>
                <p className="text-[11px] font-mono text-slate-500">
                  Model: {aiReply.model} · RAG sources: {aiReply.ragCount} · MCP tools used: {aiReply.toolsCount}
                </p>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
