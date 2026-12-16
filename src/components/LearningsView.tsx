import { useMemo, useState } from 'react';
import { ArrowUpRight, Lightbulb } from 'lucide-react';
import type { VaultData } from '../types/diary';
import { formatDatePtBr } from '../lib/dateUtils';

interface LearningsViewProps {
  vault: VaultData;
  onOpenDate: (date: string) => void;
}

export function LearningsView({ vault, onOpenDate }: LearningsViewProps) {
  const [search, setSearch] = useState('');

  const items = useMemo(() => {
    const q = search.trim().toLowerCase();
    return Object.values(vault.days)
      .filter((day) => Boolean(day.learningOfTheDay && day.learningOfTheDay.trim().length > 0))
      .filter((day) => {
        if (!q) return true;
        return (
          day.learningOfTheDay!.toLowerCase().includes(q) ||
          day.date.includes(q) ||
          formatDatePtBr(day.date).toLowerCase().includes(q)
        );
      })
      .sort((a, b) => b.date.localeCompare(a.date));
  }, [vault.days, search]);

  return (
    <div className="h-full overflow-y-auto px-3 py-4 space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-bold text-slate-100 flex items-center gap-2">
          <Lightbulb className="w-4 h-4 text-amber-400" />
          Aprendizado do Dia
        </h2>
        <span className="text-[11px] text-slate-400">
          {items.length} {items.length === 1 ? 'registro' : 'registros'}
        </span>
      </div>

      <input
        type="search"
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        placeholder="Buscar nos aprendizados ou por data..."
        className="w-full rounded-xl bg-slate-900 border border-slate-800 px-3 py-2 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-amber-500"
      />

      {items.length === 0 ? (
        <div className="bg-slate-900/50 border border-slate-800 rounded-2xl p-6 text-center text-xs text-slate-400 leading-relaxed">
          Nenhum aprendizado registrado ainda. Preencha o campo{' '}
          <strong className="text-slate-300">Aprendizado do Dia</strong> na tela do Diário para revê-los rapidamente aqui.
        </div>
      ) : (
        <div className="space-y-2.5">
          {items.map((day) => (
            <button
              key={day.date}
              type="button"
              onClick={() => onOpenDate(day.date)}
              className="w-full text-left bg-slate-900 hover:bg-slate-900/80 border border-slate-800 hover:border-amber-500/40 rounded-2xl p-3.5 space-y-1.5 transition-colors"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-semibold uppercase tracking-wide text-amber-400 capitalize">
                  {formatDatePtBr(day.date)}
                </span>
                <ArrowUpRight className="w-3.5 h-3.5 text-slate-500" />
              </div>
              <p className="text-sm text-slate-100 whitespace-pre-wrap leading-relaxed">
                {day.learningOfTheDay}
              </p>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
