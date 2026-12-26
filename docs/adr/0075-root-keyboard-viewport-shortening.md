# 75. Root Keyboard Viewport Shortening and Bottom Sheet Coordination

**Status:** Accepted

**Amends:** [ADR 0047](0047-standardize-bottom-sheets-with-gorhom.md) (supersedes §4 Interactive Keyboard Avoidance)

## Context

On modern Android edge-to-edge layouts (Expo SDK 58 / React Native 0.88), the OS window no longer shrinks the React Native display port automatically when the soft keyboard opens. Managing keyboard clearance piecemeal inside individual screens and bottom sheets proved fragile:

- Adding `android_keyboardInputMode="adjustResize"` and `keyboardBehavior="interactive"` to `@gorhom/bottom-sheet` caused text inputs inside bottom sheets (`ExerciseDetailsBottomSheet`, `EditIntervalModal`, `BodyFatModal`, and `SettingsBottomSheet`) to be covered by the soft keyboard on Android edge-to-edge devices or double-offset on iOS.
- Repeating per-screen bottom padding across editor screens (`CreateTimerScreen`, `CreateLiftingWorkoutScreen`, `CreateRoutineScreen`) duplicated viewport clearance logic and risked double-padding once a root container shortened the display port.
- Meanwhile, native React Native `<Modal>` overlays (such as `DeloadPromptModal`, `CustomAlertModal`, and `AchievementAlertProvider`) render in a separate OS window outside the root React Native view hierarchy and therefore do not inherit root container shortening.

## Decision

Shorten the entire application display port once at the root of the app tree whenever the soft keyboard is visible, and coordinate shared bottom sheets, editor scroll helpers, and native modals around this single source of truth:

1. **Single Root Viewport Container (`RootKeyboardViewport`):**
   - Mount `RootKeyboardViewport` (`src/components/RootKeyboardViewport.tsx`) in `App.tsx` directly inside `SafeAreaProvider` and wrapping `BottomSheetModalProvider` and the entire `Navigation` tree.
   - Listen to `keyboardWillShow` / `keyboardWillHide` on iOS and `keyboardDidShow` / `keyboardDidHide` on Android.
   - Render an outer `flex: 1` container with `paddingBottom: bottomClearance` wrapping an inner `{ flex: 1, overflow: "hidden" }` viewport container (`testID="${testID}-inner"`) that hosts `BottomSheetModalProvider` and the rest of the app tree. Because `StyleSheet.absoluteFill` children anchor to their parent's border box (not its content box), shortening the inner `{ flex: 1, overflow: "hidden" }` layout box physically resizes `@gorhom/bottom-sheet`'s portal host to `windowHeight - bottomClearance`, fires `onLayout` with the shortened height, and positions every bottom sheet flush above the keyboard; when the keyboard hides, `paddingBottom` returns to `0` and the inner viewport restores full height.
   - Use the full reported `keyboardHeight` on both iOS and Android edge-to-edge layouts without subtracting `insets.bottom` when no explicit positive `verticalOffset` is provided, eliminating the 24–48px strip previously hidden behind the top edge of the keyboard on Android edge-to-edge devices.
   - Expose the active viewport state (`isRootManaged`, `keyboardHeight`, `bottomClearance`, `keyboardTopY`, `isKeyboardVisible`) through `useRootKeyboardViewport()`.

2. **Bottom Sheet Coordination (`BottomSheetFrame`):**
   - Read `bottomClearance` and `isKeyboardVisible` from `useRootKeyboardViewport()` inside `BottomSheetFrame` (`src/components/BottomSheetFrame.tsx`) and `useBottomSheetFrameScrollPadding()`.
   - Cap dynamic sizing (`maxDynamicContentSize` on `BottomSheetModal` and `maxHeight` on `BottomSheetView`) against `Math.max(0, Dimensions.get("window").height - bottomClearance) * SHEET_MAX_HEIGHT_RATIO` (90% of the shortened viewport height).
   - Omit redundant bottom safe-area inset padding (`insets.bottom`) inside `BottomSheetFrame` and `useBottomSheetFrameScrollPadding()` while `isKeyboardVisible === true` (retaining `Spacing.md` when padded or `0` when `noPadding` is set) since `RootKeyboardViewport` already clears both the bottom safe area and the soft keyboard, and restore full `insets.bottom` clearance once the keyboard hides.
   - Use standard React Native `TextInput` (never `BottomSheetTextInput`) inside every bottom sheet hosted by `BottomSheetFrame` (`SettingsBottomSheet`, `BodyFatModal`, `BodyWeightModal`, `ExerciseDetailsBottomSheet`, `EditIntervalModal`, `ExerciseLibraryView`, and `SetResistanceRow`). Because `BottomSheetFrame` disables sheet pan gestures and `RootKeyboardViewport` already shortens the container wrapping `BottomSheetModalProvider`, avoiding `BottomSheetTextInput` prevents `@gorhom/bottom-sheet` from setting `animatedKeyboardState.target` and executing a second internal keyboard-height subtraction (`contentHeight - keyboardHeightWithinContainer`) that would leave ~300px of blank whitespace beneath the sheet's content.
   - Remove the conflicting `android_keyboardInputMode="adjustResize"` prop and avoid enabling `automaticallyAdjustKeyboardInsets` on scrollable bottom sheets (including `ExerciseDetailsBottomSheet`), preventing iOS from adding redundant scroll-inset whitespace on top of the already-shortened viewport.
   - Set `keyboardBehavior="extend"` and `keyboardBlurBehavior="none"` on `BottomSheetModal` so `@gorhom/bottom-sheet` keeps the sheet at its resting detent inside the shortened container without applying a second upward keyboard translation (`interactive` double-offset) or fighting the container resize animation on hide.
   - Standardize all scrollable form bottom sheets (`EditIntervalModal`, `ExerciseDetailsBottomSheet`, `BodyFatModal`, `BodyWeightModal`, and `SettingsBottomSheet`) on `BottomSheetFrame` with `scrollable` hosting a `BottomSheetScrollView` styled with `useBottomSheetFrameScrollPadding()`. `EditIntervalModal` preserves its 90%-height `noPadding` in-sheet Exercise Library drill-down mode (`snapPoints={["90%"]}`, `scrollable={viewMode !== "library"}`).
   - Wire the shared `useBottomSheetKeyboardScroll` hook (`src/hooks/useBottomSheetKeyboardScroll.ts`) into all five scrollable form bottom sheets. The hook tracks vertical scroll offset via `onScroll` and reuses `useKeyboardViewport`'s `computeKeyboardScrollOffset`, `DEFAULT_EXTRA_SCROLL_PADDING`, and `TextInput.State.currentlyFocusedInput().measureInWindow` to automatically scroll any focused `TextInput` whose bottom edge falls below `keyboardTopY` into view whenever the soft keyboard opens or focus transitions between fields (routing nested row inputs such as `SetResistanceRow` via `KeyboardViewportFocusProvider`), without adding extra bottom whitespace and cleanly restoring resting safe-area bottom padding when the keyboard dismisses.
   - Because `BottomSheetModalProvider` lives inside `RootKeyboardViewport`, every bottom sheet (`ExerciseDetailsBottomSheet`, `EditIntervalModal`, `BodyFatModal`, `BodyWeightModal`, `SettingsBottomSheet`, `ExerciseLibraryView`, and all future sheets) automatically shifts above the keyboard and caps its height to the visible area above the keyboard.

3. **Screen-Mode `KeyboardViewport` De-Duplication:**
   - When `KeyboardViewport` (`src/components/KeyboardViewport.tsx`) runs with `mode="screen"` inside a `RootKeyboardViewport` ancestor (`isRootManaged === true`), it omits bottom padding (`0`) so editor screens (`CreateTimerScreen`, `CreateLiftingWorkoutScreen`, `CreateRoutineScreen`) never double-pad on top of the shortened root viewport.
   - `KeyboardViewport` continues to track keyboard focus transitions (`useKeyboardViewportFocus`, `KeyboardViewportTextInput`, and `scrollTargetRef`) so scrollable editors still auto-scroll focused inputs into view above the keyboard.

4. **Native `<Modal>` Independence:**
   - Native React Native `<Modal>` dialogs (such as `DeloadPromptModal`, `CustomAlertModal`, and `AchievementAlertProvider`) render in a separate OS window outside `RootKeyboardViewport`.
   - `KeyboardViewport` with `mode="modal"` always applies its own keyboard bottom padding regardless of `isRootManaged`, keeping centered native modals cleanly unobstructed above the soft keyboard on both iOS and Android.

## Alternatives Considered

- **Per-sheet `KeyboardAvoidingView` or `android_keyboardInputMode="adjustResize"`:**
  - *Pros*: Localized to `BottomSheetFrame`.
  - *Cons*: Breaks under Android edge-to-edge layouts where `adjustResize` does not shrink the sheet container, and causes inconsistent behavior between scrollable and non-scrollable bottom sheets.
- **Replacing all bottom sheets with native `<Modal>`:**
  - *Pros*: Isolated OS window per dialog.
  - *Cons*: Gives up `@gorhom/bottom-sheet` dynamic sizing, gesture-handler scroll coordination, and `stackBehavior="replace"` single-overlay guarantees (ADR 0047).

## Consequences

- **One Predictable Contract:** All screens and `@gorhom/bottom-sheet` modals inherit keyboard clearance automatically from `RootKeyboardViewport` without per-sheet keyboard hacks.
- **No Double-Padding or Double-Offsetting:** Screen-mode `KeyboardViewport` wrappers skip redundant bottom padding when hosted under `RootKeyboardViewport`, `BottomSheetFrame` omits redundant `insets.bottom` padding while the keyboard is open and avoids `@gorhom/bottom-sheet`'s `interactive` translation and `adjustResize` conflicts, and standard `TextInput` prevents `@gorhom/bottom-sheet` from double-subtracting keyboard height inside bottom sheets.
- **Safe Native Modals:** Native `<Modal>` dialogs continue to use `<KeyboardViewport mode="modal">` to clear the keyboard independently.
