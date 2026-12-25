# 73. Consistent Card-Tap-to-Edit Navigation Across Workouts and Routine Detail

**Status:** Accepted

## Context

Across Interval's primary workout-browsing surfaces, users interact with cards representing **Timers** and **Weight Lifting Workouts**:

- On the **Workouts** tab (`SelectTimerScreen`), tapping a Timer or Weight Lifting Workout card body opens its editor (`CreateTimer` or `CreateLiftingWorkout`), while tapping the dedicated Play button on the right launches the active session.
- On the **Routine Detail** screen (`RoutineDetailScreen`), each slot card previously wired both the card body and the dedicated Play button to `handleLaunchSlot`.

Having two identical-looking Workout cards behave differently across adjacent screens broke user muscle memory and forced users who wanted to tweak a Timer or Weight Lifting Workout in a **Routine** to back out to the Workouts tab, locate the workout, edit it, and navigate back into the Routine.

## Decision

Standardize the Workout card interaction contract across both the **Workouts** screen and **Routine Detail** screen:

1. **Card Tap Opens the Editor**:
   - Tapping a **Timer** slot card body in `RoutineDetailScreen` navigates to `CreateTimer` with `{ timer }` loaded.
   - Tapping a **Weight Lifting Workout** slot card body in `RoutineDetailScreen` navigates to `CreateLiftingWorkout` with `{ workout }` loaded.
2. **Play Button Launches the Session**:
   - Tapping the dedicated Play button (`btn-start-slot-*`) on any slot card remains the single-tap action to launch `Timer` or `LiftingWorkout` with `routineId` and `routineSlotId` intact so **Circular Routine Order** progression and `routine_started` analytics continue to work unchanged.
3. **Seamless Return and Refresh**:
   - Exiting `CreateTimer` or `CreateLiftingWorkout` returns cleanly to `RoutineDetailScreen` via standard back navigation, where the existing `useIsFocused` data-load effect reloads Timers and Weight Lifting Workouts from storage so saved edits (such as updated names, intervals, exercises, or **Workout Colors**) appear immediately.
4. **Convention for Future Screens**:
   - Any future screen displaying Workout cards paired with a dedicated Play action button MUST preserve this card-tap-to-edit vs. Play-button-to-launch convention unless explicitly overridden by a subsequent ADR.

## Alternatives Considered

- **Keep Card-Tap-to-Launch and Add an Inline Edit Icon per Slot Card**:
  - *Pros*: Preserves the previous full-card launch target in Routine Detail.
  - *Cons*: Adds visual clutter with two trailing action icons on every slot card and still leaves the Workouts tab and Routine Detail with conflicting card-tap behavior.
- **Long-Press or Context Menu to Edit Workouts from Routine Detail**:
  - *Pros*: Keeps cards visually minimal.
  - *Cons*: Poor discoverability compared to direct card tap and inconsistent with the Workouts tab, where long-press activates contextual selection and reordering.

## Consequences

- **Consistent Muscle Memory**: Tapping a Workout card body always opens its editor, and tapping Play always starts the workout, across both the Workouts tab and Routine Detail.
- **Faster Routine Iteration**: Athletes can inspect or adjust a Timer or Weight Lifting Workout directly from Routine Detail and return to the Routine queue with edits immediately reflected.
- **Clear Action Separation**: Starting a workout in Routine context is anchored exclusively to the high-contrast primary Play button on each slot card, preventing accidental session launches when inspecting a Routine.
