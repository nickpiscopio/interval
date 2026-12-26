# HIIT Timer & Weight Lifting Context

An offline-first HIIT (High-Intensity Interval Training) and weight lifting fitness companion that allows users to create, run, and share custom Timers, build and log Weight Lifting Workouts, organize hybrid Routines, track lifting and body weight Analytics, and generate workouts using an offline AI engine.

## Language

**Workout**:
The umbrella domain term encompassing both a HIIT Timer and a Weight Lifting Workout, used across unified surfaces that manage or navigate both types (such as the Workouts tab, Routines, batch actions, and completion return navigation).
_Avoid_: Timer (when referring to both HIIT Timers and Weight Lifting Workouts together), Preset, Session Template

**Timer**:
A configured HIIT (interval-based) workout template consisting of a sequence of intervals and a number of rounds. Use **Timer** (or **HIIT Timer**) specifically for interval-based flows, badges, and picker sections rather than unified workout surfaces.
_Avoid_: Preset (and avoid using "Timer" as an umbrella term for Weight Lifting Workouts)

**Interval**:
A designated time segment of a Timer, which has a specific duration, background color, Interval Sound, and optional exercise reference.
_Avoid_: Step, Phase, Block, Section

**Interval Sound**:
The audio cue an Interval plays when it begins or when the timer resumes, chosen from a fixed list of bundled sounds or "None" for silence. Plays strictly once as a crisp, non-looping cue upon interval entry and timer resume using a clean one-shot audio player without rewinding buffer collisions, releases all native player resources on stop, completion, exit, or unmount without lingering instances, and previews strictly once per distinct selection change in the Interval Edit Bottom Sheet with duplicate taps suppressed.
_Avoid_: Alarm, Ringtone, Beep (a beep is just one of the sounds)

**Exercise**:
A bodyweight, Physical Therapy / Corrective, or equipment-based strength physical movement (e.g., Pushups, Barbell Bench Press) performed during a Timer Interval or Weight Lifting Workout, containing instructional metadata, optional required `equipment` tags, optional `exerciseType`, and video demonstrations.
_Avoid_: Workout, Activity

**Round**:
A full repetition of the sequence of intervals defined in a Timer.
_Avoid_: Set, Cycle

**Total Time**:
The aggregate duration of a Timer across all rounds, equal to the sum of its Interval durations multiplied by the number of Rounds.
_Avoid_: Total Duration, Workout Length

**Physical Therapy / Corrective Exercise**:
A targeted mobility, stability, or rehabilitation movement designed to strengthen specific joints, relieve tension, or aid recovery.
_Avoid_: Rehab Drill, Clinical Protocol

**Body Part Focus**:
Everyday user-friendly anatomical regions (e.g., Ankle & Feet, Knees, Pelvic Floor, Lower Back, Upper Back, Neck, Wrists & Hands, Elbows, Hips & Glutes, Shoulders) used for filtering and discovering exercises.
_Avoid_: Medical Jargon (e.g., Cervical Spine, Lumbar, Talocrural, Patellofemoral)

**Legal & Medical Disclaimer**:
A mandatory first-launch acknowledgement and reviewable legal terms informing the user of voluntary participation, assumption of personal risk, non-medical nature of AI & physical therapy exercise recommendations, and the requirement to consult a physician.
_Avoid_: Legal Agreement & Medical Disclaimer, EULA, Fine Print

**Discovery & Corrective Badges**:
Gamified achievement awards unlocked when exploring the exercise library and completing physical therapy / mobility routines.
_Avoid_: Trophies, Points, Quest Rewards

**Duration Shift-Register Input**:
A numeric text entry mechanism for interval duration that queues digits right-to-left up to 6 digits formatted as `00:00:00` (`HH:MM:SS`), calculating total seconds without mid-keystroke conversions.
_Avoid_: Time Picker Wheel, Single-Digit Parser

**Interval Edit Bottom Sheet**:
A dedicated slide-up bottom sheet modal (`@gorhom/bottom-sheet`) for inspecting and editing an individual interval's name, duration, color, and Interval Sound with concise form labels ('Name', 'Duration', 'Color', 'Sound'), bold library launcher button (`Poppins-Bold`), a top-right checkmark button (`checkmark-sharp`) bounded strictly to a 44x44 touch target with zero hitSlop spillover and an optical offset (`marginRight: -10`) aligning the glyph flush at 16px from the right boundary, single-overlay in-sheet drill-down navigation to the Exercise Library and Exercise Detail via in-sheet view replacement (expanding to 90% height with zero container padding via `noPadding` so the catalog renders with its own edge-to-edge margins identical to the library tab, a borderless sheet header with `Spacing.md` (16px) top/left/right padding and `Spacing.md` (16px) gap below to the first content element, an icon-only back button without circular backdrop or spillover hitSlop, and no close button), single safe-area bottom clearance (`insets.bottom + Spacing.md`) owned solely by the shared bottom sheet frame, dynamic sequence placeholder fallback (`Interval X` and `00:00:30` default duration), deferred addition until saved/done, duplicate duration validation, and self-contained keyboard avoidance.
_Avoid_: Carousel Slider, Inline Accordion, Optimistic Empty Interval Addition, Stacked Bottom Sheet Modals, Alerts Over Bottom Sheets, Circular Border Back Buttons in Sheet Headers, Touch Target Whitespace Spillover, Double-Padded Sheet Catalog Drill-Downs

**Floating Navigation Bar & Action Buttons**:
A translucent floating four-tab bottom navigation pill (`Routines`, `Workouts`, `Analytics`, `Exercise Library`) with an animated Reanimated sliding active indicator pill, smart default launch tab (`Routines` when at least one Routine exists, otherwise `Workouts`), and a single consolidated `+` FAB on the bottom-right—opening `AddWorkoutChooser` on the Workouts tab and `CreateRoutine` directly on the Routines tab.
_Avoid_: Tab Bar Dock, Bottom Action Sheet, Stacked Dual FABs

**Input Label**:
A micro-typography field identifier placed directly above interactive inputs, form fields, and selector palettes (`FontSize.xs: 12`, `Poppins-Bold`, `Colors.textScale.secondary`) with optical spacing (`Spacing.inputLabelGap: 4`).
_Avoid_: Field Header, Input Header, Form Header

**Design System Tokens & Hierarchy**:
Single-source-of-truth token architecture (`Colors`, `Spacing`, `FontSize`, `RADIUS`, `TOUCH_TARGET`, `SHADOWS`) strictly enforced across all components and screens without hardcoded values. Includes a unified `16px` (`RADIUS.md`) corner radius standard for all cards, banners, modals, bottom sheets, floating navigation bar, rounded-square FABs, and primary/secondary buttons, standardized `48px` (`TOUCH_TARGET.cta` / `TOUCH_TARGET.min`) height for primary and paired secondary CTA buttons with `8px` (`Spacing.sm`) vertical gaps, solid brand blue (`Colors.primary`) for primary blue buttons (linear gradients reserved exclusively for Generate Timer buttons), universal bold lettering for text buttons (`Poppins-Bold`), a standardized four-tier alert and modal button hierarchy (`Positive Primary`: solid `Colors.primary` with white bold text; `Secondary (Neutral)`: `Colors.neutralAction.surface` with `1.5px` `Colors.neutralAction.border` outline and `Colors.neutralAction.text` bold text; `Negative Primary`: solid `Colors.destructive` with white bold text for primary destructive confirmations; `Negative Secondary`: `Colors.destructiveSurface` with `1.5px` `Colors.destructive` outline and `Colors.destructive` bold text when paired with a positive primary CTA, with automatic pairing inference and optional `emphasis` override on `AlertButton`; see ADR 0068), enhanced icon+text button padding (`gap: Spacing.sm`), optical input label pairing (`Spacing.inputLabelGap: 4`), clean borderless surface cards with `SHADOWS.card`, optical icon alignment (`marginLeft: -10` on back buttons, `marginRight: -10` on right actions) aligning 24px glyphs flush with the 16px content margin while maintaining vertical centering with titles, edge-to-edge scrollable card architecture where items own `marginHorizontal: Spacing.md` and boundary margins so cards scroll cleanly under headers without clipping drop shadows, single-overlay modal discipline (`stackBehavior="replace"`; bottom sheets and alerts must never open on top of another bottom sheet or modal, using in-sheet view replacement with back navigation for multi-step sheet flows), zero-padding sheet wrappers (`noPadding` on `BottomSheetFrame`) when embedding self-contained views that manage their own edge-to-edge margins—requiring borderless headers with `Spacing.md` (16px) top, left, and right padding and `Spacing.md` (16px) spacing below the header row to the first content element unless a border is explicitly required—compact non-full-width buttons, chips, and pills sized to their labels while keeping `>= 44px` hit-slop touch targets, upper-right `×` dismissal (with no bottom Cancel button) on the Deload alert modal as well as the Body Weight and Body Fat bottom sheets, a `1.5px` `Colors.primary` outline strictly on the active-session `Deload` header pill button in `LiftingWorkoutScreen` (see ADR 0068), unified shadow presets, dynamic type accessibility scaling, and safe-area list scrolling depth.
_Avoid_: Hardcoded Hex Codes, Arbitrary Pixel Heights, Inline Shadow Literals, Card Borders, Unbolded Button Text, Padded Scroll Containers Clipping Card Shadows, Misaligned Header Glyph Margins, Nested Sheet Padding Redundancy, Stacked Bottom Sheets or Alerts Over Modals, Uneven Zero-Padding Sheet Headers

**Dynamic Contextual Motivations**:
An intelligent post-workout motivation generator that dynamically evaluates workout duration, total rounds completed, and day of the week to deliver whimsical, fresh, and motivating celebration copy encouraging daily habit retention.
_Avoid_: Static Victory Message, Generic Congratulations

**Contextual Selection & Reorder Header Mode**:
A clean browse-list interaction with no permanent drag handles on everyday browsing screens. On the Workouts tab, long-pressing any Timer or Weight Lifting Workout activates a contextual header bar for sharing, one-tap duplicating (single selection, creating `"<Name> (Copy)"`), dedicated drag-and-drop reordering, and batch deletion. On the Routines tab, long-pressing any Routine activates a matching contextual header bar with Close, selection counter, sharing (single selection), one-tap duplicating (single selection, referencing the same existing workouts with fresh `slotId`s and `headIndex` reset to `0`), and single or batch deletion—omitting manual reordering because Routines auto-sort by `lastPerformedAt` descending. On the Timer editor, long-pressing an Interval enters dedicated drag-and-drop Reorder Mode directly (when a Timer has at least two Intervals) with a contextual reorder header bar. By contrast, structured template editors (Routine editor and Weight Lifting Workout editor) display permanent `drag-indicator` grab bars (`onPressIn` immediate drag) directly on each card so users can reorganize ordered sequences without discovering a hidden gesture (see ADR 0062, amending ADR 0044).
_Avoid_: Permanent Drag Handles on Browse Lists, Hidden-Only Reordering in Template Editors, Inline Delete Swipe Clutter

**Snappy Reorder Physics & Continuous Shadow Interpolation**:
High-stiffness, overshoot-clamped spring physics (`REORDER_SPRING_CONFIG`) and real-time Reanimated shadow interpolation (`useOnCellActiveAnimation`), ensuring dragged items settle crisply in ~120ms to persist immediately while shadows smoothly glide between resting (`SHADOWS.card`) and floating states without sudden snapping or delay.
_Avoid_: Sluggish Release Springs, Abrupt Shadow Popping

**Workout Completion Audio**:
An automatic audio celebration cue (`beep_3` triple beep) that triggers when a timed HIIT Timer finishes and the Workout Completed screen is presented, reinforcing routine conclusion. Weight Lifting Workout completions open silently without playing completion audio while preserving existing haptic confirmation.
_Avoid_: Mid-Timer Completion Sound, Silent HIIT Completion Screen, Weight Lifting Completion Beep

**Timer Pause Audio**:
The non-configurable runner audio cue played once whenever an active Timer transitions from running to paused, regardless of the current Interval's Interval Sound setting.
_Avoid_: Pause Alarm, Interval Pause Sound, Silent Pause

**Badge & Award Modal Overlay**:
A standardized celebration and inspection dialog featuring a unified translucent backdrop (`Colors.surface.overlay`), full-screen safe area coverage (`statusBarTranslucent={true}`), and tap-to-dismiss backdrop pressability.
_Avoid_: Opaque Dark Overlays, Unresponsive Backdrop Taps, Status Bar Clipping

**Screen Wake Lock**:
The display preservation mechanism that keeps the device screen illuminated and prevents the operating system from dimming or sleeping while a Timer is actively running, guaranteeing uninterrupted countdown progression and interval audio cues.
_Avoid_: Always-On Display, Screen Sleeplessness, Screen Saver Disable

**Multi-Session Daily Streaks (Two-a-Day & Three-a-Day)**:
Distinct daily and multi-day achievement progressions for completing 2 workouts (Two-a-Day) or 3 workouts (Three-a-Day) within the same local calendar day (`YYYY-MM-DD`) across both HIIT Timers and Weight Lifting Workouts, requiring at least 1 hour of rest between the previous workout's completion and the next workout's start (`nextStartedAt - prevCompletedAt >= 1 hour`), tracked independently across 2-day and 3-day consecutive streaks.
_Avoid_: Combined 2+ Multi-Day Streak, Unspaced Back-to-Back Daily Count, Completion-to-Completion Spacing

**Interval Timeline**:
The docked scrollable list of all flattened Intervals across every Round shown during an active Timer run, allowing the user to see past, current, and upcoming Intervals and tap any row to jump to or restart it.
_Avoid_: Section List, Step List, Playlist

**Timer Variety Badges**:
Gamified achievement awards in the `variety` category unlocked by completing 5, 10, 25, or 50 distinct Timers across any origin with permanent lifetime credit.
_Avoid_: Workout Variety Trophies, Preset Diversity Badges

**Voice Control**:
An opt-in, hands-free control mode on the active Timer runner that listens for localized multi-word Play/Resume and Pause hot phrases using native speech recognition (preferring on-device processing when supported), showing the localized hot-phrase reminder alert every time the user explicitly toggles it ON while persisting the enabled preference so subsequent Timers auto-resume silently on mount.
_Avoid_: Voice Assistant, Wake Word, Always-On Mic, Single-Word Voice Commands

**Completion Integrity Threshold**:
The minimum proportion (85%) of a Timer's Total Time that a user must actively perform across its Intervals—with each Interval credited up to its own configured duration—for a finished run to record workout stats, streaks, and badges.
_Avoid_: Anti-Cheat Lockout, Completion Penalty, Skip Disqualification

**Approved Interval Color Palette**:
The single shared set of seven approved colors available for Intervals across default, custom, quick-start, AI-generated, and imported Timers, matching the color options in the Interval Edit Bottom Sheet with legacy off-palette colors normalized automatically.
_Avoid_: Custom Color Picker, Freeform Hex Colors, Unconstrained Interval Colors

**SVG Achievement Medals**:
Halo-Infinite-inspired composable SVG medals (`BadgeMedal`) rendered across Achievements cards, Completion lists, and detail modals—combining 7 category silhouettes, 4 metallic tiers (Bronze, Silver, Gold, Mythic), lightened on-brand inner plates, custom vector emblems with zero raw OS emojis, and soft light-gray locked silhouettes.
_Avoid_: Raw Emoji Badges, Flat Icon Circles, Raster Medal Images

**Routine Achievements**:
A `routine` badge category rewarding Routine creation, completing a full Routine cycle (every unique `routineSlotId` in the Routine completed), repeating the same Routine across mastery tiers, and Sunday–Saturday weekly Routine consistency, unlocked via the Instant Achievement Alert.

**Instant Achievement Alert**:
A root-level Badge & Award Modal Overlay (`AchievementAlertProvider`) paired with an active workout session guard (`isWorkoutSessionActive`) that immediately celebrates badges unlocked outside an active Timer or Weight Lifting session with haptics and share support, while suppressing mid-session popups so active workouts are never interrupted and deferred badges surface upon completion.
_Avoid_: Mid-Workout Toast, Blocking Banner, Duplicate Badge Popup

**Deload & Comeback Progression**:
A per-workout, per-exercise staleness check evaluated when starting an active Weight Lifting Workout (skipping first-time lifters with zero prior Weight Lifting Session Logs and ignoring HIIT Timer completions) alongside a manual active-session Deload header button (`1.5px` `Colors.primary` outline). Any weighted exercise (non-band set with `weightLbs > 0`, not already under an active deload) with no exact `exerciseId`/`id`, normalized name, or Exercise Library `targetMuscles`/`bodyParts` match logged within the last 7 days triggers `DeloadPromptModal` with stale exercises pre-selected, individual exercise checkboxes, a quick Select All / Stale Only toggle, per-workout local calendar-day snoozing on `×` dismissal, and 5%, 10% (recommended default), or 15% weight reductions rounded down (`Math.floor`) to real gym plate increments (`5 lbs` or `2.5 kg`). Applying a partial or full-workout deload snapshots pre-deload `baselineWeightsLbs` strictly for the selected exercises, guides gradual +5% per-session step-ups with one-tap Restore Original Weights or Keep Current Weights actions, and awards Comeback Deload Recovery badge credit upon completing a session at or above 100% baseline (see ADR 0068).
_Avoid_: Weight Reset, Automatic De-training Penalty, Permanent Weight Downgrade

**Weight Lifting Workout**:
A reusable strength training template (`LiftingWorkout`) consisting of an ordered list of lifting Exercises with per-set resistance (`resistanceType`: `"weight"` stored canonically in `lbs`, or `"band"` via Fitness Band Tracking with a per-set `bandColor`) and rep targets, exercise-level notes, and optional active `deloadState`. Pre-fills each active session with the last-performed weights, reps, notes, and per-set resistance settings, displays Exercises as closed summary cards edited via the Exercise Details Bottom Sheet, and logs all sets with `reps > 0` implicitly on Finish without per-set checkboxes.
_Avoid_: Strength Timer, Lifting Preset, Gym Plan

**Weight Lifting Session Log**:
An immutable, timestamped record (`LiftingSessionLog`) appended upon completing a Weight Lifting Workout, storing both `startedAt` and `completedAt` timestamps alongside `durationSeconds` (with legacy logs deriving `startedAt` from `completedAt - durationSeconds * 1000`), exact performed sets (`reps`, `weightLbs`, `resistanceType`, optional `bandColor`, and `completed: true` implicitly for sets with `reps > 0`), exercise notes, optional `routineId`/`routineSlotId` origin, and computed `totalVolumeLbs` (`Σ reps × weightLbs` across weighted sets) to power Analytics charts while sessions containing band sets still count toward workout totals, streaks, and Routine completion.
_Avoid_: Workout History Entry, Raw Set Dump

**Routine**:
A named, ordered collection (`Routine`) grouping any mix of existing HIIT Timers and Weight Lifting Workouts via uniquely identified `RoutineSlot` entries—allowing the same workout in multiple Routines and even multiple times within the same Routine. Routines on the Routines tab are ordered by `lastPerformedAt` descending (never-performed Routines below, sorted by `createdAt` descending).
_Avoid_: Folder, Playlist, Program, Split Schedule

**Circular Routine Order**:
The circular linked-list rotation model governing slots inside a Routine via `headIndex`: displayed slots start at `headIndex` and wrap around (`slots.slice(headIndex).concat(slots.slice(0, headIndex))`), and completing the slot at underlying index `i` advances `headIndex` to `(i + 1) % slots.length` so the next workout in sequence is always at the head even when a Routine contains duplicate workouts.
_Avoid_: Static Routine Order, Queue Pop, FIFO List

**Weight Unit Preference**:
The user-selectable imperial (`lbs`, default) or metric (`kg`) display unit persisted in `@interval_user_preferences` and exposed in `SettingsBottomSheet`. All lifting weights, deload baselines, session volumes, and body weight entries are stored canonically in `lbs` and converted cleanly at UI, input, chart, and plate-rounding boundaries so toggling units never mutates or corrupts historical data.
_Avoid_: Destructive Unit Migration, Per-Workout Unit Override

**Fitness Band Tracking**:
Per-set resistance band mode (`resistanceType: "band"` paired with the standard 7-color `BandColor` enum: `yellow`, `orange`, `red`, `green`, `blue`, `purple`, `black`, storing `weightLbs: 0`) allowing individual sets within the same Exercise to independently use either weight (`lbs`/`kg`) or one or more stacked resistance band colors (per-set `bandColors` multi-band selection, shown with a custom resistance-band SVG icon on the mode toggle), with set rows laid out `Set | Reps | Weight / Band | Mode Toggle | Remove`, toggling between modes preserving both the typed weight and the selected bands, newly added sets inheriting the previous set's resistance mode and bands, accessible color swatches and localized labels, and automatic idempotent on-load migration from legacy exercise-level `usedBand`/`bandColor` fields.
_Avoid_: Exercise-Level Band Toggle, Freeform Band Text, Accessory Note Tag

**Exercise Details Bottom Sheet**:
The shared scrollable bottom sheet modal used to view and edit an individual Exercise's sets, resistance (weight or bands), notes, and (when creating, editing, or importing a Weight Lifting Workout) its Name, Exercise Library link, Delete, and Duplicate actions—replacing inline expanded cards and inline accordions across both workout editing and active workout sessions.
_Avoid_: Compact Workout View, Inline Exercise Accordion, Expanded Workout Layout, Add Exercise Chooser Sheet

**Workout Color**:
An optional visual grouping color assigned to a Timer or Weight Lifting Workout from the Approved Interval Color Palette (or unset/none), displayed as a left-edge color accent on workout and Routine cards and preserved across duplication and deep-link sharing.
_Avoid_: Routine Slot Color, Tag Color, Category Color

**Silent Auto-Save & Step-by-Step Undo**:
The template-editing persistence model shared across the Timer, Routine, and Weight Lifting Workout editors in which valid edits save automatically on back navigation (showing a brief `"{name} saved."` toast) and on app backgrounding or inactivity without Save/Discard dialogs, while invalid modified drafts missing required fields present a validation alert with both **Discard** (destructive, exits without saving) and **OK** (stays to fix the missing info), paired with a contextual floating Undo button that steps backward one logical change at a time and displays an action-specific localized undo toast (such as `"Name change undone"`, `"Color selection undone"`, `"Rounds change undone"`, `"Move undone"`, `"Delete undone"`, `"Duplicate undone"`, `"Add undone"`, `"Edit undone"`, or the `"Previous action undone"` fallback), cleanly replacing any active toast on rapid consecutive Undo taps. After AI workout/timer generation or shared item import, items auto-save immediately with a confirmation toast and open directly in the editor stacked above the root screen in **Done mode**—hiding the left header Back arrow while keeping the upper-right kebab menu (Duplicate and Delete) and Play button active, docking a full-width primary **Done** button at the bottom with a dynamic bottom scroll shadow and elevated Undo/Add FAB clearance, and flushing any further edits cleanly to storage before returning to the root screen on Done or hardware back.
_Avoid_: Explicit Save Bar, Save/Discard Modal, Save-as-New Prompt, Redo Stack, Silent Undo Feedback, Intermediary AI Generation Preview Screen

**Active Workout Checkpoint**:
A persisted snapshot of an in-progress HIIT Timer or Weight Lifting Workout session—capturing start time, last active timestamp, routine origin, and latest exercise or interval progress—maintained while a workout is running and cleared upon normal completion or intentional exit.
_Avoid_: Crash Log, Draft Backup, Auto-Save State

**Killed-Session Recovery**:
The silent cold-launch recovery flow that evaluates any surviving Active Workout Checkpoint after an unexpected app termination: sessions exceeding 10 minutes of elapsed time are automatically completed (crediting daily workouts, streaks, Routine progression, and Weight Lifting Session Logs while queuing earned badges as Unpresented Achievements), whereas sessions at or under 10 minutes are discarded.
_Avoid_: Session Resume Prompt, Crash Recovery Modal, Partial Workout Credit

**Unpresented Achievement**:
An achievement badge unlocked outside a live Completion screen presentation (such as during Killed-Session Recovery) that is queued and surfaced once on the user's next Completion screen before being cleared, displaying a localized "Achieved on <date>" subtitle on both the Completion badge card and celebratory alert modal strictly when its unlock timestamp falls on a local calendar date prior to today (and omitting the date subtitle for same-day unlocks).
_Avoid_: Pending Notification, Stale Badge, Unread Trophy

**Semantic Pill System**:
The unified full-pill (`RADIUS.full`) visual language shared across interactive filter/selection chips (`SelectableChip`, rendered with a `1.5px` border, unified white unselected surface, `size="md"` or compact `size="sm"`, and `>= 44px` hit-slop touch targets) and read-only metadata tags (`MetadataPill`, rendered borderless with `borderWidth: 0`), pairing identical `Poppins-Bold` typography, vertical text centering (`VERTICAL_CENTER_TEXT_STYLE`), and semantic color tokens—blue (`primary`: Categories and default selections), green (`accent`: Body Part Focus), and neutral grey (`neutral`: Equipment, Difficulty, and Target Muscles)—so filters, Exercise Cards, and Exercise Details communicate consistent meaning at a glance (see ADR 0067).
_Avoid_: Rectangular Chips, Ad-Hoc Category Badges, Bordered Read-Only Tags, Blue Target Muscle Chips

**Share Link**:
A public web link that carries an entire Timer, Weight Lifting Workout, or Routine inside the link itself, so it can be sent through any app and imported by tapping it, with no account or server storing the workout.
_Avoid_: Deep Link (for the web form), .interval File, Share URL, Short Link

**Share Page**:
The playful public web page a Share Link opens when Interval isn't installed, previewing the shared workout and offering the iOS and Android downloads plus an "open in Interval" shortcut.
_Avoid_: Landing Page (reserved for the site's root page with no shared workout), Web Preview, Fallback Page

**Estimated 1RM**:
An estimate of the maximum weight a lifter could lift for a single repetition on a given exercise, derived from completed weighted sets of up to 15 repetitions and tracked alongside daily max weight as a rolling strength trend.
_Avoid_: True 1RM, Rep Max Score, Predicted PR

**Body Fat Percentage Estimate**:
An offline body composition percentage calculated from biological sex, height, and body circumference measurements (neck, waist, and hip for female) using the U.S. Navy Circumference Method, tracked over time in Analytics alongside Body Weight.
_Avoid_: Body Composition Scan, Smart Scale Reading, BMI Estimate
