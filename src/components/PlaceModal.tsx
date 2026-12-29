import { useState, type FormEvent } from 'react';
import { MapPin, Search, X } from 'lucide-react';
import type { Place, PlaceType } from '../types/diary';
import { extractCoordsFromGoogleMapsUrl, isValidLatLng, sanitizeHttpUrl } from '../lib/mapsUrl';
import {
  getCurrentGpsCoordinates,
  searchPlaceCoordinates,
  type NominatimResult,
} from '../lib/nominatim';

interface PlaceModalProps {
  initialPlace?: Place;
  defaultType?: PlaceType;
  defaultName?: string;
  onClose: () => void;
  onSave: (placeData: {
    id?: string;
    name: string;
    type: PlaceType;
    cityName?: string;
    latitude?: number;
    longitude?: number;
    googleMapsUrl?: string;
  }) => void;
}

export function PlaceModal({
  initialPlace,
  defaultType = 'restaurant',
  defaultName = '',
  onClose,
  onSave,
}: PlaceModalProps) {
  const [name, setName] = useState(initialPlace?.name ?? defaultName);
  const type: PlaceType = initialPlace?.type ?? defaultType;
  const [cityName, setCityName] = useState(initialPlace?.cityName ?? '');
  const [googleMapsUrl, setGoogleMapsUrl] = useState(initialPlace?.googleMapsUrl ?? '');
  const [latitude, setLatitude] = useState(
    initialPlace?.latitude !== undefined ? String(initialPlace.latitude) : '',
  );
  const [longitude, setLongitude] = useState(
    initialPlace?.longitude !== undefined ? String(initialPlace.longitude) : '',
  );

  const [searchResults, setSearchResults] = useState<NominatimResult[]>([]);
  const [searching, setSearching] = useState(false);
  const [coordNotice, setCoordNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleMapsUrlChange = (url: string) => {
    setGoogleMapsUrl(url);
    const coords = extractCoordsFromGoogleMapsUrl(url);
    if (coords) {
      setLatitude(String(coords.latitude));
      setLongitude(String(coords.longitude));
      setError(null);
    }
  };

  const handleSearchCoordinates = async () => {
    const query = [name, cityName].filter(Boolean).join(', ');
    const isOnline = typeof navigator === 'undefined' ? true : navigator.onLine;

    setSearching(true);
    setError(null);
    setCoordNotice(null);

    const fallbackToGps = async () => {
      try {
        const gps = await getCurrentGpsCoordinates();
        setLatitude(String(gps.latitude));
        setLongitude(String(gps.longitude));
        setSearchResults([]);
        setCoordNotice('Sem internet: coordenadas obtidas pelo GPS do celular.');
      } catch (gpsErr) {
        setError(
          gpsErr instanceof Error
            ? gpsErr.message
            : 'Sem internet e não foi possível obter o GPS.',
        );
      }
    };

    try {
      if (!isOnline) {
        await fallbackToGps();
        return;
      }

      if (!query.trim()) {
        setError('Digite o nome do local para buscar.');
        return;
      }

      const results = await searchPlaceCoordinates(query);
      setSearchResults(results);
      if (results.length === 0) {
        setError('Nenhum resultado encontrado. Cole o link do Google Maps ou digite as coordenadas.');
      } else {
        setLatitude(String(results[0].latitude));
        setLongitude(String(results[0].longitude));
        setCoordNotice('Coordenadas preenchidas pelo OpenStreetMap.');
      }
    } catch {
      setError(
        'Não foi possível consultar o OpenStreetMap agora. Use "Obter GPS" se estiver no local ou cole o link do Google Maps.',
      );
    } finally {
      setSearching(false);
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    const trimmedName = name.trim();
    if (!trimmedName) {
      setError('O nome é obrigatório.');
      return;
    }

    let parsedLat: number | undefined;
    let parsedLng: number | undefined;

    if (latitude.trim() !== '' || longitude.trim() !== '') {
      const latNum = Number.parseFloat(latitude.replace(',', '.'));
      const lngNum = Number.parseFloat(longitude.replace(',', '.'));
      if (!isValidLatLng(latNum, lngNum)) {
        setError('Latitude/Longitude inválidas.');
        return;
      }
      parsedLat = latNum;
      parsedLng = lngNum;
    }

    let safeMapsUrl: string | undefined;
    if (googleMapsUrl.trim() !== '') {
      safeMapsUrl = sanitizeHttpUrl(googleMapsUrl);
      if (!safeMapsUrl) {
        setError('Use um link válido começando com https:// ou http://.');
        return;
      }
    }

    onSave({
      id: initialPlace?.id,
      name: trimmedName,
      type,
      cityName: cityName.trim() || undefined,
      latitude: parsedLat,
      longitude: parsedLng,
      googleMapsUrl: safeMapsUrl,
    });
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="w-full max-w-md bg-[#262830] border border-white/[0.10] rounded-t-3xl sm:rounded-3xl p-5 max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2">
            <MapPin className="w-5 h-5 text-violet-300" />
            <h2 className="text-base font-bold text-zinc-100">
              {initialPlace ? 'Editar local' : 'Cadastrar local'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-full text-zinc-400 hover:text-zinc-100 hover:bg-[#2f313a]"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3.5">
          <div>
            <label className="block text-xs text-zinc-300 mb-1">Nome do Local</label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ex.: Parque, Restaurante, CTG..."
              className="w-full rounded-2xl bg-[#1e1f26] border border-white/[0.10] px-3.5 py-2.5 text-sm text-zinc-100 focus:outline-none focus:border-violet-400"
            />
          </div>

          <div>
            <label className="block text-xs text-zinc-300 mb-1">Cidade (opcional)</label>
            <input
              type="text"
              value={cityName}
              onChange={(e) => setCityName(e.target.value)}
              placeholder="Ex.: São Paulo"
              className="w-full rounded-2xl bg-[#1e1f26] border border-white/[0.10] px-3.5 py-2.5 text-sm text-zinc-100 focus:outline-none focus:border-violet-400"
            />
          </div>

          <div>
            <label className="block text-xs text-zinc-300 mb-1">
              Link do Google Maps (extrai coordenadas automaticamente)
            </label>
            <input
              type="url"
              value={googleMapsUrl}
              onChange={(e) => handleMapsUrlChange(e.target.value)}
              placeholder="Cole o link do Google Maps aqui"
              className="w-full rounded-2xl bg-[#1e1f26] border border-white/[0.10] px-3.5 py-2.5 text-xs text-zinc-100 focus:outline-none focus:border-violet-400"
            />
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleSearchCoordinates}
              disabled={searching}
              className="flex items-center gap-1.5 text-xs bg-[#2f313a] hover:bg-[#383b46] border border-white/[0.10] text-zinc-100 px-3.5 py-2 rounded-full transition"
            >
              <Search className="w-3.5 h-3.5 text-violet-300" />
              <span>{searching ? 'Buscando...' : 'Buscar coordenadas (OSM / GPS)'}</span>
            </button>
          </div>

          {coordNotice && (
            <p className="text-[11px] text-emerald-400">{coordNotice}</p>
          )}

          {searchResults.length > 0 && (
            <div className="bg-[#1e1f26] border border-white/[0.10] rounded-2xl divide-y divide-white/[0.06] max-h-36 overflow-y-auto">
              {searchResults.map((res, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => {
                    setLatitude(String(res.latitude));
                    setLongitude(String(res.longitude));
                    setSearchResults([]);
                  }}
                  className="w-full text-left px-3 py-2 text-xs text-zinc-300 hover:bg-[#2f313a]"
                >
                  {res.displayName}
                </button>
              ))}
            </div>
          )}

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-xs text-zinc-300 mb-1">Latitude</label>
              <input
                type="text"
                inputMode="decimal"
                value={latitude}
                onChange={(e) => setLatitude(e.target.value)}
                placeholder="-23.5505"
                className="w-full rounded-2xl bg-[#1e1f26] border border-white/[0.10] px-3 py-2 text-xs text-zinc-100 focus:outline-none focus:border-violet-400"
              />
            </div>
            <div>
              <label className="block text-xs text-zinc-300 mb-1">Longitude</label>
              <input
                type="text"
                inputMode="decimal"
                value={longitude}
                onChange={(e) => setLongitude(e.target.value)}
                placeholder="-46.6333"
                className="w-full rounded-2xl bg-[#1e1f26] border border-white/[0.10] px-3 py-2 text-xs text-zinc-100 focus:outline-none focus:border-violet-400"
              />
            </div>
          </div>

          {error && (
            <p className="text-xs text-rose-400 bg-rose-500/10 border border-rose-500/30 rounded-xl px-3 py-2">
              {error}
            </p>
          )}

          <div className="flex gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 py-2.5 rounded-2xl bg-[#2f313a] border border-white/[0.10] text-zinc-200 text-sm font-medium active:scale-95 transition"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="flex-1 py-2.5 rounded-2xl bg-violet-400 hover:bg-violet-300 text-[#1e1f26] text-sm font-semibold active:scale-95 transition"
            >
              Salvar local
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
