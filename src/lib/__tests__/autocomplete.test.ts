import { describe, expect, it } from 'vitest';
import type { DayEntry, Place } from '../../types/diary';
import {
  buildPhraseFrequencyMap,
  detectAutocompleteContext,
  getAutocompleteSuggestions,
} from '../autocomplete';

const places: Record<string, Place> = {
  r1: {
    id: 'r1',
    name: 'Outback',
    type: 'restaurant',
    cityName: 'Campinas',
    createdAt: '2026-12-16T00:00:00Z',
    updatedAt: '2026-12-16T00:00:00Z',
  },
  c1: {
    id: 'c1',
    name: 'Campinas',
    type: 'city',
    createdAt: '2026-12-16T00:00:00Z',
    updatedAt: '2026-12-16T00:00:00Z',
  },
};

const days: Record<string, DayEntry> = {
  '2026-12-15': {
    date: '2026-12-15',
    rawText: 'Almoço executivo com o time',
    updatedAt: '2026-12-15T12:00:00Z',
    topics: [
      {
        id: 't1',
        date: '2026-12-15',
        order: 1,
        text: 'Almoço executivo com o time',
        restaurantIds: [],
        cityIds: [],
        createdAt: '2026-12-15T12:00:00Z',
        updatedAt: '2026-12-15T12:00:00Z',
      },
    ],
  },
};

describe('autocomplete', () => {
  it('suggests matching restaurants on @ trigger', () => {
    const text = 'Fui no @out';
    const ctx = detectAutocompleteContext(text, text.length);
    const freq = buildPhraseFrequencyMap(days);
    const results = getAutocompleteSuggestions(ctx, places, freq);

    expect(results[0]).toMatchObject({
      kind: 'restaurant',
      label: '@Outback',
      insertText: '@Outback ',
    });
  });

  it('offers create option when place does not exist', () => {
    const text = 'Viajei para #Curit';
    const ctx = detectAutocompleteContext(text, text.length);
    const freq = buildPhraseFrequencyMap(days);
    const results = getAutocompleteSuggestions(ctx, places, freq);

    expect(results[0].kind).toBe('create-place');
    expect(results[0].placeType).toBe('city');
  });

  it('suggests recurring phrases from history', () => {
    const text = 'Alm';
    const ctx = detectAutocompleteContext(text, text.length);
    const freq = buildPhraseFrequencyMap(days);
    const results = getAutocompleteSuggestions(ctx, places, freq);

    expect(results.some((r) => r.label === 'Almoço executivo com o time')).toBe(true);
  });

  it('stops @ trigger after comma punctuation so sentence continues cleanly', () => {
    const text = '@CTG Trilha Serrana, hoje teve';
    const ctx = detectAutocompleteContext(text, text.length);
    expect(ctx?.mode).not.toBe('restaurant');
  });
});
