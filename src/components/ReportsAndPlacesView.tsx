import { useMemo, useState } from 'react';
import {
  Download,
  ExternalLink,
  FileSpreadsheet,
  MapPin,
  Pencil,
  Plus,
  Trash2,
} from 'lucide-react';
import type { Place, PlaceType, VaultData } from '../types/diary';
import {
  buildPlaceVisitSummaries,
  exportPlacesCsv,
  exportPlacesKml,
  exportTopicsCsv,
  exportTopicsJson,
} from '../lib/exporters';
import { buildGoogleMapsLink, sanitizeHttpUrl } from '../lib/mapsUrl';
import { downloadTextFile } from '../lib/download';
import { getTodayIso } from '../lib/dateUtils';

interface ReportsAndPlacesViewProps {
  vault: VaultData;
  onAddPlace: (type: PlaceType) => void;
  onEditPlace: (place: Place) => void;
  onDeletePlace: (placeId: string) => void;
}

export function ReportsAndPlacesView({
  vault,
  onAddPlace,
  onEditPlace,
  onDeletePlace,
}: ReportsAndPlacesViewProps) {
  const [filterType, setFilterType] = useState<'all' | PlaceType>('all');
  const [search, setSearch] = useState('');

  const summaries = useMemo(() => buildPlaceVisitSummaries(vault), [vault]);

  const filteredSummaries = useMemo(() => {
    const q = search.trim().toLowerCase();
    return summaries.filter((s) => {
      if (filterType !== 'all' && s.place.type !== filterType) return false;
      if (!q) return true;
      return (
        s.place.name.toLowerCase().includes(q) ||
        (s.place.cityName?.toLowerCase().includes(q) ?? false)
      );
    });
  }, [summaries, filterType, search]);

  const totalTopics = useMemo(
    () => Object.values(vault.days).reduce((acc, day) => acc + day.topics.length, 0),
    [vault.days],
  );

  const placesWithCoords = useMemo(
    () =>
      Object.values(vault.places).filter(
        (p) => typeof p.latitude === 'number' && typeof p.longitude === 'number',
      ).length,
    [vault.places],
  );

  const today = getTodayIso();

  return (
    <div className="h-full overflow-y-auto px-3 py-4 space-y-5">
      {/* Export Section */}
      <section className="bg-slate-900 border border-slate-800 rounded-2xl p-4 space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-bold text-slate-100 flex items-center gap-2">
            <FileSpreadsheet className="w-4 h-4 text-amber-400" />
            Exportar Dados
          </h2>
          <span className="text-[11px] text-slate-400">
            {totalTopics} tópicos · {placesWithCoords} pontos no mapa
          </span>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() =>
              downloadTextFile(
                `vagdiario-topicos-${today}.csv`,
                exportTopicsCsv(vault),
                'text/csv;charset=utf-8',
              )
            }
            className="flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl bg-amber-500/15 border border-amber-500/35 text-amber-300 text-xs font-semibold"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Power BI (CSV)</span>
          </button>

          <button
            type="button"
            onClick={() =>
              downloadTextFile(
                `vagdiario-topicos-${today}.json`,
                exportTopicsJson(vault),
                'application/json;charset=utf-8',
              )
            }
            className="flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl bg-slate-800 border border-slate-700 text-slate-200 text-xs font-semibold"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Power BI (JSON)</span>
          </button>

          <button
            type="button"
            onClick={() =>
              downloadTextFile(
                `vagdiario-locais-${today}.kml`,
                exportPlacesKml(vault),
                'application/vnd.google-earth.kml+xml;charset=utf-8',
              )
            }
            className="flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl bg-sky-500/15 border border-sky-500/35 text-sky-300 text-xs font-semibold"
          >
            <MapPin className="w-3.5 h-3.5" />
            <span>Google Maps (KML)</span>
          </button>

          <button
            type="button"
            onClick={() =>
              downloadTextFile(
                `vagdiario-locais-${today}.csv`,
                exportPlacesCsv(vault),
                'text/csv;charset=utf-8',
              )
            }
            className="flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl bg-slate-800 border border-slate-700 text-slate-200 text-xs font-semibold"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Locais (CSV)</span>
          </button>
        </div>

        <p className="text-[11px] text-slate-400 leading-relaxed">
          Para ver todos os pontos agrupados e timeline no Google Maps, importe o arquivo{' '}
          <strong className="text-slate-300">.kml</strong> ou{' '}
          <strong className="text-slate-300">.csv</strong> no{' '}
          <a
            href="https://www.google.com/maps/d/"
            target="_blank"
            rel="noreferrer"
            className="text-sky-400 underline"
          >
            Google My Maps
          </a>
          .
        </p>
      </section>

      {/* Places & Visits Report Section */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-bold text-slate-100">Restaurantes & Cidades</h2>
          <div className="flex gap-1.5">
            <button
              type="button"
              onClick={() => onAddPlace('restaurant')}
              className="flex items-center gap-1 text-xs px-2.5 py-1.5 rounded-lg bg-amber-500 text-slate-950 font-semibold"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Restaurante</span>
            </button>
            <button
              type="button"
              onClick={() => onAddPlace('city')}
              className="flex items-center gap-1 text-xs px-2.5 py-1.5 rounded-lg bg-sky-500 text-slate-950 font-semibold"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Cidade</span>
            </button>
          </div>
        </div>

        <div className="flex gap-2">
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filtrar por nome ou cidade..."
            className="flex-1 rounded-xl bg-slate-900 border border-slate-800 px-3 py-2 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-amber-500"
          />
          <select
            value={filterType}
            onChange={(e) => setFilterType(e.target.value as 'all' | PlaceType)}
            className="rounded-xl bg-slate-900 border border-slate-800 px-2.5 py-2 text-xs text-slate-200 focus:outline-none"
          >
            <option value="all">Todos</option>
            <option value="restaurant">Restaurantes</option>
            <option value="city">Cidades</option>
          </select>
        </div>

        {filteredSummaries.length === 0 ? (
          <div className="bg-slate-900/50 border border-slate-800 rounded-2xl p-6 text-center text-xs text-slate-400">
            Nenhum local encontrado. Use @ ou # no diário ou clique em + acima.
          </div>
        ) : (
          <div className="space-y-2.5">
            {filteredSummaries.map((s) => {
              const hasCoords =
                typeof s.place.latitude === 'number' && typeof s.place.longitude === 'number';
              const mapsHref =
                sanitizeHttpUrl(s.place.googleMapsUrl) ||
                (hasCoords ? buildGoogleMapsLink(s.place.latitude!, s.place.longitude!) : null);

              return (
                <div
                  key={s.place.id}
                  className="bg-slate-900 border border-slate-800 rounded-2xl p-3.5 space-y-2"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2">
                        <span
                          className={`text-xs font-bold px-2 py-0.5 rounded-md ${
                            s.place.type === 'restaurant'
                              ? 'bg-amber-500/15 text-amber-300'
                              : 'bg-sky-500/15 text-sky-300'
                          }`}
                        >
                          {s.place.type === 'restaurant' ? '@ Restaurante' : '# Cidade'}
                        </span>
                        <h3 className="text-sm font-bold text-slate-100">{s.place.name}</h3>
                      </div>
                      {s.place.cityName && (
                        <p className="text-xs text-slate-400 mt-0.5">{s.place.cityName}</p>
                      )}
                    </div>

                    <div className="flex items-center gap-1">
                      {mapsHref && (
                        <a
                          href={mapsHref}
                          target="_blank"
                          rel="noreferrer"
                          title="Abrir no Google Maps"
                          className="p-1.5 rounded-lg text-sky-400 hover:bg-slate-800"
                        >
                          <ExternalLink className="w-4 h-4" />
                        </a>
                      )}
                      <button
                        type="button"
                        onClick={() => onEditPlace(s.place)}
                        title="Editar local"
                        className="p-1.5 rounded-lg text-slate-400 hover:text-slate-100 hover:bg-slate-800"
                      >
                        <Pencil className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeletePlace(s.place.id)}
                        title="Excluir local"
                        className="p-1.5 rounded-lg text-slate-500 hover:text-rose-400 hover:bg-slate-800"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-400">
                    <span>
                      {s.visitCount} {s.visitCount === 1 ? 'registro' : 'registros'}
                    </span>
                    <span>·</span>
                    <span>
                      {hasCoords
                        ? `${s.place.latitude!.toFixed(4)}, ${s.place.longitude!.toFixed(4)}`
                        : 'Sem coordenadas'}
                    </span>
                    {s.dates.length > 0 && (
                      <>
                        <span>·</span>
                        <span className="text-slate-300">
                          Última: {s.dates[s.dates.length - 1]}
                        </span>
                      </>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
