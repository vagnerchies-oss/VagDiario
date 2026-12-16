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

export function splitRawTextIntoTopicStrings(rawText: string): string[] {
  return rawText
    .split(/\r?\n/)
    .map((line) => line.replace(/^\s*[-*•]\s+/, '').trim())
    .filter((line) => line.length > 0);
}

export function extractMentionedPlaceIds(
  topicText: string,
  places: Record<string, Place>,
): { restaurantIds: string[]; cityIds: string[] } {
  const normalizedText = normalizeForMatch(topicText);
  const allPlaces = Object.values(places).sort((a, b) => b.name.length - a.name.length);

  const restaurantIds: string[] = [];
  const cityIds: string[] = [];

  for (const place of allPlaces) {
    const prefix = place.type === 'restaurant' ? '@' : '#';
    const target = normalizeForMatch(`${prefix}${place.name}`);
    const pattern = new RegExp(`(^|\\s|[([{"'])${escapeRegex(target)}(?=$|\\s|[.,;:!?)\\]}"'])`, 'i');

    if (pattern.test(normalizedText)) {
      if (place.type === 'restaurant' && !restaurantIds.includes(place.id)) {
        restaurantIds.push(place.id);
      } else if (place.type === 'city' && !cityIds.includes(place.id)) {
        cityIds.push(place.id);
      }
    }
  }

  return { restaurantIds, cityIds };
}

export function parseDayTopics(
  date: string,
  rawText: string,
  places: Record<string, Place>,
  existingTopics: Topic[] = [],
  nowIso = new Date().toISOString(),
): Topic[] {
  const lines = splitRawTextIntoTopicStrings(rawText);

  return lines.map((text, index) => {
    const previous = existingTopics[index];
    const { restaurantIds, cityIds } = extractMentionedPlaceIds(text, places);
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
