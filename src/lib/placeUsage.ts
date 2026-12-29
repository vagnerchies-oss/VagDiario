import type { Place, Topic } from '../types/diary';

function normalizeTag(value: string): string {
  return value
    .replace(/^[@#]/, '')
    .trim()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

export function findPlaceIdByTag(
  places: Record<string, Place>,
  tag: string | undefined,
): string | null {
  if (!tag) return null;
  const clean = normalizeTag(tag);
  if (!clean) return null;

  for (const place of Object.values(places)) {
    if (normalizeTag(place.name) === clean) {
      return place.id;
    }
  }
  return null;
}

export function bumpPlacesLastUsed(
  places: Record<string, Place>,
  placeIds: Iterable<string>,
  nowIso: string,
): Record<string, Place> {
  let nextPlaces = places;
  for (const id of placeIds) {
    if (!Object.prototype.hasOwnProperty.call(nextPlaces, id)) continue;
    const existing = nextPlaces[id];
    if (!existing || existing.lastUsedAt === nowIso) continue;
    if (nextPlaces === places) {
      nextPlaces = { ...places };
    }
    nextPlaces[id] = {
      ...existing,
      lastUsedAt: nowIso,
    };
  }
  return nextPlaces;
}

export function getPlaceLastUsedTimestamp(
  place: Place,
  topics: Topic[],
  photos: Array<{ createdAt?: string }> = [],
): string {
  let latest = place.lastUsedAt ?? place.createdAt ?? place.updatedAt ?? '';
  for (const topic of topics) {
    const candidate = topic.updatedAt || topic.createdAt || '';
    if (candidate > latest) {
      latest = candidate;
    }
  }
  for (const photo of photos) {
    const candidate = photo.createdAt || '';
    if (candidate > latest) {
      latest = candidate;
    }
  }
  return latest;
}
