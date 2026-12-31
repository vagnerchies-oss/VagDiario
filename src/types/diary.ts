export type PlaceType = 'restaurant' | 'city';

export interface Place {
  id: string;
  name: string;
  type: PlaceType;
  cityName?: string;
  latitude?: number;
  longitude?: number;
  googleMapsUrl?: string;
  lastUsedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface Topic {
  id: string;
  date: string; // YYYY-MM-DD
  order: number;
  category?: string;
  text: string;
  restaurantIds: string[];
  cityIds: string[];
  createdAt: string;
  updatedAt: string;
}

export interface DecryptedPhoto {
  id: string;
  date: string;
  dataUrl: string;
  width: number;
  height: number;
  sizeBytes: number;
  note?: string;
  tag?: string;
  category?: string;
  createdAt: string;
}

export interface DayEntry {
  date: string; // YYYY-MM-DD
  rawText: string;
  learningOfTheDay?: string;
  photoIds?: string[];
  topics: Topic[];
  updatedAt: string;
}

export interface QuickCategory {
  id: string;
  label: string;
  tag: string;
}

export interface VaultData {
  version: 1;
  days: Record<string, DayEntry>;
  places: Record<string, Place>;
  categories?: QuickCategory[];
  lastBackupAt?: string;
  updatedAt: string;
}

export interface EncryptedEnvelope {
  v: 1 | 2;
  iv: string; // base64
  ciphertext: string; // base64
}

export interface VaultMeta {
  id: 'meta';
  salt: string; // base64
  iterations: number;
  verifier: EncryptedEnvelope;
}
