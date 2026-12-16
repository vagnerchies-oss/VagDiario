import { useState, type FormEvent } from 'react';
import { MapPin, Search, X } from 'lucide-react';
import type { Place, PlaceType } from '../types/diary';
import { extractCoordsFromGoogleMapsUrl, isValidLatLng, sanitizeHttpUrl } from '../lib/mapsUrl';
import { searchPlaceCoordinates, type NominatimResult } from '../lib/nominatim';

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
  const [type, setType] = useState<PlaceType>(initialPlace?.type ?? defaultType);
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

  const handleSearchOsm = async () => {
    const query = [name, cityName].filter(Boolean).join(', ');
    if (!query.trim()) {
      setError('Digite o nome do local para buscar.');
      return;
    }

    setSearching(true);
    setError(null);
    try {
      const results = await searchPlaceCoordinates(query);
      setSearchResults(results);
      if (results.length === 0) {
        setError('Nenhum resultado encontrado. Cole o link do Google Maps ou digite as coordenadas.');
      }
    } catch {
      setError('Sem conexão ou erro na busca. Você pode colar um link do Google Maps.');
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
      cityName: type === 'restaurant' && cityName.trim() ? cityName.trim() : undefined,
      latitude: parsedLat,
      longitude: parsedLng,
      googleMapsUrl: safeMapsUrl,
    });
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/75 flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="w-full max-w-md bg-slate-900 border border-slate-800 rounded-t-2xl sm:rounded-2xl p-5 max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2">
            <MapPin className="w-5 h-5 text-amber-400" />
            <h2 className="text-base font-bold">
              {initialPlace ? 'Editar local' : 'Cadastrar local'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-100 hover:bg-slate-800"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3.5">
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setType('restaurant')}
              className={`py-2 rounded-xl text-xs font-semibold border transition-colors ${
                type === 'restaurant'
                  ? 'bg-amber-500/20 border-amber-500 text-amber-300'
                  : 'bg-slate-950 border-slate-800 text-slate-400'
              }`}
            >
              @ Local
            </button>
            <button
              type="button"
              onClick={() => setType('city')}
              className={`py-2 rounded-xl text-xs font-semibold border transition-colors ${
                type === 'city'
                  ? 'bg-sky-500/20 border-sky-500 text-sky-300'
                  : 'bg-slate-950 border-slate-800 text-slate-400'
              }`}
            >
              # Cidade
            </button>
          </div>

          <div>
            <label className="block text-xs text-slate-300 mb-1">Nome</label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={type === 'restaurant' ? 'Ex.: Parque, Restaurante, CTG...' : 'Ex.: Campinas'}
              className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-sm focus:outline-none focus:border-amber-500"
            />
          </div>

          {type === 'restaurant' && (
            <div>
              <label className="block text-xs text-slate-300 mb-1">Cidade (opcional)</label>
              <input
                type="text"
                value={cityName}
                onChange={(e) => setCityName(e.target.value)}
                placeholder="Ex.: São Paulo"
                className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-sm focus:outline-none focus:border-amber-500"
              />
            </div>
          )}

          <div>
            <label className="block text-xs text-slate-300 mb-1">
              Link do Google Maps (extrai coordenadas automaticamente)
            </label>
            <input
              type="url"
              value={googleMapsUrl}
              onChange={(e) => handleMapsUrlChange(e.target.value)}
              placeholder="Cole o link do Google Maps aqui"
              className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-xs focus:outline-none focus:border-amber-500"
            />
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleSearchOsm}
              disabled={searching}
              className="flex items-center gap-1.5 text-xs bg-slate-800 hover:bg-slate-700 text-slate-200 px-3 py-2 rounded-xl transition-colors"
            >
              <Search className="w-3.5 h-3.5" />
              <span>{searching ? 'Buscando...' : 'Buscar coordenadas (OSM)'}</span>
            </button>
          </div>

          {searchResults.length > 0 && (
            <div className="bg-slate-950 border border-slate-800 rounded-xl divide-y divide-slate-800 max-h-36 overflow-y-auto">
              {searchResults.map((res, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => {
                    setLatitude(String(res.latitude));
                    setLongitude(String(res.longitude));
                    setSearchResults([]);
                  }}
                  className="w-full text-left px-3 py-2 text-xs text-slate-300 hover:bg-slate-800"
                >
                  {res.displayName}
                </button>
              ))}
            </div>
          )}

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-xs text-slate-300 mb-1">Latitude</label>
              <input
                type="text"
                inputMode="decimal"
                value={latitude}
                onChange={(e) => setLatitude(e.target.value)}
                placeholder="-23.5505"
                className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-xs focus:outline-none focus:border-amber-500"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-300 mb-1">Longitude</label>
              <input
                type="text"
                inputMode="decimal"
                value={longitude}
                onChange={(e) => setLongitude(e.target.value)}
                placeholder="-46.6333"
                className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-xs focus:outline-none focus:border-amber-500"
              />
            </div>
          </div>

          {error && (
            <p className="text-xs text-rose-400 bg-rose-500/10 border border-rose-500/30 rounded-lg px-3 py-2">
              {error}
            </p>
          )}

          <div className="flex gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 py-2.5 rounded-xl bg-slate-800 text-slate-300 text-sm font-medium"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="flex-1 py-2.5 rounded-xl bg-amber-500 text-slate-950 text-sm font-semibold"
            >
              Salvar local
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
