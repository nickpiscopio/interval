import React, {
  createContext,
  ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import Colors from "../constants/Colors";
import FontSize from "../constants/FontSize";
import Spacing, { RADIUS, SHADOWS } from "../constants/Spacing";

export const DEFAULT_TOAST_DURATION_MS = 2500;

export interface ToastContextValue {
  showToast: (message: string, durationMs?: number) => void;
  hideToast: () => void;
}

const NOOP_TOAST_CONTEXT: ToastContextValue = {
  showToast: () => {},
  hideToast: () => {},
};

const ToastContext = createContext<ToastContextValue>(NOOP_TOAST_CONTEXT);

export function ToastProvider({ children }: { children: ReactNode }) {
  const insets = useSafeAreaInsets();
  const [message, setMessage] = useState<string | null>(null);
  const dismissTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearTimer = useCallback(() => {
    if (dismissTimerRef.current !== null) {
      clearTimeout(dismissTimerRef.current);
      dismissTimerRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => {
      clearTimer();
    };
  }, [clearTimer]);

  const hideToast = useCallback(() => {
    clearTimer();
    setMessage(null);
  }, [clearTimer]);

  const showToast = useCallback(
    (nextMessage: string, durationMs: number = DEFAULT_TOAST_DURATION_MS) => {
      clearTimer();
      setMessage(nextMessage);
      dismissTimerRef.current = setTimeout(() => {
        dismissTimerRef.current = null;
        setMessage(null);
      }, durationMs);
    },
    [clearTimer]
  );

  const value = useMemo(
    () => ({ showToast, hideToast }),
    [showToast, hideToast]
  );

  const bottomOffset = Math.max(insets.bottom, Spacing.md) + Spacing.sm;

  return (
    <ToastContext.Provider value={value}>
      {children}
      {message !== null ? (
        <View
          testID="toast-container"
          pointerEvents="none"
          style={[styles.container, { bottom: bottomOffset }]}
        >
          <View
            testID="toast-banner"
            accessibilityLiveRegion="polite"
            style={styles.banner}
          >
            <Text
              testID="toast-message"
              numberOfLines={2}
              ellipsizeMode="tail"
              style={styles.messageText}
            >
              {message}
            </Text>
          </View>
        </View>
      ) : null}
    </ToastContext.Provider>
  );
}

export function useToast(): ToastContextValue {
  return useContext(ToastContext);
}

const styles = StyleSheet.create({
  container: {
    position: "absolute",
    left: Spacing.screen,
    right: Spacing.screen,
    alignItems: "center",
    zIndex: 1000,
  },
  banner: {
    maxWidth: "100%",
    backgroundColor: Colors.textScale.primary,
    borderRadius: RADIUS.md,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm + Spacing.xs,
    ...SHADOWS.floating,
  },
  messageText: {
    fontSize: FontSize.sm,
    lineHeight: FontSize.lineHeight.sm,
    fontFamily: FontSize.fontFamily.medium,
    color: Colors.textScale.inverse,
    textAlign: "center",
  },
});
