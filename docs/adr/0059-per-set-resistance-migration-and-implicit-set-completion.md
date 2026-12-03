# ADR 0059: Per-Set Resistance Schema Migration and Implicit Set Completion

## Status
Accepted (Amends ADR 0058)

## Context
The initial Weight Lifting Fitness Log (ADR 0058) introduced `LiftingWorkout` templates and `LiftingSessionLog` records with two usability and modeling constraints that surfaced during real-world daily lifting sessions:

1. **Exercise-Level Fitness Band Tracking**: Storing `usedBand` and `bandColor` at the exercise level prevented lifters from mixing weighted sets and resistance band sets within the same Exercise (e.g., warming up or doing drop sets with a band) or varying band colors across progressive sets (e.g., yellow on Set 1, red on Set 2).
2. **High-Friction Active Logging & Incomplete Session Timestamps**: Active lifting sessions rendered every Exercise fully expanded and required users to manually check off every individual set before tapping Finish—creating 15–25 redundant taps during routine workouts where weights and reps match the previous session. Additionally, `LiftingSessionLog` persisted only `completedAt` and `durationSeconds` without recording the explicit `startedAt` timestamp.

Upgrading users already have persisted `@interval_lifting_workouts`, `@interval_lifting_sessions`, and `@interval_user_preferences` records in `AsyncStorage`, so schema changes must migrate seamlessly without data loss or manual user intervention (ADR 0034).

## Decision

1. **Per-Set Resistance Schema & Idempotent On-Load Migration**:
   - Extend `LiftingSet` and `LoggedLiftingSet` with optional `resistanceType?: "weight" | "band"` (defaulting to `"weight"`) and `bandColor?: BandColor` (`yellow`, `red`, `green`, `blue`, `black`, `purple`).
   - Retain legacy exercise-level `usedBand` and `bandColor` fields as optional/deprecated on the TypeScript models for backward-compatible deserialization.
   - Normalize legacy persisted workouts (`@interval_lifting_workouts`) and session logs (`@interval_lifting_sessions`) idempotently on load:
     - If a legacy exercise had `usedBand: true` and a set has `weightLbs === 0` with no explicit `resistanceType`, normalize that set to `resistanceType: "band"` using the exercise's `bandColor` (defaulting to `"red"` if missing).
     - Weighted sets (`weightLbs > 0` or non-band legacy exercises) normalize to `resistanceType: "weight"`.
   - Band sets store `weightLbs: 0`. Deload calculations scale only weighted sets (`resistanceType !== "band"` and `weightLbs > 0`) and leave band sets untouched. Weight-based Analytics charts (Total Volume and Exercise Progression) evaluate weighted sets (`weightLbs > 0`), while sessions containing band sets still count toward workout totals, streaks, and Routine completion.
   - Adding a new set (`+ Add Set`) inherits the previous set's `resistanceType`, `bandColor`, `weightLbs`, and `reps` to keep multi-set entry fast.

2. **Implicit Set Completion & Start/End Timestamps**:
   - Remove per-set completion checkboxes and the "No sets completed" confirmation warning from the active Weight Lifting Workout screen.
   - When the user taps Done / Finish Workout, all listed sets with `reps > 0` are logged as `completed: true`. Users can still remove a skipped set or set `reps` to `0` by expanding the exercise inline.
   - Persist `startedAt: number` alongside `completedAt: number` and `durationSeconds: number` on `LiftingSessionLog` (capturing `startedAt` on session mount and `completedAt` on Finish). Legacy logs without `startedAt` derive a deterministic fallback of `completedAt - durationSeconds * 1000`.
   - Routine-launched lifting sessions advance the Routine's `headIndex` only when qualifying (at least one set with `reps > 0`), while Workouts-tab launches never advance any Routine.

3. **Compact-by-Default Active Lifting View**:
   - Add `workoutLayout: "compact" | "expanded"` (defaulting to `"compact"`) to `UserPreferences` (`@interval_user_preferences`), configurable in `SettingsBottomSheet`.
   - On the active Weight Lifting Workout screen, **Compact** mode renders each Exercise as a single/minimal-line accordion summary row (`sets × reps • weight`, `sets × reps • <Color> Band`, or a concise mixed-set summary) with tap-to-expand inline editing. Template creation/editing (`CreateLiftingWorkoutScreen`) remains expanded.

## Considered Options

- **One-time versioned migration script vs. Idempotent on-load normalization** (*chosen*): A one-time migration flag adds state-drift risk if storage is restored or partially upgraded. Idempotent on-load normalization is pure, self-healing, easy to test against legacy storage fixtures, and requires no extra migration keys.
- **Estimated equivalent `lbs` for resistance bands vs. `weightLbs: 0` exclusion from weight-volume charts** (*chosen*): Band tension varies widely by manufacturer, anchor geometry, and stretch length; estimating pounds would distort Total Volume and Exercise Progression charts. Keeping `weightLbs: 0` preserves analytical integrity while still crediting workout totals, streaks, and Routine advancement.
- **Explicit per-set checkboxes vs. Implicit set completion on Finish** (*chosen*): Routine lifters frequently repeat their pre-filled template weights and reps; implicit completion reduces routine logging to a single tap while preserving per-set deletion or zero-rep exclusion when a session deviates from the plan.

## Consequences

- **Frictionless daily logging**: Routine lifting sessions can be reviewed at a glance in Compact Workout View and logged with a single tap on Finish, with accurate start-to-end timestamps.
- **Accurate per-set resistance modeling**: Lifters can freely combine weighted and band sets or vary band colors across sets within the same Exercise.
- **Zero-loss upgrades**: Existing users' exercise-level band templates, historical session logs, and preferences upgrade transparently on load without breaking Analytics or Deload calculations.
- **Accepted trade-off**: If a user skips an individual set without removing it or setting its reps to `0`, that set is logged as completed. This is mitigated by one-tap inline row expansion and quick set removal.
