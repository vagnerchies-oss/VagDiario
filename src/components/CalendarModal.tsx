import { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, X } from 'lucide-react';
import type { VaultData } from '../types/diary';
import { getTodayIso } from '../lib/dateUtils';
import { isHighlightDay, isNonEmptyDay } from '../lib/timeline';

interface CalendarModalProps {
  vault: VaultData;
  selectedDate?: string;
  highlightsOnly?: boolean;
  title?: string;
  onSelectDate: (date: string) => void;
  onClearDate?: () => void;
  onClose: () => void;
}

const WEEKDAYS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];

export function CalendarModal({
  vault,
  selectedDate,
  highlightsOnly = false,
  title = 'Selecionar Data',
  onSelectDate,
  onClearDate,
  onClose,
}: CalendarModalProps) {
  const todayIso = getTodayIso();
  const baseDate = selectedDate || todayIso;
  const [initYear, initMonth] = baseDate.split('-').map(Number);

  const [year, setYear] = useState(initYear);
  const [month, setMonth] = useState(initMonth - 1); // 0-indexed

  const monthLabel = useMemo(() => {
    const d = new Date(year, month, 1);
    return new Intl.DateTimeFormat('pt-BR', {
      month: 'long',
      year: 'numeric',
    }).format(d);
  }, [year, month]);

  const cells = useMemo(() => {
    const firstDayOfWeek = new Date(year, month, 1).getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();

    const list: Array<{ day: number; iso: string } | null> = [];
    for (let i = 0; i < firstDayOfWeek; i += 1) {
      list.push(null);
    }
    for (let d = 1; d <= daysInMonth; d += 1) {
      const mStr = String(month + 1).padStart(2, '0');
      const dStr = String(d).padStart(2, '0');
      list.push({ day: d, iso: `${year}-${mStr}-${dStr}` });
    }
    return list;
  }, [year, month]);

  const handlePrevMonth = () => {
    if (month === 0) {
      setYear((y) => y - 1);
      setMonth(11);
    } else {
      setMonth((m) => m - 1);
    }
  };

  const handleNextMonth = () => {
    if (month === 11) {
      setYear((y) => y + 1);
      setMonth(0);
    } else {
      setMonth((m) => m + 1);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="w-full max-w-sm bg-[#262830] border border-white/[0.10] rounded-t-3xl sm:rounded-3xl p-4 space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-bold text-zinc-100">{title}</h2>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-full text-zinc-400 hover:text-zinc-100 hover:bg-[#2f313a]"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex items-center justify-between">
          <button
            type="button"
            onClick={handlePrevMonth}
            aria-label="Mês anterior"
            className="p-2 rounded-full bg-[#2f313a] text-zinc-200"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <span className="text-sm font-semibold capitalize text-zinc-100">
            {monthLabel}
          </span>
          <button
            type="button"
            onClick={handleNextMonth}
            aria-label="Próximo mês"
            className="p-2 rounded-full bg-[#2f313a] text-zinc-200"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-7 gap-1 text-center text-[11px] font-medium text-zinc-400">
          {WEEKDAYS.map((w) => (
            <div key={w} className="py-1">
              {w}
            </div>
          ))}
        </div>

        <div className="grid grid-cols-7 gap-1">
          {cells.map((cell, idx) => {
            if (!cell) {
              return <div key={`empty-${idx}`} className="h-10" />;
            }

            const dayEntry = vault.days[cell.iso];
            const hasRecord = dayEntry
              ? highlightsOnly
                ? isHighlightDay(dayEntry)
                : isNonEmptyDay(dayEntry)
              : false;
            const isSelected = selectedDate === cell.iso;
            const isToday = todayIso === cell.iso;

            return (
              <button
                key={cell.iso}
                type="button"
                onClick={() => {
                  onSelectDate(cell.iso);
                  onClose();
                }}
                className={`relative h-10 rounded-xl text-xs font-medium flex flex-col items-center justify-center border transition-colors ${
                  isSelected
                    ? 'bg-violet-400 border-violet-300 text-[#1e1f26] font-bold'
                    : hasRecord
                      ? 'bg-violet-400/15 border-violet-400/45 text-violet-200 font-semibold'
                      : isToday
                        ? 'bg-[#2f313a] border-white/20 text-zinc-100'
                        : 'bg-[#1e1f26]/60 border-white/[0.06] text-zinc-400 hover:bg-[#2f313a]'
                }`}
              >
                <span>{cell.day}</span>
                {hasRecord && !isSelected && (
                  <span className="w-1.5 h-1.5 rounded-full bg-violet-400 mt-0.5" />
                )}
              </button>
            );
          })}
        </div>

        <div className="flex items-center justify-between pt-2 border-t border-white/[0.08] text-[11px]">
          <div className="flex items-center gap-2 text-zinc-400">
            <span className="inline-flex items-center gap-1">
              <span className="w-2.5 h-2.5 rounded-full bg-violet-400" />
              Com registro
            </span>
          </div>

          <div className="flex items-center gap-2">
            {onClearDate && selectedDate && (
              <button
                type="button"
                onClick={() => {
                  onClearDate();
                  onClose();
                }}
                className="px-2.5 py-1 rounded-full bg-[#2f313a] text-zinc-200 font-medium"
              >
                Limpar
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                onSelectDate(todayIso);
                onClose();
              }}
              className="px-3 py-1 rounded-full bg-violet-400/20 text-violet-200 font-semibold"
            >
              Hoje
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
