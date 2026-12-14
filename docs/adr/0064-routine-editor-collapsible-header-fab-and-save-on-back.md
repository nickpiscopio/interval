# ADR 0064: Routine Editor Collapsible Header Card, Add-Workout FAB, and Save-on-Back

## Status
Accepted (amended by [ADR 0065](./0065-lifting-workout-collapsible-header-and-exercise-details-sheet.md) and [ADR 0066](./0066-unified-editor-chrome-autosave-undo-and-session-recovery.md))

## Context
`CreateRoutineScreen` (used across Create, Edit, and Import Routine flows) previously rendered four fixed or in-list chrome elements: a static `ScreenHeader` title ("Create Routine" / "Edit Routine" / "Import Routine"), a separate in-list Routine name input with label, an inline "Add Workout" button in the list footer, and a docked bottom Save bar with a primary Save button—plus top and bottom scroll shadow overlays.

On compact viewports, this chrome consumed significant vertical space and reduced the number of Routine slots visible while reviewing or drag-reordering a Routine. Additionally:
- The inline "Add Workout" footer button required scrolling to the bottom of long Routines to add another Timer or Weight Lifting Workout, diverging from the bottom-right `+` FAB pattern on the Routines tab.
- The docked bottom Save button duplicated the Save / Discard confirmation already triggered by `useUnsavedChangesGuard` on back navigation.
- The Edit-mode delete button in `ScreenHeader` used a borderless icon rather than matching the bordered destructive delete button (`44×44`, `RADIUS.md`, `Colors.destructive`, `Colors.destructiveSurface`) used in the Edit HIIT Timer screen (`CreateTimerScreen`).

## Decision
Redesign `CreateRoutineScreen` uniformly across Create, Edit, and Import modes around three cohesive interaction patterns:

1. **Collapsible Edge-to-Edge Top Card**:
   - Replace `ScreenHeader`, static create/edit/import title copy, the top `ScrollShadow`, and the in-list Routine name input with a single edge-to-edge `Colors.surface.card` surface flush to the top (covering the top safe-area inset), left, and right edges with `RADIUS.md` (`16px`) rounded bottom corners and `SHADOWS.card`.
   - Removing the top and bottom `ScrollShadow` overlays on `CreateRoutineScreen` explicitly amends `docs/adr/0011-dynamic-scroll-shadows.md` for this screen (the elevated collapsible top card and floating FAB replace the fixed-header/docked-footer edge gradients here, while the Add Workout picker sheet retains `ScrollShadow`).
   - Use a single-row layout `[Back] [Routine Name] [Delete (Edit mode only)]` in both expanded and collapsed states.
   - Start active (expanded, editable `TextInput` without forced auto-focus on mount). Smoothly animate with Reanimated into a compact, read-only collapsed state (single-line truncated bold Routine name, or muted placeholder when empty, while dismissing the keyboard) on downward list scroll (`> 8px`), expand on deliberate upward scroll (or returning to top), and expand + focus the Routine name input when tapping the collapsed card outside the Back and Delete buttons.
   - Match the Edit HIIT Timer destructive delete button styling in Edit mode only (hidden in Create and Import modes), and render the Import mode banner directly beneath the top card.

2. **Bottom-Right Add Workout FAB**:
   - Remove the inline list-footer "Add Workout" button and render a floating `56×56` `Colors.primary` `+` FAB (`RADIUS.md`, `SHADOWS.fab`) anchored above the bottom safe-area inset, matching the Routines tab FAB.
   - Reserve matching bottom `contentContainerStyle` padding on `ReorderableList` so the final Routine slot card and its remove button always scroll clear of the FAB.

3. **Save-on-Back via Unsaved-Changes Guard**:
   - Remove the docked bottom Save bar, bottom `ScrollShadow`, and explicit Save button completely.
   - Rely on `useUnsavedChangesGuard` so both the top-left Back button and system/hardware `beforeRemove` events exit silently when unchanged in Create/Edit modes, and prompt Save / Discard (with upper-right `×` dismissal to keep editing) whenever draft changes exist—or on any exit in Import mode so unmodified shared Routines can be saved as-is or discarded.
   - Keep all existing validation (non-empty trimmed Routine name and at least one slot), bundled workout cloning on import, Routine creation badge unlocks, analytics events, and haptic feedback inside the Save handler.

## Consequences
- **Maximized list viewport**: Removing the static header title, in-list name section, inline footer button, and bottom Save bar dedicates nearly the entire screen height to viewing and reordering Routine slots, with further compaction while scrolling.
- **Consistent navigation & action idioms**: The Add Workout FAB matches the Routines tab FAB, and the Edit-mode delete button matches `CreateTimerScreen`.
- **Trade-off on explicit Save discoverability**: Removing the bottom Save button trades an always-visible save CTA for vertical space and relies on the standard Back → Save/Discard confirmation flow. Because the guard intercepts both header back and system/hardware back (and always prompts in Import mode), users cannot accidentally lose edits or imported Routines.
- **Scoped strictly to Routine editor**: `CreateTimerScreen` and `CreateLiftingWorkoutScreen` retain their existing headers and Save flows.
