export interface OptimizableStop {
  id: string;
  name: string;
  lat: number;
  lng: number;
  durationMins?: number;
  category?: 'indoor' | 'outdoor' | 'temple' | 'food' | 'transit' | 'hotel';
  notes?: string;
}

export function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function computeTotalDistance(stops: OptimizableStop[]): number {
  let total = 0;
  for (let i = 1; i < stops.length; i += 1) {
    total += haversineKm(stops[i - 1].lat, stops[i - 1].lng, stops[i].lat, stops[i].lng);
  }
  return total;
}

/**
 * Pure geographic nearest-neighbor stop optimizer with travel-time estimation,
 * pace/rest checks, and honest weather-aware guidance.
 */
export function optimizeDayStops(params: {
  stops: OptimizableStop[];
  pace?: 'relaxed' | 'moderate' | 'packed';
  wetWeather?: boolean;
  accessibilityRequired?: boolean;
}): {
  originalOrder: OptimizableStop[];
  optimizedOrder: OptimizableStop[];
  originalDistanceKm: number;
  optimizedDistanceKm: number;
  distanceSavedKm: number;
  estimatedTransitMins: number;
  estimatedActivityMins: number;
  recommendations: string[];
  disclaimer: string;
} {
  const originalOrder = [...params.stops];
  if (originalOrder.length <= 2) {
    const dist = computeTotalDistance(originalOrder);
    const activityMins = originalOrder.reduce((sum, s) => sum + (s.durationMins ?? 60), 0);
    return {
      originalOrder,
      optimizedOrder: originalOrder,
      originalDistanceKm: Number(dist.toFixed(2)),
      optimizedDistanceKm: Number(dist.toFixed(2)),
      distanceSavedKm: 0,
      estimatedTransitMins: Math.round((dist / 25) * 60),
      estimatedActivityMins: activityMins,
      recommendations:
        originalOrder.length === 0
          ? ['Add at least 2 stops with coordinates to run route optimization.']
          : ['Short schedule — stop order is already optimal.'],
      disclaimer:
        'Distances use straight-line Haversine estimation and average city speed (25 km/h). Verify actual opening hours and road routes before departing.',
    };
  }

  // Nearest-neighbor starting from the first stop (keeps hotel/arrival anchor intact)
  const remaining = originalOrder.slice(1);
  const optimizedOrder: OptimizableStop[] = [originalOrder[0]];

  while (remaining.length > 0) {
    const last = optimizedOrder[optimizedOrder.length - 1];
    let bestIdx = 0;
    let bestDist = Infinity;
    for (let i = 0; i < remaining.length; i += 1) {
      const d = haversineKm(last.lat, last.lng, remaining[i].lat, remaining[i].lng);
      if (d < bestDist) {
        bestDist = d;
        bestIdx = i;
      }
    }
    optimizedOrder.push(remaining.splice(bestIdx, 1)[0]);
  }

  const originalDistanceKm = computeTotalDistance(originalOrder);
  const optimizedDistanceKm = computeTotalDistance(optimizedOrder);
  const distanceSavedKm = Math.max(0, originalDistanceKm - optimizedDistanceKm);
  const estimatedTransitMins = Math.round((optimizedDistanceKm / 25) * 60);
  const estimatedActivityMins = optimizedOrder.reduce((sum, s) => sum + (s.durationMins ?? 75), 0);

  const recommendations: string[] = [];
  if (distanceSavedKm >= 0.5) {
    recommendations.push(
      `Reordering reduces estimated travel distance by ${distanceSavedKm.toFixed(1)} km.`
    );
  }
  const pace = params.pace ?? 'moderate';
  const maxComfortMins = pace === 'relaxed' ? 300 : pace === 'packed' ? 540 : 420;
  if (estimatedActivityMins + estimatedTransitMins > maxComfortMins) {
    recommendations.push(
      `Total day load (${Math.round((estimatedActivityMins + estimatedTransitMins) / 60)} hrs) exceeds a ${pace} pace — consider moving 1 stop to another day or adding a 60-min rest break.`
    );
  }
  if (params.wetWeather) {
    const outdoorCount = optimizedOrder.filter((s) => s.category === 'outdoor').length;
    if (outdoorCount > 0) {
      recommendations.push(
        `Wet weather detected: prioritize indoor stops (museums, temples, covered markets) and keep ${outdoorCount} outdoor stop(s) flexible.`
      );
    }
  }
  if (params.accessibilityRequired) {
    recommendations.push(
      'Accessibility filter active: confirm step-free entrances, elevator availability, and direct drop-off zones with each venue.'
    );
  }
  if (recommendations.length === 0) {
    recommendations.push('Schedule order, transit distance, and daily pace look well balanced.');
  }

  return {
    originalOrder,
    optimizedOrder,
    originalDistanceKm: Number(originalDistanceKm.toFixed(2)),
    optimizedDistanceKm: Number(optimizedDistanceKm.toFixed(2)),
    distanceSavedKm: Number(distanceSavedKm.toFixed(2)),
    estimatedTransitMins,
    estimatedActivityMins,
    recommendations,
    disclaimer:
      'Distances use straight-line Haversine estimation and average city speed (25 km/h). Verify actual opening hours and road routes before departing.',
  };
}

export function diffItineraryVersions(
  base: { label: string; estimatedCostInr: number; daysCount: number; scheduleJson: Array<Record<string, unknown>> },
  target: { label: string; estimatedCostInr: number; daysCount: number; scheduleJson: Array<Record<string, unknown>> }
) {
  return {
    baseLabel: base.label,
    targetLabel: target.label,
    costDeltaInr: Number((target.estimatedCostInr - base.estimatedCostInr).toFixed(2)),
    daysDelta: target.daysCount - base.daysCount,
    baseStopsCount: base.scheduleJson.length,
    targetStopsCount: target.scheduleJson.length,
    stopsDelta: target.scheduleJson.length - base.scheduleJson.length,
  };
}
