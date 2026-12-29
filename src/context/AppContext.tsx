import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import {
  auth,
  signInWithGoogle,
  signInWithApple,
  signInWithTwitter,
  signInWithEmail,
  signUpWithEmail,
  resetPasswordWithEmail,
  resendEmailVerification,
  refreshEmailVerificationStatus,
  getAuthProviderIds,
  mapFirebaseAuthError,
  logOut as firebaseLogOut,
} from '../lib/firebase';
import { apiClient } from '../services/apiClient';
import type {
  User,
  Trip,
  Booking,
  Notification,
  GroupTrip,
  Expense,
  GroupMember,
} from '../types/travel';
import {
  ESTIMATED_REFERENCE_RATES_FROM_INR,
  formatCurrency,
  convertCurrencyAmount,
  normalizeCurrency,
  type ExchangeRateSnapshot,
  type SupportedCurrency,
} from '../utils/currency';

export interface ToastItem {
  id: string;
  message: string;
  type: 'success' | 'info' | 'error';
}

interface AppContextValue {
  user: User | null;
  authLoading: boolean;
  isFirebaseAuthenticated: boolean;
  emailVerified: boolean;
  authProviderIds: string[];
  signInWithGoogleSession: (rememberMe?: boolean) => Promise<boolean>;
  signInWithAppleSession: (rememberMe?: boolean) => Promise<boolean>;
  signInWithTwitterSession: (rememberMe?: boolean) => Promise<boolean>;
  signInWithEmailSession: (email: string, password: string, rememberMe?: boolean) => Promise<void>;
  signUpWithEmailSession: (name: string, email: string, password: string, rememberMe?: boolean) => Promise<void>;
  sendPasswordReset: (email: string) => Promise<void>;
  resendVerification: () => Promise<void>;
  refreshVerification: () => Promise<boolean>;
  logoutSession: () => Promise<void>;
  updateUserProfile: (patch: Partial<User>) => void;
  savedTrips: Trip[];
  saveTrip: (trip: Trip) => void;
  deleteTrip: (tripId: string) => void;
  updateSavedTrip: (trip: Trip) => void;
  favoriteIds: string[];
  toggleFavorite: (id: string, label?: string) => void;
  bookings: Booking[];
  addBooking: (booking: Omit<Booking, 'id' | 'reference' | 'createdAt'>) => Booking;
  cancelBooking: (bookingId: string) => void;
  notifications: Notification[];
  pushNotification: (entry: Omit<Notification, 'id' | 'read' | 'timestamp'> & { dedupeKey?: string }) => void;
  markNotificationRead: (id: string) => void;
  markAllNotificationsRead: () => void;
  groupTrips: GroupTrip[];
  createGroupTrip: (title: string, destination: string, dates: string, budgetINR: number) => void;
  addGroupMember: (groupId: string, member: Omit<GroupMember, 'id'>) => void;
  addGroupExpense: (groupId: string, expense: Omit<Expense, 'id'>) => void;
  deleteGroupExpense: (groupId: string, expenseId: string) => void;
  toasts: ToastItem[];
  showToast: (message: string, type?: ToastItem['type']) => void;
  dismissToast: (id: string) => void;
  authModalOpen: boolean;
  authModalMode: 'login' | 'signup';
  openAuthModal: (mode?: 'login' | 'signup') => void;
  closeAuthModal: () => void;
  searchModalOpen: boolean;
  setSearchModalOpen: (open: boolean) => void;
  notificationsOpen: boolean;
  setNotificationsOpen: (open: boolean) => void;
  shareTripTarget: Trip | null;
  setShareTripTarget: (trip: Trip | null) => void;
  voicePanelOpen: boolean;
  setVoicePanelOpen: (open: boolean) => void;
  displayCurrency: SupportedCurrency;
  setDisplayCurrency: (currency: SupportedCurrency) => void;
  fxSnapshot: ExchangeRateSnapshot;
  formatFromINR: (amountINR: number) => string;
}

// Legacy localStorage key from before production auth — always purge on mount & logout
const LEGACY_DEMO_STORAGE_KEY = 'tripmate_ai_demo_state_v1';
const CURRENCY_PREF_KEY = 'tripmate_ai_display_currency';

function readDisplayCurrencyPref(): SupportedCurrency {
  try {
    const saved = localStorage.getItem(CURRENCY_PREF_KEY);
    return saved ? normalizeCurrency(saved) : 'INR';
  } catch {
    return 'INR';
  }
}

function purgeLegacyLocalPrivateData(): void {
  try {
    localStorage.removeItem(LEGACY_DEMO_STORAGE_KEY);
  } catch {
    // Ignore storage access errors in restricted browsers
  }
}

const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({ children }: { children: React.ReactNode }) {
  // Never preload shared/demo user profiles or private records before authentication completes
  const [user, setUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [isFirebaseAuthenticated, setIsFirebaseAuthenticated] = useState(false);
  const [emailVerified, setEmailVerified] = useState(false);
  const [authProviderIds, setAuthProviderIds] = useState<string[]>([]);

  const [savedTrips, setSavedTrips] = useState<Trip[]>([]);
  const [favoriteIds, setFavoriteIds] = useState<string[]>([]);
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [groupTrips, setGroupTrips] = useState<GroupTrip[]>([]);

  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authModalMode, setAuthModalMode] = useState<'login' | 'signup'>('login');
  const [searchModalOpen, setSearchModalOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [shareTripTarget, setShareTripTarget] = useState<Trip | null>(null);
  const [voicePanelOpen, setVoicePanelOpen] = useState(false);
  const [displayCurrency, setDisplayCurrencyState] = useState<SupportedCurrency>(readDisplayCurrencyPref);
  const [fxSnapshot, setFxSnapshot] = useState<ExchangeRateSnapshot>({
    base: 'INR',
    rates: { ...ESTIMATED_REFERENCE_RATES_FROM_INR },
    source: 'estimated_reference',
    provider: 'TripMate Reference Table (loading FX feed)',
    fetchedAt: new Date().toISOString(),
    disclaimer: 'Approximate reference rates shown until the live FX feed responds.',
  });

  useEffect(() => {
    purgeLegacyLocalPrivateData();
  }, []);

  useEffect(() => {
    let active = true;
    fetch('/api/fx/rates')
      .then((res) => (res.ok ? res.json() : null))
      .then((data: ExchangeRateSnapshot | null) => {
        if (active && data?.rates && data.source) {
          setFxSnapshot(data);
        }
      })
      .catch(() => {
        // Keep labeled reference table if offline
      });
    return () => {
      active = false;
    };
  }, []);

  const setDisplayCurrency = useCallback((currency: SupportedCurrency) => {
    const normalized = normalizeCurrency(currency);
    setDisplayCurrencyState(normalized);
    try {
      localStorage.setItem(CURRENCY_PREF_KEY, normalized);
    } catch {
      // Non-sensitive UI preference only
    }
  }, []);

  const formatFromINR = useCallback(
    (amountINR: number) => {
      if (displayCurrency === 'INR') {
        return formatCurrency(amountINR, 'INR', true);
      }
      const converted = convertCurrencyAmount({
        amount: amountINR,
        from: 'INR',
        to: displayCurrency,
        ratesFromInr: fxSnapshot.rates,
      });
      const prefix = fxSnapshot.source === 'live' ? '' : '~';
      return `${prefix}${formatCurrency(converted, displayCurrency, true)}`;
    },
    [displayCurrency, fxSnapshot]
  );

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const showToast = useCallback(
    (message: string, type: ToastItem['type'] = 'success') => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      setToasts((prev) => [...prev.slice(-2), { id, message, type }]);
      setTimeout(() => {
        dismissToast(id);
      }, 3800);
    },
    [dismissToast]
  );

  const clearPrivateState = useCallback(() => {
    setUser(null);
    setIsFirebaseAuthenticated(false);
    setEmailVerified(false);
    setAuthProviderIds([]);
    setSavedTrips([]);
    setFavoriteIds([]);
    setBookings([]);
    setNotifications([]);
    setGroupTrips([]);
    setNotificationsOpen(false);
    setShareTripTarget(null);
    purgeLegacyLocalPrivateData();
  }, []);

  const syncAuthenticatedData = useCallback(async () => {
    const current = auth.currentUser;
    if (!current) {
      clearPrivateState();
      return;
    }

    setEmailVerified(Boolean(current.emailVerified));
    setAuthProviderIds(getAuthProviderIds());

    try {
      const me = await apiClient.getMe();
      setUser({
        ...me.user,
        emailVerified: Boolean(me.user.emailVerified ?? current.emailVerified),
      });
      setEmailVerified(Boolean(me.user.emailVerified ?? current.emailVerified));
      setIsFirebaseAuthenticated(true);

      const [tripsRes, bookingsRes, placesRes, notifsRes, groupsRes] = await Promise.all([
        apiClient.getTrips().catch(() => ({ trips: [] })),
        apiClient.getBookings().catch(() => ({ bookings: [] })),
        apiClient.getSavedPlaces().catch(() => ({ ids: [] })),
        apiClient.getNotifications().catch(() => ({ notifications: [] })),
        apiClient.getGroups().catch(() => ({ groups: [] })),
      ]);
      setSavedTrips(tripsRes.trips);
      setBookings(bookingsRes.bookings);
      setFavoriteIds(placesRes.ids);
      setNotifications(notifsRes.notifications);
      setGroupTrips(groupsRes.groups);
    } catch (err) {
      const status = (err as { status?: number })?.status;
      const msg = err instanceof Error ? err.message.toLowerCase() : '';
      // If backend reports revoked/invalid token (401), terminate local Firebase session immediately
      if (status === 401 || msg.includes('revoked') || msg.includes('authentication required')) {
        await firebaseLogOut().catch(() => {});
        clearPrivateState();
        showToast('Your session has expired or was revoked. Please sign in again.', 'info');
      } else {
        // Still keep the Firebase identity visible minimally if DB sync transiently failed
        const fallbackName = current.displayName?.trim() || current.email?.split('@')[0] || 'Traveler';
        const initials = fallbackName
          .split(/\s+/)
          .map((p) => p[0] ?? '')
          .join('')
          .toUpperCase()
          .slice(0, 2);
        setUser({
          id: current.uid,
          name: fallbackName,
          email: current.email || '',
          phone: '',
          city: '',
          avatarInitials: initials || 'TM',
          memberSince: new Date().getUTCFullYear().toString(),
          role: 'traveler',
          emailVerified: Boolean(current.emailVerified),
          preferences: {
            currency: 'INR',
            preferredTransport: ['flight', 'train'],
            seatPreference: 'Window',
            mealPreference: 'Vegetarian',
            travelStyle: 'Standard',
            priceAlerts: true,
            tripReminders: true,
            newsletter: false,
          },
        });
        setIsFirebaseAuthenticated(true);
      }
    }
  }, [clearPrivateState, showToast]);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (fbUser) => {
      if (fbUser) {
        void syncAuthenticatedData().finally(() => {
          setAuthLoading(false);
        });
      } else {
        clearPrivateState();
        setAuthLoading(false);
      }
    });
    return () => unsub();
  }, [syncAuthenticatedData, clearPrivateState]);

  const signInWithGoogleSession = useCallback(
    async (rememberMe = false): Promise<boolean> => {
      try {
        await signInWithGoogle(rememberMe);
        await syncAuthenticatedData();
        setAuthModalOpen(false);
        showToast('Signed in with Google.', 'success');
        return true;
      } catch (err) {
        showToast(mapFirebaseAuthError(err), 'error');
        return false;
      }
    },
    [syncAuthenticatedData, showToast]
  );

  const signInWithAppleSession = useCallback(
    async (rememberMe = false): Promise<boolean> => {
      try {
        await signInWithApple(rememberMe);
        await syncAuthenticatedData();
        setAuthModalOpen(false);
        showToast('Signed in with Apple.', 'success');
        return true;
      } catch (err) {
        showToast(mapFirebaseAuthError(err), 'error');
        return false;
      }
    },
    [syncAuthenticatedData, showToast]
  );

  const signInWithTwitterSession = useCallback(
    async (rememberMe = false): Promise<boolean> => {
      try {
        await signInWithTwitter(rememberMe);
        await syncAuthenticatedData();
        setAuthModalOpen(false);
        showToast('Signed in with Twitter.', 'success');
        return true;
      } catch (err) {
        showToast(mapFirebaseAuthError(err), 'error');
        return false;
      }
    },
    [syncAuthenticatedData, showToast]
  );

  const signInWithEmailSession = useCallback(
    async (email: string, password: string, rememberMe = false) => {
      await signInWithEmail(email, password, rememberMe);
      await syncAuthenticatedData();
      setAuthModalOpen(false);
      showToast('Signed in to your account.', 'success');
    },
    [syncAuthenticatedData, showToast]
  );

  const signUpWithEmailSession = useCallback(
    async (name: string, email: string, password: string, rememberMe = false) => {
      await signUpWithEmail(name, email, password, rememberMe);
      await syncAuthenticatedData();
      setAuthModalOpen(false);
      showToast('Account created. Please check your email to verify your address.', 'success');
    },
    [syncAuthenticatedData, showToast]
  );

  const sendPasswordReset = useCallback(
    async (email: string) => {
      await resetPasswordWithEmail(email);
      showToast('If an account exists for that email, a password reset link has been sent.', 'info');
    },
    [showToast]
  );

  const resendVerification = useCallback(async () => {
    await resendEmailVerification();
    showToast('Verification email sent. Please check your inbox and spam folder.', 'success');
  }, [showToast]);

  const refreshVerification = useCallback(async (): Promise<boolean> => {
    const verified = await refreshEmailVerificationStatus();
    setEmailVerified(verified);
    if (verified) {
      await syncAuthenticatedData();
    }
    return verified;
  }, [syncAuthenticatedData]);

  const logoutSession = useCallback(async () => {
    if (isFirebaseAuthenticated) {
      try {
        await apiClient.revokeAllSessions();
      } catch {
        // Proceed with client sign-out even if backend revocation request fails offline
      }
    }
    try {
      await firebaseLogOut();
    } catch {
      // ignore
    }
    clearPrivateState();
    showToast('Signed out securely.', 'info');
  }, [isFirebaseAuthenticated, clearPrivateState, showToast]);

  const ensureSignedInForWrite = useCallback((): boolean => {
    if (!isFirebaseAuthenticated) {
      setAuthModalMode('login');
      setAuthModalOpen(true);
      showToast('Please sign in to save changes to your personal account.', 'info');
      return false;
    }
    return true;
  }, [isFirebaseAuthenticated, showToast]);

  const updateUserProfile = useCallback(
    (patch: Partial<User>) => {
      if (!ensureSignedInForWrite()) return;
      setUser((prev) => (prev ? { ...prev, ...patch } : null));
      void apiClient
        .updateProfile(patch)
        .then(() => showToast('Profile saved to your account.', 'success'))
        .catch((err) => {
          showToast(err instanceof Error ? err.message : 'Could not update profile.', 'error');
        });
    },
    [ensureSignedInForWrite, showToast]
  );

  const saveTrip = useCallback(
    (trip: Trip) => {
      if (!ensureSignedInForWrite()) return;
      setSavedTrips((prev) => {
        const exists = prev.some((t) => t.id === trip.id);
        return exists ? prev.map((t) => (t.id === trip.id ? trip : t)) : [trip, ...prev];
      });
      const isPersistedUuid = /^[0-9a-f-]{36}$/i.test(trip.id);
      const call = isPersistedUuid ? apiClient.updateTrip(trip) : apiClient.saveTrip(trip);
      void call
        .then(({ trip: saved }) => {
          setSavedTrips((prev) => prev.map((t) => (t.id === trip.id ? saved : t)));
          showToast(`Saved "${saved.title}" to your account.`, 'success');
        })
        .catch((err) => {
          showToast(err instanceof Error ? err.message : 'Could not save trip to database.', 'error');
        });
    },
    [ensureSignedInForWrite, showToast]
  );

  const updateSavedTrip = useCallback(
    (trip: Trip) => {
      if (!ensureSignedInForWrite()) return;
      setSavedTrips((prev) => prev.map((t) => (t.id === trip.id ? trip : t)));
      if (/^[0-9a-f-]{36}$/i.test(trip.id)) {
        void apiClient.updateTrip(trip).catch((err) => {
          showToast(err instanceof Error ? err.message : 'Could not update trip in database.', 'error');
        });
      }
    },
    [ensureSignedInForWrite, showToast]
  );

  const deleteTrip = useCallback(
    (tripId: string) => {
      if (!ensureSignedInForWrite()) return;
      setSavedTrips((prev) => prev.filter((t) => t.id !== tripId));
      if (/^[0-9a-f-]{36}$/i.test(tripId)) {
        void apiClient.deleteTrip(tripId).catch(() => {});
      }
      showToast('Trip removed from My Trips.', 'info');
    },
    [ensureSignedInForWrite, showToast]
  );

  const toggleFavorite = useCallback(
    (id: string, label?: string) => {
      if (!ensureSignedInForWrite()) return;
      setFavoriteIds((prev) => {
        const has = prev.includes(id);
        if (has) {
          showToast(`Removed ${label || 'item'} from saved places.`, 'info');
          return prev.filter((x) => x !== id);
        }
        showToast(`Saved ${label || 'item'} to favourites.`, 'success');
        return [...prev, id];
      });
      void apiClient.toggleSavedPlace(id, label).catch(() => {});
    },
    [ensureSignedInForWrite, showToast]
  );

  const addBooking = useCallback(
    (bookingInput: Omit<Booking, 'id' | 'reference' | 'createdAt'>): Booking => {
      const prefix = bookingInput.type.slice(0, 2).toUpperCase();
      const rand = Math.floor(10000 + Math.random() * 89999);
      const created: Booking = {
        ...bookingInput,
        id: `bk-${Date.now()}`,
        reference: `TM-${prefix}-${rand}`,
        createdAt: new Date().toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }),
      };
      if (!ensureSignedInForWrite()) {
        return created;
      }
      setBookings((prev) => [created, ...prev]);
      setNotifications((prev) => [
        {
          id: `nt-${Date.now()}`,
          title: `Reservation Draft · ${bookingInput.type}`,
          message: `Reference ${created.reference}: ${bookingInput.title}.`,
          type: 'booking',
          timestamp: 'Just now',
          read: false,
        },
        ...prev,
      ]);
      void apiClient
        .createBooking(bookingInput)
        .then(({ booking }) => {
          setBookings((prev) => prev.map((b) => (b.id === created.id ? booking : b)));
        })
        .catch(() => {});
      showToast(`Reservation draft created · Ref ${created.reference}`, 'success');
      return created;
    },
    [ensureSignedInForWrite, showToast]
  );

  const cancelBooking = useCallback(
    (bookingId: string) => {
      if (!ensureSignedInForWrite()) return;
      setBookings((prev) =>
        prev.map((b) => (b.id === bookingId ? { ...b, status: 'Cancelled' } : b))
      );
      if (/^[0-9a-f-]{36}$/i.test(bookingId)) {
        void apiClient.cancelBooking(bookingId).catch(() => {});
      }
      showToast('Booking marked as Cancelled.', 'info');
    },
    [ensureSignedInForWrite, showToast]
  );

  const pushNotification = useCallback(
    (entry: Omit<Notification, 'id' | 'read' | 'timestamp'> & { dedupeKey?: string }) => {
      const id = entry.dedupeKey || `notif-${entry.type}-${Date.now()}`;
      const stamp = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      setNotifications((prev) => {
        const filtered = entry.dedupeKey ? prev.filter((n) => n.id !== entry.dedupeKey) : prev;
        return [
          {
            id,
            title: entry.title,
            message: entry.message,
            type: entry.type,
            timestamp: stamp,
            read: false,
          },
          ...filtered,
        ].slice(0, 30);
      });
    },
    []
  );

  const markNotificationRead = useCallback(
    (id: string) => {
      setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, read: true } : n)));
      if (isFirebaseAuthenticated && /^[0-9a-f-]{36}$/i.test(id)) {
        void apiClient.markNotificationRead(id).catch(() => {});
      }
    },
    [isFirebaseAuthenticated]
  );

  const markAllNotificationsRead = useCallback(() => {
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
    if (isFirebaseAuthenticated) {
      void apiClient.markAllNotificationsRead().catch(() => {});
    }
    showToast('All notifications marked read.', 'info');
  }, [isFirebaseAuthenticated, showToast]);

  const createGroupTrip = useCallback(
    (title: string, destination: string, dates: string, budgetINR: number) => {
      if (!ensureSignedInForWrite()) return;
      const organizerName = user?.name || 'Traveler';
      const initials = organizerName
        .split(/\s+/)
        .map((p) => p[0] ?? '')
        .join('')
        .toUpperCase()
        .slice(0, 2);
      const tempId = `grp-${Date.now()}`;
      const newGroup: GroupTrip = {
        id: tempId,
        title,
        destination,
        dates,
        budgetINR,
        members: [
          {
            id: `gm-${Date.now()}`,
            name: organizerName,
            email: user?.email || '',
            role: 'Organizer',
            avatarInitials: initials || 'OR',
            contributedINR: 0,
          },
        ],
        expenses: [],
        itineraryHighlights: ['Day 1: Group arrival & dinner', 'Day 2: Main destination exploration', 'Day 3: Return transfer'],
      };
      setGroupTrips((prev) => [newGroup, ...prev]);
      void apiClient
        .createGroup(title, destination, dates, budgetINR)
        .then(({ group }) => {
          setGroupTrips((prev) => prev.map((g) => (g.id === tempId ? group : g)));
        })
        .catch((err) => {
          showToast(err instanceof Error ? err.message : 'Could not save group trip.', 'error');
        });
      showToast(`Created group trip "${title}".`, 'success');
    },
    [ensureSignedInForWrite, user, showToast]
  );

  const addGroupMember = useCallback(
    (groupId: string, member: Omit<GroupMember, 'id'>) => {
      if (!ensureSignedInForWrite()) return;
      const tempId = `gm-${Date.now()}`;
      setGroupTrips((prev) =>
        prev.map((g) =>
          g.id === groupId ? { ...g, members: [...g.members, { ...member, id: tempId }] } : g
        )
      );
      if (/^[0-9a-f-]{36}$/i.test(groupId)) {
        void apiClient
          .addGroupMember(groupId, member)
          .then(({ member: saved }) => {
            setGroupTrips((prev) =>
              prev.map((g) =>
                g.id === groupId
                  ? { ...g, members: g.members.map((m) => (m.id === tempId ? saved : m)) }
                  : g
              )
            );
          })
          .catch((err) => {
            showToast(err instanceof Error ? err.message : 'Could not add group member.', 'error');
          });
      }
      showToast(`Added ${member.name} to the group.`, 'success');
    },
    [ensureSignedInForWrite, showToast]
  );

  const addGroupExpense = useCallback(
    (groupId: string, expense: Omit<Expense, 'id'>) => {
      if (!ensureSignedInForWrite()) return;
      const tempId = `ex-${Date.now()}`;
      setGroupTrips((prev) =>
        prev.map((g) =>
          g.id === groupId ? { ...g, expenses: [{ ...expense, id: tempId }, ...g.expenses] } : g
        )
      );
      if (/^[0-9a-f-]{36}$/i.test(groupId)) {
        void apiClient
          .addGroupExpense(groupId, expense)
          .then(({ expense: saved }) => {
            setGroupTrips((prev) =>
              prev.map((g) =>
                g.id === groupId
                  ? { ...g, expenses: g.expenses.map((e) => (e.id === tempId ? saved : e)) }
                  : g
              )
            );
          })
          .catch((err) => {
            showToast(err instanceof Error ? err.message : 'Could not log expense.', 'error');
          });
      }
      showToast(`Logged expense "${expense.title}".`, 'success');
    },
    [ensureSignedInForWrite, showToast]
  );

  const deleteGroupExpense = useCallback(
    (groupId: string, expenseId: string) => {
      if (!ensureSignedInForWrite()) return;
      setGroupTrips((prev) =>
        prev.map((g) =>
          g.id === groupId ? { ...g, expenses: g.expenses.filter((e) => e.id !== expenseId) } : g
        )
      );
      if (/^[0-9a-f-]{36}$/i.test(groupId) && /^[0-9a-f-]{36}$/i.test(expenseId)) {
        void apiClient.deleteGroupExpense(groupId, expenseId).catch(() => {});
      }
      showToast('Expense removed.', 'info');
    },
    [ensureSignedInForWrite, showToast]
  );

  const openAuthModal = useCallback((mode: 'login' | 'signup' = 'login') => {
    setAuthModalMode(mode);
    setAuthModalOpen(true);
  }, []);

  const closeAuthModal = useCallback(() => setAuthModalOpen(false), []);

  return (
    <AppContext.Provider
      value={{
        user,
        authLoading,
        isFirebaseAuthenticated,
        emailVerified,
        authProviderIds,
        signInWithGoogleSession,
        signInWithAppleSession,
        signInWithTwitterSession,
        signInWithEmailSession,
        signUpWithEmailSession,
        sendPasswordReset,
        resendVerification,
        refreshVerification,
        logoutSession,
        updateUserProfile,
        savedTrips,
        saveTrip,
        deleteTrip,
        updateSavedTrip,
        favoriteIds,
        toggleFavorite,
        bookings,
        addBooking,
        cancelBooking,
        notifications,
        pushNotification,
        markNotificationRead,
        markAllNotificationsRead,
        groupTrips,
        createGroupTrip,
        addGroupMember,
        addGroupExpense,
        deleteGroupExpense,
        toasts,
        showToast,
        dismissToast,
        authModalOpen,
        authModalMode,
        openAuthModal,
        closeAuthModal,
        searchModalOpen,
        setSearchModalOpen,
        notificationsOpen,
        setNotificationsOpen,
        shareTripTarget,
        setShareTripTarget,
        voicePanelOpen,
        setVoicePanelOpen,
        displayCurrency,
        setDisplayCurrency,
        fxSnapshot,
        formatFromINR,
      }}
    >
      {children}
    </AppContext.Provider>
  );
}

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) {
    throw new Error('useApp must be used inside AppProvider');
  }
  return ctx;
}
