# Custom Reanimated Reorderable List

We replaced `react-native-draggable-flatlist` with a shared `ReorderableList` component built directly on `react-native-reanimated` and `react-native-gesture-handler` across both `SelectTimerScreen` and `CreateTimerScreen`.

On React Native 0.88 (Fabric) with Reanimated 4, `react-native-draggable-flatlist@4.0.3` holds a cell's final `translateY` in a shared value (`heldTanslate`) until `FlatList`'s JS `onLayout` fires to reset it—causing a 1–2 frame double-offset flicker and momentarily disappearing rows after drop. Driving item positions on the UI thread with `REORDER_SPRING_CONFIG` inside a custom Reanimated + Gesture Handler list eliminates the JS `onLayout` race completely while remaining 100% Expo Go compatible.

## Considered Options

- **Keep `react-native-draggable-flatlist` and patch `CellRendererComponent.tsx`**: Rejected because `FlatList` cell recycling + JS `onLayout` timing remains fragile under Fabric and would require maintaining a local `postinstall` patch.
- **Custom Reanimated + Gesture Handler `ReorderableList`** (chosen): Eliminates post-drop flicker, uses already-installed Expo Go-compatible libraries, and unifies reorder behavior across Timers and Intervals.

## Consequences

- Both `SelectTimerScreen` and `CreateTimerScreen` share a single reorder engine without `FlatList` virtualization (appropriate for user-created Timer and Interval lists, which are short).
- Supersedes the `react-native-draggable-flatlist` library choice from ADR 0017 while preserving the `REORDER_SPRING_CONFIG` physics from ADR 0045.
