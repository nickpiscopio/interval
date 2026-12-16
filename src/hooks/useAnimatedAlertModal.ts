import { useEffect, useMemo, useRef, useState } from "react";
import { Animated, Easing } from "react-native";

export const ALERT_MODAL_ANIMATION = {
  ENTER_INITIAL_SCALE: 0.92,
  ENTER_TARGET_SCALE: 1,
  ENTER_FADE_DURATION_MS: 120,
  ENTER_SPRING_STIFFNESS: 420,
  ENTER_SPRING_DAMPING: 32,
  ENTER_SPRING_MASS: 1,
  EXIT_DURATION_MS: 100,
  EXIT_TARGET_SCALE: 0.96,
} as const;

export interface UseAnimatedAlertModalResult {
  /**
   * True while the modal should stay mounted (visible or animating out).
   * Pass to `<Modal visible={shouldRender} animationType="none">` and guard
   * rendering with `if (!shouldRender) return null;`.
   */
  shouldRender: boolean;
  /** Animated opacity value (0 → 1 on enter, 1 → 0 on exit). */
  opacityAnim: Animated.Value;
  /** Animated scale value (0.92 → 1 on enter, 1 → 0.96 on exit). */
  scaleAnim: Animated.Value;
  /** Ready-to-spread animated style for the translucent backdrop. */
  backdropAnimatedStyle: {
    opacity: Animated.Value;
  };
  /** Ready-to-spread animated style for the centered alert card. */
  cardAnimatedStyle: {
    opacity: Animated.Value;
    transform: [{ scale: Animated.Value }];
  };
}

/**
 * Shared entrance/exit animation lifecycle for centered alert & dialog modals.
 *
 * - Entrance: snappy overshoot-clamped spring scale (0.92 → 1.0, ~150ms)
 *   paired with a 120ms ease-out opacity fade (0 → 1) on backdrop and card.
 * - Exit: 100ms ease-in-out opacity fade (1 → 0) + subtle scale-down
 *   (1.0 → 0.96), keeping the modal mounted until exit completes.
 * - Re-show / synchronous replacement: cancels any in-flight exit animation
 *   immediately so the modal stays mounted without flickering.
 *
 * Haptics remain owned by each caller modal.
 */
export function useAnimatedAlertModal(
  visible: boolean
): UseAnimatedAlertModalResult {
  const [rendered, setRendered] = useState(visible);
  const scaleAnim = useRef(
    new Animated.Value(ALERT_MODAL_ANIMATION.ENTER_INITIAL_SCALE)
  ).current;
  const opacityAnim = useRef(new Animated.Value(0)).current;
  const activeAnimationRef = useRef<Animated.CompositeAnimation | null>(null);
  const transitionIdRef = useRef(0);
  const isMountedOverlayRef = useRef(visible);

  if (visible && !rendered) {
    setRendered(true);
  }

  const shouldRender = visible || rendered;

  useEffect(() => {
    if (visible) {
      const transitionId = ++transitionIdRef.current;
      activeAnimationRef.current?.stop();

      if (!isMountedOverlayRef.current) {
        scaleAnim.setValue(ALERT_MODAL_ANIMATION.ENTER_INITIAL_SCALE);
        opacityAnim.setValue(0);
      }
      isMountedOverlayRef.current = true;
      setRendered(true);

      const enterAnim = Animated.parallel([
        Animated.spring(scaleAnim, {
          toValue: ALERT_MODAL_ANIMATION.ENTER_TARGET_SCALE,
          stiffness: ALERT_MODAL_ANIMATION.ENTER_SPRING_STIFFNESS,
          damping: ALERT_MODAL_ANIMATION.ENTER_SPRING_DAMPING,
          mass: ALERT_MODAL_ANIMATION.ENTER_SPRING_MASS,
          overshootClamping: true,
          useNativeDriver: true,
        }),
        Animated.timing(opacityAnim, {
          toValue: 1,
          duration: ALERT_MODAL_ANIMATION.ENTER_FADE_DURATION_MS,
          easing: Easing.out(Easing.ease),
          useNativeDriver: true,
        }),
      ]);

      activeAnimationRef.current = enterAnim;
      enterAnim.start(({ finished }) => {
        if (finished && transitionIdRef.current === transitionId) {
          activeAnimationRef.current = null;
        }
      });
    } else if (isMountedOverlayRef.current) {
      const transitionId = ++transitionIdRef.current;
      activeAnimationRef.current?.stop();

      const exitAnim = Animated.parallel([
        Animated.timing(opacityAnim, {
          toValue: 0,
          duration: ALERT_MODAL_ANIMATION.EXIT_DURATION_MS,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
        Animated.timing(scaleAnim, {
          toValue: ALERT_MODAL_ANIMATION.EXIT_TARGET_SCALE,
          duration: ALERT_MODAL_ANIMATION.EXIT_DURATION_MS,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
      ]);

      activeAnimationRef.current = exitAnim;
      exitAnim.start(({ finished }) => {
        if (finished && transitionIdRef.current === transitionId) {
          activeAnimationRef.current = null;
          isMountedOverlayRef.current = false;
          setRendered(false);
        }
      });
    }
  }, [visible, opacityAnim, scaleAnim]);

  useEffect(() => {
    return () => {
      transitionIdRef.current += 1;
      activeAnimationRef.current?.stop();
      activeAnimationRef.current = null;
    };
  }, []);

  const backdropAnimatedStyle = useMemo(
    () => ({ opacity: opacityAnim }),
    [opacityAnim]
  );

  const cardAnimatedStyle = useMemo(
    () => ({
      opacity: opacityAnim,
      transform: [{ scale: scaleAnim }] as [{ scale: Animated.Value }],
    }),
    [opacityAnim, scaleAnim]
  );

  return {
    shouldRender,
    opacityAnim,
    scaleAnim,
    backdropAnimatedStyle,
    cardAnimatedStyle,
  };
}

/**
 * Retains the last non-null modal payload while `shouldRender` is true so
 * nullable-state modals (e.g. `options | null`, `selectedBadge | null`) can
 * animate out smoothly even when their state is cleared on dismiss.
 */
export function useRetainedModalData<T>(
  data: T | null | undefined,
  shouldRender: boolean
): T | null | undefined {
  const lastDataRef = useRef<T | null | undefined>(data);
  if (data != null) {
    lastDataRef.current = data;
  } else if (!shouldRender) {
    lastDataRef.current = null;
  }
  return data ?? (shouldRender ? lastDataRef.current : null);
}
