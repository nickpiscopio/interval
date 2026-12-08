# ADR 0062: Permanent Drag Handles in Template Editors

## Status
Accepted (amends ADR 0044)

## Context
ADR 0044 removed permanent `drag-indicator` handles from workout cards on `SelectTimerScreen` in favor of long-press **Contextual Selection & Reorder Header Mode**. That decision keeps everyday browse lists uncluttered and preserves horizontal metadata room.

However, applying a hidden long-press gesture inside structured template editors (such as `CreateRoutineScreen` and `CreateLiftingWorkoutScreen`) hurts discoverability: users editing an ordered sequence of Routine slots or Weight Lifting exercises expect an obvious, immediately grabbable affordance to rearrange items while building a template. Without a visible grab bar on `CreateLiftingWorkoutScreen`, users had no visual cue that exercise cards could be reordered.

## Decision
Distinguish **browse lists** from **template editors**:

1. **Browse Lists (`SelectTimerScreen` Workouts tab)**:
   - Continue to omit permanent drag handles per ADR 0044.
   - Reordering remains gated behind long-press **Contextual Selection & Reorder Header Mode** (`Rearrange` action -> reveals drag handles and a `Done` button).

2. **Template Editors (`CreateRoutineScreen`, `CreateLiftingWorkoutScreen`)**:
   - Render a visible, permanent `MaterialIcons` `drag-indicator` grab bar on each reorderable card (`onPressIn={drag}` for immediate drag initiation without a 250ms hold delay, with `hitSlop` ensuring `>= 44px` touch targets and accessible `reorderItemLabel` / `dragToReorderHint` metadata).
   - Keep `onLongPress={drag}` on the exercise card in `CreateLiftingWorkoutScreen` as a secondary convenience gesture so existing muscle memory continues to work.
   - Memoize exercise card renderers (`React.memo`) and stabilize `ReorderableList` row callbacks and drop-settle transitions so dragging and dropping remain flicker-free and avoid unnecessary sibling re-renders.

3. **Timer Interval Editor (`CreateTimerScreen`)**:
   - Retains its existing direct long-press Interval Reorder Mode (which switches the header into reorder mode and reveals `interval-drag-handle-*` handles when 2+ intervals exist) to keep compact interval rows uncluttered.

## Consequences
- Browse lists remain clean and borderless during everyday workout selection.
- Routine and Weight Lifting Workout editors share a consistent, immediately discoverable drag-and-drop affordance (`drag-indicator` grab bar on `onPressIn`).
- Amends ADR 0044 by scoping the "no permanent drag handles" rule specifically to browse lists rather than structured template editors.
