import { describe, expect, it } from 'vitest';
import type { Place } from '../../types/diary';
import {
  ensureCompletedPlaces,
  parseDayTopics,
  splitRawTextIntoTopicStrings,
  tokenizeTextWithPlaces,
} from '../topicParser';

const places: Record<string, Place> = {
  r1: {
    id: 'r1',
    name: 'Fogo de Chão',
    type: 'restaurant',
    createdAt: '2026-12-16T00:00:00Z',
    updatedAt: '2026-12-16T00:00:00Z',
  },
  c1: {
    id: 'c1',
    name: 'São Paulo',
    type: 'city',
    createdAt: '2026-12-16T00:00:00Z',
    updatedAt: '2026-12-16T00:00:00Z',
  },
};

describe('topicParser', () => {
  it('splits continuous text into clean individual topics', () => {
    const raw = '- Café da manhã\n\n* Reunião de projeto\nJantar fora';
    expect(splitRawTextIntoTopicStrings(raw)).toEqual([
      'Café da manhã',
      'Reunião de projeto',
      'Jantar fora',
    ]);
  });

  it('extracts restaurant, city mentions and category tags ignoring accents and case', () => {
    const raw = '[serie] Jantar no @fogo de chao em #sao paulo\n[Academia] Treino de pernas';
    const topics = parseDayTopics('2026-12-16', raw, places, [], '2026-12-16T10:00:00Z');

    expect(topics).toHaveLength(2);
    expect(topics[0].order).toBe(1);
    expect(topics[0].category).toBe('Série');
    expect(topics[0].restaurantIds).toEqual(['r1']);
    expect(topics[0].cityIds).toEqual(['c1']);
    expect(topics[1].category).toBe('Academia');
    expect(topics[1].restaurantIds).toEqual([]);
    expect(topics[1].cityIds).toEqual([]);
  });

  it('auto-registers new @Place and #City delimited by punctuation and links them', () => {
    const raw = '@CTG Trilha Serrana, hoje teve uma oficina de nós de lenço';
    const { places: nextPlaces, addedCount } = ensureCompletedPlaces(raw, {});
    expect(addedCount).toBe(1);

    const addedPlace = Object.values(nextPlaces)[0];
    expect(addedPlace.name).toBe('CTG Trilha Serrana');
    expect(addedPlace.type).toBe('restaurant');

    const topics = parseDayTopics('2026-12-16', raw, nextPlaces, [], '2026-12-16T10:00:00Z');
    expect(topics[0].restaurantIds).toEqual([addedPlace.id]);

    // Does not duplicate on re-run
    const secondRun = ensureCompletedPlaces(raw, nextPlaces);
    expect(secondRun.addedCount).toBe(0);
  });

  it('tokenizes registered @Local and #City mentions preserving exact text', () => {
    const raw = 'Fui no @fogo de chao em #Sao Paulo!';
    const segments = tokenizeTextWithPlaces(raw, places);
    expect(segments).toEqual([
      { text: 'Fui no ', kind: 'plain' },
      { text: '@fogo de chao', kind: 'restaurant' },
      { text: ' em ', kind: 'plain' },
      { text: '#Sao Paulo', kind: 'city' },
      { text: '!', kind: 'plain' },
    ]);
  });

  it('preserves historical custom or removed category tags in parsed topics', () => {
    const raw = '[Viagem Antiga] Passeio pela serra';
    const topics = parseDayTopics('2026-12-16', raw, places, [], '2026-12-16T10:00:00Z');
    expect(topics[0].category).toBe('Viagem Antiga');
  });

  it('does not auto-register trailing sentence text when @Place is already registered', () => {
    const raw = '@fogo de chao oficina de carnes';
    const res = ensureCompletedPlaces(raw, places, true);
    expect(res.addedCount).toBe(0);

    const segments = tokenizeTextWithPlaces(
      '@fogo de chao, oficina de carnes',
      places,
    );
    expect(segments).toEqual([
      { text: '@fogo de chao', kind: 'restaurant' },
      { text: ', oficina de carnes', kind: 'plain' },
    ]);
  });

  it('extracts category tag when placed in the middle of a sentence', () => {
    const raw = 'Passei a noite inteira assistindo a [Série] Supernatural.';
    const topics = parseDayTopics('2026-12-17', raw, places, [], '2026-12-17T10:00:00Z');
    expect(topics[0].category).toBe('Série');
    expect(topics[0].text).toBe('Passei a noite inteira assistindo a [Série] Supernatural.');
  });
});
