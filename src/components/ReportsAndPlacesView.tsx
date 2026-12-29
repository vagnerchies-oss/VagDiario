import { useEffect, useMemo, useState } from 'react';
import {
  Download,
  ExternalLink,
  FileSpreadsheet,
  MapPin,
  Pencil,
  Plus,
  Trash2,
} from 'lucide-react';
import type { DecryptedPhoto, Place, PlaceType, VaultData } from '../types/diary';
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
import { loadEncryptedPhotosByIds } from '../lib/storage';

interface ReportsAndPlacesViewProps {
  vault: VaultData;
  cryptoKey: CryptoKey;
  onAddPlace: (type: PlaceType) => void;
  onEditPlace: (place: Place) => void;
  onDeletePlace: (placeId: string) => void;
}

export function ReportsAndPlacesView({
  vault,
  cryptoKey,
  onAddPlace,
  onEditPlace,
  onDeletePlace,
}: ReportsAndPlacesViewProps) {
  const [search, setSearch] = useState('');
  const [loadedPhotos, setLoadedPhotos] = useState<DecryptedPhoto[]>([]);

  const allPhotoIdsKey = useMemo(() => {
    const ids: string[] = [];
    for (const day of Object.values(vault.days)) {
      if (day.photoIds) {
        ids.push(...day.photoIds);
      }
    }
    return ids.join(',');
  }, [vault.days]);

  useEffect(() => {
    const ids = allPhotoIdsKey ? allPhotoIdsKey.split(',') : [];
    if (ids.length === 0) {
      setLoadedPhotos([]);
      return;
    }

    let cancelled = false;
    loadEncryptedPhotosByIds(cryptoKey, ids)
      .then((photos) => {
        if (!cancelled) {
          setLoadedPhotos(photos);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setLoadedPhotos([]);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [cryptoKey, allPhotoIdsKey]);

  const summaries = useMemo(
    () => buildPlaceVisitSummaries(vault, loadedPhotos),
    [vault, loadedPhotos],
  );

  const filteredSummaries = useMemo(() => {
    const q = search.trim().toLowerCase();
    return summaries.filter((s) => {
      if (!q) return true;
      return (
        s.place.name.toLowerCase().includes(q) ||
        (s.place.cityName?.toLowerCase().includes(q) ?? false)
      );
    });
  }, [summaries, search]);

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
    <div className="h-full overflow-y-auto px-4 pt-[max(1rem,env(safe-area-inset-top))] pb-4 space-y-5">
      {/* Export Section */}
      <section className="bg-[#262830]/80 border border-white/[0.10] rounded-3xl p-4 space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-bold text-zinc-100 flex items-center gap-2">
            <FileSpreadsheet className="w-4 h-4 text-violet-300" />
            Exportar Dados
          </h2>
          <span className="text-[11px] text-zinc-400">
            {totalTopics} tópicos · {placesWithCoords} pontos no mapa
          </span>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() =>
              downloadTextFile(
                `meudiario-topicos-${today}.csv`,
                exportTopicsCsv(vault),
                'text/csv;charset=utf-8',
              )
            }
            className="flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-2xl bg-violet-400/15 border border-violet-400/35 text-violet-200 text-xs font-semibold active:scale-95 transition"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Power BI (CSV)</span>
          </button>

          <button
            type="button"
            onClick={() =>
              downloadTextFile(
                `meudiario-topicos-${today}.json`,
                exportTopicsJson(vault),
                'application/json;charset=utf-8',
              )
            }
            className="flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-2xl bg-[#2f313a] border border-white/[0.10] text-zinc-100 text-xs font-semibold active:scale-95 transition"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Power BI (JSON)</span>
          </button>

          <button
            type="button"
            onClick={() =>
              downloadTextFile(
                `meudiario-locais-${today}.kml`,
                exportPlacesKml(vault, loadedPhotos),
                'application/vnd.google-earth.kml+xml;charset=utf-8',
              )
            }
            className="flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-2xl bg-sky-500/15 border border-sky-400/35 text-sky-200 text-xs font-semibold active:scale-95 transition"
          >
            <MapPin className="w-3.5 h-3.5" />
            <span>Google Maps (KML)</span>
          </button>

          <button
            type="button"
            onClick={() =>
              downloadTextFile(
                `meudiario-locais-${today}.csv`,
                exportPlacesCsv(vault, loadedPhotos),
                'text/csv;charset=utf-8',
              )
            }
            className="flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-2xl bg-[#2f313a] border border-white/[0.10] text-zinc-100 text-xs font-semibold active:scale-95 transition"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Locais (CSV)</span>
          </button>
        </div>

        <p className="text-[11px] text-amber-300/90 leading-relaxed">
          Aviso: os arquivos exportados abaixo (CSV, JSON e KML) ficam em <strong>texto claro (sem criptografia)</strong>, incluindo registros e coordenadas GPS.
        </p>

        <p className="text-[11px] text-zinc-400 leading-relaxed">
          Para ver todos os pontos agrupados e timeline no Google Maps, importe o arquivo{' '}
          <strong className="text-zinc-200">.kml</strong> ou{' '}
          <strong className="text-zinc-200">.csv</strong> no{' '}
          <a
            href="https://www.google.com/maps/d/"
            target="_blank"
            rel="noopener noreferrer"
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
          <h2 className="text-sm font-bold text-zinc-100">Locais Cadastrados</h2>
          <button
            type="button"
            onClick={() => onAddPlace('restaurant')}
            className="flex items-center gap-1 text-xs px-3.5 py-1.5 rounded-full bg-violet-400 hover:bg-violet-300 text-[#1e1f26] font-semibold active:scale-95 transition"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Novo Local</span>
          </button>
        </div>

        <div className="flex gap-2">
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filtrar por nome ou cidade..."
            className="flex-1 rounded-full bg-[#262830] border border-white/[0.10] px-3.5 py-2 text-xs text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-violet-400"
          />
        </div>

        {filteredSummaries.length === 0 ? (
          <div className="bg-[#262830]/60 border border-white/[0.08] rounded-2xl p-6 text-center text-xs text-zinc-400">
            Nenhum local encontrado. Use @ no diário ou clique em + Novo Local acima.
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
                  className="bg-[#262830]/80 border border-white/[0.10] rounded-2xl p-3.5 space-y-2"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2">
                        <span
                          className={`text-xs font-bold px-2 py-0.5 rounded-md ${
                            s.place.type === 'restaurant'
                              ? 'bg-violet-400/15 text-violet-300'
                              : 'bg-sky-500/15 text-sky-300'
                          }`}
                        >
                          {s.place.type === 'restaurant' ? '@ Local' : '# Cidade'}
                        </span>
                        <h3 className="text-sm font-bold text-zinc-100">{s.place.name}</h3>
                      </div>
                      {s.place.cityName && (
                        <p className="text-xs text-zinc-400 mt-0.5">{s.place.cityName}</p>
                      )}
                    </div>

                    <div className="flex items-center gap-1">
                      {mapsHref && (
                        <a
                          href={mapsHref}
                          target="_blank"
                          rel="noreferrer"
                          title="Abrir no Google Maps"
                          className="p-1.5 rounded-full text-sky-400 hover:bg-[#2f313a]"
                        >
                          <ExternalLink className="w-4 h-4" />
                        </a>
                      )}
                      <button
                        type="button"
                        onClick={() => onEditPlace(s.place)}
                        title="Editar local"
                        className="p-1.5 rounded-full text-zinc-400 hover:text-zinc-100 hover:bg-[#2f313a]"
                      >
                        <Pencil className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeletePlace(s.place.id)}
                        title="Excluir local"
                        className="p-1.5 rounded-full text-zinc-400 hover:text-rose-400 hover:bg-[#2f313a]"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 text-[11px] text-zinc-400">
                    <span>
                      {s.visitCount} {s.visitCount === 1 ? 'registro' : 'registros'}
                      {s.photoCount > 0 &&
                        ` (${s.photoCount} ${s.photoCount === 1 ? 'foto' : 'fotos'})`}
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
                        <span className="text-zinc-200">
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
