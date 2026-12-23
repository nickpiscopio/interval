# 69. Offline `.interval` File Sharing and Auto-Save Import Pipeline

**Status:** Superseded by [ADR-0070](0070-universal-link-sharing-and-static-web-companion.md) (file-based `.interval` sharing and `react-native-blob-util` removed; the unified auto-save import pipeline and Done-mode presentation are retained).

*Amends ADRs [0002](0002-share-via-deep-links.md), [0008](0008-import-preview-screen.md), and [0061](0061-self-contained-routine-and-lifting-deep-link-sharing.md).*

## Context

Sharing Routines, Weight Lifting Workouts, and HIIT Timers via raw `interval://import?...` Base64 URLs embedded in plain text failed in practice across messaging and email clients:

1. Messaging apps (iMessage, WhatsApp, SMS, Gmail) do not linkify custom `interval://` URI schemes, so recipients saw a long, unreadable Base64 string alongside clickable App Store and Play Store links.
2. React Navigation's default `getInitialURL` 150ms race timeout could silently drop cold-start links, and synchronous `getStateFromPath` routing could not read `file://` / `content://` attachments, auto-save items, display confirmation toasts, or show error alerts.
3. Cold-start imports routed onto a 1-route stack without `Root` underneath, trapping users on the editor screen; warm-start imports while an editor was already mounted were ignored; and malformed payloads opened a blank editor instead of reporting an error.

## Decision

### 1. Versioned Offline `.interval` JSON File Format
- Introduce a versioned JSON envelope (`{ format: "interval", version: 1, type: "timer" | "lifting" | "routine", payload }`) reusing the existing self-contained share payload serializers and hydration/normalization logic (preserving Workout Colors via `normalizeWorkoutColor` and normalizing Interval colors to the Approved Interval Color Palette via `normalizeInterval`).
- Register `.interval` file associations natively on both platforms:
  - **iOS** (`app.json` + `ios/Interval/Info.plist`): Exported UTI `com.plyonest.interval.workout` conforming to `public.json` and `public.data`, bound to extension `interval` and MIME type `application/vnd.plyonest.interval+json`, with `CFBundleDocumentTypes` (`LSHandlerRank: Owner`) and `LSSupportsOpeningDocumentsInPlace: true`.
  - **Android** (`app.json` + `android/app/src/main/AndroidManifest.xml`): `ACTION_VIEW` intent filters matching `file` and `content` schemes for `.*\\.interval` paths and `application/vnd.plyonest.interval+json`.

### 2. Outbound `.interval` File Sharing
- Tapping Share on any HIIT Timer, Weight Lifting Workout, or Routine (from `SelectTimerScreen` or `CompletionScreen`) writes a sanitized `<Name>.interval` file to the app's cache directory via `react-native-blob-util` (`src/services/intervalFileService.ts`) and invokes the platform-appropriate native share sheet:
  - **iOS**: `Share.share({ title, message, url: fileUri }, { subject: title })`, natively sharing both the `.interval` file attachment and the concise localized companion message containing App Store and Play Store links (with no raw `interval://...` URL in the message body).
  - **Android**: `expo-sharing`'s `Sharing.shareAsync(fileUri, { mimeType: "application/vnd.plyonest.interval+json", dialogTitle: title })`, which exposes the cached `.interval` file via Android's `FileProvider` so messaging and email clients actually receive the file attachment (React Native's `Share.share` ignores `url` on Android).

### 3. Unified Inbound Import Pipeline & Auto-Save Done Mode
- Centralize inbound import handling in `src/services/importService.ts` and `src/navigation/index.tsx` for both `.interval` files (`file://` and Android `content://` URIs) and legacy `interval://import?...` deep links (`?timer=`, `?data=`, `?t=`, `?lifting=`, `?routine=`).
- Override `LinkingConfiguration.getInitialURL` and `subscribe` to filter out import URIs so `Navigation` handles them asynchronously without React Navigation's 150ms initial-URL timeout or competing synchronous route resets.
- Every valid imported HIIT Timer, Weight Lifting Workout, or Routine (including deduplicated bundled workouts) is immediately auto-saved to storage with fresh IDs and `createdAt`, confirmed via the localized `"%{name} saved."` toast, and presented via `CommonActions.reset` onto `[Root, EditorScreen]` in `doneMode: true` (no left Back arrow, bottom-docked **Done** button returning cleanly to `Root`, and header kebab menu available to duplicate or delete).
- Sync `CreateLiftingWorkoutScreen` and `CreateRoutineScreen` state when route params change so warm-start re-imports update the active editor cleanly even when an editor is already open.
- Malformed, truncated, unreadable, or unsupported `.interval` files or `interval://` links record a non-fatal Crashlytics error and present a localized error alert via `AlertContext` instead of opening a blank editor.

## Consequences

- Sharing works 100% offline with zero web server or backend dependencies, producing clean share cards in iMessage, WhatsApp, AirDrop, Email, and Files.
- Legacy `interval://import?...` deep links remain fully supported through the same unified auto-save pipeline.
- Native `.interval` file associations require a native iOS/Android rebuild to take effect on physical devices.
