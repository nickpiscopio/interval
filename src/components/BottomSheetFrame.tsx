import React, { useCallback, useEffect, useMemo, useRef } from "react";
import {
  BackHandler,
  Dimensions,
  StyleSheet,
  View,
  ViewStyle,
} from "react-native";
import {
  BottomSheetModal,
  BottomSheetView,
  BottomSheetBackdrop,
  BottomSheetBackdropProps,
} from "@gorhom/bottom-sheet";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import Spacing, { RADIUS, SHADOWS } from "../constants/Spacing";
import Colors from "../constants/Colors";
import { useRootKeyboardViewport } from "./RootKeyboardViewport";

export const SHEET_MAX_HEIGHT_RATIO = 0.9;

/**
 * Returns the standard `BottomSheetFrame` content padding for scrollable
 * children (e.g. `BottomSheetScrollView`'s `contentContainerStyle`) when
 * `scrollable={true}` is used. Keeps `BottomSheetScrollView`'s
 * `onContentSizeChange` measurement inclusive of the frame's top, horizontal,
 * and safe-area bottom clearance tokens.
 */
export function getBottomSheetFrameScrollPadding(
  bottomInset: number,
  noPadding = false
): ViewStyle {
  return {
    paddingTop: noPadding ? 0 : Spacing.md,
    paddingHorizontal: noPadding ? 0 : Spacing.md,
    paddingBottom: noPadding ? bottomInset : bottomInset + Spacing.md,
  };
}

/**
 * Hook variant of `getBottomSheetFrameScrollPadding` reading the current
 * safe-area bottom inset for `BottomSheetScrollView`'s `contentContainerStyle`.
 * Omits `insets.bottom` while the root keyboard viewport reports the soft
 * keyboard visible so only standard bottom breathing room sits above the keyboard.
 */
export function useBottomSheetFrameScrollPadding(
  noPadding = false
): ViewStyle {
  const insets = useSafeAreaInsets();
  const { isKeyboardVisible } = useRootKeyboardViewport();
  const effectiveBottomInset = isKeyboardVisible ? 0 : insets.bottom;
  return useMemo(
    () => getBottomSheetFrameScrollPadding(effectiveBottomInset, noPadding),
    [effectiveBottomInset, noPadding]
  );
}

export interface BottomSheetFrameProps {
  /** Whether the sheet is presented. */
  visible: boolean;
  /** Called when the sheet is dismissed via backdrop tap or Android back. */
  onClose: () => void;
  /**
   * Optional snap points (e.g. ["90%"]). Disables dynamic sizing when provided
   * and mounts children inside a `flex: 1` container instead of `BottomSheetView`.
   * Use for full-height sheets such as `BottomSheetFlatList` pickers.
   */
  snapPoints?: (string | number)[];
  /**
   * Set to true when hosting a `@gorhom/bottom-sheet` scrollable child (such as
   * `BottomSheetScrollView`) under dynamic sizing (no explicit `snapPoints`).
   * Mounts children directly inside `BottomSheetModal` (without `BottomSheetView`
   * or an outer padding wrapper) so `BottomSheetScrollView`'s `onContentSizeChange`
   * measures the full content height including padding. Pair with
   * `useBottomSheetFrameScrollPadding()` on `contentContainerStyle`.
   */
  scrollable?: boolean;
  /** Whether to omit default container padding (useful when child manages its own margins). */
  noPadding?: boolean;
  children: React.ReactNode;
}

/**
 * The app's bottom sheet standard (ADR 0016 §6): no drag handle, no swipe
 * gestures, automatic sizing capped at 90% of screen height (or explicit snap points),
 * 16px padding on top/sides and `insets.bottom + 16px` on bottom (or 0 on top/sides
 * and `insets.bottom` on bottom when noPadding=true), and Android back dismissal.
 * Sheets render their own headers as children.
 *
 * Scrollable content contract:
 * - Default dynamic sizing caps both `BottomSheetModal` (`maxDynamicContentSize`)
 *   and `BottomSheetView` (`maxHeight`) at 90% of window height.
 * - Callers rendering `BottomSheetScrollView` under dynamic sizing should pass
 *   `scrollable={true}` so the child mounts directly inside `BottomSheetModal`
 *   (without `BottomSheetView` or an outer `View` wrapper stealing vertical
 *   padding from `onContentSizeChange`), and apply `useBottomSheetFrameScrollPadding()`
 *   to `BottomSheetScrollView`'s `contentContainerStyle`.
 * - Callers rendering full-height `BottomSheetScrollView` or `BottomSheetFlatList`
 *   sheets can provide explicit `snapPoints` (e.g. `["90%"]`) to mount inside a
 *   `flex: 1` container.
 */
export function BottomSheetFrame({
  visible,
  onClose,
  snapPoints,
  scrollable = false,
  noPadding = false,
  children,
}: BottomSheetFrameProps) {
  const insets = useSafeAreaInsets();
  const { bottomClearance, isKeyboardVisible } = useRootKeyboardViewport();
  const sheetRef = useRef<BottomSheetModal>(null);
  const backReportedRef = useRef(false);
  const isDismissingProgrammatically = useRef(false);
  const isPresentedRef = useRef(false);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  const snapPointsKey = snapPoints ? snapPoints.join(",") : "";
  const memoizedSnapPoints = React.useMemo(
    () => snapPoints,
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [snapPointsKey]
  );

  useEffect(() => {
    if (visible) {
      isPresentedRef.current = true;
      isDismissingProgrammatically.current = false;
      sheetRef.current?.present();
    } else if (isPresentedRef.current) {
      isDismissingProgrammatically.current = true;
      sheetRef.current?.dismiss();
      isPresentedRef.current = false;
    }
  }, [visible]);

  useEffect(() => {
    if (!visible) return;
    // Handlers registered later run first, so the topmost sheet closes only.
    const subscription = BackHandler.addEventListener("hardwareBackPress", () => {
      backReportedRef.current = true;
      isPresentedRef.current = false;
      sheetRef.current?.dismiss();
      onCloseRef.current();
      return true;
    });
    return () => subscription.remove();
  }, [visible]);

  const handleDismiss = useCallback(() => {
    isPresentedRef.current = false;
    // A back press already reported the close; skip the follow-up dismiss event.
    if (backReportedRef.current) {
      backReportedRef.current = false;
      return;
    }
    // A programmatic dismissal (visible became false) already triggered the close; skip duplicate event.
    if (isDismissingProgrammatically.current) {
      isDismissingProgrammatically.current = false;
      return;
    }
    onCloseRef.current();
  }, []);

  const renderBackdrop = useCallback(
    (props: BottomSheetBackdropProps) => (
      <BottomSheetBackdrop
        {...props}
        disappearsOnIndex={-1}
        appearsOnIndex={0}
        opacity={0.5}
        pressBehavior="close"
      />
    ),
    []
  );

  const hasExplicitSnapPoints = Boolean(
    memoizedSnapPoints && memoizedSnapPoints.length > 0
  );
  const availableViewportHeight = Math.max(
    0,
    Dimensions.get("window").height - bottomClearance
  );
  const maxDynamicHeight = availableViewportHeight * SHEET_MAX_HEIGHT_RATIO;
  const effectiveBottomInset = isKeyboardVisible ? 0 : insets.bottom;
  const bottomPadding = noPadding
    ? effectiveBottomInset
    : effectiveBottomInset + Spacing.md;

  return (
    <BottomSheetModal
      ref={sheetRef}
      style={styles.sheetModal}
      enableDynamicSizing={!hasExplicitSnapPoints}
      maxDynamicContentSize={hasExplicitSnapPoints ? undefined : maxDynamicHeight}
      snapPoints={hasExplicitSnapPoints ? memoizedSnapPoints : undefined}
      handleComponent={null}
      enablePanDownToClose={false}
      enableHandlePanningGesture={false}
      enableContentPanningGesture={false}
      stackBehavior="replace"
      onDismiss={handleDismiss}
      backdropComponent={renderBackdrop}
      backgroundStyle={styles.background}
      keyboardBehavior="extend"
      keyboardBlurBehavior="none"
    >
      {hasExplicitSnapPoints ? (
        <View
          testID="bottom-sheet-content"
          style={[
            noPadding ? styles.noPadding : styles.content,
            styles.fullHeight,
            { paddingBottom: bottomPadding },
          ]}
        >
          {children}
        </View>
      ) : scrollable ? (
        children
      ) : (
        <BottomSheetView
          testID="bottom-sheet-content"
          style={[
            noPadding ? styles.noPadding : styles.content,
            {
              maxHeight: maxDynamicHeight,
              paddingBottom: bottomPadding,
            },
          ]}
        >
          {children}
        </BottomSheetView>
      )}
    </BottomSheetModal>
  );
}

const styles = StyleSheet.create({
  sheetModal: {
    borderTopLeftRadius: RADIUS.md,
    borderTopRightRadius: RADIUS.md,
    overflow: "hidden",
  },
  background: {
    backgroundColor: Colors.surface.card,
    borderTopLeftRadius: RADIUS.md,
    borderTopRightRadius: RADIUS.md,
    ...SHADOWS.modal,
  },
  content: {
    paddingTop: Spacing.md,
    paddingHorizontal: Spacing.md,
    borderTopLeftRadius: RADIUS.md,
    borderTopRightRadius: RADIUS.md,
    overflow: "hidden",
  },
  noPadding: {
    paddingTop: 0,
    paddingHorizontal: 0,
    borderTopLeftRadius: RADIUS.md,
    borderTopRightRadius: RADIUS.md,
    overflow: "hidden",
  },
  fullHeight: {
    flex: 1,
  },
});

