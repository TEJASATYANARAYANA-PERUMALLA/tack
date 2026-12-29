import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  ShieldCheck,
  Lock,
  Mail,
  MailCheck,
  User,
  Eye,
  EyeOff,
  ArrowRight,
  Compass,
  Landmark,
  Globe,
  ShieldAlert,
  RefreshCw,
  LogOut,
  CheckCircle2,
  Circle,
  AlertCircle,
  KeyRound,
  Sparkles,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import {
  mapFirebaseAuthError,
  sanitizeNextPath,
  validateStrongPassword,
  evaluatePasswordStrength,
  verifyPasswordResetCodeToken,
  confirmPasswordResetWithCode,
} from '../lib/firebase';
import { Button } from '../components/ui/Button';
import { BrandLogo3D } from '../components/common/BrandLogo3D';
import authTravelShowcaseImg from '../assets/images/auth_travel_showcase_1798518837951.jpg';

export type AuthMode = 'login' | 'signup' | 'forgot-password' | 'reset-password' | 'verify-email';

interface AuthPageProps {
  mode: AuthMode;
}

const RESEND_COOLDOWN_SECONDS = 60;

function GoogleIcon() {
  return (
    <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
      />
      <path
        fill="#34A853"
        d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
      />
      <path
        fill="#FBBC05"
        d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l3.66-2.84z"
      />
      <path
        fill="#EA4335"
        d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
      />
    </svg>
  );
}

function AppleIcon() {
  return (
    <svg className="w-4 h-4 shrink-0 fill-current" viewBox="0 0 24 24" aria-hidden="true">
      <path d="M16.365 12.634c-.022-2.208 1.804-3.274 1.886-3.326-1.031-1.506-2.633-1.712-3.2-1.734-1.351-.138-2.655.803-3.342.803-.688 0-1.745-.784-2.874-.762-1.473.022-2.838.86-3.595 2.178-1.545 2.681-.395 6.639 1.106 8.807.734 1.06 1.606 2.248 2.748 2.206 1.106-.044 1.522-.712 2.858-.712 1.335 0 1.711.712 2.876.688 1.187-.022 1.939-1.076 2.665-2.14.847-1.233 1.192-2.435 1.21-2.496-.026-.012-2.315-.887-2.338-3.512zM14.178 6.136c.608-.738 1.02-1.76.907-2.78-.877.036-1.946.584-2.575 1.318-.563.65-1.058 1.694-.926 2.694.98.076 1.984-.496 2.594-1.232z" />
    </svg>
  );
}

function TwitterIcon() {
  return (
    <svg className="w-4 h-4 shrink-0 fill-current" viewBox="0 0 24 24" aria-hidden="true">
      <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
    </svg>
  );
}

interface PasswordStrengthMeterProps {
  password: string;
}

function PasswordStrengthMeter({ password }: PasswordStrengthMeterProps) {
  const result = evaluatePasswordStrength(password);
  const barColorClass =
    result.tone === 'weak'
      ? 'bg-rose-500'
      : result.tone === 'fair'
      ? 'bg-amber-500'
      : result.tone === 'good'
      ? 'bg-sky-500'
      : result.tone === 'strong'
      ? 'bg-emerald-500'
      : 'bg-slate-200';
  const badgeClass =
    result.tone === 'weak'
      ? 'text-rose-700 bg-rose-50 border-rose-200'
      : result.tone === 'fair'
      ? 'text-amber-700 bg-amber-50 border-amber-200'
      : result.tone === 'good'
      ? 'text-sky-700 bg-sky-50 border-sky-200'
      : result.tone === 'strong'
      ? 'text-emerald-700 bg-emerald-50 border-emerald-200'
      : 'text-slate-500 bg-slate-50 border-slate-200';

  const items = [
    { key: 'minLength', label: '12+ characters', met: result.checks.minLength },
    { key: 'uppercase', label: 'Uppercase (A–Z)', met: result.checks.uppercase },
    { key: 'number', label: 'Number (0–9)', met: result.checks.number },
    { key: 'special', label: 'Special (!@#$…)', met: result.checks.special },
  ] as const;

  return (
    <div className="mt-2.5 space-y-2.5" aria-live="polite">
      <div className="flex items-center gap-2.5">
        <div
          role="progressbar"
          aria-label="Password strength"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={result.percent}
          className="h-2 flex-1 rounded-full bg-slate-100 overflow-hidden border border-slate-200/70"
        >
          <div
            className={`h-full rounded-full transition-all duration-300 ease-out ${barColorClass}`}
            style={{ width: `${result.percent}%` }}
          />
        </div>
        <span
          className={`shrink-0 inline-flex items-center rounded-md border px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider ${badgeClass}`}
        >
          {result.label ? `${result.label} · ${result.metCount}/4` : '0/4'}
        </span>
      </div>

      <ul className="grid grid-cols-2 gap-x-2.5 gap-y-1.5 text-[11px]">
        {items.map((item) => (
          <li
            key={item.key}
            className={`flex items-center gap-1.5 transition-colors duration-200 ${
              item.met ? 'text-emerald-700 font-medium' : 'text-slate-500'
            }`}
          >
            {item.met ? (
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
            ) : (
              <Circle className="w-3.5 h-3.5 text-slate-300 shrink-0" />
            )}
            <span>{item.label}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function AuthPage({ mode }: AuthPageProps) {
  const {
    user,
    authLoading,
    emailVerified,
    signInWithGoogleSession,
    signInWithAppleSession,
    signInWithTwitterSession,
    signInWithEmailSession,
    signUpWithEmailSession,
    sendPasswordReset,
    resendVerification,
    refreshVerification,
    logoutSession,
    showToast,
  } = useApp();

  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const nextPath = sanitizeNextPath(searchParams.get('next'));

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [rememberMe, setRememberMe] = useState(false);
  const [acceptedTerms, setAcceptedTerms] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [activeOAuth, setActiveOAuth] = useState<'google' | 'apple' | 'twitter' | null>(null);
  const [error, setError] = useState('');
  const [infoMessage, setInfoMessage] = useState('');
  const [resendCooldown, setResendCooldown] = useState(0);

  const resetCode = searchParams.get('oobCode') ?? '';
  const [resetEmail, setResetEmail] = useState('');
  const [resetCodeStatus, setResetCodeStatus] = useState<'idle' | 'checking' | 'valid' | 'invalid' | 'done'>('idle');

  // Redirect authenticated users off login/signup pages to their intended destination
  useEffect(() => {
    if (authLoading) return;
    if (user && (mode === 'login' || mode === 'signup')) {
      navigate(nextPath, { replace: true });
    }
    if (user && mode === 'verify-email' && emailVerified) {
      navigate(nextPath, { replace: true });
    }
  }, [authLoading, user, emailVerified, mode, nextPath, navigate]);

  useEffect(() => {
    setError('');
    setInfoMessage('');
  }, [mode]);

  useEffect(() => {
    if (mode !== 'reset-password') return;
    if (!resetCode) {
      setResetCodeStatus('invalid');
      setError('This reset link is missing a valid code. Please request a new password reset email.');
      return;
    }
    let active = true;
    setResetCodeStatus('checking');
    setError('');
    verifyPasswordResetCodeToken(resetCode)
      .then((targetEmail) => {
        if (!active) return;
        setResetEmail(targetEmail);
        setResetCodeStatus('valid');
      })
      .catch((err) => {
        if (!active) return;
        setResetCodeStatus('invalid');
        setError(mapFirebaseAuthError(err));
      });
    return () => {
      active = false;
    };
  }, [mode, resetCode]);

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const timer = window.setInterval(() => {
      setResendCooldown((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [resendCooldown]);

  const handleOAuthSignIn = async (provider: 'google' | 'apple' | 'twitter') => {
    setError('');
    setInfoMessage('');
    setSubmitting(true);
    setActiveOAuth(provider);
    try {
      const ok =
        provider === 'google'
          ? await signInWithGoogleSession(rememberMe)
          : provider === 'apple'
          ? await signInWithAppleSession(rememberMe)
          : await signInWithTwitterSession(rememberMe);
      if (ok) {
        navigate(nextPath, { replace: true });
      }
    } finally {
      setSubmitting(false);
      setActiveOAuth(null);
    }
  };

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setInfoMessage('');
    const cleanEmail = email.trim();
    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setError('Please enter a valid email address.');
      return;
    }
    if (!password) {
      setError('Please enter your password.');
      return;
    }
    setSubmitting(true);
    try {
      await signInWithEmailSession(cleanEmail, password, rememberMe);
      setPassword('');
      navigate(nextPath, { replace: true });
    } catch (err) {
      setError(mapFirebaseAuthError(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleSignupSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setInfoMessage('');
    const cleanName = fullName.trim();
    const cleanEmail = email.trim();
    if (cleanName.length < 2) {
      setError('Please enter your full name (at least 2 characters).');
      return;
    }
    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setError('Please enter a valid email address.');
      return;
    }
    const pwErr = validateStrongPassword(password);
    if (pwErr) {
      setError(pwErr);
      return;
    }
    if (password !== confirmPassword) {
      setError('Passwords do not match. Please re-enter them.');
      return;
    }
    if (!acceptedTerms) {
      setError('Please agree to the Privacy Policy and Terms of Use to create your account.');
      return;
    }
    setSubmitting(true);
    try {
      await signUpWithEmailSession(cleanName, cleanEmail, password, rememberMe);
      setPassword('');
      setConfirmPassword('');
      navigate('/verify-email', { replace: true });
    } catch (err) {
      setError(mapFirebaseAuthError(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleForgotSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setInfoMessage('');
    const cleanEmail = email.trim();
    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setError('Please enter a valid email address.');
      return;
    }
    setSubmitting(true);
    try {
      await sendPasswordReset(cleanEmail);
      // Always display a non-enumerating response regardless of whether the address exists
      setInfoMessage(
        'If an account exists for that email address, a secure password reset link has been sent. Check your inbox and spam folder.'
      );
    } catch (err) {
      setError(mapFirebaseAuthError(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleResendVerification = async () => {
    if (resendCooldown > 0) return;
    setError('');
    setInfoMessage('');
    setSubmitting(true);
    try {
      await resendVerification();
      setResendCooldown(RESEND_COOLDOWN_SECONDS);
      setInfoMessage('A fresh verification link has been sent to your email address.');
    } catch (err) {
      setError(mapFirebaseAuthError(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleCheckVerified = async () => {
    setError('');
    setInfoMessage('');
    setSubmitting(true);
    try {
      const verified = await refreshVerification();
      if (verified) {
        showToast('Email verified. Welcome to YatraSaathi AI!', 'success');
        navigate(nextPath, { replace: true });
      } else {
        setInfoMessage('Your email is not verified yet. Please click the link sent to your inbox, then check again.');
      }
    } catch (err) {
      setError(mapFirebaseAuthError(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleResetPasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setInfoMessage('');
    const pwErr = validateStrongPassword(password);
    if (pwErr) {
      setError(pwErr);
      return;
    }
    if (password !== confirmPassword) {
      setError('Passwords do not match. Please re-enter them.');
      return;
    }
    setSubmitting(true);
    try {
      await confirmPasswordResetWithCode(resetCode, password);
      setPassword('');
      setConfirmPassword('');
      setResetCodeStatus('done');
      setInfoMessage('Your password has been updated. You can now sign in with your new password.');
      showToast('Password updated successfully.', 'success');
    } catch (err) {
      setError(mapFirebaseAuthError(err));
    } finally {
      setSubmitting(false);
    }
  };

  const nextQuerySuffix = nextPath !== '/dashboard' ? `?next=${encodeURIComponent(nextPath)}` : '';
  const passwordsMatchState =
    confirmPassword.length === 0 ? 'empty' : password === confirmPassword ? 'match' : 'mismatch';

  const renderOAuthButtons = () => (
    <div className="space-y-2.5">
      <button
        type="button"
        disabled={submitting}
        onClick={() => void handleOAuthSignIn('google')}
        className="w-full min-h-[46px] inline-flex items-center justify-center gap-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 hover:border-slate-300 px-4 py-2.5 text-sm font-semibold text-[#0b1f3a] shadow-xs transition-all duration-200 disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer"
      >
        <GoogleIcon />
        {activeOAuth === 'google' ? 'Connecting to Google...' : 'Continue with Google'}
      </button>

      <div className="grid grid-cols-2 gap-2.5">
        <button
          type="button"
          disabled={submitting}
          onClick={() => void handleOAuthSignIn('apple')}
          aria-label="Continue with Apple"
          className="min-h-[46px] inline-flex items-center justify-center gap-2 rounded-xl border border-[#0b1f3a] bg-[#0b1f3a] hover:bg-[#13294b] px-3.5 py-2.5 text-sm font-semibold text-white shadow-xs transition-all duration-200 disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer"
        >
          <AppleIcon />
          <span>{activeOAuth === 'apple' ? 'Apple...' : 'Apple'}</span>
        </button>

        <button
          type="button"
          disabled={submitting}
          onClick={() => void handleOAuthSignIn('twitter')}
          aria-label="Continue with Twitter"
          className="min-h-[46px] inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 hover:border-slate-300 px-3.5 py-2.5 text-sm font-semibold text-[#0b1f3a] shadow-xs transition-all duration-200 disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer"
        >
          <TwitterIcon />
          <span>{activeOAuth === 'twitter' ? 'Twitter...' : 'Twitter'}</span>
        </button>
      </div>
    </div>
  );

  const inputBaseClass =
    'w-full min-h-[46px] pl-10 pr-3.5 py-2.5 text-sm text-[#0b1f3a] placeholder:text-slate-400 rounded-xl border border-slate-200/90 bg-slate-50/75 hover:border-slate-300 focus:bg-white focus:border-[#1d4ed8] focus:ring-4 focus:ring-[#1d4ed8]/12 focus:outline-none transition-all duration-200';

  const inputPasswordClass =
    'w-full min-h-[46px] pl-10 pr-12 py-2.5 text-sm text-[#0b1f3a] placeholder:text-slate-400 rounded-xl border border-slate-200/90 bg-slate-50/75 hover:border-slate-300 focus:bg-white focus:border-[#1d4ed8] focus:ring-4 focus:ring-[#1d4ed8]/12 focus:outline-none transition-all duration-200';

  return (
    <div className="relative min-h-[calc(100vh-4rem)] overflow-x-clip bg-gradient-to-br from-[#eef4fc] via-[#f7f9fc] to-[#e4eef9] flex items-stretch">
      {/* Soft ambient architectural glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-28 -left-28 h-80 w-80 rounded-full bg-sky-200/40 blur-3xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-24 -right-24 h-80 w-80 rounded-full bg-amber-100/55 blur-3xl"
      />

      <div className="relative w-full max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-5 sm:py-9 lg:py-12 flex items-center">
        <div className="w-full grid lg:grid-cols-12 rounded-3xl overflow-hidden bg-white shadow-[0_24px_70px_-24px_rgba(11,31,58,0.22)] border border-slate-200/80">
          {/* Editorial Travel Visual Storytelling Panel */}
          <aside className="relative order-1 lg:col-span-5 text-white flex flex-col justify-between overflow-hidden min-h-[210px] sm:min-h-[250px] lg:min-h-[650px] bg-[#0b1f3a]">
            <img
              src={authTravelShowcaseImg}
              alt="Sunlit coastal bay and white cliffside villas overlooking turquoise water at golden hour"
              className="absolute inset-0 w-full h-full object-cover object-center scale-[1.02]"
            />
            {/* Multi-stop gradient scrim ensuring crisp contrast while showcasing sky & bay */}
            <div
              aria-hidden="true"
              className="absolute inset-0 bg-gradient-to-b from-[#061326]/82 via-[#0b1f3a]/62 to-[#061326]/94"
            />
            <div
              aria-hidden="true"
              className="absolute inset-0 bg-gradient-to-r from-[#061326]/45 via-[#061326]/20 to-[#061326]/25"
            />

            <div className="relative z-10 p-6 sm:p-8 lg:p-9 flex flex-col justify-between h-full">
              {/* Top Brand Identity */}
              <div className="space-y-5 lg:space-y-6">
                <div className="inline-flex rounded-2xl bg-[#061326]/45 backdrop-blur-md border border-white/15 px-3.5 py-2.5 shadow-lg">
                  <BrandLogo3D
                    size="md"
                    variant="dark"
                    showWordmark
                    subtitle="Intelligent Travel Platform"
                    interactive
                  />
                </div>

                <div className="space-y-2.5 lg:space-y-3 pt-1">
                  <div className="inline-flex items-center gap-2 text-amber-200 text-[11px] font-semibold tracking-[0.14em] uppercase">
                    <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                    Private Traveler Workspace
                  </div>
                  <h1
                    className="text-2xl sm:text-3xl lg:text-[2.15rem] font-bold leading-[1.15] tracking-tight text-white drop-shadow-sm"
                    style={{ fontFamily: 'var(--font-display)' }}
                  >
                    Your journeys, beautifully organized &amp; strictly yours.
                  </h1>
                  <p className="text-xs sm:text-sm text-slate-100/90 leading-relaxed max-w-sm">
                    Plan multi-city itineraries, manage verified bookings, store offline tickets in your Travel Wallet, and share trips securely.
                  </p>
                </div>

                {/* Security Highlights (desktop refined cards) */}
                <ul className="hidden lg:block space-y-3 pt-3">
                  <li className="flex items-start gap-3 rounded-2xl bg-[#061326]/42 backdrop-blur-md border border-white/12 p-3.5">
                    <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-sky-400/20 text-sky-200 border border-sky-300/25">
                      <Lock className="w-4 h-4" />
                    </span>
                    <span className="text-xs leading-relaxed text-slate-200">
                      <strong className="text-white block text-[13px] mb-0.5">Strict Account Isolation</strong>
                      Every traveler gets a dedicated server-verified workspace for trips, bookings, and documents.
                    </span>
                  </li>
                  <li className="flex items-start gap-3 rounded-2xl bg-[#061326]/42 backdrop-blur-md border border-white/12 p-3.5">
                    <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-amber-300/20 text-amber-200 border border-amber-200/25">
                      <MailCheck className="w-4 h-4" />
                    </span>
                    <span className="text-xs leading-relaxed text-slate-200">
                      <strong className="text-white block text-[13px] mb-0.5">Verified Sign-In &amp; Session Control</strong>
                      Protected with Google OAuth or 12+ character passphrases and instant global sign-out.
                    </span>
                  </li>
                </ul>
              </div>

              {/* Public Guides Quick Strip (hidden on tiny phones to prioritize form above fold) */}
              <div className="hidden sm:block mt-6 lg:mt-8 pt-5 border-t border-white/15 space-y-2.5">
                <p className="text-[11px] font-medium text-slate-200/80 uppercase tracking-[0.12em]">
                  Browse Public Guides Without Signing In
                </p>
                <div className="grid grid-cols-2 gap-2 text-xs">
                  <Link
                    to="/temples"
                    className="flex items-center gap-2 rounded-xl bg-white/10 hover:bg-white/18 backdrop-blur-md border border-white/12 px-3 py-2 text-white transition-all duration-200"
                  >
                    <Landmark className="w-3.5 h-3.5 text-amber-200 shrink-0" />
                    <span className="truncate">Temples of India</span>
                  </Link>
                  <Link
                    to="/countries"
                    className="flex items-center gap-2 rounded-xl bg-white/10 hover:bg-white/18 backdrop-blur-md border border-white/12 px-3 py-2 text-white transition-all duration-200"
                  >
                    <Globe className="w-3.5 h-3.5 text-sky-200 shrink-0" />
                    <span className="truncate">World Countries</span>
                  </Link>
                  <Link
                    to="/explore"
                    className="flex items-center gap-2 rounded-xl bg-white/10 hover:bg-white/18 backdrop-blur-md border border-white/12 px-3 py-2 text-white transition-all duration-200"
                  >
                    <Compass className="w-3.5 h-3.5 text-sky-200 shrink-0" />
                    <span className="truncate">Destinations</span>
                  </Link>
                  <Link
                    to="/safety"
                    className="flex items-center gap-2 rounded-xl bg-white/10 hover:bg-white/18 backdrop-blur-md border border-white/12 px-3 py-2 text-white transition-all duration-200"
                  >
                    <ShieldAlert className="w-3.5 h-3.5 text-amber-200 shrink-0" />
                    <span className="truncate">Safety Directory</span>
                  </Link>
                </div>
              </div>
            </div>
          </aside>

          {/* Authentication Form Panel */}
          <section className="order-2 lg:col-span-7 px-5 py-7 sm:px-10 sm:py-10 lg:px-12 lg:py-11 flex flex-col justify-center bg-white">
            <div className="max-w-md w-full mx-auto">
              {/* Segmented Sign In / Create Account Switcher */}
              {(mode === 'login' || mode === 'signup') && (
                <div
                  role="tablist"
                  aria-label="Authentication view"
                  className="mb-6 grid grid-cols-2 p-1 rounded-2xl bg-slate-100/90 border border-slate-200/70"
                >
                  <Link
                    role="tab"
                    aria-selected={mode === 'login'}
                    to={`/login${nextQuerySuffix}`}
                    className={`min-h-[38px] inline-flex items-center justify-center rounded-xl text-xs font-semibold transition-all duration-200 ${
                      mode === 'login'
                        ? 'bg-white text-[#0b1f3a] shadow-sm border border-slate-200/80'
                        : 'text-slate-600 hover:text-[#0b1f3a]'
                    }`}
                  >
                    Sign In
                  </Link>
                  <Link
                    role="tab"
                    aria-selected={mode === 'signup'}
                    to={`/signup${nextQuerySuffix}`}
                    className={`min-h-[38px] inline-flex items-center justify-center rounded-xl text-xs font-semibold transition-all duration-200 ${
                      mode === 'signup'
                        ? 'bg-white text-[#0b1f3a] shadow-sm border border-slate-200/80'
                        : 'text-slate-600 hover:text-[#0b1f3a]'
                    }`}
                  >
                    Create Account
                  </Link>
                </div>
              )}

              {/* Heading */}
              <div className="mb-6">
                {mode !== 'login' && mode !== 'signup' && (
                  <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.12em] text-[#1d4ed8] mb-2">
                    <KeyRound className="w-3.5 h-3.5" />
                    Account Security
                  </div>
                )}
                <h2
                  className="text-2xl sm:text-[1.85rem] font-bold tracking-tight text-[#0b1f3a]"
                  style={{ fontFamily: 'var(--font-display)' }}
                >
                  {mode === 'login' && 'Welcome back'}
                  {mode === 'signup' && 'Create your account'}
                  {mode === 'forgot-password' && 'Reset your password'}
                  {mode === 'reset-password' && 'Set a new password'}
                  {mode === 'verify-email' && 'Verify your email address'}
                </h2>
                <p className="text-sm text-slate-600 mt-1.5 leading-relaxed">
                  {mode === 'login' && 'Sign in to access your itineraries, bookings, and Travel Wallet.'}
                  {mode === 'signup' && 'Start with a private traveler account. No shared demo access.'}
                  {mode === 'forgot-password' &&
                    'We will send a single-use password reset link through our authentication provider.'}
                  {mode === 'reset-password' &&
                    (resetEmail
                      ? `Choose a strong new password for ${resetEmail}.`
                      : 'Enter a strong new password for your YatraSaathi AI account.')}
                  {mode === 'verify-email' &&
                    (user
                      ? `We sent a verification link to ${user.email}. Click it to unlock sensitive account actions.`
                      : 'Sign in with your account to verify your email address.')}
                </p>
              </div>

              {/* Alerts */}
              {error && (
                <div
                  role="alert"
                  className="mb-5 flex items-start gap-2.5 text-xs sm:text-sm text-red-800 bg-red-50/90 border border-red-200 rounded-xl px-3.5 py-3 shadow-xs"
                >
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-600" />
                  <span>{error}</span>
                </div>
              )}
              {infoMessage && (
                <div
                  role="status"
                  className="mb-5 flex items-start gap-2.5 text-xs sm:text-sm text-emerald-800 bg-emerald-50/90 border border-emerald-200 rounded-xl px-3.5 py-3 shadow-xs"
                >
                  <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-600" />
                  <span>{infoMessage}</span>
                </div>
              )}

              {/* LOGIN */}
              {mode === 'login' && (
                <div className="space-y-5">
                  {renderOAuthButtons()}

                  <div className="flex items-center gap-3 text-[11px] font-medium uppercase tracking-wider text-slate-400">
                    <div className="h-px flex-1 bg-slate-200" />
                    <span>or sign in with email</span>
                    <div className="h-px flex-1 bg-slate-200" />
                  </div>

                  <form onSubmit={(e) => void handleLoginSubmit(e)} className="space-y-4" noValidate>
                    <div>
                      <label htmlFor="login-email" className="block text-sm font-semibold text-[#0b1f3a] mb-1.5">
                        Email Address
                      </label>
                      <div className="relative">
                        <Mail className="pointer-events-none w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                        <input
                          id="login-email"
                          type="email"
                          autoComplete="email"
                          value={email}
                          onChange={(e) => setEmail(e.target.value)}
                          placeholder="you@example.com"
                          className={inputBaseClass}
                        />
                      </div>
                    </div>

                    <div>
                      <div className="flex items-center justify-between mb-1.5 gap-2">
                        <label htmlFor="login-password" className="block text-sm font-semibold text-[#0b1f3a]">
                          Password
                        </label>
                        <Link
                          to="/forgot-password"
                          className="text-xs font-semibold text-[#1d4ed8] hover:text-[#1e40af] hover:underline"
                        >
                          Forgot password?
                        </Link>
                      </div>
                      <div className="relative">
                        <Lock className="pointer-events-none w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                        <input
                          id="login-password"
                          type={showPassword ? 'text' : 'password'}
                          autoComplete="current-password"
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                          placeholder="Enter your password"
                          className={inputPasswordClass}
                        />
                        <button
                          type="button"
                          onClick={() => setShowPassword((v) => !v)}
                          aria-label={showPassword ? 'Hide password' : 'Show password'}
                          className="absolute right-1.5 top-1/2 -translate-y-1/2 inline-flex h-9 w-9 items-center justify-center rounded-lg text-slate-400 hover:text-[#0b1f3a] hover:bg-slate-100 transition-colors cursor-pointer"
                        >
                          {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                        </button>
                      </div>
                    </div>

                    <label className="flex items-center gap-2.5 text-xs text-slate-600 cursor-pointer select-none py-0.5">
                      <input
                        type="checkbox"
                        checked={rememberMe}
                        onChange={(e) => setRememberMe(e.target.checked)}
                        className="h-4 w-4 rounded border-slate-300 text-[#1d4ed8] focus:ring-[#1d4ed8]"
                      />
                      Remember me on this trusted device
                    </label>

                    <button
                      type="submit"
                      disabled={submitting}
                      className="group w-full min-h-[48px] inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#0b1f3a] via-[#133468] to-[#1d4ed8] hover:brightness-110 px-5 py-3 text-sm font-semibold text-white shadow-[0_10px_24px_-10px_rgba(29,78,216,0.6)] transition-all duration-200 disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer"
                    >
                      {submitting ? 'Signing in...' : 'Sign In'}
                      {!submitting && (
                        <ArrowRight className="w-4 h-4 transition-transform duration-200 group-hover:translate-x-0.5" />
                      )}
                    </button>
                  </form>

                  <p className="text-center text-sm text-slate-600 pt-1">
                    New to YatraSaathi AI?{' '}
                    <Link
                      to={`/signup${nextQuerySuffix}`}
                      className="font-semibold text-[#1d4ed8] hover:underline"
                    >
                      Create an account
                    </Link>
                  </p>
                </div>
              )}

              {/* SIGNUP */}
              {mode === 'signup' && (
                <div className="space-y-4">
                  {renderOAuthButtons()}

                  <div className="flex items-center gap-3 text-[11px] font-medium uppercase tracking-wider text-slate-400">
                    <div className="h-px flex-1 bg-slate-200" />
                    <span>or create with email</span>
                    <div className="h-px flex-1 bg-slate-200" />
                  </div>

                  <form onSubmit={(e) => void handleSignupSubmit(e)} className="space-y-3.5" noValidate>
                    <div>
                      <label htmlFor="signup-name" className="block text-sm font-semibold text-[#0b1f3a] mb-1.5">
                        Full Name
                      </label>
                      <div className="relative">
                        <User className="pointer-events-none w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                        <input
                          id="signup-name"
                          type="text"
                          autoComplete="name"
                          value={fullName}
                          onChange={(e) => setFullName(e.target.value)}
                          placeholder="Your full name"
                          className={inputBaseClass}
                        />
                      </div>
                    </div>

                    <div>
                      <label htmlFor="signup-email" className="block text-sm font-semibold text-[#0b1f3a] mb-1.5">
                        Email Address
                      </label>
                      <div className="relative">
                        <Mail className="pointer-events-none w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                        <input
                          id="signup-email"
                          type="email"
                          autoComplete="email"
                          value={email}
                          onChange={(e) => setEmail(e.target.value)}
                          placeholder="you@example.com"
                          className={inputBaseClass}
                        />
                      </div>
                    </div>

                    <div>
                      <label htmlFor="signup-password" className="block text-sm font-semibold text-[#0b1f3a] mb-1.5">
                        Password
                      </label>
                      <div className="relative">
                        <Lock className="pointer-events-none w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                        <input
                          id="signup-password"
                          type={showPassword ? 'text' : 'password'}
                          autoComplete="new-password"
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                          placeholder="12+ chars (passphrase ok)"
                          className={inputPasswordClass}
                        />
                        <button
                          type="button"
                          onClick={() => setShowPassword((v) => !v)}
                          aria-label={showPassword ? 'Hide password' : 'Show password'}
                          className="absolute right-1.5 top-1/2 -translate-y-1/2 inline-flex h-9 w-9 items-center justify-center rounded-lg text-slate-400 hover:text-[#0b1f3a] hover:bg-slate-100 transition-colors cursor-pointer"
                        >
                          {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                        </button>
                      </div>
                      <PasswordStrengthMeter password={password} />
                    </div>

                    <div>
                      <div className="flex items-center justify-between mb-1.5">
                        <label htmlFor="signup-confirm" className="block text-sm font-semibold text-[#0b1f3a]">
                          Confirm Password
                        </label>
                        {passwordsMatchState === 'match' && (
                          <span className="text-[11px] font-semibold text-emerald-700 inline-flex items-center gap-1">
                            <CheckCircle2 className="w-3 h-3" /> Matches
                          </span>
                        )}
                        {passwordsMatchState === 'mismatch' && (
                          <span className="text-[11px] font-semibold text-rose-600">Does not match</span>
                        )}
                      </div>
                      <div className="relative">
                        <Lock className="pointer-events-none w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                        <input
                          id="signup-confirm"
                          type={showConfirm ? 'text' : 'password'}
                          autoComplete="new-password"
                          value={confirmPassword}
                          onChange={(e) => setConfirmPassword(e.target.value)}
                          placeholder="Re-enter your password"
                          className={inputPasswordClass}
                        />
                        <button
                          type="button"
                          onClick={() => setShowConfirm((v) => !v)}
                          aria-label={showConfirm ? 'Hide confirmation password' : 'Show confirmation password'}
                          className="absolute right-1.5 top-1/2 -translate-y-1/2 inline-flex h-9 w-9 items-center justify-center rounded-lg text-slate-400 hover:text-[#0b1f3a] hover:bg-slate-100 transition-colors cursor-pointer"
                        >
                          {showConfirm ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                        </button>
                      </div>
                    </div>

                    {/* Email verification hint */}
                    <div className="flex items-start gap-2 rounded-xl bg-sky-50/75 border border-sky-200/70 px-3 py-2 text-[11px] text-slate-600 leading-relaxed">
                      <Sparkles className="w-3.5 h-3.5 text-[#1d4ed8] shrink-0 mt-0.5" />
                      <span>We&apos;ll send a quick verification link after sign-up to unlock bookings and Travel Wallet exports.</span>
                    </div>

                    <label className="flex items-start gap-2.5 text-xs text-slate-600 cursor-pointer select-none pt-0.5">
                      <input
                        type="checkbox"
                        checked={acceptedTerms}
                        onChange={(e) => setAcceptedTerms(e.target.checked)}
                        className="mt-0.5 h-4 w-4 rounded border-slate-300 text-[#1d4ed8] focus:ring-[#1d4ed8]"
                      />
                      <span>
                        I agree to YatraSaathi AI keeping my account data isolated under the{' '}
                        <Link to="/help" className="font-medium text-[#1d4ed8] hover:underline">
                          Terms &amp; Privacy Guidelines
                        </Link>
                        .
                      </span>
                    </label>

                    <button
                      type="submit"
                      disabled={submitting}
                      className="group w-full min-h-[48px] inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#0b1f3a] via-[#133468] to-[#1d4ed8] hover:brightness-110 px-5 py-3 text-sm font-semibold text-white shadow-[0_10px_24px_-10px_rgba(29,78,216,0.6)] transition-all duration-200 disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer"
                    >
                      {submitting ? 'Creating account...' : 'Create Account'}
                      {!submitting && (
                        <ArrowRight className="w-4 h-4 transition-transform duration-200 group-hover:translate-x-0.5" />
                      )}
                    </button>
                  </form>

                  <p className="text-center text-sm text-slate-600 pt-1">
                    Already have an account?{' '}
                    <Link to="/login" className="font-semibold text-[#1d4ed8] hover:underline">
                      Sign in
                    </Link>
                  </p>
                </div>
              )}

              {/* FORGOT PASSWORD */}
              {mode === 'forgot-password' && (
                <form onSubmit={(e) => void handleForgotSubmit(e)} className="space-y-4" noValidate>
                  <div>
                    <label htmlFor="reset-email" className="block text-sm font-semibold text-[#0b1f3a] mb-1.5">
                      Account Email Address
                    </label>
                    <div className="relative">
                      <Mail className="pointer-events-none w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                      <input
                        id="reset-email"
                        type="email"
                        autoComplete="email"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="you@example.com"
                        className={inputBaseClass}
                      />
                    </div>
                  </div>
                  <p className="text-xs text-slate-500 leading-relaxed">
                    For security, we send a time-limited, single-use reset link and never reveal whether an email address is registered.
                  </p>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="w-full min-h-[48px] inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#0b1f3a] via-[#133468] to-[#1d4ed8] hover:brightness-110 px-5 py-3 text-sm font-semibold text-white shadow-[0_10px_24px_-10px_rgba(29,78,216,0.6)] transition-all duration-200 disabled:opacity-60 cursor-pointer"
                  >
                    {submitting ? 'Sending link...' : 'Send Password Reset Link'}
                  </button>
                  <p className="text-center text-sm text-slate-600 pt-2">
                    Remembered your password?{' '}
                    <Link to="/login" className="font-semibold text-[#1d4ed8] hover:underline">
                      Back to Sign In
                    </Link>
                  </p>
                </form>
              )}

              {/* RESET PASSWORD (IN-APP) */}
              {mode === 'reset-password' && (
                <div className="space-y-4">
                  {resetCodeStatus === 'checking' && (
                    <div className="flex items-center gap-2.5 py-6 justify-center text-sm text-slate-600">
                      <RefreshCw className="w-4 h-4 animate-spin text-[#1d4ed8]" />
                      Verifying your password reset link...
                    </div>
                  )}

                  {resetCodeStatus === 'invalid' && (
                    <div className="space-y-4">
                      <p className="text-sm text-slate-600 leading-relaxed">
                        Password reset links are single-use and expire automatically for your protection. Request a new link to continue.
                      </p>
                      <Link
                        to="/forgot-password"
                        className="inline-flex min-h-[46px] w-full items-center justify-center rounded-xl bg-gradient-to-r from-[#0b1f3a] via-[#133468] to-[#1d4ed8] px-4 py-2.5 text-sm font-semibold text-white hover:brightness-110 transition-all"
                      >
                        Request New Reset Link
                      </Link>
                      <p className="text-center text-sm text-slate-600">
                        <Link to="/login" className="font-semibold text-[#1d4ed8] hover:underline">
                          Back to Sign In
                        </Link>
                      </p>
                    </div>
                  )}

                  {resetCodeStatus === 'done' && (
                    <div className="space-y-4">
                      <Link
                        to="/login"
                        className="inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#0b1f3a] via-[#133468] to-[#1d4ed8] px-4 py-2.5 text-sm font-semibold text-white hover:brightness-110 transition-all"
                      >
                        Sign In with New Password
                        <ArrowRight className="w-4 h-4" />
                      </Link>
                    </div>
                  )}

                  {resetCodeStatus === 'valid' && (
                    <form onSubmit={(e) => void handleResetPasswordSubmit(e)} className="space-y-4" noValidate>
                      <div>
                        <label htmlFor="new-password" className="block text-sm font-semibold text-[#0b1f3a] mb-1.5">
                          New Password
                        </label>
                        <div className="relative">
                          <Lock className="pointer-events-none w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                          <input
                            id="new-password"
                            type={showPassword ? 'text' : 'password'}
                            autoComplete="new-password"
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
                            placeholder="12+ chars (passphrase ok)"
                            className={inputPasswordClass}
                          />
                          <button
                            type="button"
                            onClick={() => setShowPassword((v) => !v)}
                            aria-label={showPassword ? 'Hide password' : 'Show password'}
                            className="absolute right-1.5 top-1/2 -translate-y-1/2 inline-flex h-9 w-9 items-center justify-center rounded-lg text-slate-400 hover:text-[#0b1f3a] hover:bg-slate-100 cursor-pointer"
                          >
                            {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                          </button>
                        </div>
                        <PasswordStrengthMeter password={password} />
                      </div>

                      <div>
                        <label htmlFor="confirm-new-password" className="block text-sm font-semibold text-[#0b1f3a] mb-1.5">
                          Confirm New Password
                        </label>
                        <div className="relative">
                          <Lock className="pointer-events-none w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                          <input
                            id="confirm-new-password"
                            type={showConfirm ? 'text' : 'password'}
                            autoComplete="new-password"
                            value={confirmPassword}
                            onChange={(e) => setConfirmPassword(e.target.value)}
                            placeholder="Re-enter your new password"
                            className={inputPasswordClass}
                          />
                          <button
                            type="button"
                            onClick={() => setShowConfirm((v) => !v)}
                            aria-label={showConfirm ? 'Hide confirmation password' : 'Show confirmation password'}
                            className="absolute right-1.5 top-1/2 -translate-y-1/2 inline-flex h-9 w-9 items-center justify-center rounded-lg text-slate-400 hover:text-[#0b1f3a] hover:bg-slate-100 cursor-pointer"
                          >
                            {showConfirm ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                          </button>
                        </div>
                      </div>

                      <button
                        type="submit"
                        disabled={submitting}
                        className="w-full min-h-[48px] inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#0b1f3a] via-[#133468] to-[#1d4ed8] hover:brightness-110 px-5 py-3 text-sm font-semibold text-white shadow-[0_10px_24px_-10px_rgba(29,78,216,0.6)] transition-all disabled:opacity-60 cursor-pointer"
                      >
                        {submitting ? 'Updating password...' : 'Update Password'}
                      </button>
                    </form>
                  )}
                </div>
              )}

              {/* VERIFY EMAIL */}
              {mode === 'verify-email' && (
                <div className="space-y-4">
                  {user ? (
                    <>
                      <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 text-sm text-slate-700 space-y-1">
                        <p className="font-semibold text-[#0b1f3a]">Pending verification</p>
                        <p className="text-xs text-slate-600 break-all">{user.email}</p>
                      </div>
                      <Button
                        type="button"
                        fullWidth
                        size="lg"
                        disabled={submitting}
                        onClick={() => void handleCheckVerified()}
                      >
                        <RefreshCw className={`w-4 h-4 ${submitting ? 'animate-spin' : ''}`} />
                        I&apos;ve Verified My Email
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        fullWidth
                        disabled={submitting || resendCooldown > 0}
                        onClick={() => void handleResendVerification()}
                      >
                        {resendCooldown > 0
                          ? `Resend link in ${resendCooldown}s`
                          : 'Resend Verification Email'}
                      </Button>
                      <div className="flex items-center justify-between pt-3 border-t border-slate-100 text-xs">
                        <Link to="/dashboard" className="text-[#1d4ed8] hover:underline font-medium">
                          Continue to Dashboard
                        </Link>
                        <button
                          type="button"
                          onClick={() => void logoutSession().then(() => navigate('/login'))}
                          className="inline-flex items-center gap-1 text-red-600 hover:underline cursor-pointer"
                        >
                          <LogOut className="w-3.5 h-3.5" />
                          Sign out
                        </button>
                      </div>
                    </>
                  ) : (
                    <div className="space-y-4">
                      <p className="text-sm text-slate-600">
                        Please sign in with the account you registered so we can check or resend your verification email.
                      </p>
                      <Link
                        to="/login"
                        className="inline-flex min-h-[46px] w-full items-center justify-center rounded-xl bg-gradient-to-r from-[#0b1f3a] via-[#133468] to-[#1d4ed8] px-4 py-2.5 text-sm font-semibold text-white hover:brightness-110 transition-all"
                      >
                        Go to Sign In
                      </Link>
                    </div>
                  )}
                </div>
              )}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
