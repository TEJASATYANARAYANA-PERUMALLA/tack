import { Component, Suspense, lazy, useEffect, useState, type ErrorInfo, type ReactNode } from 'react';
import { BrowserRouter, Routes, Route, Navigate, useSearchParams } from 'react-router-dom';
import { APIProvider } from '@vis.gl/react-google-maps';
import { AppProvider, useApp } from './context/AppContext';
import { AppShell } from './components/layout/AppShell';
import { ProtectedRoute } from './components/auth/ProtectedRoute';
import { AuthPage } from './pages/AuthPage';
import { ShieldCheck } from 'lucide-react';
import { GOOGLE_MAPS_API_KEY, hasGoogleMapsKey } from './lib/maps';
import { HomePage } from './pages/HomePage';
import { PlannerPage } from './pages/PlannerPage';
import { FlightsPage } from './pages/FlightsPage';
import { TrainsPage } from './pages/TrainsPage';
import { BusesPage } from './pages/BusesPage';
import { CarRentalsPage } from './pages/CarRentalsPage';
import { FerriesPage } from './pages/FerriesPage';
import { AllTransportPage } from './pages/AllTransportPage';
import { HotelsPage } from './pages/HotelsPage';
import { HotelDetailPage } from './pages/HotelDetailPage';
import { ExplorePage } from './pages/ExplorePage';
import { DestinationDetailPage } from './pages/DestinationDetailPage';
import { ActivitiesPage } from './pages/ActivitiesPage';
import { OffersPage } from './pages/OffersPage';
import { HelpPage } from './pages/HelpPage';
import { DashboardPage } from './pages/DashboardPage';
import { AdminPage } from './pages/AdminPage';
import { VideosPage } from './pages/VideosPage';
import { MapsExplorerPage } from './pages/MapsExplorerPage';
import { TemplesExplorerPage } from './pages/TemplesExplorerPage';
import { TempleDetailPage } from './pages/TempleDetailPage';
import { CountriesExplorerPage } from './pages/CountriesExplorerPage';
import { CountryDetailPage } from './pages/CountryDetailPage';
import { SafetyPage } from './pages/SafetyPage';
import { PassportPage } from './pages/PassportPage';
import { WeatherPage } from './pages/WeatherPage';
import { AiWorkspacePage } from './pages/AiWorkspacePage';

const GlobeExplorerPage = lazy(() => import('./pages/GlobeExplorerPage'));
const CompanionPage = lazy(() => import('./pages/CompanionPage'));
const SocialEcosystemPage = lazy(() => import('./pages/SocialEcosystemPage'));
const SmartPlannerPage = lazy(() => import('./pages/SmartPlannerPage'));
import { CheckoutPage } from './pages/CheckoutPage';
import { MyBookingsPage } from './pages/MyBookingsPage';
import { BookingDetailPage } from './pages/BookingDetailPage';
import { TicketVerifyPage } from './pages/TicketVerifyPage';
import { TravelWalletPage } from './pages/TravelWalletPage';
import { SharedDocumentPage } from './pages/SharedDocumentPage';

function HomeOrAuth() {
  const { user, authLoading } = useApp();
  const [searchParams] = useSearchParams();
  const actionMode = searchParams.get('mode');
  const oobCode = searchParams.get('oobCode');

  if (actionMode === 'resetPassword' && oobCode) {
    return <Navigate to={`/reset-password?oobCode=${encodeURIComponent(oobCode)}`} replace />;
  }

  if (authLoading) {
    return (
      <div className="min-h-[60vh] flex flex-col items-center justify-center gap-3 text-slate-600" aria-live="polite">
        <div className="w-10 h-10 rounded-full border-2 border-slate-200 border-t-[#1d4ed8] animate-spin" />
        <p className="text-sm flex items-center gap-1.5">
          <ShieldCheck className="w-4 h-4 text-[#1d4ed8]" />
          Loading YatraSaathi AI...
        </p>
      </div>
    );
  }
  return user ? <HomePage /> : <AuthPage mode="login" />;
}

function AppRoutes() {
  return (
    <AppShell>
      <Routes>
        <Route path="/" element={<HomeOrAuth />} />
        <Route path="/login" element={<AuthPage mode="login" />} />
        <Route path="/signup" element={<AuthPage mode="signup" />} />
        <Route path="/forgot-password" element={<AuthPage mode="forgot-password" />} />
        <Route path="/reset-password" element={<AuthPage mode="reset-password" />} />
        <Route path="/verify-email" element={<AuthPage mode="verify-email" />} />
        <Route
          path="/smart-planner"
          element={
            <ProtectedRoute>
              <Suspense
                fallback={
                  <div className="min-h-[60vh] flex items-center justify-center text-sm text-slate-600">
                    Loading Smart AI Trip Planner...
                  </div>
                }
              >
                <SmartPlannerPage />
              </Suspense>
            </ProtectedRoute>
          }
        />
        <Route
          path="/planner"
          element={
            <ProtectedRoute>
              <PlannerPage />
            </ProtectedRoute>
          }
        />
        <Route path="/flights" element={<FlightsPage />} />
        <Route path="/trains" element={<TrainsPage />} />
        <Route path="/buses" element={<BusesPage />} />
        <Route path="/cars" element={<CarRentalsPage />} />
        <Route path="/ferries" element={<FerriesPage />} />
        <Route path="/transport" element={<AllTransportPage />} />
        <Route path="/hotels" element={<HotelsPage />} />
        <Route path="/hotels/:id" element={<HotelDetailPage />} />
        <Route path="/explore" element={<ExplorePage />} />
        <Route path="/explore/:id" element={<DestinationDetailPage />} />
        <Route path="/activities" element={<ActivitiesPage />} />
        <Route path="/offers" element={<OffersPage />} />
        <Route path="/help" element={<HelpPage />} />
        <Route
          path="/dashboard"
          element={
            <ProtectedRoute>
              <DashboardPage />
            </ProtectedRoute>
          }
        />
        <Route path="/videos" element={<VideosPage />} />
        <Route path="/maps" element={<MapsExplorerPage />} />
        <Route
          path="/globe"
          element={
            <Suspense
              fallback={
                <div className="min-h-[60vh] flex items-center justify-center text-sm text-slate-600">
                  Loading 3D Globe Explorer...
                </div>
              }
            >
              <GlobeExplorerPage />
            </Suspense>
          }
        />
        <Route path="/weather" element={<WeatherPage />} />
        <Route
          path="/ai"
          element={
            <ProtectedRoute>
              <AiWorkspacePage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/companion"
          element={
            <ProtectedRoute>
              <Suspense
                fallback={
                  <div className="min-h-[60vh] flex items-center justify-center text-sm text-slate-600">
                    Loading Smart Travel Companion...
                  </div>
                }
              >
                <CompanionPage />
              </Suspense>
            </ProtectedRoute>
          }
        />
        <Route
          path="/social"
          element={
            <ProtectedRoute>
              <Suspense
                fallback={
                  <div className="min-h-[60vh] flex items-center justify-center text-sm text-slate-600">
                    Loading Social Travel Ecosystem...
                  </div>
                }
              >
                <SocialEcosystemPage />
              </Suspense>
            </ProtectedRoute>
          }
        />
        <Route path="/temples" element={<TemplesExplorerPage />} />
        <Route path="/temples/:slug" element={<TempleDetailPage />} />
        <Route path="/countries" element={<CountriesExplorerPage />} />
        <Route path="/countries/:code" element={<CountryDetailPage />} />
        <Route path="/safety" element={<SafetyPage />} />
        <Route
          path="/passport"
          element={
            <ProtectedRoute>
              <PassportPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/checkout/:bookingId"
          element={
            <ProtectedRoute>
              <CheckoutPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/bookings"
          element={
            <ProtectedRoute>
              <MyBookingsPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/bookings/:id"
          element={
            <ProtectedRoute>
              <BookingDetailPage />
            </ProtectedRoute>
          }
        />
        <Route path="/tickets/verify/:code" element={<TicketVerifyPage />} />
        <Route path="/shared/:token" element={<SharedDocumentPage />} />
        <Route
          path="/wallet"
          element={
            <ProtectedRoute>
              <TravelWalletPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/admin"
          element={
            <ProtectedRoute>
              <AdminPage />
            </ProtectedRoute>
          }
        />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </AppShell>
  );
}

interface AppErrorBoundaryState {
  hasError: boolean;
  message: string;
}

class AppErrorBoundary extends Component<{ children: ReactNode }, AppErrorBoundaryState> {
  state: AppErrorBoundaryState = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): AppErrorBoundaryState {
    return {
      hasError: true,
      message: error?.message || 'An unexpected display error occurred.',
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('YatraSaathi AI render error:', error, info.componentStack);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-slate-50 px-6 text-slate-900">
          <div className="max-w-md w-full rounded-2xl border border-slate-200 bg-white p-6 shadow-sm text-center space-y-4">
            <h1 className="text-lg font-semibold text-[#0b1f3a]">Something went wrong loading this page</h1>
            <p className="text-sm text-slate-600 break-words">{this.state.message}</p>
            <div className="flex items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="px-4 py-2 rounded-xl bg-[#1d4ed8] text-white text-sm font-medium hover:bg-[#1e40af] transition-colors cursor-pointer"
              >
                Reload App
              </button>
              <a
                href="/"
                className="px-4 py-2 rounded-xl border border-slate-200 bg-white text-slate-700 text-sm font-medium hover:bg-slate-50 transition-colors"
              >
                Go Home
              </a>
            </div>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

export default function App() {
  const [quotaExceeded, setQuotaExceeded] = useState(false);

  useEffect(() => {
    const onQuotaExceeded = () => setQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', onQuotaExceeded);
    return () => window.removeEventListener('gmp-quota-exceeded', onQuotaExceeded);
  }, []);

  const content = (
    <AppErrorBoundary>
      <AppProvider>
        <BrowserRouter>
          {quotaExceeded && (
            <div className="bg-amber-50 border-b border-amber-200 text-amber-900 px-4 py-2.5 text-xs md:text-sm text-center sticky top-0 z-50 shadow-sm">
              <span>
                Google Maps Platform quota reached. If you are the app owner, visit{' '}
                <a
                  href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="underline font-semibold text-amber-950 hover:text-amber-800"
                >
                  maps developer site
                </a>{' '}
                for instructions to update your account.
              </span>
            </div>
          )}
          <AppRoutes />
        </BrowserRouter>
      </AppProvider>
    </AppErrorBoundary>
  );

  if (!hasGoogleMapsKey) {
    return content;
  }

  return (
    <APIProvider
      apiKey={GOOGLE_MAPS_API_KEY}
      libraries={['places', 'marker', 'routes']}
      language="en"
      region="IN"
    >
      {content}
    </APIProvider>
  );
}
