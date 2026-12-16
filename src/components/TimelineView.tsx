import { useEffect, useMemo, useState } from 'react';
import {
  Award,
  Calendar,
  Edit3,
  Lightbulb,
  Search,
  Sparkles,
  X,
} from 'lucide-react';
import type { DecryptedPhoto, VaultData } from '../types/diary';
import { formatDatePtBr } from '../lib/dateUtils';
import { loadEncryptedPhotosByIds } from '../lib/storage';
import {
  computeTimelineMetrics,
  filterTimelineDays,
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
  const [showCalendar, setShowCalendar] = useState(false);
  const [filterDate, setFilterDate] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string | undefined>(undefined);
  const [selectedPlaceId, setSelectedPlaceId] = useState<string | undefined>(undefined);
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);

  const [photosById, setPhotosById] = useState<Record<string, DecryptedPhoto>>({});
  const [lightboxPhoto, setLightboxPhoto] = useState<DecryptedPhoto | null>(null);

  // All recorded days used for automatic metrics across the period
  const allDaysInPeriod = useMemo(
    () =>
      filterTimelineDays(vault, {
        query,
        dateFrom: filterDate || undefined,
        dateTo: filterDate || undefined,
      }),
    [vault, query, filterDate],
  );

  const metrics = useMemo(
    () => computeTimelineMetrics(allDaysInPeriod, vault.places, 12),
    [allDaysInPeriod, vault.places],
  );

  // Timeline feed shows days with Photos and/or Aprendizado do Dia by default
  const filteredDays = useMemo(
    () =>
      filterTimelineDays(
        vault,
        {
          query,
          dateFrom: filterDate || undefined,
          dateTo: filterDate || undefined,
          category: selectedCategory,
          placeId: selectedPlaceId,
        },
        true,
      ),
    [vault, query, filterDate, selectedCategory, selectedPlaceId],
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
        if (!photosById[id]) {
          missingIds.push(id);
        }
      }
    }

    if (missingIds.length === 0) return;

    let cancelled = false;
    loadEncryptedPhotosByIds(cryptoKey, missingIds).then((loaded) => {
      if (cancelled || loaded.length === 0) return;
      setPhotosById((prev) => {
        const next = { ...prev };
        for (const p of loaded) {
          next[p.id] = p;
        }
        return next;
      });
    });

    return () => {
      cancelled = true;
    };
  }, [visibleDays, cryptoKey, photosById]);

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
    setFilterDate('');
    setSelectedCategory(undefined);
    setSelectedPlaceId(undefined);
    setVisibleCount(PAGE_SIZE);
  };

  const hasActiveFilters =
    Boolean(query.trim()) ||
    Boolean(filterDate) ||
    Boolean(selectedCategory) ||
    Boolean(selectedPlaceId);

  return (
    <div className="h-full flex flex-col bg-slate-950">
      {/* Search & Filter Header */}
      <div className="px-3 pt-3 pb-2 bg-slate-900/80 border-b border-slate-800 space-y-2 shrink-0">
        <div className="flex items-center gap-2">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setVisibleCount(PAGE_SIZE);
              }}
              placeholder="Buscar descrição, @local, categoria ou data..."
              className="w-full rounded-xl bg-slate-950 border border-slate-700 pl-9 pr-3 py-2 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-amber-500"
            />
          </div>
          <button
            type="button"
            onClick={() => setShowCalendar(true)}
            aria-label="Pesquisar por data no calendário"
            className={`p-2 rounded-xl border ${
              filterDate
                ? 'bg-amber-500/20 border-amber-500/40 text-amber-300'
                : 'bg-slate-950 border-slate-700 text-slate-300'
            }`}
          >
            <Calendar className="w-4 h-4" />
          </button>
        </div>

        {/* Filter Chips: Todos + active date/metric indicator */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
          <button
            type="button"
            onClick={clearAllFilters}
            className={`shrink-0 text-[11px] font-medium px-3 py-1 rounded-lg border ${
              !hasActiveFilters
                ? 'bg-amber-500/20 border-amber-400 text-amber-200'
                : 'bg-slate-950 border-slate-800 text-slate-300 hover:border-slate-700'
            }`}
          >
            Todos
          </button>

          {filterDate && (
            <button
              type="button"
              onClick={() => {
                setFilterDate('');
                setVisibleCount(PAGE_SIZE);
              }}
              className="shrink-0 flex items-center gap-1 text-[11px] px-2.5 py-1 rounded-lg bg-amber-500/15 border border-amber-500/35 text-amber-200"
            >
              <span className="capitalize">{formatDatePtBr(filterDate)}</span>
              <X className="w-3 h-3" />
            </button>
          )}
        </div>
      </div>

      {/* Scrollable Feed */}
      <div className="flex-1 overflow-y-auto px-3 py-3 space-y-3">
        {/* Automatic Metrics Strip */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-[11px] text-slate-400">
            <span className="flex items-center gap-1 font-semibold text-slate-300">
              <Sparkles className="w-3.5 h-3.5 text-amber-400" />
              Resumo automático
            </span>
            <span>
              {filteredDays.length} {filteredDays.length === 1 ? 'dia' : 'dias'} ·{' '}
              {totalPhotosInPeriod} {totalPhotosInPeriod === 1 ? 'foto' : 'fotos'}
            </span>
          </div>

          {metrics.length > 0 && (
            <div className="flex items-center gap-2 overflow-x-auto pb-1">
              {metrics.map((metric) => {
                const isActive =
                  (metric.kind === 'place' && selectedPlaceId === metric.key) ||
                  (metric.kind === 'category' && selectedCategory === metric.key);

                return (
                  <button
                    key={metric.id}
                    type="button"
                    onClick={() => handleMetricClick(metric)}
                    className={`shrink-0 flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-xl border transition-colors ${
                      isActive
                        ? 'bg-amber-500/20 border-amber-400 text-amber-200 font-semibold'
                        : 'bg-slate-900 border-slate-800 text-slate-200 hover:border-slate-700'
                    }`}
                  >
                    <Award className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                    <span>{metric.label}</span>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Timeline Cards */}
        {visibleDays.length === 0 ? (
          <div className="bg-slate-900/50 border border-slate-800 rounded-2xl p-6 text-center text-xs text-slate-400 leading-relaxed">
            Nenhuma foto ou aprendizado encontrado com os filtros atuais.
          </div>
        ) : (
          <div className="space-y-3">
            {visibleDays.map((day) => {
              const dayPhotoIds = day.photoIds ?? [];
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
                  className="bg-slate-900 border border-slate-800 rounded-2xl p-3.5 space-y-2.5"
                >
                  {/* Card Header */}
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                      <span className="text-xs font-bold text-amber-400 capitalize">
                        {formatDatePtBr(day.date)}
                      </span>
                      {dayCategories.map((cat) => (
                        <span
                          key={cat}
                          className="text-[10px] font-medium px-2 py-0.5 rounded-md bg-slate-800 text-slate-300"
                        >
                          {cat}
                        </span>
                      ))}
                    </div>

                    <button
                      type="button"
                      onClick={() => onOpenDate(day.date)}
                      className="shrink-0 flex items-center gap-1 text-[11px] px-2 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300"
                    >
                      <Edit3 className="w-3 h-3" />
                      <span>Editar</span>
                    </button>
                  </div>

                  {/* Learning of the Day */}
                  {day.learningOfTheDay && day.learningOfTheDay.trim() !== '' && (
                    <div className="bg-amber-500/10 border border-amber-500/25 rounded-xl p-2.5 space-y-1">
                      <div className="flex items-center gap-1.5 text-[11px] font-semibold text-amber-300">
                        <Lightbulb className="w-3.5 h-3.5" />
                        <span>Aprendizado do Dia</span>
                      </div>
                      <p className="text-xs text-slate-100 whitespace-pre-wrap leading-relaxed">
                        {day.learningOfTheDay}
                      </p>
                    </div>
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
                        const photo = photosById[photoId];
                        if (!photo) {
                          return (
                            <div
                              key={photoId}
                              className="h-28 rounded-xl bg-slate-950 border border-slate-800 animate-pulse"
                            />
                          );
                        }
                        return (
                          <button
                            key={photoId}
                            type="button"
                            onClick={() => setLightboxPhoto(photo)}
                            className="relative rounded-xl overflow-hidden border border-slate-800 bg-slate-950 text-left"
                          >
                            <img
                              src={photo.dataUrl}
                              alt={photo.note || 'Foto do dia'}
                              className={`w-full object-cover ${
                                dayPhotoIds.length === 1 ? 'max-h-56' : 'h-28'
                              }`}
                            />
                            {(photo.tag || photo.category || photo.note) && (
                              <div className="p-1.5 bg-slate-950/90 space-y-0.5">
                                <div className="flex flex-wrap gap-1">
                                  {photo.tag && (
                                    <span className="text-[10px] px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-300">
                                      {photo.tag}
                                    </span>
                                  )}
                                  {photo.category && (
                                    <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-800 text-slate-300">
                                      {photo.category}
                                    </span>
                                  )}
                                </div>
                                {photo.note && (
                                  <p className="text-[11px] text-slate-300 line-clamp-2">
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
                className="w-full py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-800 text-xs font-semibold text-amber-400"
              >
                Carregar mais ({filteredDays.length - visibleCount} restantes)
              </button>
            )}
          </div>
        )}
      </div>

      {showCalendar && (
        <CalendarModal
          vault={vault}
          selectedDate={filterDate || undefined}
          highlightsOnly
          title="Filtrar Timeline por Data"
          onSelectDate={(date) => {
            setFilterDate(date);
            setVisibleCount(PAGE_SIZE);
          }}
          onClearDate={() => {
            setFilterDate('');
            setVisibleCount(PAGE_SIZE);
          }}
          onClose={() => setShowCalendar(false)}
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
            className="absolute top-4 right-4 p-2 rounded-full bg-slate-800 text-slate-200"
          >
            <X className="w-5 h-5" />
          </button>
          <img
            src={lightboxPhoto.dataUrl}
            alt={lightboxPhoto.note || 'Foto do dia'}
            onClick={(e) => e.stopPropagation()}
            className="max-w-full max-h-[75vh] rounded-xl object-contain"
          />
          {(lightboxPhoto.tag || lightboxPhoto.category || lightboxPhoto.note) && (
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-md bg-slate-900 border border-slate-800 rounded-2xl p-3 space-y-1.5"
            >
              <div className="flex flex-wrap gap-1.5">
                {lightboxPhoto.tag && (
                  <span className="text-xs px-2 py-0.5 rounded bg-amber-500/15 text-amber-300">
                    {lightboxPhoto.tag}
                  </span>
                )}
                {lightboxPhoto.category && (
                  <span className="text-xs px-2 py-0.5 rounded bg-slate-800 text-slate-200">
                    {lightboxPhoto.category}
                  </span>
                )}
              </div>
              {lightboxPhoto.note && (
                <p className="text-xs text-slate-200">{lightboxPhoto.note}</p>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
