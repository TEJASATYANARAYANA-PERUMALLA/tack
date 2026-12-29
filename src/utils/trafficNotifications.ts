export type TrafficLevel = 'clear' | 'light' | 'moderate' | 'heavy' | 'unknown';

export interface SpeedReadingIntervalInput {
  startPolylinePointIndex?: number;
  endPolylinePointIndex?: number;
  speed?: 'NORMAL' | 'SLOW' | 'TRAFFIC_JAM' | string;
}

export interface TrafficEvaluationInput {
  durationSeconds?: number | null;
  staticDurationSeconds?: number | null;
  speedReadingIntervals?: SpeedReadingIntervalInput[] | null;
  warnings?: string[] | null;
  routeLabel?: string;
}

export interface SpeedIntervalsSummary {
  normal: number;
  slow: number;
  trafficJam: number;
}

export interface TrafficEvaluation {
  level: TrafficLevel;
  delaySeconds: number | null;
  delayMinutes: number;
  delayPct: number;
  title: string;
  message: string;
  shouldNotify: boolean;
  hasLiveData: boolean;
  intervalsSummary: SpeedIntervalsSummary;
  warnings: string[];
}

/**
 * Parses Google Routes API duration strings like "742s" or "123.45s" into seconds.
 * Returns null if the value is missing or invalid.
 */
export function parseIsoDurationSeconds(raw?: string | number | null): number | null {
  if (typeof raw === 'number') {
    return Number.isFinite(raw) && raw >= 0 ? raw : null;
  }
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed.endsWith('s')) return null;
  const num = Number(trimmed.slice(0, -1));
  if (!Number.isFinite(num) || num < 0) return null;
  return num;
}

export function summarizeSpeedIntervals(
  intervals?: SpeedReadingIntervalInput[] | null
): SpeedIntervalsSummary {
  const summary: SpeedIntervalsSummary = { normal: 0, slow: 0, trafficJam: 0 };
  if (!Array.isArray(intervals)) return summary;
  for (const item of intervals) {
    const speed = typeof item?.speed === 'string' ? item.speed.toUpperCase() : '';
    if (speed === 'NORMAL') summary.normal += 1;
    else if (speed === 'SLOW') summary.slow += 1;
    else if (speed === 'TRAFFIC_JAM') summary.trafficJam += 1;
  }
  return summary;
}

/**
 * Evaluates real-time traffic conditions strictly from Google Routes API values.
 * Never fabricates delays or incidents when live traffic comparison data is absent.
 */
export function evaluateTrafficCondition(input: TrafficEvaluationInput): TrafficEvaluation {
  const warnings = Array.isArray(input.warnings)
    ? input.warnings.filter((w): w is string => typeof w === 'string' && w.trim().length > 0)
    : [];
  const intervalsSummary = summarizeSpeedIntervals(input.speedReadingIntervals);
  const label = input.routeLabel?.trim() || 'your route';

  const hasBothDurations =
    typeof input.durationSeconds === 'number' &&
    Number.isFinite(input.durationSeconds) &&
    input.durationSeconds >= 0 &&
    typeof input.staticDurationSeconds === 'number' &&
    Number.isFinite(input.staticDurationSeconds) &&
    input.staticDurationSeconds > 0;

  const hasIntervals =
    intervalsSummary.normal + intervalsSummary.slow + intervalsSummary.trafficJam > 0;

  if (!hasBothDurations && !hasIntervals) {
    return {
      level: 'unknown',
      delaySeconds: null,
      delayMinutes: 0,
      delayPct: 0,
      title: 'Live traffic comparison unavailable',
      message:
        warnings.length > 0
          ? `Route advisory: ${warnings[0]}`
          : `No live traffic delay comparison was returned for ${label}. Toggle Live Traffic on the map to inspect road conditions.`,
      shouldNotify: warnings.length > 0,
      hasLiveData: false,
      intervalsSummary,
      warnings,
    };
  }

  const delaySeconds = hasBothDurations
    ? Math.max(0, Math.round(input.durationSeconds! - input.staticDurationSeconds!))
    : null;
  const delayMinutes = delaySeconds !== null ? Math.round(delaySeconds / 60) : 0;
  const delayPct =
    hasBothDurations && delaySeconds !== null
      ? Math.round((delaySeconds / input.staticDurationSeconds!) * 100)
      : 0;

  let level: TrafficLevel = 'clear';
  if (
    intervalsSummary.trafficJam > 0 ||
    delayMinutes >= 15 ||
    (delayMinutes >= 8 && delayPct >= 35)
  ) {
    level = 'heavy';
  } else if (
    delayMinutes >= 6 ||
    (delayMinutes >= 4 && delayPct >= 20) ||
    intervalsSummary.slow >= 2
  ) {
    level = 'moderate';
  } else if (delayMinutes >= 2 || delayPct >= 10 || intervalsSummary.slow > 0) {
    level = 'light';
  } else {
    level = 'clear';
  }

  const delayPhrase =
    delayMinutes >= 1
      ? `+${delayMinutes} min delay vs. free-flow`
      : delaySeconds !== null && delaySeconds > 0
      ? `minimal slowdown (${delaySeconds}s)`
      : 'normal flow';

  const segmentParts: string[] = [];
  if (intervalsSummary.trafficJam > 0) {
    segmentParts.push(
      `${intervalsSummary.trafficJam} congested segment${intervalsSummary.trafficJam === 1 ? '' : 's'}`
    );
  }
  if (intervalsSummary.slow > 0) {
    segmentParts.push(`${intervalsSummary.slow} slow segment${intervalsSummary.slow === 1 ? '' : 's'}`);
  }
  const segmentSuffix = segmentParts.length > 0 ? ` (${segmentParts.join(', ')})` : '';

  if (level === 'heavy') {
    return {
      level,
      delaySeconds,
      delayMinutes,
      delayPct,
      title: 'Heavy Traffic Alert',
      message: `Heavy congestion detected on ${label}: ${delayPhrase}${segmentSuffix}.`,
      shouldNotify: true,
      hasLiveData: true,
      intervalsSummary,
      warnings,
    };
  }

  if (level === 'moderate') {
    return {
      level,
      delaySeconds,
      delayMinutes,
      delayPct,
      title: 'Moderate Traffic Delay',
      message: `Slow-moving traffic on ${label}: ${delayPhrase}${segmentSuffix}.`,
      shouldNotify: true,
      hasLiveData: true,
      intervalsSummary,
      warnings,
    };
  }

  if (level === 'light') {
    return {
      level,
      delaySeconds,
      delayMinutes,
      delayPct,
      title: 'Light Traffic',
      message: `Minor slowdown on ${label}: ${delayPhrase}${segmentSuffix}.`,
      shouldNotify: delayMinutes >= 3 || warnings.length > 0,
      hasLiveData: true,
      intervalsSummary,
      warnings,
    };
  }

  return {
    level: 'clear',
    delaySeconds,
    delayMinutes: 0,
    delayPct: 0,
    title: 'Clear Traffic',
    message: `Roads look clear on ${label}: ${delayPhrase}.`,
    shouldNotify: warnings.length > 0,
    hasLiveData: true,
    intervalsSummary,
    warnings,
  };
}

/**
 * Checks whether React Router has a previous in-app history entry to return to.
 * Prevents the Back button from exiting the app or leaving the user stranded.
 */
export function canGoBackInHistory(historyState: unknown): boolean {
  if (!historyState || typeof historyState !== 'object') return false;
  const idx = (historyState as { idx?: unknown }).idx;
  return typeof idx === 'number' && idx > 0;
}

/**
 * Normalizes a map heading angle into [0, 360).
 */
export function normalizeHeading(heading: number): number {
  if (!Number.isFinite(heading)) return 0;
  return ((heading % 360) + 360) % 360;
}
