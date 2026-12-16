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
    <div className="fixed inset-0 z-50 bg-black/75 flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="w-full max-w-sm bg-slate-900 border border-slate-800 rounded-t-2xl sm:rounded-2xl p-4 space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-bold text-slate-100">{title}</h2>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-100 hover:bg-slate-800"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex items-center justify-between">
          <button
            type="button"
            onClick={handlePrevMonth}
            aria-label="Mês anterior"
            className="p-2 rounded-xl bg-slate-800 text-slate-200"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <span className="text-sm font-semibold capitalize text-slate-100">
            {monthLabel}
          </span>
          <button
            type="button"
            onClick={handleNextMonth}
            aria-label="Próximo mês"
            className="p-2 rounded-xl bg-slate-800 text-slate-200"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-7 gap-1 text-center text-[11px] font-medium text-slate-400">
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
                    ? 'bg-amber-500 border-amber-400 text-slate-950 font-bold'
                    : hasRecord
                      ? 'bg-amber-500/15 border-amber-500/45 text-amber-200 font-semibold'
                      : isToday
                        ? 'bg-slate-800 border-slate-600 text-slate-100'
                        : 'bg-slate-950/60 border-slate-800/80 text-slate-400 hover:bg-slate-800'
                }`}
              >
                <span>{cell.day}</span>
                {hasRecord && !isSelected && (
                  <span className="w-1.5 h-1.5 rounded-full bg-amber-400 mt-0.5" />
                )}
              </button>
            );
          })}
        </div>

        <div className="flex items-center justify-between pt-2 border-t border-slate-800 text-[11px]">
          <div className="flex items-center gap-2 text-slate-400">
            <span className="inline-flex items-center gap-1">
              <span className="w-2.5 h-2.5 rounded-full bg-amber-400/80" />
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
                className="px-2.5 py-1 rounded-lg bg-slate-800 text-slate-300 font-medium"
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
              className="px-2.5 py-1 rounded-lg bg-amber-500/15 text-amber-300 font-semibold"
            >
              Hoje
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
