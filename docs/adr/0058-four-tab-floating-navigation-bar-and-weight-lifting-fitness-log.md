# ADR 0058: Four-Tab Floating Navigation Bar, Consolidated Add Chooser, and Offline-First Weight Lifting Fitness Log

## Status
Accepted (Amends ADR 0041)

## Context
Interval originally focused exclusively on HIIT Timers and bodyweight/corrective Exercises, using a two-tab Floating Navigation Bar (`Workouts` and `Exercise Library`) paired with stacked bottom-right FABs for "Generate with AI" and "Create Custom" (ADR 0041).

Expanding Interval into a unified HIIT and Weight Lifting companion introduced two new top-level destinations (**Routines** and **Analytics**), four distinct workout creation workflows (AI Weight Lifting, AI HIIT, Manual Weight Lifting, Manual Timer), user preferences (`lbs` / `kg`), and rich offline lifting/body-weight persistence. Keeping two tabs and stacked FABs could no longer scale cleanly without crowding the viewport or burying core strength workflows. At the same time, existing HIIT-only users upgrading to this release must retain all persisted Timers, stats, badges, and legal acceptance with zero data loss or migration friction (ADR 0034).

## Decision

1. **Four-Tab Floating Navigation Bar (Amends ADR 0041)**:
   - Upgraded the centered translucent floating pill in `SelectTimerScreen` from two slots (`width: "50%"`) to four equal icon-only slots (`width: "75%"`, `minWidth: 240`, `maxWidth: 340`), preserving the opaque outer shadow shell (`RADIUS.md`, `SHADOWS.floating`) and clipped translucent inner surface (`Colors.surface.floatingNav`, `padding: 4`, `overflow: "hidden"`).
   - **Tab Order & Iconography**:
     1. **Routines**: `time` / `time-outline` (`tab-routines`)
     2. **Workouts**: Custom lightweight SVG `WorkoutsTabIcon` combining barbell + timer glyphs (`tab-workouts`)
     3. **Analytics**: `stats-chart` / `stats-chart-outline` (`tab-analytics`)
     4. **Exercise Library**: `book` / `book-outline` (`tab-library`)
   - **Animated Active Indicator Pill**: The Reanimated sliding pill (`Colors.surface.tintActive`, `borderRadius: 12`) glides smoothly across four measured slots (`trackWidth / 4`) using spring physics (`TAB_INDICATOR_SPRING_CONFIG`) with light haptic feedback.
   - **Synchronized Screen Tracking**: Extended `RootTabScreen` in `src/navigation/screenTracking.ts` to track all four root tabs (`"Routines" | "Workouts" | "Analytics" | "ExerciseLibrary"`) via Firebase Analytics and Crashlytics `current_screen` attributes.

2. **Smart Default Launch Tab**:
   - On initial root load, `SelectTimerScreen` checks persisted Routines (`@interval_routines`).
   - If `routines.length > 0`, the app launches directly onto the **Routines** tab so returning routine users see their next scheduled workout immediately.
   - If `routines.length === 0` (including all new users and upgrading HIIT-only users), the app defaults to the **Workouts** tab so existing Timers are immediately visible without hitting an empty screen.

3. **Consolidated `+` FAB & `AddWorkoutChooser` Screen (Amends ADR 0041)**:
   - Replaced the stacked dual FABs on the Workouts tab with a single `56x56` primary `+` FAB (`btn-add-workout`, `RADIUS.md`, `Colors.primary`, `SHADOWS.fab`) that navigates to the dedicated `AddWorkoutChooser` stack screen.
   - `AddWorkoutChooserScreen` presents four borderless surface cards (`SHADOWS.card`, `RADIUS.md`) for:
     1. Generate Weight Lifting Workout (offline AI)
     2. Generate HIIT Workout (offline AI)
     3. Create Weight Lifting Workout Manually
     4. Create Timer Manually
   - On the **Routines** tab, a matching single `56x56` `+` FAB (`btn-add-routine`) navigates directly to `CreateRoutine`.

4. **Header Settings Bottom Sheet**:
   - Replaced the standalone header legal-info icon with a Settings gear button (`settings-header-btn`) opening `SettingsBottomSheet`, which houses the `lbs` / `kg` Weight Unit Preference toggle (`PreferencesContext`) alongside the Legal & Medical Disclaimer review entry.

5. **Offline-First Additive AsyncStorage Architecture (ADR 0005, ADR 0034)**:
   - All pre-existing storage keys (`@hiit_timers`, `@hiit_initialized`, `@interval_user_stats`, `@interval_badge_timestamps`, `@legal_disclaimer_accepted`, `@legal_disclaimer_accepted_date`, `@interval_voice_control_enabled`) remain untouched in shape and semantics.
   - New collections use additive `@interval_*` keys:
     - `@interval_user_preferences` (defaults to `{ weightUnit: "lbs" }`)
     - `@interval_lifting_workouts` (reusable `LiftingWorkout` templates)
     - `@interval_lifting_sessions` (append-only timestamped `LiftingSessionLog` entries)
     - `@interval_unified_workout_order` (mixed Timer + Lifting display order on the Workouts tab)
     - `@interval_routines` (`Routine` records with `headIndex` circular linked-list slot rotation)
     - `@interval_deload_prompt_dismissed_ts` (per-gap inactivity prompt snooze)
     - `@interval_body_weight_logs` (dated body weight entries)
   - **Canonical `lbs` Storage**: All persisted lifting weights, deload baselines, session volumes, and body weight logs are stored canonically in `lbs` and converted to/from `kg` strictly at display, input, chart, and plate-rounding (`5 lbs` / `2.5 kg`) boundaries so toggling units never mutates historical records.
   - **Client-Side AI & Zero-Dependency SVG Charts**: Equipment-aware weight lifting generation runs deterministically offline (ADR 0003), and Analytics line charts render using the already-installed `react-native-svg` package without adding native chart dependencies.
   - **Instant Achievement Alerts**: Added `AchievementAlertProvider` at the app root paired with an active workout session guard (`isWorkoutSessionActive`) so achievements unlocked outside an active Timer or Weight Lifting session display immediately via the standardized Badge & Award Modal Overlay, while mid-session unlocks defer cleanly to workout completion.

6. **Telemetry & Localization Parity**:
   - Extended `analyticsService` (ADR 0056) with `lifting_workout_created`, `lifting_workout_generated`, `lifting_session_completed`, `routine_created`, `deload_applied`, `deload_recovered`, and `body_weight_logged` events, and recorded storage/runtime failures via `crashlyticsService`.
   - Maintained 100% EN/ES/FR localization parity across all new screens, tabs, equipment-based strength exercises, lifting badges, deload prompts, and chart labels (ADR 0028, ADR 0033).

## Consequences
- **Clean, scalable root navigation**: Four recognizable icon-only tabs and a single `+` FAB eliminate visual clutter while supporting both HIIT and Weight Lifting creation workflows.
- **Zero-friction upgrade safety**: Existing HIIT-only users upgrade seamlessly, launch directly onto the Workouts tab with all existing Timers, streaks, badges, and legal acceptance preserved, and default to `lbs` with zero migration prompts.
- **Future-proof offline persistence**: Additive `@interval_*` keys and canonical `lbs` storage guarantee reversible unit switching, accurate long-term Analytics, and full offline reliability.
