import React, { createContext, useContext, useMemo } from "react";
import { Platform, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import {
  resolveKeyboardBottomPadding,
  useKeyboardViewport,
} from "../hooks/useKeyboardViewport";

export interface RootKeyboardViewportContextValue {
  /** True when a RootKeyboardViewport ancestor is shortening the app display port. */
  isRootManaged: boolean;
  /** Raw soft keyboard height reported by React Native Keyboard events (0 when hidden). */
  keyboardHeight: number;
  /** Active bottom clearance applied to shorten the root viewport (full soft keyboard height on iOS and Android). */
  bottomClearance: number;
  /** Screen Y coordinate of the top edge of the soft keyboard (0 when hidden). */
  keyboardTopY: number;
  /** Whether the soft keyboard is currently open. */
  isKeyboardVisible: boolean;
}

const DEFAULT_ROOT_KEYBOARD_VIEWPORT: RootKeyboardViewportContextValue = {
  isRootManaged: false,
  keyboardHeight: 0,
  bottomClearance: 0,
  keyboardTopY: 0,
  isKeyboardVisible: false,
};

const RootKeyboardViewportContext =
  createContext<RootKeyboardViewportContextValue>(DEFAULT_ROOT_KEYBOARD_VIEWPORT);

export function useRootKeyboardViewport(): RootKeyboardViewportContextValue {
  return useContext(RootKeyboardViewportContext);
}

export function resolveRootKeyboardClearance({
  platform,
  keyboardHeight,
  bottomInset,
}: {
  platform: typeof Platform.OS;
  keyboardHeight: number;
  bottomInset: number;
}): number {
  return resolveKeyboardBottomPadding({
    platform,
    mode: "screen",
    keyboardHeight,
    bottomInset,
  });
}

export interface RootKeyboardViewportProps {
  children: React.ReactNode;
  testID?: string;
}

export function RootKeyboardViewport({
  children,
  testID = "root-keyboard-viewport",
}: RootKeyboardViewportProps) {
  const insets = useSafeAreaInsets();
  const {
    keyboardHeight,
    keyboardTopY,
    isKeyboardVisible,
    bottomPadding: bottomClearance,
  } = useKeyboardViewport({
    mode: "screen",
    bottomInset: insets.bottom,
  });

  const contextValue = useMemo<RootKeyboardViewportContextValue>(
    () => ({
      isRootManaged: true,
      keyboardHeight,
      bottomClearance,
      keyboardTopY,
      isKeyboardVisible,
    }),
    [keyboardHeight, bottomClearance, keyboardTopY, isKeyboardVisible]
  );

  return (
    <RootKeyboardViewportContext.Provider value={contextValue}>
      <View
        testID={testID}
        style={[
          styles.container,
          bottomClearance > 0 ? { paddingBottom: bottomClearance } : null,
        ]}
      >
        <View testID={`${testID}-inner`} style={styles.innerViewport}>
          {children}
        </View>
      </View>
    </RootKeyboardViewportContext.Provider>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  innerViewport: {
    flex: 1,
    overflow: "hidden",
  },
});

export default RootKeyboardViewport;
