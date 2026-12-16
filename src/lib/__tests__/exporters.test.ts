import { describe, expect, it } from 'vitest';
import type { VaultData } from '../../types/diary';
import { exportPlacesKml, exportTopicsCsv, exportTopicsJson } from '../exporters';

const sampleVault: VaultData = {
  version: 1,
  updatedAt: '2026-12-16T10:00:00Z',
  places: {
    r1: {
      id: 'r1',
      name: 'Cantina Bella',
      type: 'restaurant',
      cityName: 'São Paulo',
      latitude: -23.5505,
      longitude: -46.6333,
      createdAt: '2026-12-16T10:00:00Z',
      updatedAt: '2026-12-16T10:00:00Z',
    },
  },
  days: {
    '2026-12-16': {
      date: '2026-12-16',
      rawText: 'Jantar no @Cantina Bella\nPasseio no centro',
      learningOfTheDay: 'Reservar mesa com antecedência',
      updatedAt: '2026-12-16T10:00:00Z',
      topics: [
        {
          id: 't1',
          date: '2026-12-16',
          order: 1,
          category: 'Filme',
          text: 'Jantar no @Cantina Bella',
          restaurantIds: ['r1'],
          cityIds: [],
          createdAt: '2026-12-16T10:00:00Z',
          updatedAt: '2026-12-16T10:00:00Z',
        },
        {
          id: 't2',
          date: '2026-12-16',
          order: 2,
          text: 'Passeio no centro',
          restaurantIds: [],
          cityIds: [],
          createdAt: '2026-12-16T10:00:00Z',
          updatedAt: '2026-12-16T10:00:00Z',
        },
      ],
    },
  },
};

describe('exporters', () => {
  it('exports individual topics to Power BI CSV with UTF-8 BOM', () => {
    const csv = exportTopicsCsv(sampleVault);
    expect(csv.startsWith('\uFEFFtopic_id,date,topic_order,category,text,learning_of_the_day')).toBe(true);
    expect(csv).toContain(
      't1,2026-12-16,1,Filme,Jantar no @Cantina Bella,Reservar mesa com antecedência,Cantina Bella,,-23.5505,-46.6333',
    );
    expect(csv).toContain('t2,2026-12-16,2,,Passeio no centro,Reservar mesa com antecedência');
  });

  it('exports individual topics to JSON', () => {
    const json = JSON.parse(exportTopicsJson(sampleVault));
    expect(json).toHaveLength(2);
    expect(json[0].restaurants).toBe('Cantina Bella');
  });

  it('exports places with coordinates and dates to KML for Google My Maps', () => {
    const kml = exportPlacesKml(sampleVault);
    expect(kml).toContain('<name>Cantina Bella</name>');
    expect(kml).toContain('<coordinates>-46.6333,-23.5505,0</coordinates>');
    expect(kml).toContain('2026-12-16');
  });
});
