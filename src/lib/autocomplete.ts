import type { DayEntry, Place, PlaceType } from '../types/diary';

export interface AutocompleteContext {
  mode: 'restaurant' | 'city' | 'phrase';
  query: string;
  replaceStart: number;
  replaceEnd: number;
}

export interface AutocompleteSuggestion {
  id: string;
  kind: 'restaurant' | 'city' | 'phrase' | 'create-place';
  label: string;
  insertText: string;
  subtitle?: string;
  placeType?: PlaceType;
}

function normalize(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

export function detectAutocompleteContext(
  text: string,
  cursorPosition: number,
): AutocompleteContext | null {
  const beforeCursor = text.slice(0, cursorPosition);
  const currentLineStart = beforeCursor.lastIndexOf('\n') + 1;
  const lineBeforeCursor = beforeCursor.slice(currentLineStart);

  // Check @restaurant or #city trigger (allows spaces inside the query, stops on punctuation)
  const triggerMatch = lineBeforeCursor.match(/(?:^|\s)([@#])([^\n@#,.;:!?()]*)$/);
  if (triggerMatch) {
    const symbol = triggerMatch[1];
    const query = triggerMatch[2];
    // Stop triggering if user already typed two spaces in a row
    if (!query.includes('  ')) {
      const symbolIndexInLine = lineBeforeCursor.lastIndexOf(symbol);
      const replaceStart = currentLineStart + symbolIndexInLine;
      return {
        mode: symbol === '@' ? 'restaurant' : 'city',
        query: query.trimStart(),
        replaceStart,
        replaceEnd: cursorPosition,
      };
    }
  }

  // Check normal word/phrase completion (at least 3 characters on the last word)
  const wordMatch = lineBeforeCursor.match(/([^\s@#]{3,})$/);
  if (wordMatch) {
    const word = wordMatch[1];
    const replaceStart = cursorPosition - word.length;
    return {
      mode: 'phrase',
      query: word,
      replaceStart,
      replaceEnd: cursorPosition,
    };
  }

  return null;
}

export function buildPhraseFrequencyMap(days: Record<string, DayEntry>): Map<string, number> {
  const freq = new Map<string, number>();

  for (const day of Object.values(days)) {
    for (const topic of day.topics) {
      const clean = topic.text.trim();
      if (!clean) continue;

      // Full topic snippet (if reasonably short)
      if (clean.length >= 6 && clean.length <= 80) {
        freq.set(clean, (freq.get(clean) ?? 0) + 2);
      }

      // Individual words (>= 4 chars, excluding @/# mentions)
      const words = clean.split(/\s+/);
      for (const word of words) {
        const stripped = word.replace(/^[.,;:!?()"']+|[.,;:!?()"']+$/g, '');
        if (stripped.length >= 4 && !stripped.startsWith('@') && !stripped.startsWith('#')) {
          freq.set(stripped, (freq.get(stripped) ?? 0) + 1);
        }
      }
    }
  }

  return freq;
}

export function getAutocompleteSuggestions(
  context: AutocompleteContext | null,
  places: Record<string, Place>,
  phraseFreq: Map<string, number>,
  limit = 6,
): AutocompleteSuggestion[] {
  if (!context) return [];

  const normQuery = normalize(context.query);

  if (context.mode === 'restaurant' || context.mode === 'city') {
    const targetType: PlaceType = context.mode;
    const symbol = targetType === 'restaurant' ? '@' : '#';

    const matching = Object.values(places)
      .filter((p) => p.type === targetType)
      .filter((p) => !normQuery || normalize(p.name).includes(normQuery))
      .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'))
      .slice(0, limit)
      .map<AutocompleteSuggestion>((p) => ({
        id: p.id,
        kind: targetType,
        label: `${symbol}${p.name}`,
        insertText: `${symbol}${p.name} `,
        subtitle: p.cityName ? `${p.cityName}` : p.latitude !== undefined ? 'Com coordenadas' : undefined,
      }));

    const hasExact = Object.values(places).some(
      (p) => p.type === targetType && normalize(p.name) === normQuery,
    );

    if (context.query.trim().length > 0 && !hasExact) {
      matching.push({
        id: `create-${targetType}-${context.query}`,
        kind: 'create-place',
        label: `+ Cadastrar ${targetType === 'restaurant' ? 'local' : 'cidade'} "${context.query.trim()}"`,
        insertText: `${symbol}${context.query.trim()} `,
        placeType: targetType,
      });
    }

    return matching;
  }

  // Phrase / word suggestions
  if (normQuery.length < 3) return [];

  const matches: Array<{ text: string; score: number }> = [];
  for (const [text, score] of phraseFreq.entries()) {
    const normText = normalize(text);
    if (normText !== normQuery && normText.includes(normQuery)) {
      const startsWithBonus = normText.startsWith(normQuery) ? 5 : 0;
      matches.push({ text, score: score + startsWithBonus });
    }
  }

  return matches
    .sort((a, b) => b.score - a.score || a.text.localeCompare(b.text, 'pt-BR'))
    .slice(0, limit)
    .map((item, idx) => ({
      id: `phrase-${idx}-${item.text}`,
      kind: 'phrase',
      label: item.text,
      insertText: `${item.text} `,
    }));
}
