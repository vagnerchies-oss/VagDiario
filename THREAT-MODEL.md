# Threat model: MeuDiario
<!-- threat-model-format: 1 -->

## System
MeuDiario is a client-side, offline-first personal diary Progressive Web App (PWA) built with React 19, TypeScript, Vite, and `vite-plugin-pwa`, deployed as static assets to GitHub Pages. All diary entries, places, categories, and compressed photos are encrypted in browser IndexedDB using the Web Crypto API (`PBKDF2` + `AES-256-GCM`). Tests (`src/lib/__tests__/**`, `src/test/**`) and documentation (`docs/**`) do not ship.

## Principals
- P1 Local physical/device attacker: Has temporary physical access to an unlocked or locked device, OS app-switcher previews, or browser storage (IndexedDB). Controls: UI interactions while unlocked or offline password guesses against stored ciphertext. Trusted for: nothing.
- P2 Untrusted backup/import file supplier: Supplies a `.json` backup file or image file to restore/attach. Controls: backup JSON structure, cryptographic metadata, ciphertexts, decrypted `VaultData` fields, and image `File` bytes/MIME. Trusted for: nothing.
- P3 External network / third-party APIs: OpenStreetMap Nominatim (`nominatim.openstreetmap.org`) and GitHub Actions/Pages hosting infrastructure. Controls: geocoding HTTP JSON responses and hosted static bundle integrity. Trusted for: nothing beyond explicit HTTPS geocoding queries.
- P4 Diary owner (authenticated user): Knows the local vault password. Controls: diary text, place metadata, URLs, and export triggers. Trusted for: own diary content; not trusted to survive spreadsheet formula side effects or accidental plaintext sharing without warnings.

## Assets
- A1 Confidentiality of diary entries, learning notes, place coordinates, and photos (stored in IndexedDB and exported backups).
- A2 Availability and cryptographic integrity of the local vault (preventing key/ciphertext desynchronization across password changes, restores, and debounced saves).
- A3 Integrity of the client origin and user's local machine when opening exported CSV/KML/JSON files or external links.

## Wanted
- W1 Key/ciphertext desynchronization or plaintext retention across lock, auto-lock, password change, or restore lifecycles (S1). (assumed)
- W2 Weak key derivation, non-atomic IndexedDB rotation, or unvalidated backup deserialization / prototype pollution (S1). (assumed)
- W3 XSS, unsafe URL scheme execution (`javascript:`/`data:`), or spreadsheet formula injection in UI or exports (S2, S3). (assumed)
- W4 Malformed external API responses, unintended GPS/location disclosure, or unbounded media/regex resource exhaustion (S2, S3). (assumed)
- W5 Over-privileged CI/CD permissions or missing client-side security headers / CSP gaps (S4). (assumed)

## Not wanted
(None stated by owners yet.)

## Validation
- V1 A finding names the concrete trust boundary, source file/line, affected principal/asset, and smallest effective fix.
- V2 Automated unit tests run via `npm test` and production type-check/build via `npm run build`.

## Surfaces
### S1 Vault Cryptography, Lock Lifecycle & Backup Storage
- paths: `src/lib/crypto.ts`, `src/lib/storage.ts`, `src/App.tsx`, `src/components/LockScreen.tsx`, `src/components/SettingsView.tsx`, `src/types/diary.ts`
- reached by: P1, P2, P4
- input: Passwords, `.json` backup files, IndexedDB records, visibility/inactivity events.
- invariants:
  - I1 Keys are non-extractable AES-256-GCM derived via PBKDF2-SHA256 (`600_000` iterations) with 16-byte CSPRNG salt, unique 12-byte IV, and purpose-bound AAD (`v2:verifier`, `v2:vault`, `v2:photo:<id>`) per encryption (`v: 2`, with legacy `v: 1` read support). Enforced: `src/lib/crypto.ts` `deriveKey`, `encryptJson`, `decryptJson`.
  - I2 Multi-store writes (`meta`, `vault`, `photos`) execute in a single atomic IndexedDB transaction; pending debounced saves are cleared before lock/password-change/restore; concurrent password-change/restore submissions are guarded. Enforced: `src/lib/storage.ts` `changeVaultPassword`, `importEncryptedBackup`; `src/App.tsx` `clearPendingSave`, `handleChangePassword`; `src/components/SettingsView.tsx` `pwdLoading`, `restoreLoading`.
  - I3 Backup import checks `file.size <= 50 MB` before reading into memory, validates envelope/salt/date/topic/category/photo fields (rejecting `__proto__`/`constructor`/`prototype`), decrypts all photos, and upgrades legacy/lower-iteration backups to `600_000` iterations and `v: 2` AAD. Enforced: `src/lib/storage.ts` `importEncryptedBackup`; `src/components/LockScreen.tsx` `handleFileChange`; `src/components/SettingsView.tsx` `handleFilePick`.
  - I4 Auto-lock clears in-memory `cryptoKey`, `vault`, `placeModal`, and `dayPhotos` after 2 min background or 5 min idle, and in-flight async handlers (`handleAttachPhotos`, `handleChangePassword`) abort state commits if locked mid-flight. Enforced: `src/App.tsx` `handleLock`, `handleAttachPhotos`, `handleChangePassword`.
- sinks: `crypto.subtle`, IndexedDB `put`/`clear`, React state holding decrypted data.

### S2 Diary Parsing, Search, Timeline & UI Rendering
- paths: `src/lib/topicParser.ts`, `src/lib/diarySearch.ts`, `src/lib/autocomplete.ts`, `src/lib/timeline.ts`, `src/lib/dateUtils.ts`, `src/lib/categories.ts`, `src/components/DiaryEditor.tsx`, `src/components/HistoryAndSearchModal.tsx`, `src/components/TimelineView.tsx`, `src/components/LearningsView.tsx`, `src/components/CalendarModal.tsx`, `src/main.tsx`
- reached by: P2, P4
- input: Stored/imported `DayEntry` and `Place` records, user search queries, raw diary text, photo `File` selections.
- invariants:
  - I5 All dynamic `places[id]` / `photosById[id]` dictionary lookups guard own-property membership (`Object.prototype.hasOwnProperty.call`). Enforced: `src/lib/timeline.ts`, `src/components/DiaryEditor.tsx`, `src/components/TimelineView.tsx`.
  - I6 Date parsing validates `YYYY-MM-DD` format and finite `Date` values before `Intl.DateTimeFormat`. Enforced: `src/lib/dateUtils.ts` `parseLocalDate`.
  - I7 Blob preview URLs are revoked on overwrite, modal close, and unmount. Enforced: `src/components/DiaryEditor.tsx` `revokePreviewUrls`.
- sinks: JSX rendering, `RegExp` compilation, `URL.createObjectURL`, `Intl.DateTimeFormat`.

### S3 External APIs, URLs, Media & Plaintext Exports
- paths: `src/lib/exporters.ts`, `src/lib/download.ts`, `src/lib/mapsUrl.ts`, `src/lib/nominatim.ts`, `src/lib/imageCompression.ts`, `src/lib/placeUsage.ts`, `src/components/PlaceModal.tsx`, `src/components/ReportsAndPlacesView.tsx`
- reached by: P2, P3, P4
- input: Google Maps URLs, Nominatim JSON responses, image `File` uploads, exported vault data.
- invariants:
  - I8 External URLs are restricted to `http:`/`https:` via `new URL()` before rendering or CSV export. Enforced: `src/lib/mapsUrl.ts` `sanitizeHttpUrl`; `src/lib/exporters.ts` `exportPlacesCsv`.
  - I9 CSV cells neutralize spreadsheet formula prefixes (`=`, `+`, `-`, `@`, `\t`, `\r`) except plain signed numbers/coordinates, and KML escapes XML characters and filters invalid coordinates. Enforced: `src/lib/exporters.ts` `csvEscape`, `xmlEscape`, `exportPlacesKml`.
  - I10 Nominatim responses are validated (`Array.isArray`, `isValidLatLng`) with a 10s `AbortController` timeout, and photo attachment (`DiaryEditor.tsx`, `imageCompression.ts`) enforces MIME allowlist and 20 MB limit before creating object URLs or decoding. Enforced: `src/lib/nominatim.ts` `searchPlaceCoordinates`; `src/lib/imageCompression.ts` `compressImageFile`; `src/components/DiaryEditor.tsx` `handlePhotoInputChange`.
- sinks: `<a href>`, `fetch()`, `<canvas>` image decoding, Blob downloads.

### S4 HTML Shell, Build Configuration & CI/CD Pipeline
- paths: `index.html`, `vite.config.ts`, `tsconfig.json`, `package.json`, `package-lock.json`, `.github/workflows/deploy.yml`, `.gitignore`, `public/icon.svg`
- reached by: P1, P3
- input: Hosted static origin, npm dependency graph, GitHub Actions workflow triggers.
- invariants:
  - I11 Meta CSP restricts `default-src 'self'`, `script-src 'self'`, `object-src 'none'`, `base-uri 'self'`, `form-action 'self'`, and `connect-src` to `'self'` and `https://nominatim.openstreetmap.org`, with `referrer` set to `no-referrer`. Enforced: `index.html`.
  - I12 CI/CD grants `pages: write` and `id-token: write` only to the `deploy` job, pins third-party actions to commit SHAs, disables credential persistence in `build`, and restricts `github-pages` environment deployments to `main`. Enforced: `.github/workflows/deploy.yml` and GitHub Environment settings.
- sinks: GitHub Pages deployment, browser CSP evaluation.

## Global invariants
- G1 Zero `dangerouslySetInnerHTML`, `innerHTML`, `outerHTML`, `document.write`, or plaintext `localStorage`/`sessionStorage` persistence of diary data across `src/`.
