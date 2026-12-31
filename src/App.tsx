import { useCallback, useEffect, useRef, useState } from 'react';
import { BookOpen, Clock, MapPin, Settings } from 'lucide-react';
import type { DecryptedPhoto, Place, PlaceType, VaultData } from './types/diary';
import { getTodayIso } from './lib/dateUtils';
import { createCategoryItem, getActiveCategories } from './lib/categories';
import { ensureCompletedPlaces, parseDayTopics } from './lib/topicParser';
import { bumpPlacesLastUsed, findPlaceIdByTag } from './lib/placeUsage';
import { shouldShowBackupReminder } from './lib/diarySearch';
import { compressImageFile } from './lib/imageCompression';
import {
  changeVaultPassword,
  deleteEncryptedPhoto,
  exportEncryptedBackup,
  hasExistingVault,
  importEncryptedBackup,
  initializeVault,
  loadEncryptedPhotosByIds,
  saveEncryptedPhoto,
  saveVault,
  unlockVault,
} from './lib/storage';
import { LockScreen } from './components/LockScreen';
import { DiaryEditor } from './components/DiaryEditor';
import { ReportsAndPlacesView } from './components/ReportsAndPlacesView';
import { SettingsView } from './components/SettingsView';
import { TimelineView } from './components/TimelineView';
import { PlaceModal } from './components/PlaceModal';

type Tab = 'diary' | 'timeline' | 'places' | 'settings';

interface PlaceModalState {
  open: boolean;
  initialPlace?: Place;
  defaultType?: PlaceType;
  defaultName?: string;
  onCreatedInsert?: (formattedTag: string) => void;
}

export function App() {
  const [checkingVault, setCheckingVault] = useState(true);
  const [hasVault, setHasVault] = useState(false);
  const [cryptoKey, setCryptoKey] = useState<CryptoKey | null>(null);
  const [vault, setVault] = useState<VaultData | null>(null);
  const vaultRef = useRef<VaultData | null>(null);

  const commitVault = useCallback((nextVault: VaultData | null) => {
    vaultRef.current = nextVault;
    setVault(nextVault);
  }, []);

  const [activeTab, setActiveTab] = useState<Tab>('diary');
  const [selectedDate, setSelectedDate] = useState<string>(getTodayIso);
  const [saveStatus, setSaveStatus] = useState<'saved' | 'saving'>('saved');
  const [placeModal, setPlaceModal] = useState<PlaceModalState>({ open: false });
  const [reminderDismissed, setReminderDismissed] = useState(false);
  const [dayPhotos, setDayPhotos] = useState<DecryptedPhoto[]>([]);
  const [attachingPhotos, setAttachingPhotos] = useState(false);

  const saveTimerRef = useRef<number | null>(null);
  const hiddenAtRef = useRef<number | null>(null);
  const changingPasswordRef = useRef(false);

  useEffect(() => {
    hasExistingVault()
      .then((exists) => {
        setHasVault(exists);
      })
      .finally(() => {
        setCheckingVault(false);
      });
  }, []);

  const clearPendingSave = useCallback(() => {
    if (saveTimerRef.current !== null) {
      window.clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }
  }, []);

  const persistVault = useCallback(
    (nextVault: VaultData) => {
      if (!cryptoKey) return;
      setSaveStatus('saving');
      clearPendingSave();
      saveTimerRef.current = window.setTimeout(() => {
        saveTimerRef.current = null;
        saveVault(cryptoKey, nextVault).finally(() => {
          setSaveStatus('saved');
        });
      }, 250);
    },
    [cryptoKey, clearPendingSave],
  );

  const flushPendingSave = useCallback(async () => {
    const hadPending = saveTimerRef.current !== null;
    clearPendingSave();
    if (hadPending && cryptoKey && vaultRef.current) {
      setSaveStatus('saving');
      await saveVault(cryptoKey, vaultRef.current);
      setSaveStatus('saved');
    }
  }, [cryptoKey, clearPendingSave]);

  const handleCreateVault = async (password: string) => {
    clearPendingSave();
    const { key, data } = await initializeVault(password);
    setCryptoKey(key);
    commitVault(data);
    setHasVault(true);
  };

  const handleUnlockVault = async (password: string): Promise<boolean> => {
    const result = await unlockVault(password);
    if (!result) return false;
    setCryptoKey(result.key);
    commitVault(result.data);
    return true;
  };

  const handleRestoreBackup = async (backupJson: string, password: string) => {
    clearPendingSave();
    const result = await importEncryptedBackup(backupJson, password);
    setCryptoKey(result.key);
    commitVault(result.data);
    setHasVault(true);
    setPlaceModal({ open: false });
    setDayPhotos([]);
  };

  const handleLock = useCallback(() => {
    clearPendingSave();
    setCryptoKey(null);
    commitVault(null);
    setPlaceModal({ open: false });
    setDayPhotos([]);
    setSaveStatus('saved');
  }, [clearPendingSave, commitVault]);

  // Auto-lock after 2 minutes in background or 5 minutes of inactivity
  useEffect(() => {
    if (!cryptoKey || !vault) return;

    const BACKGROUND_LOCK_MS = 2 * 60 * 1000;
    const IDLE_LOCK_MS = 5 * 60 * 1000;

    let idleTimer = window.setTimeout(() => {
      handleLock();
    }, IDLE_LOCK_MS);
    let backgroundTimer: number | null = null;

    const clearBackgroundTimer = () => {
      if (backgroundTimer !== null) {
        window.clearTimeout(backgroundTimer);
        backgroundTimer = null;
      }
    };

    const resetIdle = () => {
      window.clearTimeout(idleTimer);
      idleTimer = window.setTimeout(() => {
        handleLock();
      }, IDLE_LOCK_MS);
    };

    const handleVisibility = () => {
      if (document.visibilityState === 'hidden') {
        hiddenAtRef.current = Date.now();
        clearBackgroundTimer();
        backgroundTimer = window.setTimeout(() => {
          handleLock();
        }, BACKGROUND_LOCK_MS);
      } else if (document.visibilityState === 'visible') {
        clearBackgroundTimer();
        if (hiddenAtRef.current && Date.now() - hiddenAtRef.current >= BACKGROUND_LOCK_MS) {
          handleLock();
        }
        hiddenAtRef.current = null;
        resetIdle();
      }
    };

    window.addEventListener('pointerdown', resetIdle);
    window.addEventListener('keydown', resetIdle);
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      window.clearTimeout(idleTimer);
      clearBackgroundTimer();
      window.removeEventListener('pointerdown', resetIdle);
      window.removeEventListener('keydown', resetIdle);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [cryptoKey, vault, handleLock]);

  const selectedPhotoIdsKey = (vault?.days[selectedDate]?.photoIds ?? []).join(',');

  useEffect(() => {
    if (!cryptoKey || !vault) {
      setDayPhotos([]);
      return;
    }
    const ids = vault.days[selectedDate]?.photoIds ?? [];
    if (ids.length === 0) {
      setDayPhotos([]);
      return;
    }
    let cancelled = false;
    loadEncryptedPhotosByIds(cryptoKey, ids).then((loaded) => {
      if (!cancelled) setDayPhotos(loaded);
    });
    return () => {
      cancelled = true;
    };
  }, [cryptoKey, selectedDate, selectedPhotoIdsKey, vault]);

  const handleExportBackup = async (includePhotos = false): Promise<string> => {
    await flushPendingSave();
    const currentVault = vaultRef.current;
    if (currentVault && cryptoKey) {
      const nextVault: VaultData = {
        ...currentVault,
        lastBackupAt: new Date().toISOString(),
      };
      commitVault(nextVault);
      await saveVault(cryptoKey, nextVault);
    }
    const json = await exportEncryptedBackup(includePhotos);
    setReminderDismissed(false);
    return json;
  };

  const handleAttachPhotos = async (
    date: string,
    items: Array<{ file: File; note?: string; tag?: string; category?: string }>,
  ) => {
    const currentVault = vaultRef.current;
    if (!currentVault || !cryptoKey) return;
    const existingDay = currentVault.days[date];
    const existingIds = existingDay?.photoIds ?? [];
    const remainingSlots = Math.max(0, 3 - existingIds.length);
    if (remainingSlots === 0) return;

    const itemsToProcess = items.slice(0, remainingSlots);
    setAttachingPhotos(true);
    try {
      const nowIso = new Date().toISOString();
      const newIds: string[] = [];
      const newPhotos: DecryptedPhoto[] = [];

      for (const item of itemsToProcess) {
        const compressed = await compressImageFile(item.file);
        const photo: DecryptedPhoto = {
          id: crypto.randomUUID(),
          date,
          dataUrl: compressed.dataUrl,
          width: compressed.width,
          height: compressed.height,
          sizeBytes: compressed.sizeBytes,
          note: item.note?.trim() || undefined,
          tag: item.tag?.trim() || undefined,
          category: item.category?.trim() || undefined,
          createdAt: nowIso,
        };
        await saveEncryptedPhoto(cryptoKey, photo);
        newIds.push(photo.id);
        newPhotos.push(photo);
      }

      const latestVault = vaultRef.current;
      if (!latestVault) return;
      const latestDay = latestVault.days[date];
      const latestIds = latestDay?.photoIds ?? [];

      const photoPlaceIds = new Set<string>();
      for (const item of items) {
        const matchedId = findPlaceIdByTag(latestVault.places, item.tag);
        if (matchedId) photoPlaceIds.add(matchedId);
      }
      const nextPlaces = bumpPlacesLastUsed(latestVault.places, photoPlaceIds, nowIso);

      const nextDays = { ...latestVault.days };
      nextDays[date] = {
        date,
        rawText: latestDay?.rawText ?? '',
        learningOfTheDay: latestDay?.learningOfTheDay,
        photoIds: [...latestIds, ...newIds],
        topics: latestDay?.topics ?? [],
        updatedAt: nowIso,
      };

      const nextVault: VaultData = {
        ...latestVault,
        places: nextPlaces,
        days: nextDays,
        updatedAt: nowIso,
      };
      commitVault(nextVault);
      if (date === selectedDate) {
        setDayPhotos((prev) => [...prev, ...newPhotos]);
      }
      persistVault(nextVault);
    } finally {
      setAttachingPhotos(false);
    }
  };

  const handleUpdatePhotoMeta = async (
    photoId: string,
    note: string,
    tag: string,
    category: string,
  ) => {
    if (!cryptoKey) return;
    const existing = dayPhotos.find((p) => p.id === photoId);
    if (!existing) return;

    const updated: DecryptedPhoto = {
      ...existing,
      note: note.trim() || undefined,
      tag: tag.trim() || undefined,
      category: category.trim() || undefined,
    };
    await saveEncryptedPhoto(cryptoKey, updated);
    setDayPhotos((prev) => prev.map((p) => (p.id === photoId ? updated : p)));

    const currentVault = vaultRef.current;
    if (currentVault && updated.tag) {
      const matchedPlaceId = findPlaceIdByTag(currentVault.places, updated.tag);
      if (matchedPlaceId) {
        const nowIso = new Date().toISOString();
        const nextPlaces = bumpPlacesLastUsed(currentVault.places, [matchedPlaceId], nowIso);
        if (nextPlaces !== currentVault.places) {
          const nextVault: VaultData = {
            ...currentVault,
            places: nextPlaces,
            updatedAt: nowIso,
          };
          commitVault(nextVault);
          persistVault(nextVault);
        }
      }
    }
  };

  const handleDeletePhoto = async (date: string, photoId: string) => {
    if (!vaultRef.current) return;
    await deleteEncryptedPhoto(photoId);

    const currentVault = vaultRef.current;
    if (!currentVault) return;

    const nowIso = new Date().toISOString();
    const existingDay = currentVault.days[date];
    if (!existingDay) return;

    const nextPhotoIds = (existingDay.photoIds ?? []).filter((id) => id !== photoId);
    const nextDays = { ...currentVault.days };
    if (
      existingDay.rawText.trim() === '' &&
      existingDay.topics.length === 0 &&
      (existingDay.learningOfTheDay ?? '').trim() === '' &&
      nextPhotoIds.length === 0
    ) {
      delete nextDays[date];
    } else {
      nextDays[date] = {
        ...existingDay,
        photoIds: nextPhotoIds,
        updatedAt: nowIso,
      };
    }

    const nextVault: VaultData = {
      ...currentVault,
      days: nextDays,
      updatedAt: nowIso,
    };
    commitVault(nextVault);
    if (date === selectedDate) {
      setDayPhotos((prev) => prev.filter((p) => p.id !== photoId));
    }
    persistVault(nextVault);
  };

  const handleUpdateDayText = (date: string, rawText: string, finalizePlaces = false) => {
    const currentVault = vaultRef.current;
    if (!currentVault) return;
    const nowIso = new Date().toISOString();
    const existingDay = currentVault.days[date];
    const { places: resolvedPlaces } = ensureCompletedPlaces(
      rawText,
      currentVault.places,
      finalizePlaces,
      nowIso,
    );
    const topics = parseDayTopics(
      date,
      rawText,
      resolvedPlaces,
      existingDay?.topics ?? [],
      nowIso,
    );

    const usedPlaceIds = new Set<string>();
    for (const id of Object.keys(resolvedPlaces)) {
      if (!currentVault.places[id]) {
        usedPlaceIds.add(id);
      }
    }
    for (const topic of topics) {
      if (topic.updatedAt === nowIso) {
        for (const id of topic.restaurantIds) usedPlaceIds.add(id);
        for (const id of topic.cityIds) usedPlaceIds.add(id);
      }
    }
    const placesWithUsage = bumpPlacesLastUsed(resolvedPlaces, usedPlaceIds, nowIso);

    const nextDays = { ...currentVault.days };
    const existingLearning = existingDay?.learningOfTheDay ?? '';
    const existingPhotos = existingDay?.photoIds ?? [];
    if (
      rawText.trim() === '' &&
      topics.length === 0 &&
      existingLearning.trim() === '' &&
      existingPhotos.length === 0
    ) {
      delete nextDays[date];
    } else {
      nextDays[date] = {
        date,
        rawText,
        learningOfTheDay: existingDay?.learningOfTheDay,
        photoIds: existingDay?.photoIds,
        topics,
        updatedAt: nowIso,
      };
    }

    const nextVault: VaultData = {
      ...currentVault,
      places: placesWithUsage,
      days: nextDays,
      updatedAt: nowIso,
    };
    commitVault(nextVault);
    persistVault(nextVault);
  };

  const handleUpdateLearning = (date: string, learningOfTheDay: string) => {
    const currentVault = vaultRef.current;
    if (!currentVault) return;
    const nowIso = new Date().toISOString();
    const existingDay = currentVault.days[date];
    const rawText = existingDay?.rawText ?? '';
    const topics = existingDay?.topics ?? [];

    const nextDays = { ...currentVault.days };
    const existingPhotos = existingDay?.photoIds ?? [];
    if (
      rawText.trim() === '' &&
      topics.length === 0 &&
      learningOfTheDay.trim() === '' &&
      existingPhotos.length === 0
    ) {
      delete nextDays[date];
    } else {
      nextDays[date] = {
        date,
        rawText,
        learningOfTheDay,
        photoIds: existingDay?.photoIds,
        topics,
        updatedAt: nowIso,
      };
    }

    const nextVault: VaultData = {
      ...currentVault,
      days: nextDays,
      updatedAt: nowIso,
    };
    commitVault(nextVault);
    persistVault(nextVault);
  };

  const handleSavePlace = (placeInput: {
    id?: string;
    name: string;
    type: PlaceType;
    cityName?: string;
    latitude?: number;
    longitude?: number;
    googleMapsUrl?: string;
  }) => {
    const currentVault = vaultRef.current;
    if (!currentVault) return;
    const nowIso = new Date().toISOString();
    const id = placeInput.id ?? crypto.randomUUID();
    const existing = currentVault.places[id];

    const savedPlace: Place = {
      id,
      name: placeInput.name,
      type: placeInput.type,
      cityName: placeInput.cityName,
      latitude: placeInput.latitude,
      longitude: placeInput.longitude,
      googleMapsUrl: placeInput.googleMapsUrl,
      lastUsedAt: existing?.lastUsedAt ?? nowIso,
      createdAt: existing?.createdAt ?? nowIso,
      updatedAt: nowIso,
    };

    const nextPlaces = {
      ...currentVault.places,
      [id]: savedPlace,
    };

    // Re-parse days so any existing @/# mentions link to the new/updated place
    const nextDays = { ...currentVault.days };
    for (const [date, day] of Object.entries(nextDays)) {
      nextDays[date] = {
        ...day,
        topics: parseDayTopics(date, day.rawText, nextPlaces, day.topics, nowIso),
      };
    }

    const nextVault: VaultData = {
      ...currentVault,
      places: nextPlaces,
      days: nextDays,
      updatedAt: nowIso,
    };

    commitVault(nextVault);
    persistVault(nextVault);

    const insertCb = placeModal.onCreatedInsert;
    setPlaceModal({ open: false });

    if (insertCb) {
      const symbol = savedPlace.type === 'restaurant' ? '@' : '#';
      insertCb(`${symbol}${savedPlace.name}`);
    }
  };

  const handleDeletePlace = (placeId: string) => {
    const currentVault = vaultRef.current;
    if (!currentVault) return;
    const nowIso = new Date().toISOString();
    const nextPlaces = { ...currentVault.places };
    delete nextPlaces[placeId];

    const nextDays = { ...currentVault.days };
    for (const [date, day] of Object.entries(nextDays)) {
      nextDays[date] = {
        ...day,
        topics: parseDayTopics(date, day.rawText, nextPlaces, day.topics, nowIso),
      };
    }

    const nextVault: VaultData = {
      ...currentVault,
      places: nextPlaces,
      days: nextDays,
      updatedAt: nowIso,
    };
    commitVault(nextVault);
    persistVault(nextVault);
  };

  const handleChangePassword = async (
    currentPassword: string,
    newPassword: string,
  ): Promise<boolean> => {
    const currentVault = vaultRef.current;
    if (!currentVault || changingPasswordRef.current) return false;
    changingPasswordRef.current = true;
    clearPendingSave();
    try {
      const newKey = await changeVaultPassword(currentPassword, newPassword, currentVault);
      if (!newKey || !vaultRef.current) return false;
      setCryptoKey(newKey);
      setSaveStatus('saved');
      return true;
    } finally {
      changingPasswordRef.current = false;
    }
  };

  const handleAddCategory = (label: string): boolean => {
    const currentVault = vaultRef.current;
    if (!currentVault) return false;
    const current = getActiveCategories(currentVault);
    const created = createCategoryItem(label, current);
    if (!created) return false;

    const nextVault: VaultData = {
      ...currentVault,
      categories: [...current, created],
      updatedAt: new Date().toISOString(),
    };
    commitVault(nextVault);
    persistVault(nextVault);
    return true;
  };

  const handleRemoveCategory = (categoryId: string) => {
    const currentVault = vaultRef.current;
    if (!currentVault) return;
    const current = getActiveCategories(currentVault);
    const nextCategories = current.filter((c) => c.id !== categoryId);

    // Note: existing topics and photos retain their saved category as history.
    const nextVault: VaultData = {
      ...currentVault,
      categories: nextCategories,
      updatedAt: new Date().toISOString(),
    };
    commitVault(nextVault);
    persistVault(nextVault);
  };

  if (checkingVault) {
    return (
      <div className="min-h-screen bg-[#1e1f26] text-zinc-200 flex flex-col items-center justify-center gap-3">
        <img
          src="./icon.svg"
          alt="MeuDiario"
          className="w-16 h-16 rounded-2xl shadow-lg animate-pulse"
        />
        <span className="text-sm font-semibold tracking-tight text-zinc-300">
          MeuDiario
        </span>
      </div>
    );
  }

  if (!cryptoKey || !vault) {
    return (
      <LockScreen
        hasVault={hasVault}
        onCreateVault={handleCreateVault}
        onUnlockVault={handleUnlockVault}
        onRestoreBackup={handleRestoreBackup}
      />
    );
  }

  return (
    <div className="h-screen bg-[#1e1f26] text-zinc-100 flex flex-col max-w-lg mx-auto border-x border-white/[0.07]">
      <main className="flex-1 min-h-0">
        {activeTab === 'diary' && (
          <DiaryEditor
            vault={vault}
            selectedDate={selectedDate}
            onSelectDate={setSelectedDate}
            onUpdateDayText={handleUpdateDayText}
            onUpdateLearning={handleUpdateLearning}
            onOpenNewPlace={(type, defaultName, onCreatedInsert) =>
              setPlaceModal({
                open: true,
                defaultType: type,
                defaultName,
                onCreatedInsert,
              })
            }
            saveStatus={saveStatus}
            photos={dayPhotos}
            onAttachPhotos={handleAttachPhotos}
            onUpdatePhotoMeta={handleUpdatePhotoMeta}
            onDeletePhoto={handleDeletePhoto}
            attachingPhotos={attachingPhotos}
            showBackupReminder={!reminderDismissed && shouldShowBackupReminder(vault)}
            onGoToBackup={() => setActiveTab('settings')}
            onDismissBackupReminder={() => setReminderDismissed(true)}
          />
        )}

        {activeTab === 'timeline' && (
          <TimelineView
            vault={vault}
            cryptoKey={cryptoKey}
            onOpenDate={(date) => {
              setSelectedDate(date);
              setActiveTab('diary');
            }}
          />
        )}

        {activeTab === 'places' && (
          <ReportsAndPlacesView
            vault={vault}
            cryptoKey={cryptoKey}
            onAddPlace={(type) => setPlaceModal({ open: true, defaultType: type })}
            onEditPlace={(place) => setPlaceModal({ open: true, initialPlace: place })}
            onDeletePlace={handleDeletePlace}
          />
        )}

        {activeTab === 'settings' && (
          <SettingsView
            vault={vault}
            onLock={handleLock}
            onChangePassword={handleChangePassword}
            onExportBackup={handleExportBackup}
            onImportBackup={handleRestoreBackup}
            onAddCategory={handleAddCategory}
            onRemoveCategory={handleRemoveCategory}
          />
        )}
      </main>

      {/* Bottom Mobile Navigation */}
      <nav className="grid grid-cols-4 gap-1 px-3 pt-2 pb-[max(0.75rem,env(safe-area-inset-bottom))] bg-[#262830]/95 backdrop-blur-xl border-t border-white/[0.08] shrink-0">
        <button
          type="button"
          onClick={() => setActiveTab('diary')}
          className={`flex flex-col items-center justify-center py-2 gap-0.5 text-[11px] font-medium active:scale-95 transition ${
            activeTab === 'diary' ? 'text-violet-300' : 'text-zinc-400'
          }`}
        >
          <span
            className={`px-3 py-1 rounded-full transition-colors ${
              activeTab === 'diary' ? 'bg-violet-400/15' : ''
            }`}
          >
            <BookOpen className="w-4 h-4" />
          </span>
          <span>Diário</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('timeline')}
          className={`flex flex-col items-center justify-center py-2 gap-0.5 text-[11px] font-medium active:scale-95 transition ${
            activeTab === 'timeline' ? 'text-violet-300' : 'text-zinc-400'
          }`}
        >
          <span
            className={`px-3 py-1 rounded-full transition-colors ${
              activeTab === 'timeline' ? 'bg-violet-400/15' : ''
            }`}
          >
            <Clock className="w-4 h-4" />
          </span>
          <span>Timeline</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('places')}
          className={`flex flex-col items-center justify-center py-2 gap-0.5 text-[11px] font-medium active:scale-95 transition ${
            activeTab === 'places' ? 'text-violet-300' : 'text-zinc-400'
          }`}
        >
          <span
            className={`px-3 py-1 rounded-full transition-colors ${
              activeTab === 'places' ? 'bg-violet-400/15' : ''
            }`}
          >
            <MapPin className="w-4 h-4" />
          </span>
          <span>Lugares</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('settings')}
          className={`flex flex-col items-center justify-center py-2 gap-0.5 text-[11px] font-medium active:scale-95 transition ${
            activeTab === 'settings' ? 'text-violet-300' : 'text-zinc-400'
          }`}
        >
          <span
            className={`px-3 py-1 rounded-full transition-colors ${
              activeTab === 'settings' ? 'bg-violet-400/15' : ''
            }`}
          >
            <Settings className="w-4 h-4" />
          </span>
          <span>Ajustes</span>
        </button>
      </nav>

      {placeModal.open && (
        <PlaceModal
          initialPlace={placeModal.initialPlace}
          defaultType={placeModal.defaultType}
          defaultName={placeModal.defaultName}
          onClose={() => setPlaceModal({ open: false })}
          onSave={handleSavePlace}
        />
      )}
    </div>
  );
}

export default App;
