import { useMemo, useRef, useState, type ChangeEvent } from 'react';
import {
  Camera,
  ChevronLeft,
  ChevronRight,
  Lightbulb,
  MapPin,
  Search,
  Sparkles,
  X,
} from 'lucide-react';
import type { DayEntry, DecryptedPhoto, Place, PlaceType, VaultData } from '../types/diary';
import { addDaysIso, formatDatePtBr, getTodayIso } from '../lib/dateUtils';
import { getActiveCategories } from '../lib/categories';
import { tokenizeTextWithPlaces } from '../lib/topicParser';
import { HistoryAndSearchModal } from './HistoryAndSearchModal';
import { CalendarModal } from './CalendarModal';
import {
  buildPhraseFrequencyMap,
  detectAutocompleteContext,
  getAutocompleteSuggestions,
  type AutocompleteSuggestion,
} from '../lib/autocomplete';

interface PendingPhotoItem {
  file: File;
  previewUrl: string;
  tag: string;
  category: string;
  note: string;
}

interface DiaryEditorProps {
  vault: VaultData;
  selectedDate: string;
  onSelectDate: (date: string) => void;
  onUpdateDayText: (date: string, rawText: string, finalizePlaces?: boolean) => void;
  onUpdateLearning: (date: string, learningOfTheDay: string) => void;
  onOpenNewPlace: (type: PlaceType, initialName: string, onCreatedInsert: (symbolName: string) => void) => void;
  photos: DecryptedPhoto[];
  onAttachPhotos: (
    date: string,
    items: Array<{ file: File; note?: string; tag?: string; category?: string }>,
  ) => Promise<void>;
  onUpdatePhotoMeta: (
    photoId: string,
    note: string,
    tag: string,
    category: string,
  ) => Promise<void>;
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
  onUpdatePhotoMeta,
  onDeletePhoto,
  attachingPhotos = false,
  saveStatus,
  showBackupReminder = false,
  onGoToBackup,
  onDismissBackupReminder,
}: DiaryEditorProps) {
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const backdropRef = useRef<HTMLDivElement | null>(null);
  const [cursorPos, setCursorPos] = useState(0);
  const [showSuggestions, setShowSuggestions] = useState(true);
  const [showHistoryModal, setShowHistoryModal] = useState(false);
  const [showCalendarModal, setShowCalendarModal] = useState(false);
  const [previewPhoto, setPreviewPhoto] = useState<DecryptedPhoto | null>(null);
  const [editPhotoTag, setEditPhotoTag] = useState('');
  const [editPhotoCategory, setEditPhotoCategory] = useState('');
  const [editPhotoNote, setEditPhotoNote] = useState('');
  const [pendingPhotos, setPendingPhotos] = useState<PendingPhotoItem[]>([]);

  const handlePhotoInputChange = (e: ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (files && files.length > 0) {
      const remaining = Math.max(0, 3 - photos.length);
      const selected = Array.from(files).slice(0, remaining);
      setPendingPhotos(
        selected.map((file) => ({
          file,
          previewUrl: URL.createObjectURL(file),
          tag: '',
          category: '',
          note: '',
        })),
      );
    }
    e.target.value = '';
  };

  const closePendingPhotos = () => {
    pendingPhotos.forEach((p) => URL.revokeObjectURL(p.previewUrl));
    setPendingPhotos([]);
  };

  const handleConfirmAttachPhotos = async () => {
    if (pendingPhotos.length === 0) return;
    await onAttachPhotos(
      selectedDate,
      pendingPhotos.map((p) => ({
        file: p.file,
        note: p.note,
        tag: p.tag,
        category: p.category,
      })),
    );
    closePendingPhotos();
  };

  const dayEntry: DayEntry | undefined = vault.days[selectedDate];
  const rawText = dayEntry?.rawText ?? '';
  const learningOfTheDay = dayEntry?.learningOfTheDay ?? '';
  const topics = dayEntry?.topics ?? [];
  const todayIso = getTodayIso();

  const phraseFreq = useMemo(() => buildPhraseFrequencyMap(vault.days), [vault.days]);
  const activeCategories = useMemo(() => getActiveCategories(vault), [vault]);
  const sortedPlaces = useMemo(
    () =>
      Object.values(vault.places).sort((a, b) =>
        a.name.localeCompare(b.name, 'pt-BR'),
      ),
    [vault.places],
  );
  const highlightedLines = useMemo(() => {
    if (!rawText) return [];
    return rawText.split('\n').map((line) => ({
      isTopic: line.trim().length > 0,
      segments: tokenizeTextWithPlaces(line, vault.places),
    }));
  }, [rawText, vault.places]);

  const renderPlaceTagPicker = (currentTag: string, onSelectTag: (tag: string) => void) => {
    const cleanQuery = currentTag.replace(/^[@#]/, '').trim().toLowerCase();
    const filtered = sortedPlaces.filter(
      (p) => !cleanQuery || p.name.toLowerCase().includes(cleanQuery),
    );

    return (
      <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
        {filtered.map((place) => {
          const symbol = place.type === 'restaurant' ? '@' : '#';
          const formatted = `${symbol}${place.name}`;
          const active = currentTag.trim().toLowerCase() === formatted.toLowerCase();
          return (
            <button
              key={place.id}
              type="button"
              onClick={() => onSelectTag(formatted)}
              className={`shrink-0 text-[10px] px-2 py-0.5 rounded-md border ${
                active
                  ? place.type === 'restaurant'
                    ? 'bg-amber-500/25 border-amber-400 text-amber-200'
                    : 'bg-sky-500/25 border-sky-400 text-sky-200'
                  : place.type === 'restaurant'
                    ? 'bg-amber-500/10 border-amber-500/30 text-amber-300'
                    : 'bg-sky-500/10 border-sky-500/30 text-sky-300'
              }`}
            >
              {formatted}
            </button>
          );
        })}
        <button
          type="button"
          onClick={() =>
            onOpenNewPlace('restaurant', cleanQuery, (formattedTag) => {
              onSelectTag(formattedTag);
            })
          }
          className="shrink-0 text-[10px] px-2 py-0.5 rounded-md border border-emerald-500/35 bg-emerald-500/15 text-emerald-300"
        >
          + @Local
        </button>
      </div>
    );
  };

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
      <div className="flex items-center justify-between gap-2 px-4 pt-[max(0.75rem,env(safe-area-inset-top))] pb-3 bg-slate-900/50 backdrop-blur-md border-b border-white/[0.07]">
        <button
          type="button"
          onClick={() => onSelectDate(addDaysIso(selectedDate, -1))}
          aria-label="Dia anterior"
          className="w-8 h-8 rounded-full border border-white/[0.09] bg-white/[0.04] hover:bg-white/[0.08] active:scale-95 flex items-center justify-center text-slate-200 transition"
        >
          <ChevronLeft className="w-4 h-4" />
        </button>

        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={() => setShowCalendarModal(true)}
            className="flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-slate-900/80 hover:bg-slate-800/80 active:scale-95 border border-white/[0.09] cursor-pointer transition"
          >
            <span className="w-2 h-2 rounded-full bg-amber-400 shrink-0" />
            <span className="text-xs font-semibold capitalize truncate">
              {formatDatePtBr(selectedDate)}
            </span>
          </button>

          {selectedDate !== todayIso && (
            <button
              type="button"
              onClick={() => onSelectDate(todayIso)}
              className="text-xs font-semibold px-2.5 py-1 rounded-full bg-amber-500/15 text-amber-400 border border-amber-500/25 active:scale-95 transition"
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
            className="w-8 h-8 rounded-full border border-white/[0.09] bg-white/[0.04] hover:bg-white/[0.08] active:scale-95 flex items-center justify-center text-amber-400 transition"
          >
            <Search className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => onSelectDate(addDaysIso(selectedDate, 1))}
            aria-label="Próximo dia"
            className="w-8 h-8 rounded-full border border-white/[0.09] bg-white/[0.04] hover:bg-white/[0.08] active:scale-95 flex items-center justify-center text-slate-200 transition"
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
      <div className="flex items-center justify-between px-4 py-2.5 bg-slate-950 border-b border-white/[0.05]">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => insertTriggerAtCursor('@')}
            className="flex items-center gap-1 text-xs font-medium px-3 py-1 rounded-full bg-amber-500/15 text-amber-300 border border-amber-500/30 active:scale-95 transition"
          >
            <MapPin className="w-3.5 h-3.5" />
            <span>@ Local</span>
          </button>
          <label
            className={`flex items-center gap-1 text-xs font-medium px-3 py-1 rounded-full border transition ${
              photos.length >= 3 || attachingPhotos
                ? 'bg-white/[0.03] text-slate-500 border-white/[0.06] cursor-not-allowed'
                : 'bg-white/[0.05] text-slate-200 border-white/[0.09] active:scale-95 cursor-pointer'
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

        <span
          className={`text-[11px] font-medium ${
            saveStatus === 'saving' ? 'text-amber-400' : 'text-emerald-400'
          }`}
        >
          ● {saveStatus === 'saving' ? 'Salvando...' : 'Salvo'}
        </span>
      </div>

      {/* Quick Category Chips Bar */}
      <div className="flex items-center gap-1.5 px-4 py-2 bg-slate-950 border-b border-white/[0.05] overflow-x-auto no-scrollbar">
        {activeCategories.map((cat) => (
          <button
            key={cat.id}
            type="button"
            onClick={() => insertCategoryTag(cat.tag)}
            className="shrink-0 text-[11px] font-medium px-2.5 py-1 rounded-full bg-white/[0.04] hover:bg-white/[0.08] active:scale-95 text-slate-300 border border-white/[0.06] transition"
          >
            + {cat.label}
          </button>
        ))}
      </div>

      {/* Autocomplete Suggestions Strip (stays visible above keyboard) */}
      {suggestions.length > 0 && (
        <div className="px-3 py-2 bg-slate-900/90 backdrop-blur-md border-b border-white/[0.06] flex items-center gap-1.5 overflow-x-auto no-scrollbar">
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
      <div className="flex-1 flex flex-col gap-3 p-4 min-h-0">
        <div className="relative flex-1 min-h-0 rounded-3xl bg-slate-900/40 border border-white/[0.08] focus-within:border-amber-500/45 overflow-hidden transition-colors">
          <div
            ref={backdropRef}
            aria-hidden="true"
            className="absolute inset-0 pl-7 pr-3.5 py-3.5 text-base leading-7 whitespace-pre-wrap break-words overflow-y-auto pointer-events-none text-slate-100"
          >
            {highlightedLines.map((line, lineIdx) => (
              <div key={lineIdx} className="relative min-h-7">
                {line.isTopic && (
                  <span className="absolute -left-4 top-0 leading-7 text-amber-400 font-bold select-none">
                    •
                  </span>
                )}
                {line.segments.length > 0 ? (
                  line.segments.map((seg, segIdx) =>
                    seg.kind === 'restaurant' ? (
                      <span
                        key={segIdx}
                        className="rounded-sm ring-1 ring-amber-400/75 bg-amber-500/15 text-amber-200"
                      >
                        {seg.text}
                      </span>
                    ) : seg.kind === 'city' ? (
                      <span
                        key={segIdx}
                        className="rounded-sm ring-1 ring-sky-400/75 bg-sky-500/15 text-sky-200"
                      >
                        {seg.text}
                      </span>
                    ) : (
                      <span key={segIdx}>{seg.text}</span>
                    ),
                  )
                ) : (
                  <span>{'\u200B'}</span>
                )}
              </div>
            ))}
          </div>
          <textarea
            ref={textareaRef}
            value={rawText}
            onScroll={(e) => {
              if (backdropRef.current) {
                backdropRef.current.scrollTop = e.currentTarget.scrollTop;
              }
            }}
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
            placeholder={
              'Escreva seus tópicos do dia sem ordem fixa...\n\nCada linha vira um tópico separado para o Power BI.\nUse @ para locais.'
            }
            className="relative w-full h-full resize-none bg-transparent pl-7 pr-3.5 py-3.5 text-base leading-7 text-transparent caret-slate-100 placeholder:text-slate-600 focus:outline-none selection:bg-amber-500/30"
          />
        </div>

        <div className="shrink-0 bg-amber-500/10 border border-amber-500/25 rounded-2xl p-3.5 space-y-1">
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
                  onClick={() => {
                    setPreviewPhoto(photo);
                    setEditPhotoTag(photo.tag ?? '');
                    setEditPhotoCategory(photo.category ?? '');
                    setEditPhotoNote(photo.note ?? '');
                  }}
                  className="relative block w-14 h-14 rounded-xl overflow-hidden border border-slate-700"
                >
                  <img
                    src={photo.dataUrl}
                    alt={photo.note || 'Foto do dia'}
                    className="w-full h-full object-cover"
                  />
                  {(photo.tag || photo.category || photo.note) && (
                    <span className="absolute bottom-0 inset-x-0 bg-black/75 text-[9px] text-amber-300 px-1 truncate text-center">
                      {photo.tag || photo.category || photo.note}
                    </span>
                  )}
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

      {showCalendarModal && (
        <CalendarModal
          vault={vault}
          selectedDate={selectedDate}
          title="Calendário do Diário"
          onSelectDate={onSelectDate}
          onClose={() => setShowCalendarModal(false)}
        />
      )}

      {pendingPhotos.length > 0 && (
        <div className="fixed inset-0 z-50 bg-black/80 flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="w-full max-w-md bg-slate-900 border border-slate-800 rounded-t-2xl sm:rounded-2xl p-4 max-h-[88vh] flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-slate-100">
                Anexar {pendingPhotos.length} {pendingPhotos.length === 1 ? 'foto' : 'fotos'}
              </h2>
              <button
                type="button"
                onClick={closePendingPhotos}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto space-y-3 pr-0.5">
              {pendingPhotos.map((item, idx) => (
                <div
                  key={item.previewUrl}
                  className="bg-slate-950 border border-slate-800 rounded-xl p-3 space-y-2.5"
                >
                  <div className="flex items-start gap-3">
                    <img
                      src={item.previewUrl}
                      alt={`Prévia ${idx + 1}`}
                      className="w-16 h-16 rounded-lg object-cover shrink-0 border border-slate-700"
                    />
                    <div className="flex-1 space-y-2">
                      <input
                        type="text"
                        value={item.tag}
                        onChange={(e) =>
                          setPendingPhotos((prev) =>
                            prev.map((p, i) => (i === idx ? { ...p, tag: e.target.value } : p)),
                          )
                        }
                        placeholder="TAG de @Local (opcional)"
                        className="w-full rounded-lg bg-slate-900 border border-slate-700 px-2.5 py-1.5 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-amber-500"
                      />
                      <input
                        type="text"
                        value={item.note}
                        onChange={(e) =>
                          setPendingPhotos((prev) =>
                            prev.map((p, i) => (i === idx ? { ...p, note: e.target.value } : p)),
                          )
                        }
                        placeholder="Observação opcional sobre a foto..."
                        className="w-full rounded-lg bg-slate-900 border border-slate-700 px-2.5 py-1.5 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-amber-500"
                      />
                    </div>
                  </div>
                  {renderPlaceTagPicker(item.tag, (newTag) =>
                    setPendingPhotos((prev) =>
                      prev.map((p, i) => (i === idx ? { ...p, tag: newTag } : p)),
                    ),
                  )}
                  <div className="space-y-1">
                    <span className="block text-[10px] text-slate-400">Categoria (opcional)</span>
                    <div className="flex items-center gap-1.5 overflow-x-auto">
                      {activeCategories.map((cat) => {
                        const active = item.category === cat.label;
                        return (
                          <button
                            key={cat.id}
                            type="button"
                            onClick={() =>
                              setPendingPhotos((prev) =>
                                prev.map((p, i) =>
                                  i === idx
                                    ? { ...p, category: active ? '' : cat.label }
                                    : p,
                                ),
                              )
                            }
                            className={`shrink-0 text-[10px] px-2 py-0.5 rounded-md border ${
                              active
                                ? 'bg-amber-500/20 border-amber-500 text-amber-300'
                                : 'bg-slate-900 border-slate-800 text-slate-400'
                            }`}
                          >
                            {cat.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              ))}
            </div>

            <div className="flex gap-2 pt-1">
              <button
                type="button"
                onClick={closePendingPhotos}
                className="flex-1 py-2.5 rounded-xl bg-slate-800 text-slate-300 text-xs font-medium"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={attachingPhotos}
                onClick={handleConfirmAttachPhotos}
                className="flex-1 py-2.5 rounded-xl bg-emerald-500 text-slate-950 text-xs font-semibold disabled:opacity-50"
              >
                {attachingPhotos ? 'Salvando...' : 'Salvar foto(s)'}
              </button>
            </div>
          </div>
        </div>
      )}

      {previewPhoto && (
        <div
          onClick={() => setPreviewPhoto(null)}
          className="fixed inset-0 z-50 bg-black/90 flex flex-col items-center justify-center p-4 gap-3"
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
            alt={previewPhoto.note || 'Visualização da foto'}
            onClick={(e) => e.stopPropagation()}
            className="max-w-full max-h-[62vh] rounded-xl object-contain"
          />
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md bg-slate-900 border border-slate-800 rounded-2xl p-3 space-y-2"
          >
            <input
              type="text"
              value={editPhotoTag}
              onChange={(e) => setEditPhotoTag(e.target.value)}
              placeholder="TAG de @Local (opcional)"
              className="w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-1.5 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-amber-500"
            />
            {renderPlaceTagPicker(editPhotoTag, setEditPhotoTag)}
            <div className="flex items-center gap-1.5 overflow-x-auto">
              {activeCategories.map((cat) => {
                const active = editPhotoCategory === cat.label;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setEditPhotoCategory(active ? '' : cat.label)}
                    className={`shrink-0 text-[10px] px-2 py-0.5 rounded-md border ${
                      active
                        ? 'bg-amber-500/20 border-amber-500 text-amber-300'
                        : 'bg-slate-950 border-slate-800 text-slate-400'
                    }`}
                  >
                    {cat.label}
                  </button>
                );
              })}
            </div>
            <input
              type="text"
              value={editPhotoNote}
              onChange={(e) => setEditPhotoNote(e.target.value)}
              placeholder="Observação da foto (opcional)"
              className="w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-1.5 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-amber-500"
            />
            <button
              type="button"
              onClick={async () => {
                await onUpdatePhotoMeta(
                  previewPhoto.id,
                  editPhotoNote,
                  editPhotoTag,
                  editPhotoCategory,
                );
                setPreviewPhoto(null);
              }}
              className="w-full py-2 rounded-xl bg-amber-500 text-slate-950 text-xs font-semibold"
            >
              Salvar Foto
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
