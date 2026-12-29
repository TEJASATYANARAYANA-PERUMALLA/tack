import React from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { canGoBackInHistory } from '../../utils/trafficNotifications';

interface BackButtonProps {
  variant?: 'bar' | 'inline';
  isDark?: boolean;
  label?: string;
  fallbackTo?: string;
  className?: string;
}

export function BackButton({
  variant = 'inline',
  isDark = false,
  label = 'Back',
  fallbackTo = '/',
  className = '',
}: BackButtonProps) {
  const navigate = useNavigate();

  const handleBack = () => {
    if (canGoBackInHistory(window.history.state)) {
      navigate(-1);
    } else {
      navigate(fallbackTo);
    }
  };

  if (variant === 'bar') {
    return (
      <div className="bg-slate-50/90 border-b border-slate-200/80">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-10 flex items-center">
          <button
            type="button"
            onClick={handleBack}
            data-testid="back-button"
            aria-label="Go back to previous page"
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 -ml-2 rounded-lg text-xs font-semibold text-slate-700 hover:text-[#0b1f3a] hover:bg-slate-200/70 transition-colors cursor-pointer ${className}`}
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>{label}</span>
          </button>
        </div>
      </div>
    );
  }

  return (
    <button
      type="button"
      onClick={handleBack}
      data-testid="back-button"
      aria-label="Go back to previous page"
      className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-semibold transition-colors cursor-pointer shrink-0 ${
        isDark
          ? 'text-slate-100 bg-slate-800/80 hover:bg-slate-700'
          : 'text-[#0b1f3a] bg-slate-100 hover:bg-slate-200'
      } ${className}`}
    >
      <ArrowLeft className="w-3.5 h-3.5" />
      <span className="hidden sm:inline">{label}</span>
    </button>
  );
}
