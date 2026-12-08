# Self-Contained Routine and Weight Lifting Deep-Link Sharing

Interval is strictly offline-first with no cloud backend or server-hosted link shortener, yet users need to share Weight Lifting Workouts and multi-workout Routines just as seamlessly as HIIT Timers. We extend the `interval://import` custom scheme with URL-safe Base64 (RFC 4648 base64url, unpadded) payloads for `interval://import?lifting=<encoded>` and `interval://import?routine=<encoded>`, where a shared Routine bundles its metadata, canonical slot order, and deduplicated snapshots of all referenced HIIT Timers and Weight Lifting Workouts into a single self-contained payload, and both deep-link flows open in non-destructive Import Preview screens that always persist newly created records without overwriting any existing user workouts.

## Wire Format

- **Encoding**: UTF-8 JSON serialized and encoded with URL-safe Base64 (`encodeBase64Url` / `decodeBase64Url`: `-` for `+`, `_` for `/`, trailing `=` stripped) so links contain no raw `+`, `/`, `=`, or `%`-escaped bloat. Decoders remain tolerant of percent-encoded inputs.
- **Weight Lifting Workout (`interval://import?lifting=<encoded>`)**:
  - `{ v: 1, name, isAiGenerated?, exercises: [{ name, exerciseId?, notes?, sets: [{ reps, weightLbs, resistanceType, bandColor?, bandColors? }] }] }`
  - Strips device-local and personal progression fields (`id`, `createdAt`, `updatedAt`, `lastPerformedAt`, `deloadState`).
- **Self-Contained Routine (`interval://import?routine=<encoded>`)**:
  - `{ v: 1, name, slots: [{ workoutType: "timer" | "lifting", refIndex }], timers: SharedTimerPayload[], lifting: SharedLiftingWorkoutPayload[] }`
  - Deduplicates repeated workout references across multiple slots by storing each unique Timer or Weight Lifting Workout snapshot once in `timers` / `lifting` and pointing slots to it via `refIndex`. Orphaned slot references (pointing to deleted workouts) are omitted during serialization.

## Non-Destructive Import Semantics

- Opening `interval://import?lifting=...` routes to `CreateLiftingWorkout` in Import Preview mode (`isImportPreview: true`) with a review banner. Saving generates fresh workout, exercise, and set IDs and persists a new record without prompting Overwrite or modifying any existing user workout.
- Opening `interval://import?routine=...` routes to `CreateRoutine` in Import Preview mode (`importedRoutine`) with a review banner and the bundled slots pre-populated. Saving clones each unique referenced bundled Timer and Weight Lifting Workout into new records (preserving deduplication when multiple slots reference the same `refIndex`), remaps every slot's `workoutId` to the newly saved ID, and persists the new Routine with `headIndex: 0` and `lastPerformedAt: undefined`.
- Completing a native share for a HIIT Timer, Weight Lifting Workout, or Routine invokes `recordShare()` so Hype Machine and sharing badges credit all workout and routine shares consistently.

## Considered Options

- **Backend-hosted share links (short URLs stored in cloud DB)**: Keeps URLs short for very large routines, but violates Interval's offline-first, zero-account, zero-backend architecture and introduces ongoing hosting/privacy obligations.
- **Sharing Routine slot IDs only (without bundled workouts)**: Produces tiny links, but breaks immediately on a recipient's device because local workout IDs do not exist in the recipient's storage.
- **Inlining full workout snapshots per slot without deduplication**: Simpler schema, but inflates URL length for splits that repeat the same workout across multiple slots and would create duplicate copies of the same workout upon import.

## Consequences

- Shared Weight Lifting Workouts and Routines work completely offline with zero backend dependencies and never risk clobbering a recipient's existing library.
- Because the entire Routine and its referenced workouts travel inside the URL query string, unusually large routines with dozens of unique exercises could approach platform URL length limits; compact base64url encoding and per-workout deduplication mitigate this without breaking readability or schema simplicity.
- Future payload extensions should remain backward-compatible with `v: 1` decoders and strip any newly added personal history or local-only fields during serialization.
