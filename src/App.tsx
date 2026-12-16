import { useCallback, useEffect, useRef, useState } from 'react';
import { BookOpen, Lightbulb, MapPin, Shield } from 'lucide-react';
import type { Place, PlaceType, VaultData } from './types/diary';
import { getTodayIso } from './lib/dateUtils';
import { parseDayTopics } from './lib/topicParser';
import { shouldShowBackupReminder } from './lib/diarySearch';
import {
  changeVaultPassword,
  exportEncryptedBackup,
  hasExistingVault,
  importEncryptedBackup,
  initializeVault,
  saveVault,
  unlockVault,
} from './lib/storage';
import { LockScreen } from './components/LockScreen';
import { DiaryEditor } from './components/DiaryEditor';
import { ReportsAndPlacesView } from './components/ReportsAndPlacesView';
import { SettingsView } from './components/SettingsView';
import { LearningsView } from './components/LearningsView';
import { PlaceModal } from './components/PlaceModal';

type Tab = 'diary' | 'learnings' | 'places' | 'settings';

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

  const [activeTab, setActiveTab] = useState<Tab>('diary');
  const [selectedDate, setSelectedDate] = useState<string>(getTodayIso);
  const [saveStatus, setSaveStatus] = useState<'saved' | 'saving'>('saved');
  const [placeModal, setPlaceModal] = useState<PlaceModalState>({ open: false });
  const [reminderDismissed, setReminderDismissed] = useState(false);

  const saveTimerRef = useRef<number | null>(null);
  const hiddenAtRef = useRef<number | null>(null);

  useEffect(() => {
    hasExistingVault()
      .then((exists) => {
        setHasVault(exists);
      })
      .finally(() => {
        setCheckingVault(false);
      });
  }, []);

  const persistVault = useCallback(
    (nextVault: VaultData) => {
      if (!cryptoKey) return;
      setSaveStatus('saving');
      if (saveTimerRef.current !== null) {
        window.clearTimeout(saveTimerRef.current);
      }
      saveTimerRef.current = window.setTimeout(() => {
        saveVault(cryptoKey, nextVault).finally(() => {
          setSaveStatus('saved');
        });
      }, 250);
    },
    [cryptoKey],
  );

  const handleCreateVault = async (password: string) => {
    const { key, data } = await initializeVault(password);
    setCryptoKey(key);
    setVault(data);
    setHasVault(true);
  };

  const handleUnlockVault = async (password: string): Promise<boolean> => {
    const result = await unlockVault(password);
    if (!result) return false;
    setCryptoKey(result.key);
    setVault(result.data);
    return true;
  };

  const handleRestoreBackup = async (backupJson: string, password: string) => {
    const result = await importEncryptedBackup(backupJson, password);
    setCryptoKey(result.key);
    setVault(result.data);
    setHasVault(true);
  };

  const handleLock = useCallback(() => {
    setCryptoKey(null);
    setVault(null);
  }, []);

  // Auto-lock after 2 minutes in background or 5 minutes of inactivity
  useEffect(() => {
    if (!cryptoKey || !vault) return;

    const BACKGROUND_LOCK_MS = 2 * 60 * 1000;
    const IDLE_LOCK_MS = 5 * 60 * 1000;

    let idleTimer = window.setTimeout(() => {
      handleLock();
    }, IDLE_LOCK_MS);

    const resetIdle = () => {
      window.clearTimeout(idleTimer);
      idleTimer = window.setTimeout(() => {
        handleLock();
      }, IDLE_LOCK_MS);
    };

    const handleVisibility = () => {
      if (document.visibilityState === 'hidden') {
        hiddenAtRef.current = Date.now();
      } else if (document.visibilityState === 'visible') {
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
      window.removeEventListener('pointerdown', resetIdle);
      window.removeEventListener('keydown', resetIdle);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [cryptoKey, vault, handleLock]);

  const handleExportBackup = async (): Promise<string> => {
    const json = await exportEncryptedBackup();
    if (vault && cryptoKey) {
      const nextVault: VaultData = {
        ...vault,
        lastBackupAt: new Date().toISOString(),
      };
      setVault(nextVault);
      await saveVault(cryptoKey, nextVault);
    }
    setReminderDismissed(false);
    return json;
  };

  const handleUpdateDayText = (date: string, rawText: string) => {
    if (!vault) return;
    const nowIso = new Date().toISOString();
    const existingDay = vault.days[date];
    const topics = parseDayTopics(
      date,
      rawText,
      vault.places,
      existingDay?.topics ?? [],
      nowIso,
    );

    const nextDays = { ...vault.days };
    const existingLearning = existingDay?.learningOfTheDay ?? '';
    if (rawText.trim() === '' && topics.length === 0 && existingLearning.trim() === '') {
      delete nextDays[date];
    } else {
      nextDays[date] = {
        date,
        rawText,
        learningOfTheDay: existingDay?.learningOfTheDay,
        topics,
        updatedAt: nowIso,
      };
    }

    const nextVault: VaultData = {
      ...vault,
      days: nextDays,
      updatedAt: nowIso,
    };
    setVault(nextVault);
    persistVault(nextVault);
  };

  const handleUpdateLearning = (date: string, learningOfTheDay: string) => {
    if (!vault) return;
    const nowIso = new Date().toISOString();
    const existingDay = vault.days[date];
    const rawText = existingDay?.rawText ?? '';
    const topics = existingDay?.topics ?? [];

    const nextDays = { ...vault.days };
    if (rawText.trim() === '' && topics.length === 0 && learningOfTheDay.trim() === '') {
      delete nextDays[date];
    } else {
      nextDays[date] = {
        date,
        rawText,
        learningOfTheDay,
        topics,
        updatedAt: nowIso,
      };
    }

    const nextVault: VaultData = {
      ...vault,
      days: nextDays,
      updatedAt: nowIso,
    };
    setVault(nextVault);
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
    if (!vault) return;
    const nowIso = new Date().toISOString();
    const id = placeInput.id ?? crypto.randomUUID();
    const existing = vault.places[id];

    const savedPlace: Place = {
      id,
      name: placeInput.name,
      type: placeInput.type,
      cityName: placeInput.cityName,
      latitude: placeInput.latitude,
      longitude: placeInput.longitude,
      googleMapsUrl: placeInput.googleMapsUrl,
      createdAt: existing?.createdAt ?? nowIso,
      updatedAt: nowIso,
    };

    const nextPlaces = {
      ...vault.places,
      [id]: savedPlace,
    };

    // Re-parse days so any existing @/# mentions link to the new/updated place
    const nextDays = { ...vault.days };
    for (const [date, day] of Object.entries(nextDays)) {
      nextDays[date] = {
        ...day,
        topics: parseDayTopics(date, day.rawText, nextPlaces, day.topics, nowIso),
      };
    }

    const nextVault: VaultData = {
      ...vault,
      places: nextPlaces,
      days: nextDays,
      updatedAt: nowIso,
    };

    setVault(nextVault);
    persistVault(nextVault);

    const insertCb = placeModal.onCreatedInsert;
    setPlaceModal({ open: false });

    if (insertCb) {
      const symbol = savedPlace.type === 'restaurant' ? '@' : '#';
      insertCb(`${symbol}${savedPlace.name}`);
    }
  };

  const handleDeletePlace = (placeId: string) => {
    if (!vault) return;
    const nowIso = new Date().toISOString();
    const nextPlaces = { ...vault.places };
    delete nextPlaces[placeId];

    const nextDays = { ...vault.days };
    for (const [date, day] of Object.entries(nextDays)) {
      nextDays[date] = {
        ...day,
        topics: parseDayTopics(date, day.rawText, nextPlaces, day.topics, nowIso),
      };
    }

    const nextVault: VaultData = {
      ...vault,
      places: nextPlaces,
      days: nextDays,
      updatedAt: nowIso,
    };
    setVault(nextVault);
    persistVault(nextVault);
  };

  const handleChangePassword = async (
    currentPassword: string,
    newPassword: string,
  ): Promise<boolean> => {
    if (!vault) return false;
    const newKey = await changeVaultPassword(currentPassword, newPassword, vault);
    if (!newKey) return false;
    setCryptoKey(newKey);
    return true;
  };

  if (checkingVault) {
    return (
      <div className="min-h-screen bg-slate-950 text-slate-400 flex items-center justify-center text-sm">
        Carregando VagDiário...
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
    <div className="h-screen bg-slate-950 text-slate-100 flex flex-col max-w-lg mx-auto border-x border-slate-900">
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
            showBackupReminder={!reminderDismissed && shouldShowBackupReminder(vault)}
            onGoToBackup={() => setActiveTab('settings')}
            onDismissBackupReminder={() => setReminderDismissed(true)}
          />
        )}

        {activeTab === 'learnings' && (
          <LearningsView
            vault={vault}
            onOpenDate={(date) => {
              setSelectedDate(date);
              setActiveTab('diary');
            }}
          />
        )}

        {activeTab === 'places' && (
          <ReportsAndPlacesView
            vault={vault}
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
          />
        )}
      </main>

      {/* Bottom Mobile Navigation */}
      <nav className="grid grid-cols-4 bg-slate-900 border-t border-slate-800 shrink-0">
        <button
          type="button"
          onClick={() => setActiveTab('diary')}
          className={`flex flex-col items-center justify-center py-2.5 gap-1 text-[11px] font-medium ${
            activeTab === 'diary' ? 'text-amber-400' : 'text-slate-400'
          }`}
        >
          <BookOpen className="w-4 h-4" />
          <span>Diário</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('learnings')}
          className={`flex flex-col items-center justify-center py-2.5 gap-1 text-[11px] font-medium ${
            activeTab === 'learnings' ? 'text-amber-400' : 'text-slate-400'
          }`}
        >
          <Lightbulb className="w-4 h-4" />
          <span>Aprendizados</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('places')}
          className={`flex flex-col items-center justify-center py-2.5 gap-1 text-[11px] font-medium ${
            activeTab === 'places' ? 'text-amber-400' : 'text-slate-400'
          }`}
        >
          <MapPin className="w-4 h-4" />
          <span>Lugares</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('settings')}
          className={`flex flex-col items-center justify-center py-2.5 gap-1 text-[11px] font-medium ${
            activeTab === 'settings' ? 'text-amber-400' : 'text-slate-400'
          }`}
        >
          <Shield className="w-4 h-4" />
          <span>Segurança</span>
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
