import type { DayEntry, VaultData } from '../types/diary';

export interface SearchMatch {
  date: string;
  topicCount: number;
  hasLearning: boolean;
  preview: string;
  matchedCategory?: string;
}

function normalize(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

export function getFilledDaysSummary(vault: VaultData): SearchMatch[] {
  return Object.values(vault.days)
    .filter(
      (day) =>
        day.topics.length > 0 ||
        Boolean(day.learningOfTheDay && day.learningOfTheDay.trim().length > 0) ||
        (day.photoIds?.length ?? 0) > 0,
    )
    .sort((a, b) => b.date.localeCompare(a.date))
    .map((day) => ({
      date: day.date,
      topicCount: day.topics.length,
      hasLearning: Boolean(day.learningOfTheDay && day.learningOfTheDay.trim().length > 0),
      preview:
        day.topics[0]?.text ??
        day.learningOfTheDay?.trim() ??
        day.rawText.trim().split('\n')[0] ??
        '',
    }));
}

export function searchDiaryDays(vault: VaultData, query: string): SearchMatch[] {
  const trimmed = query.trim();
  if (!trimmed) {
    return getFilledDaysSummary(vault);
  }

  const normQuery = normalize(trimmed);
  const results: SearchMatch[] = [];

  const sortedDays: DayEntry[] = Object.values(vault.days).sort((a, b) =>
    b.date.localeCompare(a.date),
  );

  for (const day of sortedDays) {
    const matchedTopic = day.topics.find(
      (t) =>
        normalize(t.text).includes(normQuery) ||
        (t.category ? normalize(t.category).includes(normQuery) : false),
    );
    const matchedLearning =
      day.learningOfTheDay && normalize(day.learningOfTheDay).includes(normQuery)
        ? day.learningOfTheDay
        : undefined;

    if (matchedTopic || matchedLearning || day.date.includes(trimmed)) {
      results.push({
        date: day.date,
        topicCount: day.topics.length,
        hasLearning: Boolean(day.learningOfTheDay && day.learningOfTheDay.trim().length > 0),
        preview: matchedTopic?.text ?? matchedLearning ?? day.topics[0]?.text ?? '',
        matchedCategory: matchedTopic?.category,
      });
    }
  }

  return results;
}

const FOURTEEN_DAYS_MS = 14 * 24 * 60 * 60 * 1000;

export function shouldShowBackupReminder(vault: VaultData, nowMs = Date.now()): boolean {
  const filledDaysCount = Object.keys(vault.days).length;
  if (filledDaysCount === 0) return false;

  if (!vault.lastBackupAt) {
    return filledDaysCount >= 3;
  }

  const lastMs = Date.parse(vault.lastBackupAt);
  if (Number.isNaN(lastMs)) return false;
  return nowMs - lastMs >= FOURTEEN_DAYS_MS;
}
