import { useMemo, useState } from 'react';
import { CalendarDays, Lightbulb, Search, X } from 'lucide-react';
import type { VaultData } from '../types/diary';
import { formatDatePtBr } from '../lib/dateUtils';
import { searchDiaryDays } from '../lib/diarySearch';

interface HistoryAndSearchModalProps {
  vault: VaultData;
  selectedDate: string;
  onSelectDate: (date: string) => void;
  onClose: () => void;
}

export function HistoryAndSearchModal({
  vault,
  selectedDate,
  onSelectDate,
  onClose,
}: HistoryAndSearchModalProps) {
  const [query, setQuery] = useState('');

  const matches = useMemo(() => searchDiaryDays(vault, query), [vault, query]);

  return (
    <div className="fixed inset-0 z-50 bg-black/75 flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="w-full max-w-md bg-slate-900 border border-slate-800 rounded-t-2xl sm:rounded-2xl p-4 h-[82vh] flex flex-col">
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2">
            <CalendarDays className="w-5 h-5 text-amber-400" />
            <h2 className="text-base font-bold">Buscar & Dias Preenchidos</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-100 hover:bg-slate-800"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="relative mb-3">
          <Search className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar palavra, categoria, @local ou data..."
            className="w-full rounded-xl bg-slate-950 border border-slate-700 pl-9 pr-3 py-2 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-amber-500"
          />
        </div>

        <div className="text-[11px] text-slate-400 mb-2">
          {matches.length} {matches.length === 1 ? 'dia encontrado' : 'dias encontrados'}
        </div>

        <div className="flex-1 overflow-y-auto space-y-2 pr-0.5">
          {matches.length === 0 ? (
            <div className="bg-slate-950/60 border border-slate-800 rounded-2xl p-6 text-center text-xs text-slate-400">
              Nenhum registro encontrado para essa busca.
            </div>
          ) : (
            matches.map((item) => {
              const isCurrent = item.date === selectedDate;
              return (
                <button
                  key={item.date}
                  type="button"
                  onClick={() => {
                    onSelectDate(item.date);
                    onClose();
                  }}
                  className={`w-full text-left rounded-2xl p-3 border transition-colors ${
                    isCurrent
                      ? 'bg-amber-500/10 border-amber-500/40'
                      : 'bg-slate-950/70 border-slate-800 hover:border-slate-700'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <span className="text-xs font-bold text-amber-400 capitalize">
                      {formatDatePtBr(item.date)}
                    </span>
                    <div className="flex items-center gap-1.5">
                      {item.hasLearning && (
                        <span
                          title="Tem Aprendizado do Dia"
                          className="inline-flex items-center gap-0.5 text-[10px] px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-300"
                        >
                          <Lightbulb className="w-3 h-3" />
                        </span>
                      )}
                      <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-800 text-slate-300">
                        {item.topicCount} {item.topicCount === 1 ? 'tópico' : 'tópicos'}
                      </span>
                    </div>
                  </div>
                  {item.preview && (
                    <p className="text-xs text-slate-300 line-clamp-2 leading-relaxed">
                      {item.preview}
                    </p>
                  )}
                </button>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
