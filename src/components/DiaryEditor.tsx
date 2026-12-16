import { useMemo, useRef, useState, type ChangeEvent } from 'react';
import {
  Calendar,
  Camera,
  ChevronLeft,
  ChevronRight,
  Hash,
  Lightbulb,
  Search,
  Sparkles,
  Utensils,
  X,
} from 'lucide-react';
import type { DayEntry, DecryptedPhoto, Place, PlaceType, VaultData } from '../types/diary';
import { addDaysIso, formatDatePtBr, getTodayIso } from '../lib/dateUtils';
import { QUICK_CATEGORIES } from '../lib/categories';
import { HistoryAndSearchModal } from './HistoryAndSearchModal';
import {
  buildPhraseFrequencyMap,
  detectAutocompleteContext,
  getAutocompleteSuggestions,
  type AutocompleteSuggestion,
} from '../lib/autocomplete';

interface DiaryEditorProps {
  vault: VaultData;
  selectedDate: string;
  onSelectDate: (date: string) => void;
  onUpdateDayText: (date: string, rawText: string, finalizePlaces?: boolean) => void;
  onUpdateLearning: (date: string, learningOfTheDay: string) => void;
  onOpenNewPlace: (type: PlaceType, initialName: string, onCreatedInsert: (symbolName: string) => void) => void;
  photos: DecryptedPhoto[];
  onAttachPhotos: (date: string, files: FileList) => Promise<void>;
  onDeletePhoto: (date: string, photoId: string) => Promise<void>;
  attachingPhotos?: boolean;
  saveStatus: 'saved' | 'saving';
  showBackupReminder?: boolean;
  onGoToBackup?: () => void;
  onDismissBackupReminder?: () => void;
}

export function DiaryEditor({
  vault,
  selectedDate,
  onSelectDate,
  onUpdateDayText,
  onUpdateLearning,
  onOpenNewPlace,
  photos,
  onAttachPhotos,
  onDeletePhoto,
  attachingPhotos = false,
  saveStatus,
  showBackupReminder = false,
  onGoToBackup,
  onDismissBackupReminder,
}: DiaryEditorProps) {
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const [cursorPos, setCursorPos] = useState(0);
  const [showSuggestions, setShowSuggestions] = useState(true);
  const [showHistoryModal, setShowHistoryModal] = useState(false);
  const [previewPhoto, setPreviewPhoto] = useState<DecryptedPhoto | null>(null);

  const handlePhotoInputChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (files && files.length > 0) {
      await onAttachPhotos(selectedDate, files);
    }
    e.target.value = '';
  };

  const dayEntry: DayEntry | undefined = vault.days[selectedDate];
  const rawText = dayEntry?.rawText ?? '';
  const learningOfTheDay = dayEntry?.learningOfTheDay ?? '';
  const topics = dayEntry?.topics ?? [];
  const todayIso = getTodayIso();

  const phraseFreq = useMemo(() => buildPhraseFrequencyMap(vault.days), [vault.days]);

  const acContext = useMemo(
    () => (showSuggestions ? detectAutocompleteContext(rawText, cursorPos) : null),
    [rawText, cursorPos, showSuggestions],
  );

  const suggestions = useMemo(
    () => getAutocompleteSuggestions(acContext, vault.places, phraseFreq, 6),
    [acContext, vault.places, phraseFreq],
  );

  const applyReplacement = (insertText: string, start: number, end: number) => {
    const nextText = rawText.slice(0, start) + insertText + rawText.slice(end);
    const nextCursor = start + insertText.length;
    onUpdateDayText(selectedDate, nextText);
    setCursorPos(nextCursor);
    setShowSuggestions(false);

    requestAnimationFrame(() => {
      if (textareaRef.current) {
        textareaRef.current.focus();
        textareaRef.current.setSelectionRange(nextCursor, nextCursor);
      }
    });
  };

  const handleSelectSuggestion = (suggestion: AutocompleteSuggestion) => {
    if (!acContext) return;

    if (suggestion.kind === 'create-place' && suggestion.placeType) {
      const start = acContext.replaceStart;
      const end = acContext.replaceEnd;
      const cleanQuery = acContext.query.trim();
      onOpenNewPlace(suggestion.placeType, cleanQuery, (formattedTag) => {
        applyReplacement(`${formattedTag} `, start, end);
      });
      return;
    }

    applyReplacement(suggestion.insertText, acContext.replaceStart, acContext.replaceEnd);
  };

  const insertTriggerAtCursor = (symbol: '@' | '#') => {
    const el = textareaRef.current;
    const pos = el ? el.selectionStart : rawText.length;
    const needsSpaceBefore = pos > 0 && !/\s/.test(rawText[pos - 1]);
    const prefix = needsSpaceBefore ? ` ${symbol}` : symbol;
    const nextText = rawText.slice(0, pos) + prefix + rawText.slice(pos);
    const nextCursor = pos + prefix.length;

    onUpdateDayText(selectedDate, nextText);
    setCursorPos(nextCursor);
    setShowSuggestions(true);

    requestAnimationFrame(() => {
      if (textareaRef.current) {
        textareaRef.current.focus();
        textareaRef.current.setSelectionRange(nextCursor, nextCursor);
      }
    });
  };

  const insertCategoryTag = (tag: string) => {
    const el = textareaRef.current;
    const pos = el ? el.selectionStart : rawText.length;
    const before = rawText.slice(0, pos);
    const currentLineStart = before.lastIndexOf('\n') + 1;
    const currentLinePrefix = before.slice(currentLineStart);
    const needsNewLine = currentLinePrefix.trim().length > 0;
    const insertion = needsNewLine ? `\n${tag} ` : `${tag} `;
    const nextText = rawText.slice(0, pos) + insertion + rawText.slice(pos);
    const nextCursor = pos + insertion.length;

    onUpdateDayText(selectedDate, nextText);
    setCursorPos(nextCursor);
    setShowSuggestions(false);

    requestAnimationFrame(() => {
      if (textareaRef.current) {
        textareaRef.current.focus();
        textareaRef.current.setSelectionRange(nextCursor, nextCursor);
      }
    });
  };

  const linkedPlaces = useMemo(() => {
    const ids = new Set<string>();
    for (const t of topics) {
      t.restaurantIds.forEach((id) => ids.add(id));
      t.cityIds.forEach((id) => ids.add(id));
    }
    return Array.from(ids)
      .map((id) => vault.places[id])
      .filter((p): p is Place => Boolean(p));
  }, [topics, vault.places]);

  return (
    <div className="flex flex-col h-full">
      {/* Date Navigation Bar */}
      <div className="flex items-center justify-between gap-2 px-3 py-2.5 bg-slate-900/90 border-b border-slate-800">
        <button
          type="button"
          onClick={() => onSelectDate(addDaysIso(selectedDate, -1))}
          aria-label="Dia anterior"
          className="p-2 rounded-xl bg-slate-800/80 hover:bg-slate-800 text-slate-200"
        >
          <ChevronLeft className="w-4 h-4" />
        </button>

        <div className="flex items-center gap-2 min-w-0">
          <label className="relative flex items-center gap-2 px-3 py-1.5 rounded-xl bg-slate-800/60 border border-slate-700/80 cursor-pointer">
            <Calendar className="w-4 h-4 text-amber-400 shrink-0" />
            <span className="text-sm font-semibold capitalize truncate">
              {formatDatePtBr(selectedDate)}
            </span>
            <input
              type="date"
              value={selectedDate}
              onChange={(e) => {
                if (e.target.value) onSelectDate(e.target.value);
              }}
              className="absolute inset-0 opacity-0 cursor-pointer"
            />
          </label>

          {selectedDate !== todayIso && (
            <button
              type="button"
              onClick={() => onSelectDate(todayIso)}
              className="text-xs font-semibold px-2.5 py-1.5 rounded-lg bg-amber-500/15 text-amber-400 border border-amber-500/30"
            >
              Hoje
            </button>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setShowHistoryModal(true)}
            aria-label="Buscar e ver dias preenchidos"
            title="Buscar e ver dias preenchidos"
            className="p-2 rounded-xl bg-slate-800/80 hover:bg-slate-800 text-amber-400"
          >
            <Search className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => onSelectDate(addDaysIso(selectedDate, 1))}
            aria-label="Próximo dia"
            className="p-2 rounded-xl bg-slate-800/80 hover:bg-slate-800 text-slate-200"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Discreet Backup Reminder */}
      {showBackupReminder && (
        <div className="px-3 py-1.5 bg-amber-500/10 border-b border-amber-500/25 flex items-center justify-between gap-2 text-[11px]">
          <span className="text-amber-200 truncate">
            Lembrete: faça um backup local dos seus registros.
          </span>
          <div className="flex items-center gap-2 shrink-0">
            {onGoToBackup && (
              <button
                type="button"
                onClick={onGoToBackup}
                className="font-semibold text-amber-400 underline"
              >
                Backup
              </button>
            )}
            {onDismissBackupReminder && (
              <button
                type="button"
                onClick={onDismissBackupReminder}
                className="text-slate-400 hover:text-slate-200"
              >
                Agora não
              </button>
            )}
          </div>
        </div>
      )}

      {/* Quick Action Bar */}
      <div className="flex items-center justify-between px-3 py-2 bg-slate-950 border-b border-slate-900">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => insertTriggerAtCursor('@')}
            className="flex items-center gap-1 text-xs font-medium px-2.5 py-1 rounded-lg bg-amber-500/10 text-amber-300 border border-amber-500/25 active:bg-amber-500/20"
          >
            <Utensils className="w-3.5 h-3.5" />
            <span>@ Local</span>
          </button>
          <button
            type="button"
            onClick={() => insertTriggerAtCursor('#')}
            className="flex items-center gap-1 text-xs font-medium px-2.5 py-1 rounded-lg bg-sky-500/10 text-sky-300 border border-sky-500/25 active:bg-sky-500/20"
          >
            <Hash className="w-3.5 h-3.5" />
            <span>Cidade</span>
          </button>
          <label
            className={`flex items-center gap-1 text-xs font-medium px-2.5 py-1 rounded-lg border ${
              photos.length >= 3 || attachingPhotos
                ? 'bg-slate-900 text-slate-500 border-slate-800 cursor-not-allowed'
                : 'bg-emerald-500/10 text-emerald-300 border-emerald-500/25 active:bg-emerald-500/20 cursor-pointer'
            }`}
          >
            <Camera className="w-3.5 h-3.5" />
            <span>{attachingPhotos ? '...' : `Foto ${photos.length}/3`}</span>
            <input
              type="file"
              accept="image/*"
              multiple
              disabled={photos.length >= 3 || attachingPhotos}
              onChange={handlePhotoInputChange}
              className="hidden"
            />
          </label>
        </div>

        <span className="text-[11px] text-slate-500">
          {saveStatus === 'saving' ? 'Salvando...' : 'Salvo local'}
        </span>
      </div>

      {/* Quick Category Chips Bar */}
      <div className="flex items-center gap-1.5 px-3 py-1.5 bg-slate-950 border-b border-slate-900 overflow-x-auto">
        {QUICK_CATEGORIES.map((cat) => (
          <button
            key={cat.id}
            type="button"
            onClick={() => insertCategoryTag(cat.tag)}
            className="shrink-0 text-[11px] font-medium px-2.5 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 active:bg-slate-700 text-slate-300 border border-slate-800"
          >
            + {cat.label}
          </button>
        ))}
      </div>

      {/* Autocomplete Suggestions Strip (stays visible above keyboard) */}
      {suggestions.length > 0 && (
        <div className="px-3 py-2 bg-slate-900 border-b border-slate-800 flex items-center gap-1.5 overflow-x-auto">
          <Sparkles className="w-3.5 h-3.5 text-amber-400 shrink-0" />
          {suggestions.map((s) => (
            <button
              key={s.id}
              type="button"
              onMouseDown={(e) => {
                e.preventDefault();
                handleSelectSuggestion(s);
              }}
              className={`shrink-0 text-xs px-2.5 py-1 rounded-lg border transition-colors ${
                s.kind === 'create-place'
                  ? 'bg-emerald-500/15 border-emerald-500/35 text-emerald-300'
                  : s.kind === 'restaurant'
                    ? 'bg-amber-500/15 border-amber-500/30 text-amber-200'
                    : s.kind === 'city'
                      ? 'bg-sky-500/15 border-sky-500/30 text-sky-200'
                      : 'bg-slate-800 border-slate-700 text-slate-200'
              }`}
            >
              {s.label}
              {s.subtitle ? ` · ${s.subtitle}` : ''}
            </button>
          ))}
        </div>
      )}

      {/* Large Continuous Daily Text Box + Aprendizado do Dia */}
      <div className="flex-1 flex flex-col gap-2.5 p-3 min-h-0">
        <textarea
          ref={textareaRef}
          value={rawText}
          onChange={(e) => {
            onUpdateDayText(selectedDate, e.target.value);
            setCursorPos(e.target.selectionStart ?? e.target.value.length);
            setShowSuggestions(true);
          }}
          onClick={(e) => {
            setCursorPos(e.currentTarget.selectionStart ?? 0);
            setShowSuggestions(true);
          }}
          onKeyUp={(e) => {
            setCursorPos(e.currentTarget.selectionStart ?? 0);
          }}
          onBlur={() => {
            onUpdateDayText(selectedDate, rawText, true);
          }}
          placeholder={
            'Escreva seus tópicos do dia sem ordem fixa...\n\nCada linha vira um tópico separado para o Power BI.\nUse @ para locais e # para cidades.'
          }
          className="flex-1 w-full resize-none bg-slate-900/40 border border-slate-800/80 rounded-2xl p-3.5 text-base leading-relaxed text-slate-100 placeholder:text-slate-600 focus:outline-none focus:border-amber-500/60"
        />

        <div className="shrink-0 bg-amber-500/5 border border-amber-500/25 rounded-2xl p-2.5 space-y-1">
          <label className="flex items-center gap-1.5 text-[11px] font-semibold text-amber-300">
            <Lightbulb className="w-3.5 h-3.5" />
            <span>Aprendizado do Dia</span>
          </label>
          <textarea
            rows={2}
            value={learningOfTheDay}
            onChange={(e) => onUpdateLearning(selectedDate, e.target.value)}
            placeholder="Um aprendizado, insight ou fato marcante especial de hoje..."
            className="w-full resize-none bg-transparent text-sm leading-snug text-slate-100 placeholder:text-slate-500 focus:outline-none"
          />
        </div>

        {photos.length > 0 && (
          <div className="shrink-0 flex items-center gap-2 overflow-x-auto pt-0.5">
            {photos.map((photo) => (
              <div key={photo.id} className="relative shrink-0">
                <button
                  type="button"
                  onClick={() => setPreviewPhoto(photo)}
                  className="block w-14 h-14 rounded-xl overflow-hidden border border-slate-700"
                >
                  <img
                    src={photo.dataUrl}
                    alt="Foto do dia"
                    className="w-full h-full object-cover"
                  />
                </button>
                <button
                  type="button"
                  onClick={() => onDeletePhoto(selectedDate, photo.id)}
                  aria-label="Remover foto"
                  className="absolute -top-1.5 -right-1.5 w-5 h-5 rounded-full bg-slate-900 border border-slate-700 text-slate-300 hover:text-rose-400 flex items-center justify-center"
                >
                  <X className="w-3 h-3" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Topic & Linked Places Footer */}
      <div className="px-3 pb-2 flex items-center justify-between gap-2 text-xs text-slate-400">
        <span className="shrink-0 font-medium">
          {topics.length} {topics.length === 1 ? 'tópico' : 'tópicos'} no dia
        </span>
        {linkedPlaces.length > 0 && (
          <div className="flex items-center gap-1.5 overflow-x-auto">
            {linkedPlaces.map((p) => (
              <span
                key={p.id}
                className={`shrink-0 px-2 py-0.5 rounded-md text-[11px] ${
                  p.type === 'restaurant'
                    ? 'bg-amber-500/15 text-amber-300'
                    : 'bg-sky-500/15 text-sky-300'
                }`}
              >
                {p.type === 'restaurant' ? '@' : '#'}
                {p.name}
              </span>
            ))}
          </div>
        )}
      </div>

      {showHistoryModal && (
        <HistoryAndSearchModal
          vault={vault}
          selectedDate={selectedDate}
          onSelectDate={onSelectDate}
          onClose={() => setShowHistoryModal(false)}
        />
      )}

      {previewPhoto && (
        <div
          onClick={() => setPreviewPhoto(null)}
          className="fixed inset-0 z-50 bg-black/90 flex items-center justify-center p-4"
        >
          <button
            type="button"
            onClick={() => setPreviewPhoto(null)}
            className="absolute top-4 right-4 p-2 rounded-full bg-slate-800 text-slate-200"
          >
            <X className="w-5 h-5" />
          </button>
          <img
            src={previewPhoto.dataUrl}
            alt="Visualização da foto"
            className="max-w-full max-h-[85vh] rounded-xl object-contain"
          />
        </div>
      )}
    </div>
  );
}
