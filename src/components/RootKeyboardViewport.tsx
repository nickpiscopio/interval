import React, { createContext, useContext, useEffect, useMemo, useState } from "react";
import {
  Dimensions,
  Keyboard,
  KeyboardEvent,
  Platform,
  StyleSheet,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

export interface RootKeyboardViewportContextValue {
  /** True when a RootKeyboardViewport ancestor is shortening the app display port. */
  isRootManaged: boolean;
  /** Raw soft keyboard height reported by React Native Keyboard events (0 when hidden). */
  keyboardHeight: number;
  /** Active bottom clearance applied to shorten the root viewport (accounts for Android bottom inset). */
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
  if (keyboardHeight <= 0) {
    return 0;
  }
  if (platform === "android") {
    return Math.max(0, keyboardHeight - Math.max(0, bottomInset));
  }
  return Math.max(0, keyboardHeight);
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
  const [keyboardHeight, setKeyboardHeight] = useState(0);
  const [keyboardTopY, setKeyboardTopY] = useState(0);

  useEffect(() => {
    const handleShow = (event: KeyboardEvent) => {
      const nextHeight = Math.max(0, event.endCoordinates?.height ?? 0);
      const windowHeight = Dimensions.get("window").height;
      const screenY = event.endCoordinates?.screenY;
      const nextTopY =
        typeof screenY === "number" && screenY > 0
          ? screenY
          : Math.max(0, windowHeight - nextHeight);

      setKeyboardHeight((prev) => (prev !== nextHeight ? nextHeight : prev));
      setKeyboardTopY((prev) => (prev !== nextTopY ? nextTopY : prev));
    };

    const handleHide = () => {
      setKeyboardHeight((prev) => (prev !== 0 ? 0 : prev));
      setKeyboardTopY((prev) => (prev !== 0 ? 0 : prev));
    };

    const showEvent =
      Platform.OS === "ios" ? "keyboardWillShow" : "keyboardDidShow";
    const hideEvent =
      Platform.OS === "ios" ? "keyboardWillHide" : "keyboardDidHide";

    const showSub = Keyboard.addListener(showEvent, handleShow);
    const hideSub = Keyboard.addListener(hideEvent, handleHide);

    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, []);

  const bottomClearance = resolveRootKeyboardClearance({
    platform: Platform.OS,
    keyboardHeight,
    bottomInset: insets.bottom,
  });

  const contextValue = useMemo<RootKeyboardViewportContextValue>(
    () => ({
      isRootManaged: true,
      keyboardHeight,
      bottomClearance,
      keyboardTopY,
      isKeyboardVisible: keyboardHeight > 0,
    }),
    [keyboardHeight, bottomClearance, keyboardTopY]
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
        {children}
      </View>
    </RootKeyboardViewportContext.Provider>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
});

export default RootKeyboardViewport;
