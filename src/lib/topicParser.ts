import type { Place, Topic } from '../types/diary';
import { extractCategoryFromTopic } from './categories';

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function normalizeForMatch(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

const ACCENT_GROUPS: Record<string, string> = {
  a: '[aáàâãä]',
  e: '[eéèêë]',
  i: '[iíìîï]',
  o: '[oóòôõö]',
  u: '[uúùûü]',
  c: '[cç]',
  n: '[nñ]',
};

function toAccentInsensitivePattern(value: string): string {
  const base = normalizeForMatch(value);
  let out = '';
  for (const ch of base) {
    out += ACCENT_GROUPS[ch] ?? escapeRegex(ch);
  }
  return out;
}

export interface TextSegment {
  text: string;
  kind: 'plain' | 'restaurant' | 'city';
}

export interface PlaceTokenizer {
  tokenize(rawText: string): TextSegment[];
}

export function createPlaceTokenizer(places: Record<string, Place>): PlaceTokenizer {
  const allPlaces = Object.values(places)
    .filter((p) => p && typeof p.name === 'string' && p.name.trim().length > 0)
    .sort((a, b) => b.name.length - a.name.length);

  if (allPlaces.length === 0) {
    return {
      tokenize: (rawText: string) => (rawText ? [{ text: rawText, kind: 'plain' }] : []),
    };
  }

  const placeTypeByKey = new Map<string, 'restaurant' | 'city'>();
  const patterns: string[] = [];

  for (const place of allPlaces) {
    const prefix = place.type === 'restaurant' ? '@' : '#';
    const key = `${prefix}${normalizeForMatch(place.name)}`;
    if (!placeTypeByKey.has(key)) {
      placeTypeByKey.set(key, place.type);
      patterns.push(`${escapeRegex(prefix)}${toAccentInsensitivePattern(place.name)}`);
    }
  }

  if (patterns.length === 0) {
    return {
      tokenize: (rawText: string) => (rawText ? [{ text: rawText, kind: 'plain' }] : []),
    };
  }

  const source = `(^|\\s|[([{"'])(${patterns.join('|')})(?=$|\\s|[.,;:!?)\\]}"'])`;

  return {
    tokenize(rawText: string): TextSegment[] {
      if (!rawText) return [];
      const combined = new RegExp(source, 'gi');
      const segments: TextSegment[] = [];
      let lastIndex = 0;
      let match: RegExpExecArray | null;

      while ((match = combined.exec(rawText)) !== null) {
        const leading = match[1];
        const mention = match[2];
        const mentionStart = match.index + leading.length;

        if (mentionStart > lastIndex) {
          segments.push({ text: rawText.slice(lastIndex, mentionStart), kind: 'plain' });
        }

        const kind = placeTypeByKey.get(normalizeForMatch(mention)) ?? 'plain';
        segments.push({ text: mention, kind });
        lastIndex = mentionStart + mention.length;
      }

      if (lastIndex < rawText.length) {
        segments.push({ text: rawText.slice(lastIndex), kind: 'plain' });
      }

      return segments;
    },
  };
}

export function tokenizeTextWithPlaces(
  rawText: string,
  places: Record<string, Place>,
): TextSegment[] {
  if (!rawText) return [];
  return createPlaceTokenizer(places).tokenize(rawText);
}

export function splitRawTextIntoTopicStrings(rawText: string): string[] {
  return rawText
    .split(/\r?\n/)
    .map((line) => line.replace(/^\s*[-*•]\s+/, '').trim())
    .filter((line) => line.length > 0);
}

export function extractCompletedMentionNames(
  rawText: string,
  includeTrailingEnd = false,
): Array<{ name: string; type: 'restaurant' }> {
  const results: Array<{ name: string; type: 'restaurant' }> = [];
  const seen = new Set<string>();

  const pattern = includeTrailingEnd
    ? /(?:^|[\s([{"'])(@)([^\n@#,.;:!?()]+?)(?=[,.;:!?()\n]|$)/g
    : /(?:^|[\s([{"'])(@)([^\n@#,.;:!?()]+?)(?=[,.;:!?()\n])/g;

  let match: RegExpExecArray | null;
  while ((match = pattern.exec(rawText)) !== null) {
    const name = match[2].trim();
    if (name.length < 2) continue;

    const key = normalizeForMatch(name);
    if (!seen.has(key)) {
      seen.add(key);
      results.push({ name, type: 'restaurant' });
    }
  }

  return results;
}

export function ensureCompletedPlaces(
  rawText: string,
  places: Record<string, Place>,
  includeTrailingEnd = false,
  nowIso = new Date().toISOString(),
): { places: Record<string, Place>; addedCount: number } {
  const candidates = extractCompletedMentionNames(rawText, includeTrailingEnd);
  if (candidates.length === 0) {
    return { places, addedCount: 0 };
  }

  const existingNormalized = Object.values(places)
    .filter((p) => p.type === 'restaurant')
    .map((p) => normalizeForMatch(p.name));
  const existingKeys = new Set(existingNormalized.map((n) => `restaurant:${n}`));

  let nextPlaces = places;
  let addedCount = 0;

  for (const candidate of candidates) {
    const normName = normalizeForMatch(candidate.name);
    const key = `${candidate.type}:${normName}`;
    // Do not auto-register if an existing place already matches or is a word-boundary prefix
    const startsWithKnownPlace = existingNormalized.some(
      (known) => normName === known || normName.startsWith(`${known} `),
    );
    if (!existingKeys.has(key) && !startsWithKnownPlace) {
      if (nextPlaces === places) {
        nextPlaces = { ...places };
      }
      const id = crypto.randomUUID();
      nextPlaces[id] = {
        id,
        name: candidate.name,
        type: candidate.type,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      existingKeys.add(key);
      existingNormalized.push(normName);
      addedCount += 1;
    }
  }

  return { places: nextPlaces, addedCount };
}

function compilePlaceMentionMatcher(places: Record<string, Place>) {
  const allPlaces = Object.values(places)
    .filter((p) => p && typeof p.name === 'string' && p.name.trim().length > 0)
    .sort((a, b) => b.name.length - a.name.length);

  const entries = allPlaces.map((place) => {
    const prefix = place.type === 'restaurant' ? '@' : '#';
    const target = normalizeForMatch(`${prefix}${place.name}`);
    return {
      place,
      pattern: new RegExp(`(^|\\s|[([{"'])${escapeRegex(target)}(?=$|\\s|[.,;:!?)\\]}"'])`, 'i'),
    };
  });

  return (topicText: string): { restaurantIds: string[]; cityIds: string[] } => {
    const normalizedText = normalizeForMatch(topicText);
    const restaurantIds: string[] = [];
    const cityIds: string[] = [];

    for (const { place, pattern } of entries) {
      if (pattern.test(normalizedText)) {
        if (place.type === 'restaurant' && !restaurantIds.includes(place.id)) {
          restaurantIds.push(place.id);
        } else if (place.type === 'city' && !cityIds.includes(place.id)) {
          cityIds.push(place.id);
        }
      }
    }

    return { restaurantIds, cityIds };
  };
}

export function extractMentionedPlaceIds(
  topicText: string,
  places: Record<string, Place>,
): { restaurantIds: string[]; cityIds: string[] } {
  return compilePlaceMentionMatcher(places)(topicText);
}

export function parseDayTopics(
  date: string,
  rawText: string,
  places: Record<string, Place>,
  existingTopics: Topic[] = [],
  nowIso = new Date().toISOString(),
): Topic[] {
  const lines = splitRawTextIntoTopicStrings(rawText);
  const extractMentions = compilePlaceMentionMatcher(places);

  return lines.map((text, index) => {
    const previous = existingTopics[index];
    const { restaurantIds, cityIds } = extractMentions(text);
    const category = extractCategoryFromTopic(text);

    return {
      id: previous?.id ?? `${date}-${index + 1}-${crypto.randomUUID().slice(0, 8)}`,
      date,
      order: index + 1,
      category,
      text,
      restaurantIds,
      cityIds,
      createdAt: previous?.createdAt ?? nowIso,
      updatedAt: previous && previous.text === text ? previous.updatedAt : nowIso,
    };
  });
}
