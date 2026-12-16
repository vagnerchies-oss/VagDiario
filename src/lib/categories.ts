import type { QuickCategory, VaultData } from '../types/diary';

export const QUICK_CATEGORIES: QuickCategory[] = [
  { id: 'filme', label: 'Filme', tag: '[Filme]' },
  { id: 'serie', label: 'Série', tag: '[Série]' },
  { id: 'livro', label: 'Livro', tag: '[Livro]' },
  { id: 'festa', label: 'Festa', tag: '[Festa]' },
  { id: 'futebol', label: 'Futebol', tag: '[Futebol]' },
  { id: 'ensaio', label: 'Ensaio', tag: '[Ensaio]' },
  { id: 'trabalho', label: 'Trabalho', tag: '[Trabalho]' },
  { id: 'academia', label: 'Academia', tag: '[Academia]' },
  { id: 'exercicio', label: 'Exercício', tag: '[Exercício]' },
];

function normalizeCategory(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

export function getActiveCategories(vault: VaultData): QuickCategory[] {
  return Array.isArray(vault.categories) ? vault.categories : QUICK_CATEGORIES;
}

export function createCategoryItem(
  label: string,
  existing: QuickCategory[],
): QuickCategory | null {
  const trimmed = label.trim().replace(/^\[|\]$/g, '').trim();
  if (!trimmed) return null;

  const norm = normalizeCategory(trimmed);
  const duplicate = existing.some((c) => normalizeCategory(c.label) === norm);
  if (duplicate) return null;

  return {
    id: crypto.randomUUID(),
    label: trimmed,
    tag: `[${trimmed}]`,
  };
}

export function extractCategoryFromTopic(topicText: string): string | undefined {
  const match = topicText.match(/\[([^\]]+)\]/);
  if (!match) return undefined;

  const normalized = normalizeCategory(match[1].trim());
  const known = QUICK_CATEGORIES.find(
    (c) => normalizeCategory(c.label) === normalized,
  );
  return known ? known.label : match[1].trim();
}
