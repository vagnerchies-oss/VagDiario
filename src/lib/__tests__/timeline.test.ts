import { describe, expect, it } from 'vitest';
import type { VaultData } from '../../types/diary';
import {
  computeTimelineMetrics,
  filterTimelineDays,
  getTimelineMemoryHighlights,
} from '../timeline';

const sampleVault: VaultData = {
  version: 1,
  updatedAt: '2026-12-16T10:00:00Z',
  places: {
    p1: {
      id: 'p1',
      name: 'CTG Trilha Serrana',
      type: 'restaurant',
      createdAt: '2026-12-14T10:00:00Z',
      updatedAt: '2026-12-14T10:00:00Z',
    },
  },
  days: {
    '2026-12-14': {
      date: '2026-12-14',
      rawText: 'Oficina no @CTG Trilha Serrana\n[Exercício] Corrida 5km',
      photoIds: ['ph1'],
      updatedAt: '2026-12-14T10:00:00Z',
      topics: [
        {
          id: 't1',
          date: '2026-12-14',
          order: 1,
          text: 'Oficina no @CTG Trilha Serrana',
          restaurantIds: ['p1'],
          cityIds: [],
          createdAt: '2026-12-14T10:00:00Z',
          updatedAt: '2026-12-14T10:00:00Z',
        },
        {
          id: 't2',
          date: '2026-12-14',
          order: 2,
          category: 'Exercício',
          text: '[Exercício] Corrida 5km',
          restaurantIds: [],
          cityIds: [],
          createdAt: '2026-12-14T10:00:00Z',
          updatedAt: '2026-12-14T10:00:00Z',
        },
      ],
    },
    '2026-12-15': {
      date: '2026-12-15',
      rawText: '[Exercício] Treino de força',
      learningOfTheDay: 'Constância vence intensidade',
      updatedAt: '2026-12-15T10:00:00Z',
      topics: [
        {
          id: 't3',
          date: '2026-12-15',
          order: 1,
          category: 'Exercício',
          text: '[Exercício] Treino de força',
          restaurantIds: [],
          cityIds: [],
          createdAt: '2026-12-15T10:00:00Z',
          updatedAt: '2026-12-15T10:00:00Z',
        },
      ],
    },
  },
};

describe('timeline', () => {
  it('filters by query, date range, photos, learning, category and place', () => {
    expect(filterTimelineDays(sampleVault, { query: 'constancia' })).toHaveLength(1);
    expect(filterTimelineDays(sampleVault, { onlyWithPhotos: true })).toHaveLength(1);
    expect(filterTimelineDays(sampleVault, { onlyWithLearning: true })).toHaveLength(1);
    expect(filterTimelineDays(sampleVault, { placeId: 'p1' })).toHaveLength(1);
    expect(filterTimelineDays(sampleVault, { category: 'Exercício' })).toHaveLength(2);
    expect(
      filterTimelineDays(sampleVault, { dateFrom: '2026-12-15', dateTo: '2026-12-15' }),
    ).toHaveLength(1);
  });

  it('computes automatic unique-day metrics for places and categories', () => {
    const days = filterTimelineDays(sampleVault, {});
    const metrics = computeTimelineMetrics(days, sampleVault.places);

    expect(metrics[0]).toMatchObject({
      kind: 'category',
      key: 'Exercício',
      daysCount: 2,
      label: '2 dias com Exercício',
    });
    expect(metrics[1]).toMatchObject({
      kind: 'place',
      key: 'p1',
      daysCount: 1,
      label: '1 dia em @CTG Trilha Serrana',
    });
  });

  it('returns only days with photos or learnings when highlightsOnly is true', () => {
    const vaultWithPlainDay: VaultData = {
      ...sampleVault,
      days: {
        ...sampleVault.days,
        '2026-12-16': {
          date: '2026-12-16',
          rawText: 'Apenas um tópico comum',
          updatedAt: '2026-12-16T10:00:00Z',
          topics: [
            {
              id: 't4',
              date: '2026-12-16',
              order: 1,
              text: 'Apenas um tópico comum',
              restaurantIds: [],
              cityIds: [],
              createdAt: '2026-12-16T10:00:00Z',
              updatedAt: '2026-12-16T10:00:00Z',
            },
          ],
        },
      },
    };

    expect(filterTimelineDays(vaultWithPlainDay, {}, false)).toHaveLength(3);
    expect(filterTimelineDays(vaultWithPlainDay, {}, true)).toHaveLength(2);
  });

  it('finds memory highlights from 1-5 years and 6/1 months ago only when photo or learning exists', () => {
    const vaultWithAnniversary: VaultData = {
      ...sampleVault,
      days: {
        ...sampleVault.days,
        '2025-12-17': {
          date: '2025-12-17',
          rawText: 'Viagem para a serra',
          learningOfTheDay: 'Aproveitar a jornada',
          updatedAt: '2025-12-17T10:00:00Z',
          topics: [],
        },
        '2026-06-17': {
          date: '2026-06-17',
          rawText: 'Foto na praia',
          photoIds: ['ph-mem'],
          updatedAt: '2026-06-17T10:00:00Z',
          topics: [],
        },
        '2026-11-17': {
          date: '2026-11-17',
          rawText: 'Apenas tópico comum sem foto nem aprendizado',
          updatedAt: '2026-11-17T10:00:00Z',
          topics: [
            {
              id: 'tm1',
              date: '2026-11-17',
              order: 1,
              text: 'Apenas tópico comum sem foto nem aprendizado',
              restaurantIds: [],
              cityIds: [],
              createdAt: '2026-11-17T10:00:00Z',
              updatedAt: '2026-11-17T10:00:00Z',
            },
          ],
        },
      },
    };

    const memories = getTimelineMemoryHighlights(vaultWithAnniversary, '2026-12-17');
    expect(memories.map((m) => m.label)).toEqual([
      'Há 1 ano atrás',
      'Há 6 meses atrás',
    ]);
  });

  it('filters days by onlyWithCategory and combines photo/learning with OR', () => {
    expect(filterTimelineDays(sampleVault, { onlyWithCategory: true })).toHaveLength(2);
    expect(
      filterTimelineDays(sampleVault, { onlyWithPhotos: true, onlyWithLearning: true }),
    ).toHaveLength(2);
  });
});
