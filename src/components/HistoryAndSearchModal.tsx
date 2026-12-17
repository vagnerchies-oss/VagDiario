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
    <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="w-full max-w-md bg-[#262830] border border-white/[0.10] rounded-t-3xl sm:rounded-3xl p-4 h-[82vh] flex flex-col">
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2">
            <CalendarDays className="w-5 h-5 text-violet-300" />
            <h2 className="text-base font-bold text-zinc-100">Buscar & Dias Preenchidos</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-full text-zinc-400 hover:text-zinc-100 hover:bg-[#2f313a]"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="relative mb-3">
          <Search className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar palavra, categoria, @local ou data..."
            className="w-full rounded-full bg-[#1e1f26] border border-white/[0.10] pl-9 pr-3 py-2 text-sm text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-violet-400"
          />
        </div>

        <div className="text-[11px] text-zinc-400 mb-2">
          {matches.length} {matches.length === 1 ? 'dia encontrado' : 'dias encontrados'}
        </div>

        <div className="flex-1 overflow-y-auto space-y-2 pr-0.5">
          {matches.length === 0 ? (
            <div className="bg-[#1e1f26]/70 border border-white/[0.08] rounded-2xl p-6 text-center text-xs text-zinc-400">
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
                      ? 'bg-violet-400/15 border-violet-400/45'
                      : 'bg-[#1e1f26]/70 border-white/[0.08] hover:border-white/[0.18]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <span className="text-xs font-bold text-violet-300 capitalize">
                      {formatDatePtBr(item.date)}
                    </span>
                    <div className="flex items-center gap-1.5">
                      {item.hasLearning && (
                        <span
                          title="Tem Aprendizado do Dia"
                          className="inline-flex items-center gap-0.5 text-[10px] px-1.5 py-0.5 rounded bg-violet-400/15 text-violet-200"
                        >
                          <Lightbulb className="w-3 h-3" />
                        </span>
                      )}
                      <span className="text-[10px] px-1.5 py-0.5 rounded bg-[#2f313a] text-zinc-200">
                        {item.topicCount} {item.topicCount === 1 ? 'tópico' : 'tópicos'}
                      </span>
                    </div>
                  </div>
                  {item.preview && (
                    <p className="text-xs text-zinc-300 line-clamp-2 leading-relaxed">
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
