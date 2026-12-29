import type { DayEntry, Place, VaultData } from '../types/diary';

export interface TimelineFilters {
  query?: string;
  dateFrom?: string;
  dateTo?: string;
  onlyWithPhotos?: boolean;
  onlyWithLearning?: boolean;
  onlyWithCategory?: boolean;
  category?: string;
  placeId?: string;
}

export interface TimelineMetric {
  id: string;
  kind: 'place' | 'category';
  key: string;
  label: string;
  daysCount: number;
}

function normalize(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

export function isNonEmptyDay(day: DayEntry): boolean {
  return (
    day.topics.length > 0 ||
    Boolean(day.learningOfTheDay && day.learningOfTheDay.trim().length > 0) ||
    (day.photoIds?.length ?? 0) > 0
  );
}

export function isHighlightDay(day: DayEntry): boolean {
  return (
    Boolean(day.learningOfTheDay && day.learningOfTheDay.trim().length > 0) ||
    (day.photoIds?.length ?? 0) > 0
  );
}

export function filterTimelineDays(
  vault: VaultData,
  filters: TimelineFilters,
  highlightsOnly = false,
): DayEntry[] {
  const normQuery = filters.query?.trim() ? normalize(filters.query.trim()) : '';
  const normCategory = filters.category?.trim() ? normalize(filters.category.trim()) : '';

  return Object.values(vault.days)
    .filter((day) => (highlightsOnly ? isHighlightDay(day) : isNonEmptyDay(day)))
    .filter((day) => {
      if (filters.dateFrom && day.date < filters.dateFrom) return false;
      if (filters.dateTo && day.date > filters.dateTo) return false;

      const hasTypeFilter =
        Boolean(filters.onlyWithPhotos) ||
        Boolean(filters.onlyWithLearning) ||
        Boolean(filters.onlyWithCategory);

      if (hasTypeFilter) {
        const matchesPhoto =
          Boolean(filters.onlyWithPhotos) && (day.photoIds?.length ?? 0) > 0;
        const matchesLearning =
          Boolean(filters.onlyWithLearning) &&
          Boolean(day.learningOfTheDay && day.learningOfTheDay.trim().length > 0);
        const matchesCategory =
          Boolean(filters.onlyWithCategory) &&
          day.topics.some((t) => Boolean(t.category && t.category.trim().length > 0));

        if (!matchesPhoto && !matchesLearning && !matchesCategory) {
          return false;
        }
      }
      if (filters.placeId) {
        const hasPlace = day.topics.some(
          (t) =>
            t.restaurantIds.includes(filters.placeId!) ||
            t.cityIds.includes(filters.placeId!),
        );
        if (!hasPlace) return false;
      }
      if (normCategory) {
        const hasCat = day.topics.some(
          (t) => t.category && normalize(t.category) === normCategory,
        );
        if (!hasCat) return false;
      }
      if (normQuery) {
        const matchesTopic = day.topics.some(
          (t) =>
            normalize(t.text).includes(normQuery) ||
            (t.category ? normalize(t.category).includes(normQuery) : false),
        );
        const matchesLearning =
          day.learningOfTheDay ? normalize(day.learningOfTheDay).includes(normQuery) : false;
        const matchesDate = day.date.includes(filters.query!.trim());
        const matchesPlaceName = day.topics.some((t) =>
          [...t.restaurantIds, ...t.cityIds].some((id) => {
            if (!Object.prototype.hasOwnProperty.call(vault.places, id)) return false;
            const place = vault.places[id];
            return place ? normalize(place.name).includes(normQuery) : false;
          }),
        );

        if (!matchesTopic && !matchesLearning && !matchesDate && !matchesPlaceName) {
          return false;
        }
      }
      return true;
    })
    .sort((a, b) => b.date.localeCompare(a.date));
}

export function computeTimelineMetrics(
  days: DayEntry[],
  places: Record<string, Place>,
  maxItems = 12,
): TimelineMetric[] {
  const placeDays = new Map<string, Set<string>>();
  const categoryDays = new Map<string, { label: string; dates: Set<string> }>();

  for (const day of days) {
    for (const topic of day.topics) {
      for (const id of [...topic.restaurantIds, ...topic.cityIds]) {
        if (!Object.prototype.hasOwnProperty.call(places, id) || !places[id]) continue;
        let set = placeDays.get(id);
        if (!set) {
          set = new Set<string>();
          placeDays.set(id, set);
        }
        set.add(day.date);
      }

      if (topic.category && topic.category.trim()) {
        const label = topic.category.trim();
        const key = normalize(label);
        let entry = categoryDays.get(key);
        if (!entry) {
          entry = { label, dates: new Set<string>() };
          categoryDays.set(key, entry);
        }
        entry.dates.add(day.date);
      }
    }
  }

  const metrics: TimelineMetric[] = [];

  for (const [placeId, dates] of placeDays.entries()) {
    if (!Object.prototype.hasOwnProperty.call(places, placeId)) continue;
    const place = places[placeId];
    if (!place) continue;
    const count = dates.size;
    metrics.push({
      id: `place:${placeId}`,
      kind: 'place',
      key: placeId,
      daysCount: count,
      label: `${count} ${count === 1 ? 'dia em' : 'dias em'} @${place.name}`,
    });
  }

  for (const [, entry] of categoryDays.entries()) {
    const count = entry.dates.size;
    metrics.push({
      id: `cat:${entry.label}`,
      kind: 'category',
      key: entry.label,
      daysCount: count,
      label: `${count} ${count === 1 ? 'dia com' : 'dias com'} ${entry.label}`,
    });
  }

  return metrics
    .sort((a, b) => b.daysCount - a.daysCount || a.label.localeCompare(b.label, 'pt-BR'))
    .slice(0, maxItems);
}

export interface TimelineMemory {
  label: string;
  date: string;
  day: DayEntry;
}

function shiftDateMonths(dateIso: string, deltaMonths: number): string {
  const [y, m, d] = dateIso.split('-').map(Number);
  const target = new Date(y, m - 1 + deltaMonths, 1);
  const maxDay = new Date(target.getFullYear(), target.getMonth() + 1, 0).getDate();
  const clampedDay = Math.min(d, maxDay);
  const yy = target.getFullYear();
  const mm = String(target.getMonth() + 1).padStart(2, '0');
  const dd = String(clampedDay).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
}

export function getTimelineMemoryHighlights(
  vault: VaultData,
  todayIso: string,
): TimelineMemory[] {
  const checks: Array<{ label: string; date: string }> = [];

  for (let years = 1; years <= 5; years += 1) {
    checks.push({
      label: years === 1 ? 'Há 1 ano atrás' : `Há ${years} anos atrás`,
      date: shiftDateMonths(todayIso, -12 * years),
    });
  }

  checks.push({ label: 'Há 6 meses atrás', date: shiftDateMonths(todayIso, -6) });
  checks.push({ label: 'Há 1 mês atrás', date: shiftDateMonths(todayIso, -1) });

  const memories: TimelineMemory[] = [];
  const seenDates = new Set<string>();

  for (const check of checks) {
    if (seenDates.has(check.date)) continue;
    const day = vault.days[check.date];
    if (day && isHighlightDay(day)) {
      seenDates.add(check.date);
      memories.push({ label: check.label, date: check.date, day });
    }
  }

  return memories;
}
