import { describe, expect, it } from 'vitest';
import type { Place } from '../../types/diary';
import { parseDayTopics, splitRawTextIntoTopicStrings } from '../topicParser';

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
});
