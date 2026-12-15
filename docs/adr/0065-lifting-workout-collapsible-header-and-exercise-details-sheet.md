# ADR 0065: Weight Lifting Workout Collapsible Header, Save-on-Back, and Shared Exercise Details Bottom Sheet

## Status
Accepted (amends ADR 0059 and ADR 0064; amended by [ADR 0066](./0066-unified-editor-chrome-autosave-undo-and-session-recovery.md))

## Context
Following ADR 0064's redesign of `CreateRoutineScreen` (collapsible edge-to-edge top header card, bottom-right `+` FAB, and save-on-back), `CreateLiftingWorkoutScreen` still used a static `ScreenHeader`, an in-list Workout Name card, a top-right `+` button with a two-step chooser sheet, always-expanded inline Exercise cards, and a docked bottom "Save Workout" bar (with an "Overwrite" vs. "Save as New" prompt). Meanwhile, `LiftingWorkoutScreen` (performing a workout) used inline expandable accordion cards controlled by a `workoutLayout` (`"compact" | "expanded"`) setting introduced in ADR 0059.

Maintaining three different card/editing patterns across Timers (`EditIntervalModal` bottom sheet), Routines (collapsible header + FAB + save-on-back), and Weight Lifting Workouts (inline expanded cards vs. inline accordions + explicit Save bar) fragmented the UX and limited how many exercises fit on screen at once.

## Decision
Unify Weight Lifting Workout creation, editing, importing, and performance around the Routine Editor chrome and the Interval Edit bottom-sheet pattern:

1. **Routine-Style Collapsible Header, FAB, and Save-on-Back (`CreateLiftingWorkoutScreen`)** *(amends ADR 0064; header layout refined by ADR 0066)*:
   - Replace the static `ScreenHeader`, in-list Workout Name card, top/bottom `ScrollShadow`s, top-right `+`, and docked bottom Save bar with an edge-to-edge collapsible top header card (`[Back] [Workout Name] [Kebab (Edit mode only)]` on Row 1 and `[Workout Color]` on Row 2 when expanded), a bottom-right `+` FAB, and save-on-back via `useUnsavedChangesGuard`.
   - Tapping the Workout Color trigger expands `WorkoutColorTray` inline below Row 2 inside the top header card and auto-closes it when the user scrolls to collapse the header; in the compressed state, Row 2 collapses into a subhead directly beneath the workout name displaying a 10×10 Workout Color dot when a color is set while the Edit-mode kebab menu remains in Row 1.
   - Edit-mode Delete matches `CreateRoutineScreen` (bordered destructive button, confirmation alert, navigates back).
   - Drop the "Save as New" dialog on save-on-back (directly overwrite in Edit mode, since one-tap Duplicate lives on the Workouts tab) and treat Import mode as always having unsaved changes so back-press prompts Save / Discard.
   - Keep the tappable empty-state card when 0 exercises exist (opening the blank Exercise Details sheet).

2. **Closed Summary Cards Everywhere & Retirement of `workoutLayout`** *(amends ADR 0059)*:
   - Render exercises as closed summary cards (Exercise Name + compact sets/reps/resistance summary) with no chevron on both `CreateLiftingWorkoutScreen` and `LiftingWorkoutScreen`.
   - Keep permanent left `drag-indicator` grab handles on `CreateLiftingWorkoutScreen` (per ADR 0062) and omit them on `LiftingWorkoutScreen`.
   - Remove the `Workout Layout` (`compact` / `expanded`) preference from `SettingsBottomSheet` so editing and performing share one consistent closed-card + bottom-sheet model.

3. **Shared Scrollable `Exercise Details` Bottom Sheet**:
   - Tapping any exercise card—or tapping `+` / the empty-state card to add a new exercise—opens a scrollable `@gorhom/bottom-sheet` modal (`Exercise Details` in Create/Edit/Import; the Exercise's name as the header title in Perform mode) with an upper-right checkmark button.
   - **Create/Edit/Import mode**: includes the `Name` input field with the in-sheet `"Library"` button above and to the right of `Name` (eliminating the intermediate "Add from Library / Add Custom" chooser), sets table, `+ Add Set`, Notes, bottom-left Delete button (deletes immediately and closes), and bottom-right Duplicate button (inserts `"<Name> (Copy)"` right after the current exercise and switches the open sheet to the copy). New blank exercises start with 3 default sets; selecting from the Library populates `Name` + `exerciseId` while preserving sets/notes and returning to the form.
   - **Perform mode**: omits the `Name` input, `Library`, `Delete`, and `Duplicate` buttons; displays the Exercise's name as the sheet header title and retains the sets table (with deload baseline hints when active), `+ Add Set`, Notes, and upper-right checkmark.
   - **Dismiss & validation**: checkmark, backdrop tap, and hardware back save and close. Blank-name new exercises discard silently on backdrop/back and show an inline validation error under `Name` on checkmark (or Duplicate); cleared names on existing exercises show the inline error on checkmark and revert to the previous name on backdrop/back.

## Consequences
- **Unified UX across all three core builders**: Routine Editor and Weight Lifting Workout Editor share the collapsible header, bottom-right `+` FAB, and save-on-back pattern; Timer Intervals and Lifting Exercises share the scrollable bottom-sheet editor with in-sheet Library drill-down, bottom-left Delete, and bottom-right Duplicate.
- **Simpler Settings & maintenance**: Retiring `workoutLayout` eliminates dual rendering paths in `LiftingWorkoutScreen` and removes a redundant preference.
- **Explicit Save / "Save as New" trade-off**: Users duplicate a Weight Lifting Workout from the Workouts tab's long-press contextual bar rather than from an in-editor Save dialog, matching Routines.
