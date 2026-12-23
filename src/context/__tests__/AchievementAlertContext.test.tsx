import React from "react";
import { Animated, Text, Share, Modal, StyleSheet } from "react-native";
import { render, fireEvent, waitFor, act, within } from "@testing-library/react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Haptics from "expo-haptics";
import { ALERT_MODAL_ANIMATION } from "../../hooks/useAnimatedAlertModal";
import {
  AchievementAlertProvider,
  useAchievementAlert,
  useWorkoutSessionGuard,
} from "../AchievementAlertContext";
import {
  recordExerciseSearch,
  recordShare,
  recordDeloadRecovery,
} from "../../services/badgeService";
import {
  isWorkoutSessionActive,
  setWorkoutSessionActive,
  peekDeferredBadgeUnlocks,
  consumeDeferredBadgeUnlocks,
  resetAchievementAlertState,
} from "../../services/achievementAlertBus";
import Colors from "../../constants/Colors";
import FontSize, { VERTICAL_CENTER_TEXT_STYLE } from "../../constants/FontSize";
import { RADIUS, TOUCH_TARGET } from "../../constants/Spacing";

function SessionGuardConsumer({ active }: { active: boolean }) {
  useWorkoutSessionGuard(active);
  const { isWorkoutSessionActive: activeFlag } = useAchievementAlert();
  return <Text testID="session-active-flag">{String(activeFlag)}</Text>;
}

describe("AchievementAlertProvider & Instant Achievement Alerts", () => {
  beforeEach(async () => {
    await AsyncStorage.clear();
    jest.clearAllMocks();
    resetAchievementAlertState();
  });

  afterEach(() => {
    resetAchievementAlertState();
  });

  it("immediately presents the standardized Badge & Award Modal Overlay with haptics when a badge unlocks out-of-session", async () => {
    const { getByTestId, getByText, queryByTestId, UNSAFE_getByType } = render(
      <AchievementAlertProvider>
        <Text>RootContent</Text>
      </AchievementAlertProvider>
    );

    expect(queryByTestId("instant-achievement-overlay")).toBeNull();

    await act(async () => {
      await recordExerciseSearch("knees");
    });

    await waitFor(() => {
      expect(getByTestId("instant-achievement-overlay")).toBeTruthy();
      expect(getByText("Achievement Unlocked!")).toBeTruthy();
      expect(getByText("Curious Explorer")).toBeTruthy();
      expect(getByTestId("instant-achievement-medal-curious_explorer")).toBeTruthy();
    });

    expect(Haptics.notificationAsync).toHaveBeenCalledWith(
      Haptics.NotificationFeedbackType.Success
    );

    // Verify standardized Badge & Award Modal Overlay tokens
    const modal = UNSAFE_getByType(Modal);
    expect(modal.props.statusBarTranslucent).toBe(true);
    expect(modal.props.transparent).toBe(true);

    const overlayStyle = StyleSheet.flatten(
      getByTestId("instant-achievement-overlay").props.style
    );
    expect(overlayStyle.backgroundColor).toBe(Colors.surface.overlay);

    const cardStyle = StyleSheet.flatten(
      getByTestId("instant-achievement-modal-content").props.style
    );
    expect(cardStyle.borderRadius).toBe(RADIUS.md);

    // Tap backdrop dismisses the modal (wait for 100ms exit animation)
    fireEvent.press(getByTestId("instant-achievement-overlay"));
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 150));
    });
    expect(queryByTestId("instant-achievement-overlay")).toBeNull();
  });

  it("supports sharing an unlocked badge directly from the Instant Achievement Alert modal", async () => {
    const shareSpy = jest.spyOn(Share, "share").mockResolvedValueOnce({
      action: Share.sharedAction,
      activityType: "com.apple.UIKit.activity.Message",
    });

    const { getByTestId, getByText } = render(
      <AchievementAlertProvider>
        <Text>RootContent</Text>
      </AchievementAlertProvider>
    );

    await act(async () => {
      await recordDeloadRecovery();
    });

    await waitFor(() => {
      expect(getByText("Smart Deload")).toBeTruthy();
    });

    const shareBtn = getByTestId("instant-achievement-share-btn");
    const shareSurface = within(shareBtn).getByTestId("primary-button-surface");
    expect(shareSurface).toBeTruthy();
    expect(StyleSheet.flatten(shareSurface.props.style).backgroundColor).toBe(
      Colors.primary
    );

    const dismissBtn = getByTestId("instant-achievement-dismiss-btn");
    const rawDismissStyle =
      typeof dismissBtn.props.style === "function"
        ? dismissBtn.props.style({ pressed: false })
        : dismissBtn.props.style;
    const dismissStyle = StyleSheet.flatten(rawDismissStyle);
    expect(dismissStyle.borderRadius).toBe(RADIUS.md);
    expect(dismissStyle.minHeight).toBe(TOUCH_TARGET.cta);
    expect(dismissStyle.backgroundColor).toBe(Colors.neutralAction.surface);
    expect(dismissStyle.borderWidth).toBe(1.5);
    expect(dismissStyle.borderColor).toBe(Colors.neutralAction.border);

    const dismissTextStyle = StyleSheet.flatten(
      within(dismissBtn).getByText("Done").props.style
    );
    expect(dismissTextStyle.color).toBe(Colors.neutralAction.text);
    expect(dismissTextStyle.fontFamily).toBe(FontSize.fontFamily.bold);
    expect(dismissTextStyle.fontSize).toBe(FontSize.button.title);
    expect(dismissTextStyle.lineHeight).toBe(FontSize.lineHeight.sm);
    expect(dismissTextStyle.includeFontPadding).toBe(
      VERTICAL_CENTER_TEXT_STYLE.includeFontPadding
    );
    expect(dismissTextStyle.textAlignVertical).toBe(
      VERTICAL_CENTER_TEXT_STYLE.textAlignVertical
    );

    await act(async () => {
      fireEvent.press(shareBtn);
    });

    expect(shareSpy).toHaveBeenCalledTimes(1);

    // Dismiss Smart Deload -> queued share badges (Megaphone Maestro / Squad Recruiter) appear next
    fireEvent.press(getByTestId("instant-achievement-dismiss-btn"));
    await waitFor(() => {
      expect(getByText("Megaphone Maestro")).toBeTruthy();
    });
  });

  it("suppresses immediate badge alerts during an active workout session and queues them for completion", async () => {
    const { getByTestId, queryByTestId, getByText, unmount } = render(
      <AchievementAlertProvider>
        <SessionGuardConsumer active={true} />
      </AchievementAlertProvider>
    );

    expect(getByTestId("session-active-flag").props.children).toBe("true");
    expect(isWorkoutSessionActive()).toBe(true);

    // Trigger badge unlocks while session is active
    await act(async () => {
      await recordExerciseSearch("chest");
      await recordShare("sms");
    });

    // Modal must NOT appear during active workout
    expect(queryByTestId("instant-achievement-overlay")).toBeNull();
    expect(Haptics.notificationAsync).not.toHaveBeenCalled();

    // Deferred badges are preserved for completion
    const deferred = consumeDeferredBadgeUnlocks();
    expect(deferred.map((b) => b.id)).toEqual(
      expect.arrayContaining(["curious_explorer", "megaphone_maestro", "squad_recruiter"])
    );

    // Ending session restores normal out-of-session alerts
    unmount();
    expect(isWorkoutSessionActive()).toBe(false);

    const nextTree = render(
      <AchievementAlertProvider>
        <Text>AfterSession</Text>
      </AchievementAlertProvider>
    );

    await act(async () => {
      await recordDeloadRecovery();
    });

    await waitFor(() => {
      expect(nextTree.getByText("Smart Deload")).toBeTruthy();
    });
  });

  it("flushes deferred badges when flushDeferredBadges is called after session ends", async () => {
    let flushFn: (() => void) | undefined;

    function Controls() {
      const { flushDeferredBadges } = useAchievementAlert();
      flushFn = flushDeferredBadges;
      return <Text>Controls</Text>;
    }

    const { getByText, getByTestId, queryByTestId } = render(
      <AchievementAlertProvider>
        <Controls />
      </AchievementAlertProvider>
    );

    act(() => {
      setWorkoutSessionActive(true);
    });

    await act(async () => {
      await recordDeloadRecovery();
    });

    expect(queryByTestId("instant-achievement-overlay")).toBeNull();

    act(() => {
      setWorkoutSessionActive(false);
      flushFn?.();
    });

    await waitFor(() => {
      expect(getByText("Smart Deload")).toBeTruthy();
    });

    // Close button dismisses modal cleanly (wait for 100ms exit animation)
    fireEvent.press(getByTestId("instant-achievement-close-btn"));
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 150));
    });
    expect(queryByTestId("instant-achievement-overlay")).toBeNull();
  });

  it("handles inactive session guard, peekDeferredBadgeUnlocks, and throws when useAchievementAlert is used outside provider", async () => {
    const { getByTestId } = render(
      <AchievementAlertProvider>
        <SessionGuardConsumer active={false} />
      </AchievementAlertProvider>
    );

    expect(getByTestId("session-active-flag").props.children).toBe("false");
    expect(peekDeferredBadgeUnlocks()).toEqual([]);

    const consoleErrorSpy = jest.spyOn(console, "error").mockImplementation(() => {});
    function OutsideConsumer() {
      useAchievementAlert();
      return null;
    }
    expect(() => render(<OutsideConsumer />)).toThrow(
      "useAchievementAlert must be used within an AchievementAlertProvider"
    );
    consoleErrorSpy.mockRestore();
  });

  it("uses the shared snappy alert entrance and retains badge content during the 100ms exit animation", async () => {
    jest.useFakeTimers();
    const springSpy = jest.spyOn(Animated, "spring");
    const timingSpy = jest.spyOn(Animated, "timing");

    try {
      const { getByTestId, getByText, queryByTestId, UNSAFE_getByType } = render(
        <AchievementAlertProvider>
          <Text>RootContent</Text>
        </AchievementAlertProvider>
      );

      await act(async () => {
        await recordExerciseSearch("knees");
      });

      expect(getByText("Curious Explorer")).toBeTruthy();
      expect(UNSAFE_getByType(Modal).props.animationType).toBe("none");
      expect(Haptics.notificationAsync).toHaveBeenCalledWith(
        Haptics.NotificationFeedbackType.Success
      );
      expect(springSpy).toHaveBeenCalledWith(
        expect.any(Animated.Value),
        expect.objectContaining({
          toValue: ALERT_MODAL_ANIMATION.ENTER_TARGET_SCALE,
          stiffness: ALERT_MODAL_ANIMATION.ENTER_SPRING_STIFFNESS,
          damping: ALERT_MODAL_ANIMATION.ENTER_SPRING_DAMPING,
          overshootClamping: true,
          useNativeDriver: true,
        })
      );
      expect(timingSpy).toHaveBeenCalledWith(
        expect.any(Animated.Value),
        expect.objectContaining({
          toValue: 1,
          duration: ALERT_MODAL_ANIMATION.ENTER_FADE_DURATION_MS,
          useNativeDriver: true,
        })
      );

      act(() => {
        jest.advanceTimersByTime(200);
      });
      timingSpy.mockClear();

      // Dismiss -> badge content stays mounted during 100ms exit transition
      fireEvent.press(getByTestId("instant-achievement-close-btn"));
      expect(getByText("Curious Explorer")).toBeTruthy();
      expect(timingSpy).toHaveBeenCalledWith(
        expect.any(Animated.Value),
        expect.objectContaining({
          toValue: 0,
          duration: ALERT_MODAL_ANIMATION.EXIT_DURATION_MS,
          useNativeDriver: true,
        })
      );
      expect(timingSpy).toHaveBeenCalledWith(
        expect.any(Animated.Value),
        expect.objectContaining({
          toValue: ALERT_MODAL_ANIMATION.EXIT_TARGET_SCALE,
          duration: ALERT_MODAL_ANIMATION.EXIT_DURATION_MS,
          useNativeDriver: true,
        })
      );

      // Unmounts once exit completes
      act(() => {
        jest.advanceTimersByTime(150);
      });
      expect(queryByTestId("instant-achievement-overlay")).toBeNull();
    } finally {
      springSpy.mockRestore();
      timingSpy.mockRestore();
      jest.useRealTimers();
    }
  });
});
