import React from 'react';
import { formatCurrency, type SupportedCurrency } from '../../utils/currency';

interface CurrencyDisplayProps {
  amountINR: number;
  originalAmount?: number;
  originalCurrency?: string;
  suffix?: string;
  className?: string;
  showDisclosure?: boolean;
}

/**
 * Standardized INR-first currency display.
 * Always renders Indian Rupees (₹) as the primary price without exposing any currency selector dropdown.
 * If an international supplier quotes a non-INR currency, transparently displays the original currency alongside.
 */
export function CurrencyDisplay({
  amountINR,
  originalAmount,
  originalCurrency,
  suffix = '',
  className = '',
  showDisclosure = true,
}: CurrencyDisplayProps) {
  const hasForeignOriginal =
    Boolean(originalCurrency) &&
    originalCurrency!.toUpperCase() !== 'INR' &&
    typeof originalAmount === 'number' &&
    Number.isFinite(originalAmount);

  return (
    <span className={`inline-flex flex-wrap items-baseline gap-1.5 ${className}`}>
      <span className="font-mono tabular-nums font-bold text-[#0b1f3a]">
        {formatCurrency(amountINR, 'INR', true)}
        {suffix}
      </span>
      {showDisclosure && hasForeignOriginal && (
        <span className="text-[11px] font-medium text-slate-500 tabular-nums">
          (Supplier quote: {formatCurrency(originalAmount!, originalCurrency!.toUpperCase() as SupportedCurrency)})
        </span>
      )}
    </span>
  );
}
