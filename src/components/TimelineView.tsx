import { useEffect, useMemo, useState } from 'react';
import {
  Award,
  Calendar,
  Edit3,
  History,
  Search,
  Sparkles,
  X,
} from 'lucide-react';
import type { DecryptedPhoto, VaultData } from '../types/diary';
import { formatDatePtBr, getTodayIso } from '../lib/dateUtils';
import { loadEncryptedPhotosByIds } from '../lib/storage';
import {
  computeTimelineMetrics,
  filterTimelineDays,
  getTimelineMemoryHighlights,
  type TimelineMetric,
} from '../lib/timeline';
import { CalendarModal } from './CalendarModal';

interface TimelineViewProps {
  vault: VaultData;
  cryptoKey: CryptoKey;
  onOpenDate: (date: string) => void;
}

const PAGE_SIZE = 15;

export function TimelineView({ vault, cryptoKey, onOpenDate }: TimelineViewProps) {
  const [query, setQuery] = useState('');
  const [showDateRange, setShowDateRange] = useState(false);
  const [calendarTarget, setCalendarTarget] = useState<'from' | 'to' | null>(null);
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [onlyWithPhotos, setOnlyWithPhotos] = useState(true);
  const [onlyWithLearning, setOnlyWithLearning] = useState(true);
  const [onlyWithCategory, setOnlyWithCategory] = useState(false);
  const [selectedCategory, setSelectedCategory] = useState<string | undefined>(undefined);
  const [selectedPlaceId, setSelectedPlaceId] = useState<string | undefined>(undefined);
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);

  const [photosById, setPhotosById] = useState<Record<string, DecryptedPhoto>>({});
  const [attemptedPhotoIds, setAttemptedPhotoIds] = useState<Set<string>>(() => new Set());
  const [lightboxPhoto, setLightboxPhoto] = useState<DecryptedPhoto | null>(null);

  // All recorded days used for automatic metrics across the period
  const allDaysInPeriod = useMemo(
    () =>
      filterTimelineDays(vault, {
        query,
        dateFrom: dateFrom || undefined,
        dateTo: dateTo || undefined,
      }),
    [vault, query, dateFrom, dateTo],
  );

  const metrics = useMemo(
    () => computeTimelineMetrics(allDaysInPeriod, vault.places, 12),
    [allDaysInPeriod, vault.places],
  );

  const memories = useMemo(
    () => getTimelineMemoryHighlights(vault, getTodayIso()),
    [vault],
  );

  // Timeline feed shows days with Photos and/or Aprendizado do Dia by default;
  // when filtering by category, include days with matching category topics too.
  const filteredDays = useMemo(
    () =>
      filterTimelineDays(
        vault,
        {
          query,
          dateFrom: dateFrom || undefined,
          dateTo: dateTo || undefined,
          onlyWithPhotos,
          onlyWithLearning,
          onlyWithCategory,
          category: selectedCategory,
          placeId: selectedPlaceId,
        },
        !onlyWithCategory && !selectedCategory,
      ),
    [
      vault,
      query,
      dateFrom,
      dateTo,
      onlyWithPhotos,
      onlyWithLearning,
      onlyWithCategory,
      selectedCategory,
      selectedPlaceId,
    ],
  );

  const visibleDays = useMemo(
    () => filteredDays.slice(0, visibleCount),
    [filteredDays, visibleCount],
  );

  const totalPhotosInPeriod = useMemo(
    () => filteredDays.reduce((sum, day) => sum + (day.photoIds?.length ?? 0), 0),
    [filteredDays],
  );

  // Lazy-load encrypted photos only for currently visible timeline cards
  useEffect(() => {
    const missingIds: string[] = [];
    for (const day of visibleDays) {
      for (const id of day.photoIds ?? []) {
        if (!Object.prototype.hasOwnProperty.call(photosById, id) && !attemptedPhotoIds.has(id)) {
          missingIds.push(id);
        }
      }
    }

    if (missingIds.length === 0) return;

    let cancelled = false;
    loadEncryptedPhotosByIds(cryptoKey, missingIds)
      .then((loaded) => {
        if (cancelled) return;
        setAttemptedPhotoIds((prev) => {
          const next = new Set(prev);
          for (const id of missingIds) next.add(id);
          return next;
        });
        if (loaded.length > 0) {
          setPhotosById((prev) => {
            const next = { ...prev };
            for (const p of loaded) {
              next[p.id] = p;
            }
            return next;
          });
        }
      })
      .catch(() => {
        if (cancelled) return;
        setAttemptedPhotoIds((prev) => {
          const next = new Set(prev);
          for (const id of missingIds) next.add(id);
          return next;
        });
      });

    return () => {
      cancelled = true;
    };
  }, [visibleDays, cryptoKey, photosById, attemptedPhotoIds]);

  const handleMetricClick = (metric: TimelineMetric) => {
    setVisibleCount(PAGE_SIZE);
    if (metric.kind === 'place') {
      setSelectedPlaceId((prev) => (prev === metric.key ? undefined : metric.key));
      setSelectedCategory(undefined);
    } else {
      setSelectedCategory((prev) => (prev === metric.key ? undefined : metric.key));
      setSelectedPlaceId(undefined);
    }
  };

  const clearAllFilters = () => {
    setQuery('');
    setDateFrom('');
    setDateTo('');
    setOnlyWithPhotos(true);
    setOnlyWithLearning(true);
    setOnlyWithCategory(false);
    setSelectedCategory(undefined);
    setSelectedPlaceId(undefined);
    setVisibleCount(PAGE_SIZE);
  };

  const hasActiveFilters =
    Boolean(query.trim()) ||
    Boolean(dateFrom) ||
    Boolean(dateTo) ||
    !onlyWithPhotos ||
    !onlyWithLearning ||
    onlyWithCategory ||
    Boolean(selectedCategory) ||
    Boolean(selectedPlaceId);

  return (
    <div className="h-full flex flex-col bg-[#1e1f26]">
      {/* Search & Filter Header */}
      <div className="px-4 pt-[max(0.75rem,env(safe-area-inset-top))] pb-3 bg-[#262830]/80 backdrop-blur-md border-b border-white/[0.08] space-y-2.5 shrink-0">
        <div className="flex items-center gap-2">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setVisibleCount(PAGE_SIZE);
              }}
              placeholder="Buscar descrição, @local, categoria ou data..."
              className="w-full rounded-full bg-[#2f313a] border border-white/[0.10] pl-9 pr-3 py-2 text-xs text-zinc-100 placeholder:text-zinc-400 focus:outline-none focus:border-violet-400"
            />
          </div>
          <button
            type="button"
            onClick={() => setShowDateRange((v) => !v)}
            aria-label="Filtrar por intervalo de datas"
            className={`w-9 h-9 rounded-full border active:scale-95 flex items-center justify-center text-xs transition ${
              showDateRange || dateFrom || dateTo
                ? 'bg-violet-400/20 border-violet-400/50 text-violet-200'
                : 'bg-[#2f313a] border-white/[0.10] text-zinc-200'
            }`}
          >
            📅
          </button>
        </div>

        {showDateRange && (
          <div className="grid grid-cols-2 gap-2 pt-0.5">
            <button
              type="button"
              onClick={() => setCalendarTarget('from')}
              className="flex items-center justify-between gap-2 rounded-full bg-[#2f313a] border border-white/[0.10] px-3 py-1.5 text-xs text-left active:scale-95 transition"
            >
              <span className="text-zinc-400">
                De:{' '}
                <strong className="text-zinc-100 font-medium">
                  {dateFrom ? formatDatePtBr(dateFrom) : 'Início'}
                </strong>
              </span>
              <Calendar className="w-3.5 h-3.5 text-violet-300 shrink-0" />
            </button>

            <button
              type="button"
              onClick={() => setCalendarTarget('to')}
              className="flex items-center justify-between gap-2 rounded-full bg-[#2f313a] border border-white/[0.10] px-3 py-1.5 text-xs text-left active:scale-95 transition"
            >
              <span className="text-zinc-400">
                Até:{' '}
                <strong className="text-zinc-100 font-medium">
                  {dateTo ? formatDatePtBr(dateTo) : 'Fim'}
                </strong>
              </span>
              <Calendar className="w-3.5 h-3.5 text-violet-300 shrink-0" />
            </button>
          </div>
        )}

        {/* Quick Filter Chips: Com Fotos + Com Aprendizado + Com Categoria */}
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
          <button
            type="button"
            onClick={() => {
              setOnlyWithPhotos((v) => !v);
              setVisibleCount(PAGE_SIZE);
            }}
            className={`shrink-0 flex items-center gap-1 text-xs px-3 py-1 rounded-full border active:scale-95 transition ${
              onlyWithPhotos
                ? 'bg-violet-400/20 border-violet-400/50 text-violet-200 font-medium'
                : 'bg-[#2f313a] border-white/[0.10] text-zinc-200'
            }`}
          >
            <span>📷</span>
            <span>Com Fotos</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setOnlyWithLearning((v) => !v);
              setVisibleCount(PAGE_SIZE);
            }}
            className={`shrink-0 flex items-center gap-1 text-xs px-3 py-1 rounded-full border active:scale-95 transition ${
              onlyWithLearning
                ? 'bg-violet-400/20 border-violet-400/50 text-violet-200 font-medium'
                : 'bg-[#2f313a] border-white/[0.10] text-zinc-200'
            }`}
          >
            <span>💡</span>
            <span>Com Aprendizado</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setOnlyWithCategory((v) => !v);
              setVisibleCount(PAGE_SIZE);
            }}
            className={`shrink-0 flex items-center gap-1 text-xs px-3 py-1 rounded-full border active:scale-95 transition ${
              onlyWithCategory
                ? 'bg-violet-400/20 border-violet-400/50 text-violet-200 font-medium'
                : 'bg-[#2f313a] border-white/[0.10] text-zinc-200'
            }`}
          >
            <span>🏷️</span>
            <span>Com Categoria</span>
          </button>

          {hasActiveFilters && (
            <button
              type="button"
              onClick={clearAllFilters}
              className="shrink-0 flex items-center gap-1 text-xs px-3 py-1 rounded-full bg-white/[0.10] text-zinc-100 active:scale-95 transition"
            >
              <X className="w-3 h-3" />
              <span>Limpar</span>
            </button>
          )}
        </div>
      </div>

      {/* Scrollable Feed */}
      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        {/* On This Day Memories */}
        {memories.length > 0 && !hasActiveFilters && (
          <div className="space-y-1.5">
            <span className="flex items-center gap-1 text-xs font-semibold text-violet-300">
              <History className="w-3.5 h-3.5" />
              Lembranças
            </span>
            <div className="flex items-stretch gap-2 overflow-x-auto no-scrollbar pb-1">
              {memories.map((mem) => {
                const snippet =
                  mem.day.learningOfTheDay?.trim() ||
                  mem.day.topics[0]?.text ||
                  'Registro com foto';
                return (
                  <button
                    key={mem.date}
                    type="button"
                    onClick={() => onOpenDate(mem.date)}
                    className="shrink-0 w-56 text-left bg-violet-400/10 hover:bg-violet-400/15 border border-violet-400/30 rounded-2xl p-3 space-y-1"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-bold text-violet-300">
                        {mem.label}
                      </span>
                      <span className="text-[10px] text-zinc-400">
                        {formatDatePtBr(mem.date)}
                      </span>
                    </div>
                    <p className="text-xs text-zinc-100 line-clamp-2 leading-relaxed">
                      {snippet}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Automatic Metrics Strip */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-[11px] text-zinc-400">
            <span className="flex items-center gap-1 font-semibold text-zinc-200">
              <Sparkles className="w-3.5 h-3.5 text-violet-300" />
              Resumo automático
            </span>
            <span>
              {filteredDays.length} {filteredDays.length === 1 ? 'dia' : 'dias'} ·{' '}
              {totalPhotosInPeriod} {totalPhotosInPeriod === 1 ? 'foto' : 'fotos'}
            </span>
          </div>

          {metrics.length > 0 && (
            <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
              {metrics.map((metric) => {
                const isActive =
                  (metric.kind === 'place' && selectedPlaceId === metric.key) ||
                  (metric.kind === 'category' && selectedCategory === metric.key);

                return (
                  <button
                    key={metric.id}
                    type="button"
                    onClick={() => handleMetricClick(metric)}
                    className={`shrink-0 flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-2xl border transition-colors ${
                      isActive
                        ? 'bg-violet-400/20 border-violet-400 text-violet-200 font-semibold'
                        : 'bg-[#262830]/80 border-white/[0.10] text-zinc-200 hover:border-white/[0.18]'
                    }`}
                  >
                    <Award className="w-3.5 h-3.5 text-violet-300 shrink-0" />
                    <span>{metric.label}</span>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Timeline Cards */}
        {visibleDays.length === 0 ? (
          <div className="bg-[#262830]/60 border border-white/[0.08] rounded-3xl p-6 text-center text-xs text-zinc-400 leading-relaxed">
            Nenhuma foto ou aprendizado encontrado com os filtros atuais.
          </div>
        ) : (
          <div className="space-y-3">
            {visibleDays.map((day) => {
              const dayPhotoIds = (day.photoIds ?? []).filter(
                (id) => Boolean(photosById[id]) || !attemptedPhotoIds.has(id),
              );
              const hasLearning = Boolean(day.learningOfTheDay && day.learningOfTheDay.trim() !== '');
              const categoryTopics =
                onlyWithCategory || selectedCategory
                  ? day.topics.filter((t) =>
                      selectedCategory
                        ? t.category?.toLowerCase() === selectedCategory.toLowerCase()
                        : Boolean(t.category),
                    )
                  : [];

              if (dayPhotoIds.length === 0 && !hasLearning && categoryTopics.length === 0) {
                return null;
              }

              const dayCategories = Array.from(
                new Set(
                  day.topics
                    .map((t) => t.category)
                    .filter((c): c is string => Boolean(c)),
                ),
              );

              return (
                <article
                  key={day.date}
                  className="bg-[#262830]/80 border border-white/[0.10] rounded-3xl p-4 space-y-3"
                >
                  {/* Card Header */}
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                      <span className="text-xs font-bold text-violet-300 capitalize">
                        {formatDatePtBr(day.date)}
                      </span>
                      {dayCategories.map((cat) => (
                        <span
                          key={cat}
                          className="text-[10px] font-medium px-2 py-0.5 rounded-md bg-[#2f313a] text-zinc-200"
                        >
                          {cat}
                        </span>
                      ))}
                    </div>

                    <button
                      type="button"
                      onClick={() => onOpenDate(day.date)}
                      className="shrink-0 flex items-center gap-1 text-[11px] px-2.5 py-1 rounded-full border border-white/[0.10] bg-[#2f313a] hover:bg-[#383b46] text-zinc-200 transition"
                    >
                      <Edit3 className="w-3 h-3" />
                      <span>Editar</span>
                    </button>
                  </div>

                  {/* Learning of the Day */}
                  {day.learningOfTheDay && day.learningOfTheDay.trim() !== '' && (
                    <div className="bg-[#1e1f26]/60 border border-white/[0.10] rounded-2xl p-3 space-y-1">
                      <div className="flex items-center gap-1.5 text-xs font-semibold text-violet-300">
                        <span>💡</span>
                        <span>Aprendizado do Dia</span>
                      </div>
                      <p className="text-xs text-zinc-100 whitespace-pre-wrap leading-relaxed">
                        {day.learningOfTheDay}
                      </p>
                    </div>
                  )}

                  {/* Category Topics (shown when filtering by category) */}
                  {(onlyWithCategory || selectedCategory) && (
                    <ul className="space-y-1">
                      {day.topics
                        .filter((t) =>
                          selectedCategory
                            ? t.category?.toLowerCase() === selectedCategory.toLowerCase()
                            : Boolean(t.category),
                        )
                        .map((t) => (
                          <li
                            key={t.id}
                            className="text-xs text-zinc-200 leading-relaxed flex items-start gap-2"
                          >
                            <span className="text-violet-300">•</span>
                            <span>{t.text}</span>
                          </li>
                        ))}
                    </ul>
                  )}

                  {/* Day Photos Grid */}
                  {dayPhotoIds.length > 0 && (
                    <div
                      className={`grid gap-2 ${
                        dayPhotoIds.length === 1
                          ? 'grid-cols-1'
                          : dayPhotoIds.length === 2
                            ? 'grid-cols-2'
                            : 'grid-cols-3'
                      }`}
                    >
                      {dayPhotoIds.map((photoId) => {
                        const photo = Object.prototype.hasOwnProperty.call(photosById, photoId)
                          ? photosById[photoId]
                          : undefined;
                        if (!photo) {
                          return (
                            <div
                              key={photoId}
                              className="h-28 rounded-2xl bg-[#1e1f26] border border-white/[0.08] animate-pulse"
                            />
                          );
                        }
                        return (
                          <button
                            key={photoId}
                            type="button"
                            onClick={() => setLightboxPhoto(photo)}
                            className="relative rounded-2xl overflow-hidden border border-white/[0.10] bg-[#1e1f26] text-left"
                          >
                            <img
                              src={photo.dataUrl}
                              alt={photo.note || 'Foto do dia'}
                              className={`w-full object-cover ${
                                dayPhotoIds.length === 1 ? 'max-h-56' : 'h-28'
                              }`}
                            />
                            {(photo.tag || photo.category || photo.note) && (
                              <div className="p-2 bg-[#1e1f26]/95 space-y-1">
                                <div className="flex flex-wrap gap-1">
                                  {photo.tag && (
                                    <span className="text-[10px] px-1.5 py-0.5 rounded bg-violet-400/15 text-violet-300">
                                      {photo.tag}
                                    </span>
                                  )}
                                  {photo.category && (
                                    <span className="text-[10px] px-1.5 py-0.5 rounded bg-[#2f313a] text-zinc-200">
                                      {photo.category}
                                    </span>
                                  )}
                                </div>
                                {photo.note && (
                                  <p className="text-[11px] text-zinc-300 line-clamp-2">
                                    {photo.note}
                                  </p>
                                )}
                              </div>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </article>
              );
            })}

            {visibleCount < filteredDays.length && (
              <button
                type="button"
                onClick={() => setVisibleCount((c) => c + PAGE_SIZE)}
                className="w-full py-2.5 rounded-2xl bg-[#262830] hover:bg-[#2f313a] border border-white/[0.10] text-xs font-semibold text-violet-300"
              >
                Carregar mais ({filteredDays.length - visibleCount} restantes)
              </button>
            )}
          </div>
        )}
      </div>

      {calendarTarget && (
        <CalendarModal
          vault={vault}
          selectedDate={calendarTarget === 'from' ? dateFrom || undefined : dateTo || undefined}
          highlightsOnly
          title={calendarTarget === 'from' ? 'Data Inicial (De)' : 'Data Final (Até)'}
          onSelectDate={(date) => {
            if (calendarTarget === 'from') {
              setDateFrom(date);
            } else {
              setDateTo(date);
            }
            setVisibleCount(PAGE_SIZE);
          }}
          onClearDate={() => {
            if (calendarTarget === 'from') {
              setDateFrom('');
            } else {
              setDateTo('');
            }
            setVisibleCount(PAGE_SIZE);
          }}
          onClose={() => setCalendarTarget(null)}
        />
      )}

      {/* Photo Lightbox */}
      {lightboxPhoto && (
        <div
          onClick={() => setLightboxPhoto(null)}
          className="fixed inset-0 z-50 bg-black/90 flex flex-col items-center justify-center p-4 gap-3"
        >
          <button
            type="button"
            onClick={() => setLightboxPhoto(null)}
            className="absolute top-4 right-4 p-2 rounded-full bg-[#2f313a] text-zinc-200"
          >
            <X className="w-5 h-5" />
          </button>
          <img
            src={lightboxPhoto.dataUrl}
            alt={lightboxPhoto.note || 'Foto do dia'}
            onClick={(e) => e.stopPropagation()}
            className="max-w-full max-h-[75vh] rounded-2xl object-contain"
          />
          {(lightboxPhoto.tag || lightboxPhoto.category || lightboxPhoto.note) && (
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-md bg-[#262830] border border-white/[0.10] rounded-3xl p-3.5 space-y-1.5"
            >
              <div className="flex flex-wrap gap-1.5">
                {lightboxPhoto.tag && (
                  <span className="text-xs px-2 py-0.5 rounded bg-violet-400/15 text-violet-300">
                    {lightboxPhoto.tag}
                  </span>
                )}
                {lightboxPhoto.category && (
                  <span className="text-xs px-2 py-0.5 rounded bg-[#2f313a] text-zinc-200">
                    {lightboxPhoto.category}
                  </span>
                )}
              </div>
              {lightboxPhoto.note && (
                <p className="text-xs text-zinc-200">{lightboxPhoto.note}</p>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
