import { describe, expect, it } from 'vitest';
import type { VaultData } from '../../types/diary';
import {
  getFilledDaysSummary,
  searchDiaryDays,
  shouldShowBackupReminder,
} from '../diarySearch';

const sampleVault: VaultData = {
  version: 1,
  updatedAt: '2026-12-16T10:00:00Z',
  places: {},
  days: {
    '2026-12-14': {
      date: '2026-12-14',
      rawText: 'Consulta no dentista',
      updatedAt: '2026-12-14T10:00:00Z',
      topics: [
        {
          id: 't1',
          date: '2026-12-14',
          order: 1,
          text: 'Consulta no dentista',
          restaurantIds: [],
          cityIds: [],
          createdAt: '2026-12-14T10:00:00Z',
          updatedAt: '2026-12-14T10:00:00Z',
        },
      ],
    },
    '2026-12-15': {
      date: '2026-12-15',
      rawText: '[Filme] Assistir Duna',
      learningOfTheDay: 'Paciência nos detalhes',
      updatedAt: '2026-12-15T10:00:00Z',
      topics: [
        {
          id: 't2',
          date: '2026-12-15',
          order: 1,
          category: 'Filme',
          text: '[Filme] Assistir Duna',
          restaurantIds: [],
          cityIds: [],
          createdAt: '2026-12-15T10:00:00Z',
          updatedAt: '2026-12-15T10:00:00Z',
        },
      ],
    },
    '2026-12-16': {
      date: '2026-12-16',
      rawText: 'Treino na academia',
      updatedAt: '2026-12-16T10:00:00Z',
      topics: [
        {
          id: 't3',
          date: '2026-12-16',
          order: 1,
          text: 'Treino na academia',
          restaurantIds: [],
          cityIds: [],
          createdAt: '2026-12-16T10:00:00Z',
          updatedAt: '2026-12-16T10:00:00Z',
        },
      ],
    },
  },
};

describe('diarySearch', () => {
  it('lists filled days in reverse chronological order', () => {
    const filled = getFilledDaysSummary(sampleVault);
    expect(filled.map((d) => d.date)).toEqual(['2026-12-16', '2026-12-15', '2026-12-14']);
    expect(filled[1].hasLearning).toBe(true);
  });

  it('searches across topic text, category and learning of the day', () => {
    expect(searchDiaryDays(sampleVault, 'dentista').map((d) => d.date)).toEqual(['2026-12-14']);
    expect(searchDiaryDays(sampleVault, 'paciencia').map((d) => d.date)).toEqual(['2026-12-15']);
    expect(searchDiaryDays(sampleVault, 'filme').map((d) => d.date)).toEqual(['2026-12-15']);
  });

  it('triggers backup reminder after 3 filled days without backup or after 14 days', () => {
    expect(shouldShowBackupReminder(sampleVault)).toBe(true);

    const recentBackupVault: VaultData = {
      ...sampleVault,
      lastBackupAt: '2026-12-15T10:00:00Z',
    };
    const eightDaysLater = Date.parse('2026-12-23T10:00:00Z');
    const fifteenDaysLater = Date.parse('2026-12-30T10:00:00Z');

    expect(shouldShowBackupReminder(recentBackupVault, eightDaysLater)).toBe(false);
    expect(shouldShowBackupReminder(recentBackupVault, fifteenDaysLater)).toBe(true);
  });
});
