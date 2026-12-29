import React, { useState, useRef, useEffect } from 'react';
import { useMapsLibrary } from '@vis.gl/react-google-maps';
import { MapPin, Loader2, AlertCircle, RotateCcw, Plane, Hotel, Utensils, Landmark } from 'lucide-react';
import { hasGoogleMapsKey, emitQuotaExceeded, isQuotaError } from '../../lib/maps';
import { useAutocompleteSuggestions } from '../../hooks/useAutocompleteSuggestions';

export interface SelectedPlaceInfo {
  placeId: string;
  name: string;
  formattedAddress: string;
  location?: google.maps.LatLngLiteral;
  types?: string[];
  rating?: number | null;
  googleMapsUri?: string;
  city?: string;
  region?: string;
  country?: string;
  countryCode?: string;
}

interface PlacesAutocompleteInputProps {
  id?: string;
  value: string;
  onChange: (value: string) => void;
  onPlaceSelect?: (place: SelectedPlaceInfo) => void;
  placeholder?: string;
  className?: string;
  disabled?: boolean;
  /** Filter primary types (e.g., ['locality'], ['lodging'], ['airport', 'train_station']) */
  includedPrimaryTypes?: string[];
  /** Optional ISO 3166-1 alpha-2 country code filter (omit for worldwide search) */
  countryFilter?: string;
  /** Optional BCP-47 language code (defaults to 'en') */
  language?: string;
  /** Optional datalist fallback id when Google Maps API key is unavailable */
  fallbackListId?: string;
  ariaLabel?: string;
}

function getPlaceIcon(types?: string[]) {
  if (!types) return MapPin;
  if (types.some((t) => t.includes('airport') || t.includes('station') || t.includes('transit'))) {
    return Plane;
  }
  if (types.some((t) => t.includes('lodging') || t.includes('hotel'))) return Hotel;
  if (types.some((t) => t.includes('restaurant') || t.includes('cafe') || t.includes('food'))) {
    return Utensils;
  }
  if (types.some((t) => t.includes('tourist_attraction') || t.includes('museum') || t.includes('park'))) {
    return Landmark;
  }
  return MapPin;
}

export function PlacesAutocompleteInput({
  id,
  value,
  onChange,
  onPlaceSelect,
  placeholder,
  className = '',
  disabled = false,
  includedPrimaryTypes,
  countryFilter,
  language = 'en',
  fallbackListId,
  ariaLabel,
}: PlacesAutocompleteInputProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [isFetchingDetails, setIsFetchingDetails] = useState(false);
  const [detailsError, setDetailsError] = useState<string | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const placesLib = useMapsLibrary('places');

  const normalizedCountry = countryFilter?.trim().toUpperCase();
  const requestOptions: Partial<google.maps.places.AutocompleteRequest> = {
    language,
    ...(includedPrimaryTypes?.length ? { includedPrimaryTypes } : {}),
    ...(normalizedCountry && normalizedCountry.length === 2
      ? { includedRegionCodes: [normalizedCountry], region: normalizedCountry }
      : {}),
  };

  const safeValue = value ?? '';
  const { suggestions, isLoading, error, retry, resetSession } = useAutocompleteSuggestions(
    safeValue,
    requestOptions,
    hasGoogleMapsKey && isOpen && !disabled
  );

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleSelect = async (suggestion: google.maps.places.AutocompleteSuggestion) => {
    const prediction = suggestion.placePrediction;
    if (!prediction) return;

    const label =
      prediction.mainText?.text || prediction.text?.text || safeValue;
    onChange(label);
    setIsOpen(false);
    setDetailsError(null);

    if (!placesLib || !onPlaceSelect) {
      resetSession();
      return;
    }

    setIsFetchingDetails(true);
    try {
      const place = prediction.toPlace();
      await place.fetchFields({
        fields: [
          'id',
          'displayName',
          'formattedAddress',
          'addressComponents',
          'location',
          'types',
          'rating',
          'googleMapsURI',
        ],
      });
      const loc = place.location;
      const comps = place.addressComponents ?? [];
      const findComp = (type: string) =>
        comps.find((c) => Array.isArray(c.types) && c.types.includes(type));
      const cityComp = findComp('locality') || findComp('postal_town') || findComp('administrative_area_level_2');
      const regionComp = findComp('administrative_area_level_1');
      const countryComp = findComp('country');
      onPlaceSelect({
        placeId: place.id || prediction.placeId,
        name: place.displayName || label,
        formattedAddress: place.formattedAddress || prediction.text?.text || label,
        location: loc
          ? {
              lat: typeof loc.lat === 'function' ? loc.lat() : (loc.lat as unknown as number),
              lng: typeof loc.lng === 'function' ? loc.lng() : (loc.lng as unknown as number),
            }
          : undefined,
        types: place.types ?? undefined,
        rating: place.rating ?? null,
        googleMapsUri: place.googleMapsURI ?? undefined,
        city: cityComp?.longText ?? undefined,
        region: regionComp?.longText ?? undefined,
        country: countryComp?.longText ?? undefined,
        countryCode: countryComp?.shortText ?? undefined,
      });
      resetSession();
    } catch (err) {
      if (isQuotaError(err)) {
        emitQuotaExceeded();
        setDetailsError('Google Maps quota reached while loading place details.');
      } else {
        setDetailsError('Could not load full details for this place.');
      }
      console.error('Place.fetchFields failed:', err);
    } finally {
      setIsFetchingDetails(false);
    }
  };

  if (!hasGoogleMapsKey) {
    return (
      <input
        id={id}
        list={fallbackListId}
        value={safeValue}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        disabled={disabled}
        aria-label={ariaLabel}
        className={className}
      />
    );
  }

  return (
    <div ref={containerRef} className="relative w-full">
      <div className="relative">
        <input
          id={id}
          type="text"
          value={safeValue}
          onChange={(e) => {
            onChange(e.target.value);
            setIsOpen(true);
            setDetailsError(null);
          }}
          onFocus={() => {
            if (safeValue.trim().length >= 2) setIsOpen(true);
          }}
          onKeyDown={(e) => {
            if (e.key === 'Escape') setIsOpen(false);
          }}
          placeholder={placeholder}
          disabled={disabled}
          autoComplete="off"
          aria-label={ariaLabel}
          aria-expanded={isOpen && (suggestions.length > 0 || isLoading || Boolean(error))}
          aria-autocomplete="list"
          className={className}
        />
        {(isLoading || isFetchingDetails) && (
          <Loader2 className="w-3.5 h-3.5 text-[#1d4ed8] animate-spin absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
        )}
      </div>

      {isOpen && !disabled && safeValue.trim().length >= 2 && (isLoading || suggestions.length > 0 || error) && (
        <div
          role="listbox"
          className="absolute left-0 right-0 top-full mt-1.5 z-50 bg-white border border-slate-200 rounded-xl shadow-lg overflow-hidden max-h-72 overflow-y-auto"
        >
          {isLoading && suggestions.length === 0 && (
            <div className="px-3.5 py-3 text-xs text-slate-500 flex items-center gap-2">
              <Loader2 className="w-3.5 h-3.5 animate-spin text-[#1d4ed8]" />
              Searching Google Places...
            </div>
          )}

          {error && (
            <div className="px-3.5 py-2.5 text-xs text-amber-800 bg-amber-50 flex items-center justify-between gap-2">
              <span className="flex items-center gap-1.5 min-w-0">
                <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">{error}</span>
              </span>
              <button
                type="button"
                onClick={retry}
                className="inline-flex items-center gap-1 font-semibold text-amber-900 hover:underline shrink-0 cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" /> Retry
              </button>
            </div>
          )}

          {suggestions.map((sug, idx) => {
            const pred = sug.placePrediction;
            if (!pred) return null;
            const Icon = getPlaceIcon(pred.types ?? undefined);
            const mainText = pred.mainText?.text || pred.text?.text || '';
            const secondaryText = pred.secondaryText?.text || '';
            return (
              <button
                key={pred.placeId || idx}
                type="button"
                role="option"
                aria-selected={false}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => void handleSelect(sug)}
                className="w-full text-left px-3.5 py-2.5 hover:bg-slate-50 transition-colors flex items-start gap-2.5 border-b border-slate-100 last:border-b-0 cursor-pointer"
              >
                <Icon className="w-4 h-4 text-[#1d4ed8] mt-0.5 shrink-0" />
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold text-[#0b1f3a] truncate">{mainText}</p>
                  {secondaryText && (
                    <p className="text-xs text-slate-500 truncate">{secondaryText}</p>
                  )}
                </div>
              </button>
            );
          })}
          {suggestions.length > 0 && (
            <div className="px-3 py-1 bg-slate-50 text-[10px] text-slate-400 text-right border-t border-slate-100">
              Powered by Google Places
            </div>
          )}
        </div>
      )}

      {detailsError && (
        <p className="text-[11px] text-amber-700 mt-1 flex items-center gap-1">
          <AlertCircle className="w-3 h-3 shrink-0" /> {detailsError}
        </p>
      )}
    </div>
  );
}
