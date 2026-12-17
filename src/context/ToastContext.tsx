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
import { Animated, Easing, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import Colors from "../constants/Colors";
import FontSize from "../constants/FontSize";
import Spacing, { RADIUS, SHADOWS } from "../constants/Spacing";

export const DEFAULT_TOAST_DURATION_MS = 2500;
export const TOAST_ENTER_DURATION_MS = 180;
export const TOAST_EXIT_DURATION_MS = 150;
const TOAST_REPLACE_DURATION_MS = 120;
const TOAST_PULSE_DURATION_MS = 140;
const TOAST_ENTER_TRANSLATE_Y = Spacing.md;
const TOAST_EXIT_TRANSLATE_Y = 12;
const TOAST_REPLACE_PULSE_SCALE = 0.97;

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
  const activeAnimationRef = useRef<Animated.CompositeAnimation | null>(null);
  const isVisibleRef = useRef(false);
  const isExitingRef = useRef(false);
  const pendingEnterRef = useRef(false);
  const generationRef = useRef(0);

  const opacityAnim = useRef(new Animated.Value(0)).current;
  const translateYAnim = useRef(
    new Animated.Value(TOAST_ENTER_TRANSLATE_Y)
  ).current;
  const scaleAnim = useRef(new Animated.Value(1)).current;

  const clearTimer = useCallback(() => {
    if (dismissTimerRef.current !== null) {
      clearTimeout(dismissTimerRef.current);
      dismissTimerRef.current = null;
    }
  }, []);

  const stopAnimation = useCallback(() => {
    if (activeAnimationRef.current !== null) {
      activeAnimationRef.current.stop();
      activeAnimationRef.current = null;
    }
  }, []);

  const runParallelAnimation = useCallback(
    (
      animations: Animated.CompositeAnimation[],
      onComplete?: (result: { finished: boolean }) => void
    ) => {
      stopAnimation();
      const anim = Animated.parallel(animations);
      activeAnimationRef.current = anim;
      anim.start(onComplete);
    },
    [stopAnimation]
  );

  useEffect(() => {
    return () => {
      generationRef.current += 1;
      pendingEnterRef.current = false;
      clearTimer();
      stopAnimation();
    };
  }, [clearTimer, stopAnimation]);

  useEffect(() => {
    if (message === null || !pendingEnterRef.current) {
      return;
    }
    pendingEnterRef.current = false;
    runParallelAnimation([
      Animated.timing(opacityAnim, {
        toValue: 1,
        duration: TOAST_ENTER_DURATION_MS,
        easing: Easing.out(Easing.ease),
        useNativeDriver: true,
      }),
      Animated.timing(translateYAnim, {
        toValue: 0,
        duration: TOAST_ENTER_DURATION_MS,
        easing: Easing.out(Easing.ease),
        useNativeDriver: true,
      }),
    ]);
  }, [message, opacityAnim, runParallelAnimation, translateYAnim]);

  const hideToast = useCallback(() => {
    clearTimer();
    pendingEnterRef.current = false;
    if (!isVisibleRef.current || isExitingRef.current) {
      return;
    }

    isExitingRef.current = true;
    const exitGeneration = ++generationRef.current;

    runParallelAnimation(
      [
        Animated.timing(opacityAnim, {
          toValue: 0,
          duration: TOAST_EXIT_DURATION_MS,
          easing: Easing.in(Easing.ease),
          useNativeDriver: true,
        }),
        Animated.timing(translateYAnim, {
          toValue: TOAST_EXIT_TRANSLATE_Y,
          duration: TOAST_EXIT_DURATION_MS,
          easing: Easing.in(Easing.ease),
          useNativeDriver: true,
        }),
      ],
      ({ finished }) => {
        if (finished && generationRef.current === exitGeneration) {
          activeAnimationRef.current = null;
          isVisibleRef.current = false;
          isExitingRef.current = false;
          setMessage(null);
        }
      }
    );
  }, [clearTimer, opacityAnim, runParallelAnimation, translateYAnim]);

  const showToast = useCallback(
    (nextMessage: string, durationMs: number = DEFAULT_TOAST_DURATION_MS) => {
      const isAlreadyMounted = isVisibleRef.current && !pendingEnterRef.current;
      clearTimer();
      stopAnimation();
      generationRef.current += 1;
      isExitingRef.current = false;
      isVisibleRef.current = true;

      if (isAlreadyMounted) {
        scaleAnim.setValue(TOAST_REPLACE_PULSE_SCALE);
        setMessage(nextMessage);

        runParallelAnimation([
          Animated.timing(opacityAnim, {
            toValue: 1,
            duration: TOAST_REPLACE_DURATION_MS,
            easing: Easing.out(Easing.ease),
            useNativeDriver: true,
          }),
          Animated.timing(translateYAnim, {
            toValue: 0,
            duration: TOAST_REPLACE_DURATION_MS,
            easing: Easing.out(Easing.ease),
            useNativeDriver: true,
          }),
          Animated.timing(scaleAnim, {
            toValue: 1,
            duration: TOAST_PULSE_DURATION_MS,
            easing: Easing.out(Easing.ease),
            useNativeDriver: true,
          }),
        ]);
      } else {
        opacityAnim.setValue(0);
        translateYAnim.setValue(TOAST_ENTER_TRANSLATE_Y);
        scaleAnim.setValue(1);
        pendingEnterRef.current = true;
        setMessage(nextMessage);
      }

      dismissTimerRef.current = setTimeout(() => {
        dismissTimerRef.current = null;
        hideToast();
      }, durationMs);
    },
    [
      clearTimer,
      hideToast,
      opacityAnim,
      runParallelAnimation,
      scaleAnim,
      stopAnimation,
      translateYAnim,
    ]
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
          <Animated.View
            testID="toast-banner"
            accessibilityLiveRegion="polite"
            style={[
              styles.banner,
              {
                opacity: opacityAnim,
                transform: [
                  { translateY: translateYAnim },
                  { scale: scaleAnim },
                ],
              },
            ]}
          >
            <Text
              testID="toast-message"
              numberOfLines={2}
              ellipsizeMode="tail"
              style={styles.messageText}
            >
              {message}
            </Text>
          </Animated.View>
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
    backgroundColor: Colors.surface.toast,
    borderRadius: RADIUS.md,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm + Spacing.xs,
    ...SHADOWS.floating,
    elevation: 0,
  },
  messageText: {
    fontSize: FontSize.sm,
    lineHeight: FontSize.lineHeight.sm,
    fontFamily: FontSize.fontFamily.medium,
    color: Colors.textScale.inverse,
    textAlign: "center",
  },
});
