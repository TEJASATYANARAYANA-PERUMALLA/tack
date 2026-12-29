import React from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { ShieldCheck } from 'lucide-react';
import { useApp } from '../../context/AppContext';

interface ProtectedRouteProps {
  children: React.ReactElement;
  requireVerified?: boolean;
}

export function ProtectedRoute({ children, requireVerified = false }: ProtectedRouteProps) {
  const { user, authLoading, emailVerified } = useApp();
  const location = useLocation();

  if (authLoading) {
    return (
      <div
        className="min-h-[60vh] flex flex-col items-center justify-center gap-3 text-slate-600"
        aria-live="polite"
      >
        <div className="w-10 h-10 rounded-full border-2 border-slate-200 border-t-[#1d4ed8] animate-spin" />
        <p className="text-sm flex items-center gap-1.5">
          <ShieldCheck className="w-4 h-4 text-[#1d4ed8]" />
          Verifying your session...
        </p>
      </div>
    );
  }

  if (!user) {
    const next = `${location.pathname}${location.search}`;
    return <Navigate to={`/login?next=${encodeURIComponent(next)}`} replace />;
  }

  if (requireVerified && !emailVerified) {
    const next = `${location.pathname}${location.search}`;
    return <Navigate to={`/verify-email?next=${encodeURIComponent(next)}`} replace />;
  }

  return children;
}
