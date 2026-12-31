import type { DecryptedPhoto, Place, Topic, VaultData } from '../types/diary';
import { buildGoogleMapsLink, isValidLatLng, sanitizeHttpUrl } from './mapsUrl';
import { findPlaceIdByTag, getPlaceLastUsedTimestamp } from './placeUsage';

function csvEscape(value: string | number | undefined | null): string {
  if (typeof value === 'number') {
    return String(value);
  }
  let str = value === undefined || value === null ? '' : String(value);
  // Neutralize spreadsheet formula prefixes while preserving plain signed numbers / coordinate lists
  const isNumericOrCoordList = /^-?\d+(?:\.\d+)?(?:;\s*-?\d+(?:\.\d+)?)*$/.test(str);
  if (!isNumericOrCoordList && /^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function xmlEscape(value: string): string {
  return value
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export interface FlatTopicExportRow {
  topic_id: string;
  date: string;
  topic_order: number;
  category: string;
  text: string;
  learning_of_the_day: string;
  restaurants: string;
  cities: string;
  latitudes: string;
  longitudes: string;
  updated_at: string;
}

export function buildFlatTopicRows(vault: VaultData): FlatTopicExportRow[] {
  const rows: FlatTopicExportRow[] = [];
  const sortedDates = Object.keys(vault.days).sort();

  for (const date of sortedDates) {
    const day = vault.days[date];
    const sortedTopics = [...day.topics].sort((a, b) => a.order - b.order);

    for (const topic of sortedTopics) {
      const restaurants = topic.restaurantIds
        .map((id) => (Object.prototype.hasOwnProperty.call(vault.places, id) ? vault.places[id] : undefined))
        .filter((p): p is Place => Boolean(p));
      const cities = topic.cityIds
        .map((id) => (Object.prototype.hasOwnProperty.call(vault.places, id) ? vault.places[id] : undefined))
        .filter((p): p is Place => Boolean(p));

      const linkedPlaces = [...restaurants, ...cities];
      const coords = linkedPlaces.filter(
        (p) => typeof p.latitude === 'number' && typeof p.longitude === 'number',
      );

      rows.push({
        topic_id: topic.id,
        date: topic.date,
        topic_order: topic.order,
        category: topic.category ?? '',
        text: topic.text,
        learning_of_the_day: day.learningOfTheDay ?? '',
        restaurants: restaurants.map((r) => r.name).join('; '),
        cities: cities.map((c) => c.name).join('; '),
        latitudes: coords.map((p) => p.latitude).join('; '),
        longitudes: coords.map((p) => p.longitude).join('; '),
        updated_at: topic.updatedAt,
      });
    }
  }

  return rows;
}

export function exportTopicsCsv(vault: VaultData): string {
  const headers: Array<keyof FlatTopicExportRow> = [
    'topic_id',
    'date',
    'topic_order',
    'category',
    'text',
    'learning_of_the_day',
    'restaurants',
    'cities',
    'latitudes',
    'longitudes',
    'updated_at',
  ];

  const rows = buildFlatTopicRows(vault);
  const lines = [
    headers.join(','),
    ...rows.map((row) => headers.map((h) => csvEscape(row[h])).join(',')),
  ];

  // UTF-8 BOM for Power BI / Excel compatibility with Portuguese characters
  return `\uFEFF${lines.join('\r\n')}`;
}

export function exportTopicsJson(vault: VaultData): string {
  return JSON.stringify(buildFlatTopicRows(vault), null, 2);
}

export interface PlaceVisitSummary {
  place: Place;
  visitCount: number;
  photoCount: number;
  dates: string[];
  topics: Topic[];
  photos: DecryptedPhoto[];
}

export function buildPlaceVisitSummaries(
  vault: VaultData,
  photos: DecryptedPhoto[] = [],
): PlaceVisitSummary[] {
  const map = new Map<string, { dates: Set<string>; topics: Topic[]; photos: DecryptedPhoto[] }>();

  for (const place of Object.values(vault.places)) {
    map.set(place.id, { dates: new Set<string>(), topics: [], photos: [] });
  }

  const sortedDates = Object.keys(vault.days).sort();
  for (const date of sortedDates) {
    const day = vault.days[date];
    for (const topic of day.topics) {
      const ids = new Set([...topic.restaurantIds, ...topic.cityIds]);
      for (const id of ids) {
        const entry = map.get(id);
        if (entry) {
          entry.dates.add(date);
          entry.topics.push(topic);
        }
      }
    }
  }

  for (const photo of photos) {
    const placeId = findPlaceIdByTag(vault.places, photo.tag);
    if (!placeId) continue;
    const entry = map.get(placeId);
    if (entry) {
      entry.dates.add(photo.date);
      entry.photos.push(photo);
    }
  }

  return Object.values(vault.places)
    .map((place) => {
      const entry = map.get(place.id)!;
      const dates = Array.from(entry.dates).sort();
      return {
        place,
        visitCount: entry.topics.length + entry.photos.length,
        photoCount: entry.photos.length,
        dates,
        topics: entry.topics,
        photos: entry.photos,
      };
    })
    .sort((a, b) => {
      const aLast = getPlaceLastUsedTimestamp(a.place, a.topics, a.photos);
      const bLast = getPlaceLastUsedTimestamp(b.place, b.topics, b.photos);
      return (
        bLast.localeCompare(aLast) ||
        b.visitCount - a.visitCount ||
        a.place.name.localeCompare(b.place.name, 'pt-BR')
      );
    });
}

export function exportPlacesKml(vault: VaultData, photos: DecryptedPhoto[] = []): string {
  const summaries = buildPlaceVisitSummaries(vault, photos).filter(
    (s) =>
      typeof s.place.latitude === 'number' &&
      typeof s.place.longitude === 'number' &&
      isValidLatLng(s.place.latitude, s.place.longitude),
  );

  const placemarks = summaries
    .map((s) => {
      const typeLabel = s.place.type === 'restaurant' ? 'Local' : 'Cidade';
      const cityLine = s.place.cityName ? `\nCidade: ${s.place.cityName}` : '';
      const datesLine = s.dates.length > 0 ? `\nDatas (${s.dates.length}): ${s.dates.join(', ')}` : '';
      const notesLine =
        s.topics.length > 0
          ? `\n\nRegistros:\n${s.topics.map((t) => `• [${t.date}] ${t.text}`).join('\n')}`
          : '';
      const photosLine =
        s.photos.length > 0
          ? `\n\nFotos (${s.photos.length}):\n${s.photos
              .map((p) => `• [${p.date}]${p.note ? ` ${p.note}` : ' Foto registrada'}`)
              .join('\n')}`
          : '';
      const description = `${typeLabel}${cityLine}${datesLine}${notesLine}${photosLine}`;

      return `    <Placemark>
      <name>${xmlEscape(s.place.name)}</name>
      <description>${xmlEscape(description)}</description>
      <Point>
        <coordinates>${s.place.longitude},${s.place.latitude},0</coordinates>
      </Point>
    </Placemark>`;
    })
    .join('\n');

  return `<?xml version="1.0" encoding="UTF-8"?>
<kml xmlns="http://www.opengis.net/kml/2.2">
  <Document>
    <name>MeuDiario - Locais Visitados</name>
${placemarks}
  </Document>
</kml>`;
}

export function exportPlacesCsv(vault: VaultData, photos: DecryptedPhoto[] = []): string {
  const headers = [
    'place_id',
    'name',
    'type',
    'city_name',
    'latitude',
    'longitude',
    'visit_count',
    'visit_dates',
    'google_maps_url',
  ];

  const summaries = buildPlaceVisitSummaries(vault, photos);
  const lines = [
    headers.join(','),
    ...summaries.map((s) => {
      const hasCoords =
        typeof s.place.latitude === 'number' &&
        typeof s.place.longitude === 'number' &&
        isValidLatLng(s.place.latitude, s.place.longitude);
      const mapsUrl =
        sanitizeHttpUrl(s.place.googleMapsUrl) ??
        (hasCoords ? buildGoogleMapsLink(s.place.latitude!, s.place.longitude!) : '');
      return [
        csvEscape(s.place.id),
        csvEscape(s.place.name),
        csvEscape(s.place.type),
        csvEscape(s.place.cityName ?? ''),
        csvEscape(s.place.latitude ?? ''),
        csvEscape(s.place.longitude ?? ''),
        csvEscape(s.visitCount),
        csvEscape(s.dates.join('; ')),
        csvEscape(mapsUrl),
      ].join(',');
    }),
  ];

  return `\uFEFF${lines.join('\r\n')}`;
}
