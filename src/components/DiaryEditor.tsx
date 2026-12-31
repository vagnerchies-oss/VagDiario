import { useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Sparkles,
  X,
} from 'lucide-react';
import type { DayEntry, DecryptedPhoto, Place, PlaceType, VaultData } from '../types/diary';
import { addDaysIso, formatDatePtBr, getTodayIso } from '../lib/dateUtils';
import { getActiveCategories } from '../lib/categories';
import { ALLOWED_IMAGE_MIME_TYPES, MAX_IMAGE_FILE_BYTES } from '../lib/imageCompression';
import { createPlaceTokenizer } from '../lib/topicParser';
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
  const [photoError, setPhotoError] = useState<string | null>(null);
  const [pendingDeletePhoto, setPendingDeletePhoto] = useState<DecryptedPhoto | null>(null);
  const activePreviewUrlsRef = useRef<string[]>([]);

  const revokePreviewUrls = (urls: string[]) => {
    for (const url of urls) {
      URL.revokeObjectURL(url);
    }
  };

  useEffect(() => {
    return () => {
      revokePreviewUrls(activePreviewUrlsRef.current);
      activePreviewUrlsRef.current = [];
    };
  }, []);

  const handlePhotoInputChange = (e: ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (files && files.length > 0) {
      setPhotoError(null);
      const remaining = Math.max(0, 3 - photos.length);
      const selected = Array.from(files).slice(0, remaining);
      const validFiles: File[] = [];
      for (const file of selected) {
        if (file.type && !ALLOWED_IMAGE_MIME_TYPES.has(file.type.toLowerCase())) {
          setPhotoError('Formato de imagem não suportado. Use JPEG, PNG, WebP ou HEIC.');
          continue;
        }
        if (file.size > MAX_IMAGE_FILE_BYTES) {
          setPhotoError('Cada foto deve ter no máximo 20 MB.');
          continue;
        }
        validFiles.push(file);
      }
      if (validFiles.length > 0) {
        revokePreviewUrls(activePreviewUrlsRef.current);
        const nextItems = validFiles.map((file) => ({
          file,
          previewUrl: URL.createObjectURL(file),
          tag: '',
          category: '',
          note: '',
        }));
        activePreviewUrlsRef.current = nextItems.map((item) => item.previewUrl);
        setPendingPhotos(nextItems);
      }
    }
    e.target.value = '';
  };

  const closePendingPhotos = () => {
    revokePreviewUrls(activePreviewUrlsRef.current);
    activePreviewUrlsRef.current = [];
    setPendingPhotos([]);
    setPhotoError(null);
  };

  const handleConfirmAttachPhotos = async () => {
    if (pendingPhotos.length === 0) return;
    setPhotoError(null);
    try {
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
    } catch (err) {
      setPhotoError(err instanceof Error ? err.message : 'Erro ao salvar foto(s).');
    }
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
      Object.values(vault.places).sort((a, b) => {
        const aTime = a.lastUsedAt ?? a.createdAt;
        const bTime = b.lastUsedAt ?? b.createdAt;
        return bTime.localeCompare(aTime) || a.name.localeCompare(b.name, 'pt-BR');
      }),
    [vault.places],
  );
  const placeTokenizer = useMemo(() => createPlaceTokenizer(vault.places), [vault.places]);
  const highlightedLines = useMemo(() => {
    if (!rawText) return [];
    return rawText.split('\n').map((line) => ({
      isTopic: line.trim().length > 0,
      segments: placeTokenizer.tokenize(line),
    }));
  }, [rawText, placeTokenizer]);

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
                    ? 'bg-violet-400/25 border-violet-400 text-violet-200'
                    : 'bg-sky-500/25 border-sky-400 text-sky-200'
                  : place.type === 'restaurant'
                    ? 'bg-violet-400/10 border-violet-400/30 text-violet-300'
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
    const needsSpaceBefore = pos > 0 && !/\s/.test(rawText[pos - 1]);
    const insertion = needsSpaceBefore ? ` ${tag} ` : `${tag} `;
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
      .filter((id) => Object.prototype.hasOwnProperty.call(vault.places, id))
      .map((id) => vault.places[id])
      .filter((p): p is Place => Boolean(p));
  }, [topics, vault.places]);

  return (
    <div className="flex flex-col h-full">
      {/* Date Navigation Bar */}
      <div className="flex items-center justify-between gap-2 px-4 pt-[max(0.75rem,env(safe-area-inset-top))] pb-3 bg-[#262830]/80 backdrop-blur-md border-b border-white/[0.08]">
        <button
          type="button"
          onClick={() => onSelectDate(addDaysIso(selectedDate, -1))}
          aria-label="Dia anterior"
          className="w-8 h-8 rounded-full border border-white/[0.10] bg-[#2f313a] hover:bg-[#383b46] active:scale-95 flex items-center justify-center text-zinc-200 transition"
        >
          <ChevronLeft className="w-4 h-4" />
        </button>

        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={() => setShowCalendarModal(true)}
            className="flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#2f313a] hover:bg-[#383b46] active:scale-95 border border-white/[0.10] cursor-pointer transition"
          >
            <span className="w-2 h-2 rounded-full bg-violet-400 shrink-0" />
            <span className="text-xs font-semibold capitalize truncate text-zinc-100">
              {formatDatePtBr(selectedDate)}
            </span>
          </button>

          {selectedDate !== todayIso && (
            <button
              type="button"
              onClick={() => onSelectDate(todayIso)}
              className="text-xs font-semibold px-2.5 py-1 rounded-full bg-violet-400/15 text-violet-300 border border-violet-400/30 active:scale-95 transition"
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
            className="w-8 h-8 rounded-full border border-white/[0.10] bg-[#2f313a] hover:bg-[#383b46] active:scale-95 flex items-center justify-center text-xs transition"
          >
            🔍
          </button>
          <button
            type="button"
            onClick={() => onSelectDate(addDaysIso(selectedDate, 1))}
            aria-label="Próximo dia"
            className="w-8 h-8 rounded-full border border-white/[0.10] bg-[#2f313a] hover:bg-[#383b46] active:scale-95 flex items-center justify-center text-zinc-200 transition"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Discreet Backup Reminder */}
      {showBackupReminder && (
        <div className="px-4 py-1.5 bg-violet-400/10 border-b border-violet-400/25 flex items-center justify-between gap-2 text-[11px]">
          <span className="text-violet-200 truncate">
            Lembrete: faça um backup local dos seus registros.
          </span>
          <div className="flex items-center gap-2 shrink-0">
            {onGoToBackup && (
              <button
                type="button"
                onClick={onGoToBackup}
                className="font-semibold text-violet-300 underline"
              >
                Backup
              </button>
            )}
            {onDismissBackupReminder && (
              <button
                type="button"
                onClick={onDismissBackupReminder}
                className="text-zinc-400 hover:text-zinc-200"
              >
                Agora não
              </button>
            )}
          </div>
        </div>
      )}

      {/* Quick Action Bar */}
      <div className="flex items-center justify-between px-4 py-2.5 bg-[#1e1f26] border-b border-white/[0.06]">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => insertTriggerAtCursor('@')}
            className="flex items-center gap-1 text-xs font-medium px-3 py-1 rounded-full bg-violet-500/10 text-violet-300 border border-violet-400/70 active:scale-95 transition"
          >
            <span>@ Local</span>
          </button>
          <label
            className={`flex items-center gap-1.5 text-xs font-medium px-3 py-1 rounded-full border transition ${
              photos.length >= 3 || attachingPhotos
                ? 'bg-[#262830] text-zinc-500 border-white/[0.06] cursor-not-allowed'
                : 'bg-[#2f313a] text-zinc-200 border-white/[0.12] active:scale-95 cursor-pointer'
            }`}
          >
            <span>📷</span>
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
          className={`text-xs font-medium ${
            saveStatus === 'saving' ? 'text-violet-300' : 'text-emerald-400'
          }`}
        >
          ● {saveStatus === 'saving' ? 'Salvando...' : 'Salvo'}
        </span>
      </div>

      {/* Quick Category Chips Bar */}
      <div className="flex items-center gap-1.5 px-4 py-2 bg-[#1e1f26] border-b border-white/[0.06] overflow-x-auto no-scrollbar">
        {activeCategories.map((cat) => (
          <button
            key={cat.id}
            type="button"
            onClick={() => insertCategoryTag(cat.tag)}
            className="shrink-0 text-xs font-medium px-3 py-1 rounded-full bg-[#2f313a] hover:bg-[#383b46] active:scale-95 text-zinc-200 border border-white/[0.10] transition"
          >
            + {cat.label}
          </button>
        ))}
      </div>

      {/* Autocomplete Suggestions Strip (stays visible above keyboard) */}
      {suggestions.length > 0 && (
        <div className="px-4 py-2 bg-[#262830]/90 backdrop-blur-md border-b border-white/[0.08] flex items-center gap-1.5 overflow-x-auto no-scrollbar">
          <Sparkles className="w-3.5 h-3.5 text-violet-300 shrink-0" />
          {suggestions.map((s) => (
            <button
              key={s.id}
              type="button"
              onMouseDown={(e) => {
                e.preventDefault();
                handleSelectSuggestion(s);
              }}
              className={`shrink-0 text-xs px-2.5 py-1 rounded-full border transition-colors ${
                s.kind === 'create-place'
                  ? 'bg-emerald-500/15 border-emerald-500/35 text-emerald-300'
                  : s.kind === 'restaurant'
                    ? 'bg-violet-400/15 border-violet-400/35 text-violet-200'
                    : s.kind === 'city'
                      ? 'bg-sky-500/15 border-sky-500/30 text-sky-200'
                      : 'bg-[#2f313a] border-white/[0.10] text-zinc-200'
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
        <div className="relative flex-1 min-h-0 rounded-3xl bg-[#262830]/60 border border-white/[0.10] focus-within:border-violet-400/50 overflow-hidden transition-colors">
          <div
            ref={backdropRef}
            aria-hidden="true"
            className="absolute inset-0 pl-7 pr-3.5 py-3.5 text-base leading-7 whitespace-pre-wrap break-words overflow-y-auto pointer-events-none text-zinc-100"
          >
            {highlightedLines.map((line, lineIdx) => (
              <div key={lineIdx} className="relative min-h-7">
                {line.isTopic && (
                  <span className="absolute -left-4 top-0 leading-7 text-violet-400 font-bold select-none">
                    •
                  </span>
                )}
                {line.segments.length > 0 ? (
                  line.segments.map((seg, segIdx) =>
                    seg.kind === 'restaurant' ? (
                      <span
                        key={segIdx}
                        className="rounded-sm ring-1 ring-violet-400/75 bg-violet-500/15 text-violet-200"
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
              'Escreva seus tópicos do dia sem ordem fixa...\n\n\nCrie categorias e use @ para locais.'
            }
            className="relative w-full h-full resize-none bg-transparent pl-7 pr-3.5 py-3.5 text-base leading-7 text-transparent caret-zinc-100 placeholder:text-zinc-500 focus:outline-none selection:bg-violet-500/30"
          />
        </div>

        <div className="shrink-0 bg-[#262830]/75 border border-white/[0.14] rounded-2xl p-3.5 space-y-1">
          <label className="flex items-center gap-1.5 text-xs font-semibold text-violet-300">
            <span>💡</span>
            <span>Aprendizado do Dia</span>
          </label>
          <textarea
            rows={2}
            value={learningOfTheDay}
            onChange={(e) => onUpdateLearning(selectedDate, e.target.value)}
            placeholder="Um aprendizado, insight ou fato marcante especial de hoje..."
            className="w-full resize-none bg-transparent text-sm leading-snug text-zinc-100 placeholder:text-zinc-500 focus:outline-none"
          />
        </div>

        {photoError && pendingPhotos.length === 0 && (
          <p className="shrink-0 text-xs text-rose-400 px-1">{photoError}</p>
        )}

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
                  className="relative block w-14 h-14 rounded-2xl overflow-hidden border border-white/[0.12]"
                >
                  <img
                    src={photo.dataUrl}
                    alt={photo.note || 'Foto do dia'}
                    className="w-full h-full object-cover"
                  />
                  {(photo.tag || photo.category || photo.note) && (
                    <span className="absolute bottom-0 inset-x-0 bg-black/75 text-[9px] text-violet-300 px-1 truncate text-center">
                      {photo.tag || photo.category || photo.note}
                    </span>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => setPendingDeletePhoto(photo)}
                  aria-label="Remover foto"
                  className="absolute -top-1.5 -right-1.5 w-5 h-5 rounded-full bg-[#262830] border border-white/[0.14] text-zinc-300 hover:text-rose-400 flex items-center justify-center"
                >
                  <X className="w-3 h-3" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Topic & Linked Places Footer */}
      <div className="px-4 pb-2 flex items-center justify-between gap-2 text-xs text-zinc-400">
        <span className="shrink-0 font-medium">
          {topics.length} {topics.length === 1 ? 'tópico' : 'tópicos'} no dia
        </span>
        {linkedPlaces.length > 0 && (
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
            {linkedPlaces.map((p) => (
              <span
                key={p.id}
                className={`shrink-0 px-2 py-0.5 rounded-full text-[11px] ${
                  p.type === 'restaurant'
                    ? 'bg-violet-400/15 text-violet-300'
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
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="w-full max-w-md bg-[#262830] border border-white/[0.10] rounded-t-3xl sm:rounded-3xl p-4 max-h-[88vh] flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-zinc-100">
                Anexar {pendingPhotos.length} {pendingPhotos.length === 1 ? 'foto' : 'fotos'}
              </h2>
              <button
                type="button"
                onClick={closePendingPhotos}
                className="p-1.5 rounded-full text-zinc-400 hover:text-zinc-100 hover:bg-[#2f313a]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto space-y-3 pr-0.5">
              {pendingPhotos.map((item, idx) => (
                <div
                  key={item.previewUrl}
                  className="bg-[#1e1f26] border border-white/[0.08] rounded-2xl p-3 space-y-2.5"
                >
                  <div className="flex items-start gap-3">
                    <img
                      src={item.previewUrl}
                      alt={`Prévia ${idx + 1}`}
                      className="w-16 h-16 rounded-xl object-cover shrink-0 border border-white/[0.10]"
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
                        className="w-full rounded-xl bg-[#262830] border border-white/[0.10] px-2.5 py-1.5 text-xs text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-violet-400"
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
                        className="w-full rounded-xl bg-[#262830] border border-white/[0.10] px-2.5 py-1.5 text-xs text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-violet-400"
                      />
                    </div>
                  </div>
                  {renderPlaceTagPicker(item.tag, (newTag) =>
                    setPendingPhotos((prev) =>
                      prev.map((p, i) => (i === idx ? { ...p, tag: newTag } : p)),
                    ),
                  )}
                  <div className="space-y-1">
                    <span className="block text-[10px] text-zinc-400">Categoria (opcional)</span>
                    <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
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
                            className={`shrink-0 text-[10px] px-2.5 py-0.5 rounded-full border ${
                              active
                                ? 'bg-violet-400/20 border-violet-400 text-violet-200'
                                : 'bg-[#2f313a] border-white/[0.08] text-zinc-300'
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

            {photoError && <p className="text-xs text-rose-400">{photoError}</p>}

            <div className="flex gap-2 pt-1">
              <button
                type="button"
                onClick={closePendingPhotos}
                className="flex-1 py-2.5 rounded-2xl bg-[#2f313a] border border-white/[0.10] text-zinc-200 text-xs font-medium"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={attachingPhotos}
                onClick={handleConfirmAttachPhotos}
                className="flex-1 py-2.5 rounded-2xl bg-violet-400 hover:bg-violet-300 text-[#1e1f26] text-xs font-semibold disabled:opacity-50"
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
            className="absolute top-4 right-4 p-2 rounded-full bg-[#2f313a] text-zinc-200"
          >
            <X className="w-5 h-5" />
          </button>
          <img
            src={previewPhoto.dataUrl}
            alt={previewPhoto.note || 'Visualização da foto'}
            onClick={(e) => e.stopPropagation()}
            className="max-w-full max-h-[62vh] rounded-2xl object-contain"
          />
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md bg-[#262830] border border-white/[0.10] rounded-3xl p-3.5 space-y-2"
          >
            <input
              type="text"
              value={editPhotoTag}
              onChange={(e) => setEditPhotoTag(e.target.value)}
              placeholder="TAG de @Local (opcional)"
              className="w-full rounded-xl bg-[#1e1f26] border border-white/[0.10] px-3 py-1.5 text-xs text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-violet-400"
            />
            {renderPlaceTagPicker(editPhotoTag, setEditPhotoTag)}
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
              {activeCategories.map((cat) => {
                const active = editPhotoCategory === cat.label;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setEditPhotoCategory(active ? '' : cat.label)}
                    className={`shrink-0 text-[10px] px-2.5 py-0.5 rounded-full border ${
                      active
                        ? 'bg-violet-400/20 border-violet-400 text-violet-200'
                        : 'bg-[#2f313a] border-white/[0.08] text-zinc-300'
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
              className="w-full rounded-xl bg-[#1e1f26] border border-white/[0.10] px-3 py-1.5 text-xs text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-violet-400"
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
              className="w-full py-2.5 rounded-2xl bg-violet-400 hover:bg-violet-300 text-[#1e1f26] text-xs font-semibold"
            >
              Salvar Foto
            </button>
          </div>
        </div>
      )}

      {pendingDeletePhoto && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="w-full max-w-sm bg-[#262830] border border-white/[0.10] rounded-t-3xl sm:rounded-3xl p-5 space-y-4">
            <div className="flex items-center gap-3">
              <img
                src={pendingDeletePhoto.dataUrl}
                alt={pendingDeletePhoto.note || 'Foto selecionada'}
                className="w-14 h-14 rounded-2xl object-cover border border-white/[0.12] shrink-0"
              />
              <div>
                <h3 className="text-sm font-bold text-zinc-100">Excluir foto do diário?</h3>
                <p className="text-xs text-zinc-400 mt-0.5">
                  Essa ação remove a foto permanentemente deste dia.
                </p>
              </div>
            </div>

            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setPendingDeletePhoto(null)}
                className="flex-1 py-2.5 rounded-2xl bg-[#2f313a] border border-white/[0.10] text-zinc-200 text-xs font-medium active:scale-95 transition"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={async () => {
                  const target = pendingDeletePhoto;
                  setPendingDeletePhoto(null);
                  await onDeletePhoto(selectedDate, target.id);
                }}
                className="flex-1 py-2.5 rounded-2xl bg-rose-500 hover:bg-rose-400 text-white text-xs font-semibold active:scale-95 transition"
              >
                Confirmar exclusão
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
