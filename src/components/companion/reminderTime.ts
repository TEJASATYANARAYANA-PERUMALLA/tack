export type ReminderUrgency = 'overdue' | 'due-soon' | 'upcoming' | 'snoozed' | 'completed';

export function formatLiveCountdown(ms: number): string {
  const safe = Math.max(0, Math.floor(ms / 1000));
  const days = Math.floor(safe / 86400);
  const hours = Math.floor((safe % 86400) / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  if (days > 0) return `${days}d ${pad(hours)}h ${pad(mins)}m ${pad(secs)}s`;
  return `${pad(hours)}h ${pad(mins)}m ${pad(secs)}s`;
}

export function formatDueDeltaLabel(dueAtIso: string, status: string, nowMs: number): {
  label: string;
  urgency: ReminderUrgency;
} {
  if (status === 'completed') {
    return { label: 'Completed', urgency: 'completed' };
  }
  const delta = Date.parse(dueAtIso) - nowMs;
  if (!Number.isFinite(delta)) {
    return { label: 'Scheduled', urgency: 'upcoming' };
  }
  if (delta < 0) {
    const absMin = Math.max(1, Math.floor(Math.abs(delta) / 60_000));
    if (absMin < 60) return { label: `Overdue ${absMin}m`, urgency: 'overdue' };
    const absHr = Math.floor(absMin / 60);
    if (absHr < 48) return { label: `Overdue ${absHr}h`, urgency: 'overdue' };
    return { label: `Overdue ${Math.floor(absHr / 24)}d`, urgency: 'overdue' };
  }
  if (status === 'snoozed') {
    return { label: `Snoozed · ${formatLiveCountdown(delta)}`, urgency: 'snoozed' };
  }
  if (delta <= 86400_000) {
    return { label: `Due in ${formatLiveCountdown(delta)}`, urgency: 'due-soon' };
  }
  const days = Math.floor(delta / 86400_000);
  const hours = Math.floor((delta % 86400_000) / 3600_000);
  return { label: `In ${days}d ${hours}h`, urgency: 'upcoming' };
}

export function urgencyBadgeClasses(urgency: ReminderUrgency): string {
  switch (urgency) {
    case 'overdue':
      return 'bg-rose-100 text-rose-800 border-rose-200';
    case 'due-soon':
      return 'bg-amber-100 text-amber-800 border-amber-200';
    case 'snoozed':
      return 'bg-indigo-100 text-indigo-800 border-indigo-200';
    case 'completed':
      return 'bg-emerald-100 text-emerald-800 border-emerald-200';
    default:
      return 'bg-blue-50 text-[#1d4ed8] border-blue-200';
  }
}

export function stageLabel(stage: string): string {
  switch (stage) {
    case 'travelling':
      return 'Currently Travelling';
    case 'preparing':
      return 'Departure Soon';
    case 'planning':
      return 'Planning';
    case 'completed':
      return 'Trip Completed';
    default:
      return 'No Active Trip';
  }
}
