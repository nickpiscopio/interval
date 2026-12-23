import React from "react";
import { act, render as rtlRender, fireEvent, waitFor } from "@testing-library/react-native";
import { Animated, Share, StyleSheet, Platform, Linking, Modal, Text } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { createAudioPlayer, setAudioModeAsync } from "expo-audio";
import { logEvent as firebaseLogEvent } from "@react-native-firebase/analytics";
import { recordError as firebaseRecordError } from "@react-native-firebase/crashlytics";
import CompletionScreen from "../CompletionScreen";
import { AlertProvider } from "../../context/AlertContext";
import { ALERT_MODAL_ANIMATION } from "../../hooks/useAnimatedAlertModal";
import { Timer } from "../../model/Timer";
import * as badgeService from "../../services/badgeService";
import { saveUserStats, getUserStats, DEFAULT_USER_STATS } from "../../services/badgeService";
import { setWeightUnitPreference } from "../../services/preferencesService";
import { AchievementAlertProvider } from "../../context/AchievementAlertContext";
import {
  setWorkoutSessionActive,
  resetAchievementAlertState,
} from "../../services/achievementAlertBus";
import { BADGE_CATALOG } from "../../constants/badges";
import { getLocale, setLocale } from "../../i18n";
import Colors from "../../constants/Colors";
import FontSize from "../../constants/FontSize";
import Spacing, { RADIUS, TOUCH_TARGET } from "../../constants/Spacing";
import { APP_STORE_LINK, PLAY_STORE_LINK } from "../../constants/storeLinks";

const SafeAreaContext = require("react-native-safe-area-context");

function render(ui: React.ReactElement, options?: Parameters<typeof rtlRender>[1]) {
  return rtlRender(<AlertProvider>{ui}</AlertProvider>, options);
}

describe("CompletionScreen", () => {
  const mockTimer: Timer = {
    id: "timer-123",
    name: "Full Body Blast",
    rounds: 2,
    intervals: [
      { id: "int-1", name: "Jumping Jacks", duration: 30, color: "#10B981" },
      { id: "int-2", name: "Rest", duration: 15, color: "#6B7280" },
    ],
  };

  beforeEach(async () => {
    await AsyncStorage.clear();
    jest.clearAllMocks();
  });

  it("plays triple beep on mount with mixWithOthers and unloads player on unmount", async () => {
    const { unmount, getByText } = render(
      <CompletionScreen
        navigation={{} as any}
        route={{ params: { timer: mockTimer } } as any}
      />
    );

    await waitFor(() => {
      expect(getByText("Workout Complete! ⚡️")).toBeTruthy();
    });

    expect(setAudioModeAsync).toHaveBeenCalledWith({
      playsInSilentMode: true,
      interruptionMode: "mixWithOthers",
    });
    expect(createAudioPlayer).toHaveBeenCalled();
    const playerInstance = (createAudioPlayer as jest.Mock).mock.results[0].value;
    expect(playerInstance.play).toHaveBeenCalled();

    unmount();
    expect(playerInstance.release).toHaveBeenCalled();
  });

  it("renders workout summary stats and navigates back to timers via top-right close X button", async () => {
    const mockNavigation: any = {
      navigate: jest.fn(),
      popToTop: jest.fn(),
      replace: jest.fn(),
    };

    const { getByText, getByTestId, queryByText } = render(
      <CompletionScreen
        navigation={mockNavigation}
        route={{ params: { timer: mockTimer } } as any}
      />
    );

    await waitFor(() => {
      expect(getByText("Workout Complete! ⚡️")).toBeTruthy();
    });

    // Old "Back to Workouts" text button is replaced by top-right close X button
    expect(queryByText("Back to Workouts")).toBeNull();
    const closeBtn = getByTestId("btn-close-completion");
    fireEvent.press(closeBtn);

    expect(mockNavigation.popToTop).toHaveBeenCalled();
  });

  it("restarts the same timer when left Restart icon button in bottom blue card is pressed", async () => {
    const mockNavigation: any = {
      navigate: jest.fn(),
      popToTop: jest.fn(),
      replace: jest.fn(),
    };

    const { getByTestId } = render(
      <CompletionScreen
        navigation={mockNavigation}
        route={{ params: { timer: mockTimer } } as any}
      />
    );

    await waitFor(() => {
      expect(getByTestId("btn-restart-workout")).toBeTruthy();
    });

    fireEvent.press(getByTestId("btn-restart-workout"));
    expect(mockNavigation.replace).toHaveBeenCalledWith("Timer", { timer: mockTimer });
  });

  it("renders OS-specific share icon in bottom blue action bar and shares workout", async () => {
    jest.spyOn(Share, "share").mockResolvedValueOnce({
      action: Share.sharedAction,
      activityType: "com.apple.UIKit.activity.PostToTwitter",
    });

    const originalOS = Platform.OS;
    Platform.OS = "ios";

    const { getByTestId, unmount } = render(
      <CompletionScreen
        navigation={{} as any}
        route={{ params: { timer: mockTimer } } as any}
      />
    );

    await waitFor(() => {
      expect(getByTestId("icon-share-outline")).toBeTruthy();
    });

    fireEvent.press(getByTestId("btn-share-workout"));
    await waitFor(() => {
      expect(Share.share).toHaveBeenCalled();
    });

    unmount();

    Platform.OS = "android";
    const { getByTestId: getByTestIdAndroid } = render(
      <CompletionScreen
        navigation={{} as any}
        route={{ params: { timer: mockTimer } } as any}
      />
    );

    await waitFor(() => {
      expect(getByTestIdAndroid("icon-share-social-outline")).toBeTruthy();
    });

    Platform.OS = originalOS;
  });

  it("opens store URL when right Rate the App icon button in bottom blue card is pressed", async () => {
    const openUrlSpy = jest.spyOn(Linking, "openURL").mockResolvedValue(true as any);
    const originalOS = Platform.OS;
    Platform.OS = "ios";

    const { getByTestId } = render(
      <CompletionScreen
        navigation={{} as any}
        route={{ params: { timer: mockTimer } } as any}
      />
    );

    await waitFor(() => {
      expect(getByTestId("btn-rate-app")).toBeTruthy();
    });

    fireEvent.press(getByTestId("btn-rate-app"));
    expect(openUrlSpy).toHaveBeenCalledWith(APP_STORE_LINK);

    Platform.OS = originalOS;
    openUrlSpy.mockRestore();
  });

  it("renders circular amber Trophy button in unlocked header row when achievements are unlocked and pluralizes header for multiple achievements", async () => {
    const mockNavigation: any = {
      navigate: jest.fn(),
      popToTop: jest.fn(),
    };

    // First workout unlocks both first_step_hero and custom_creator (2 achievements)
    const { getByText, getByTestId, queryByTestId } = render(
      <CompletionScreen
        navigation={mockNavigation}
        route={{ params: { timer: mockTimer } } as any}
      />
    );

    await waitFor(() => {
      expect(getByText("New Achievements Unlocked")).toBeTruthy();
    });

    expect(getByTestId("unlocked-section-header")).toBeTruthy();
    expect(queryByTestId("centered-trophy-row")).toBeNull();

    const trophyButton = getByTestId("btn-completion-achievements");
    fireEvent.press(trophyButton);
    expect(mockNavigation.navigate).toHaveBeenCalledWith("Awards");
  });

  it("renders singular 'New Achievement Unlocked' when exactly 1 achievement is unlocked", async () => {
    // Pre-unlock custom_creator so only first_step_hero unlocks (1 achievement)
    const today = new Date().toISOString().split("T")[0];
    await saveUserStats({
      ...DEFAULT_USER_STATS,
      lastWorkoutDate: today,
      currentStreak: 1,
      longestStreak: 1,
      unlockedBadgeIds: ["custom_creator", "early_bird", "night_owl"],
    });

    const { getByText, queryByText } = render(
      <CompletionScreen
        navigation={{} as any}
        route={{ params: { timer: mockTimer } } as any}
      />
    );

    await waitFor(() => {
      expect(getByText("New Achievement Unlocked")).toBeTruthy();
    });
    expect(queryByText("New Achievements Unlocked")).toBeNull();
  });

  it("renders circular amber Trophy button centered below stats card when no new achievements are unlocked", async () => {
    const mockNavigation: any = {
      navigate: jest.fn(),
      popToTop: jest.fn(),
    };

    // Pre-unlock all badges so 0 new achievements unlock
    await saveUserStats({
      ...DEFAULT_USER_STATS,
      totalWorkouts: 5,
      currentStreak: 1,
      longestStreak: 1,
      unlockedBadgeIds: BADGE_CATALOG.map((b) => b.id),
    });

    const { getByTestId, queryByTestId, getByText } = render(
      <CompletionScreen
        navigation={mockNavigation}
        route={{ params: { timer: mockTimer } } as any}
      />
    );

    await waitFor(() => {
      expect(getByText("Workout Complete! ⚡️")).toBeTruthy();
      expect(getByTestId("centered-trophy-row")).toBeTruthy();
    });

    expect(queryByTestId("unlocked-section-header")).toBeNull();

    const trophyButton = getByTestId("btn-completion-achievements");
    fireEvent.press(trophyButton);
    expect(mockNavigation.navigate).toHaveBeenCalledWith("Awards");
  });

  it("handles newly unlocked badge modal, dismisses on backdrop tap, and checks overlay style", async () => {
    jest.spyOn(Share, "share").mockResolvedValueOnce({
      action: Share.sharedAction,
      activityType: "com.apple.UIKit.activity.PostToTwitter",
    });

    const { getByText, getAllByText, getByTestId, queryByText, UNSAFE_getByType } = render(
      <CompletionScreen
        navigation={{} as any}
        route={{ params: { timer: mockTimer } } as any}
      />
    );

    await waitFor(() => {
      expect(getAllByText("First Step Hero").length).toBeGreaterThan(0);
    });

    // Press badge card to open celebrate modal
    const badgeCard = getAllByText("First Step Hero")[0];
    fireEvent.press(badgeCard);

    await waitFor(() => {
      expect(getByText("Share Badge")).toBeTruthy();
    });

    // Modal spans behind both status bar and navigation bar
    const modal = UNSAFE_getByType(Modal);
    expect(modal.props.statusBarTranslucent).toBe(true);
    expect(modal.props.navigationBarTranslucent).toBe(true);

    // Overlay backdrop has unified opacity
    const overlay = getByTestId("modal-overlay");
    const overlayStyle = StyleSheet.flatten(overlay.props.style);
    expect(overlayStyle.backgroundColor).toBe(Colors.surface.overlay);

    // Share achievement from modal and let async share unlock settle before dismissing
    const shareAchievementBtn = getByText("Share Badge");
    await act(async () => {
      fireEvent.press(shareAchievementBtn);
    });

    // Tap outside on modal-overlay to dismiss (wait for 100ms exit animation)
    fireEvent.press(getByTestId("modal-overlay"));

    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 150));
    });
    expect(queryByText("Share Badge")).toBeNull();
  });

  it("pins header and footer while scrolling only the unlocked achievement cards list", async () => {
    const { getByTestId } = render(
      <CompletionScreen
        navigation={{} as any}
        route={{ params: { timer: mockTimer } } as any}
      />
    );

    await waitFor(() => {
      expect(getByTestId("unlocked-badges-scroll")).toBeTruthy();
    });

    const scrollView = getByTestId("unlocked-badges-scroll");
    const scrollStyle = StyleSheet.flatten(scrollView.props.style);
    expect(scrollStyle.flex).toBe(1);

    const contentStyle = StyleSheet.flatten(scrollView.props.contentContainerStyle);
    expect(contentStyle.paddingBottom).toBeGreaterThanOrEqual(100);
  });

  it("records workout completion with actual performedSeconds and displays actual performed stats when qualified (>= 85%)", async () => {
    const recordSpy = jest.spyOn(badgeService, "recordWorkoutCompletion");
    const shareSpy = jest.spyOn(Share, "share").mockResolvedValueOnce({
      action: Share.dismissedAction,
    });

    try {
      const { getByText, getByTestId, queryByText } = render(
        <CompletionScreen
          navigation={{} as any}
          route={{
            params: {
              timer: mockTimer,
              performedSeconds: 80,
              completedIntervals: 3,
              qualifiesForCredit: true,
            },
          } as any}
        />
      );

      await waitFor(() => {
        expect(recordSpy).toHaveBeenCalledWith(mockTimer, 80);
      });

      // Displays actual performed time (1:20 instead of configured 1:30) and actual completed intervals (3 instead of 4)
      expect(getByText("1:20")).toBeTruthy();
      expect(queryByText("1:30")).toBeNull();
      expect(getByText("Intervals Completed: 3")).toBeTruthy();

      const stats = await getUserStats();
      expect(stats.totalWorkouts).toBe(1);
      expect(stats.totalSeconds).toBe(80);

      // Share text uses actual performed time (1m 20s)
      fireEvent.press(getByTestId("btn-share-workout"));
      await waitFor(() => {
        expect(shareSpy).toHaveBeenCalledWith(
          expect.objectContaining({
            message: expect.stringContaining("1m 20s"),
            url: "file:///mock/cache/Full%20Body%20Blast.interval",
          }),
          expect.objectContaining({
            dialogTitle: "Share Workout: Full Body Blast",
          })
        );
      });
    } finally {
      recordSpy.mockRestore();
      shareSpy.mockRestore();
    }
  });

  it("silently skips recordWorkoutCompletion, reads unmodified existing stats, and shows actual performed time/intervals when unqualified (< 85%)", async () => {
    await saveUserStats({
      ...DEFAULT_USER_STATS,
      totalWorkouts: 4,
      totalSeconds: 600,
      currentStreak: 3,
      longestStreak: 5,
      lastWorkoutDate: "2026-11-21",
      unlockedBadgeIds: ["first_step_hero"],
    });

    const recordSpy = jest.spyOn(badgeService, "recordWorkoutCompletion");
    const getStatsSpy = jest.spyOn(badgeService, "getUserStats");
    const shareSpy = jest.spyOn(Share, "share").mockResolvedValueOnce({
      action: Share.dismissedAction,
    });

    try {
      const { getByText, getByTestId, queryByText, queryByTestId } = render(
        <CompletionScreen
          navigation={{} as any}
          route={{
            params: {
              timer: mockTimer,
              performedSeconds: 15,
              completedIntervals: 1,
              qualifiesForCredit: false,
            },
          } as any}
        />
      );

      await waitFor(() => {
        expect(getStatsSpy).toHaveBeenCalled();
        expect(getByText("🔥 3-Day Streak")).toBeTruthy();
      });

      // Must NOT record workout completion or unlock any badges
      expect(recordSpy).not.toHaveBeenCalled();
      expect(queryByTestId("unlocked-section-header")).toBeNull();
      expect(getByTestId("centered-trophy-row")).toBeTruthy();

      // Displays normal celebration, actual performed time (0:15), and actual completed intervals (1)
      expect(getByText("Workout Complete! ⚡️")).toBeTruthy();
      expect(getByText("0:15")).toBeTruthy();
      expect(queryByText("1:30")).toBeNull();
      expect(getByText("Intervals Completed: 1")).toBeTruthy();

      // Normal completion audio still plays
      expect(createAudioPlayer).toHaveBeenCalled();

      // Persisted user stats remain completely unmodified
      const statsAfter = await getUserStats();
      expect(statsAfter.totalWorkouts).toBe(4);
      expect(statsAfter.totalSeconds).toBe(600);
      expect(statsAfter.currentStreak).toBe(3);
      expect(statsAfter.unlockedBadgeIds).toEqual(["first_step_hero"]);

      // Share text uses actual performed time (15s)
      fireEvent.press(getByTestId("btn-share-workout"));
      await waitFor(() => {
        expect(shareSpy).toHaveBeenCalledWith(
          expect.objectContaining({
            message: expect.stringContaining("15s"),
            url: "file:///mock/cache/Full%20Body%20Blast.interval",
          }),
          expect.objectContaining({
            dialogTitle: "Share Workout: Full Body Blast",
          })
        );
      });
    } finally {
      recordSpy.mockRestore();
      getStatsSpy.mockRestore();
      shareSpy.mockRestore();
    }
  });

  it("emits completion, badge, share, restart, rate, and awards telemetry events", async () => {
    const originalDev = (global as any).__DEV__;
    (global as any).__DEV__ = false;

    const shareSpy = jest
      .spyOn(Share, "share")
      .mockResolvedValueOnce({ action: Share.dismissedAction })
      .mockResolvedValueOnce({
        action: Share.sharedAction,
        activityType: "com.apple.UIKit.activity.PostToTwitter",
      })
      .mockResolvedValueOnce({
        action: Share.sharedAction,
        activityType: "com.apple.UIKit.activity.PostToTwitter",
      });
    const openUrlSpy = jest.spyOn(Linking, "openURL").mockResolvedValue(true as any);

    const mockNavigation: any = {
      navigate: jest.fn(),
      popToTop: jest.fn(),
      replace: jest.fn(),
    };

    try {
      const { getByTestId, getByText } = render(
        <CompletionScreen
          navigation={mockNavigation}
          route={{
            params: {
              timer: mockTimer,
              performedSeconds: 90,
              completedIntervals: 4,
              qualifiesForCredit: true,
            },
          } as any}
        />
      );

      await waitFor(() => {
        expect(getByText("New Achievements Unlocked")).toBeTruthy();
      });

      expect(firebaseLogEvent).toHaveBeenCalledWith(
        expect.anything(),
        "timer_completed",
        {
          is_ai_generated: false,
          total_seconds: 90,
          performed_seconds: 90,
          qualifies_for_credit: true,
        }
      );

      expect(firebaseLogEvent).toHaveBeenCalledWith(
        expect.anything(),
        "badge_unlocked",
        expect.objectContaining({
          badge_id: "first_step_hero",
          category: expect.any(String),
        })
      );

      // Share badge from modal (first call dismissed -> no badge_shared, second call shared -> badge_shared)
      fireEvent.press(getByText("Share Badge"));
      await waitFor(() => {
        expect(shareSpy).toHaveBeenCalledTimes(1);
      });
      expect(firebaseLogEvent).not.toHaveBeenCalledWith(
        expect.anything(),
        "badge_shared",
        expect.anything()
      );

      fireEvent.press(getByText("Share Badge"));
      await waitFor(() => {
        expect(firebaseLogEvent).toHaveBeenCalledWith(
          expect.anything(),
          "badge_shared",
          expect.objectContaining({
            badge_id: expect.any(String),
            category: expect.any(String),
          })
        );
      });

      // Close badge modal and inspect badge card
      fireEvent.press(getByTestId("modal-overlay"));
      fireEvent.press(getByText("First Step Hero"));
      expect(firebaseLogEvent).toHaveBeenCalledWith(
        expect.anything(),
        "completion_badge_inspected",
        expect.objectContaining({
          badge_id: "first_step_hero",
          category: expect.any(String),
        })
      );

      // Close modal, then test share workout, rate app, awards, restart
      fireEvent.press(getByTestId("modal-overlay"));

      fireEvent.press(getByTestId("btn-share-workout"));
      await waitFor(() => {
        expect(firebaseLogEvent).toHaveBeenCalledWith(
          expect.anything(),
          "timer_shared",
          { method: "completion_card", count: 1 }
        );
      });

      fireEvent.press(getByTestId("btn-rate-app"));
      expect(firebaseLogEvent).toHaveBeenCalledWith(
        expect.anything(),
        "completion_rate_app_tapped",
        { platform: Platform.OS }
      );

      fireEvent.press(getByTestId("btn-completion-achievements"));
      expect(firebaseLogEvent).toHaveBeenCalledWith(
        expect.anything(),
        "completion_awards_tapped",
        { newly_unlocked_count: expect.any(Number) }
      );

      fireEvent.press(getByTestId("btn-restart-workout"));
      expect(firebaseLogEvent).toHaveBeenCalledWith(
        expect.anything(),
        "completion_restart_tapped",
        { is_ai_generated: false, total_seconds: 90 }
      );
    } finally {
      (global as any).__DEV__ = originalDev;
      shareSpy.mockRestore();
      openUrlSpy.mockRestore();
    }
  });

  it("renders SVG BadgeMedals in list and modal, unified 16px celebration corners, and solid blue 48px modal buttons", async () => {
    const { getByTestId, getByText } = render(
      <CompletionScreen
        navigation={{} as any}
        route={{ params: { timer: mockTimer } } as any}
      />
    );

    await waitFor(() => {
      expect(getByTestId("badge-medal-first_step_hero")).toBeTruthy();
      expect(getByTestId("modal-badge-medal-first_step_hero")).toBeTruthy();
    });

    // List card medal is 44px, modal medal is 96px
    expect(StyleSheet.flatten(getByTestId("badge-medal-first_step_hero").props.style)).toEqual(
      expect.objectContaining({ width: 44, height: 44 })
    );
    expect(StyleSheet.flatten(getByTestId("modal-badge-medal-first_step_hero").props.style)).toEqual(
      expect.objectContaining({ width: 96, height: 96 })
    );

    // Celebration banner uses unified 16px bottom corners
    const celebrationBanner = getByTestId("completion-celebration-banner");
    const celebrationStyle = StyleSheet.flatten(celebrationBanner.props.style);
    expect(celebrationStyle.borderBottomLeftRadius).toBe(RADIUS.md);
    expect(celebrationStyle.borderBottomRightRadius).toBe(RADIUS.md);

    // Modal Share button uses shared PrimaryButton (solid Colors.primary, 16px radius, 48px height, 14px bold label)
    const shareBtn = getByTestId("completion-modal-share-btn");
    expect(shareBtn).toBeTruthy();
    const shareSurfaceStyle = StyleSheet.flatten(
      getByTestId("primary-button-surface").props.style
    );
    expect(shareSurfaceStyle.backgroundColor).toBe(Colors.primary);
    expect(shareSurfaceStyle.borderRadius).toBe(RADIUS.md);
    expect(shareSurfaceStyle.minHeight).toBe(TOUCH_TARGET.min);

    const shareLabelStyle = StyleSheet.flatten(getByText("Share Badge").props.style);
    expect(shareLabelStyle.fontSize).toBe(FontSize.button.title);
    expect(shareLabelStyle.lineHeight).toBe(FontSize.lineHeight.sm);
    expect(shareLabelStyle.fontFamily).toBe("Poppins-Bold");

    // Modal Continue/OK button uses standardized secondary neutral styling (16px radius, 48px height, 1.5px neutral border, dark grey bold vertically-centered text)
    const continueBtn = getByTestId("completion-modal-continue-btn");
    const continueBtnStyle = StyleSheet.flatten(continueBtn.props.style);
    expect(continueBtnStyle.borderRadius).toBe(RADIUS.md);
    expect(continueBtnStyle.minHeight).toBe(TOUCH_TARGET.min);
    expect(continueBtnStyle.backgroundColor).toBe(Colors.neutralAction.surface);
    expect(continueBtnStyle.borderWidth).toBe(1.5);
    expect(continueBtnStyle.borderColor).toBe(Colors.neutralAction.border);

    const continueLabelStyle = StyleSheet.flatten(getByText("OK").props.style);
    expect(continueLabelStyle.color).toBe(Colors.neutralAction.text);
    expect(continueLabelStyle.fontFamily).toBe("Poppins-Bold");
    expect(continueLabelStyle.includeFontPadding).toBe(false);
    expect(continueLabelStyle.textAlignVertical).toBe("center");

    // Pressing OK closes modal
    fireEvent.press(getByText("OK"));
  });

  it("applies centered-dialog spacing, 340 maxWidth, safe-area overlay insets, and no extra description horizontal padding on the unlock modal", async () => {
    const insetsSpy = jest.spyOn(SafeAreaContext, "useSafeAreaInsets").mockReturnValue({
      top: 48,
      bottom: 34,
      left: 16,
      right: 16,
    });

    try {
      const { getByTestId } = render(
        <CompletionScreen
          navigation={{} as any}
          route={{ params: { timer: mockTimer } } as any}
        />
      );

      await waitFor(() => {
        expect(getByTestId("completion-modal-content")).toBeTruthy();
      });

      // Safe-area-aware card container padding (Spacing.lg = 24 combined with safe-area insets)
      const cardContainerStyle = StyleSheet.flatten(
        getByTestId("completion-modal-card-container").props.style
      );
      expect(cardContainerStyle.paddingTop).toBe(48 + Spacing.lg);
      expect(cardContainerStyle.paddingBottom).toBe(34 + Spacing.lg);
      expect(cardContainerStyle.paddingLeft).toBe(16 + Spacing.lg);
      expect(cardContainerStyle.paddingRight).toBe(16 + Spacing.lg);

      // Centered-dialog card padding & maxWidth matching CustomAlertModal
      const contentStyle = StyleSheet.flatten(
        getByTestId("completion-modal-content").props.style
      );
      expect(contentStyle.maxWidth).toBe(340);
      expect(contentStyle.paddingTop).toBe(32);
      expect(contentStyle.paddingBottom).toBe(24);
      expect(contentStyle.paddingHorizontal).toBe(24);
      expect(contentStyle.padding).toBeUndefined();

      // Description sits cleanly within card padding without extra horizontal padding
      const descStyle = StyleSheet.flatten(
        getByTestId("completion-modal-badge-desc").props.style
      );
      expect(descStyle.paddingHorizontal).toBeUndefined();
    } finally {
      insetsSpy.mockRestore();
    }
  });

  it("shares workout with unified Timer-sharing utility, localized title, no duplicate url prop, and no iOS placeholder URL", async () => {
    const shareSpy = jest.spyOn(Share, "share").mockResolvedValueOnce({
      action: Share.dismissedAction,
    });

    try {
      const { getByTestId } = render(
        <CompletionScreen
          navigation={{} as any}
          route={{ params: { timer: mockTimer } } as any}
        />
      );

      await waitFor(() => {
        expect(getByTestId("btn-share-workout")).toBeTruthy();
      });

      fireEvent.press(getByTestId("btn-share-workout"));

      await waitFor(() => {
        expect(shareSpy).toHaveBeenCalledTimes(1);
      });

      const payload = shareSpy.mock.calls[0][0] as Record<string, unknown>;
      expect(payload.title).toBe("Share Workout: Full Body Blast");
      expect(payload.url).toBe("file:///mock/cache/Full%20Body%20Blast.interval");

      const message = payload.message as string;
      expect(message).toContain("Full Body Blast");
      expect(message).toContain("2 rounds");
      expect(message).toContain("1m 30s");
      expect(message).toContain(APP_STORE_LINK);
      expect(message).toContain(PLAY_STORE_LINK);
      expect(message.indexOf(APP_STORE_LINK)).toBeLessThan(
        message.indexOf(PLAY_STORE_LINK)
      );
      expect(message).not.toContain("interval://");
      expect(message).toContain(".interval");
      expect(message).not.toContain("[missing");
    } finally {
      shareSpy.mockRestore();
    }
  });

  it.each([
    ["en", " (🔥 1-Day Streak!)"],
    ["es", " (🔥 ¡Racha de 1 Días!)"],
    ["fr", " (🔥 Série de 1 Jours !)"],
  ])(
    "shares unlocked badge in %s locale with localized streak suffix and both store URLs",
    async (locale, expectedStreakSuffix) => {
      const originalLocale = getLocale();
      setLocale(locale);
      const shareSpy = jest.spyOn(Share, "share").mockResolvedValueOnce({
        action: Share.dismissedAction,
      });

      try {
        const { getByTestId } = render(
          <CompletionScreen
            navigation={{} as any}
            route={{ params: { timer: mockTimer } } as any}
          />
        );

        await waitFor(() => {
          expect(getByTestId("completion-modal-share-btn")).toBeTruthy();
        });

        fireEvent.press(getByTestId("completion-modal-share-btn"));

        await waitFor(() => {
          expect(shareSpy).toHaveBeenCalledTimes(1);
        });

        const payload = shareSpy.mock.calls[0][0] as Record<string, unknown>;
        expect("url" in payload).toBe(false);
        const message = payload.message as string;
        expect(message).toContain(expectedStreakSuffix);
        if (locale !== "en") {
          expect(message).not.toContain("-Day Streak!");
        }
        expect(message).toContain(APP_STORE_LINK);
        expect(message).toContain(PLAY_STORE_LINK);
        expect(message.indexOf(APP_STORE_LINK)).toBeLessThan(
          message.indexOf(PLAY_STORE_LINK)
        );
        expect(message).not.toContain("[missing");
      } finally {
        setLocale(originalLocale);
        shareSpy.mockRestore();
      }
    }
  );

  it("merges deferred mid-session badge unlocks on completion without triggering a duplicate root instant alert modal", async () => {
    resetAchievementAlertState();
    setWorkoutSessionActive(true);
    await badgeService.recordExerciseSearch("knees");
    setWorkoutSessionActive(false);

    const { getAllByText, queryByTestId } = render(
      <AchievementAlertProvider>
        <CompletionScreen
          navigation={{} as any}
          route={{ params: { timer: mockTimer } } as any}
        />
      </AchievementAlertProvider>
    );

    await waitFor(() => {
      expect(getAllByText("First Step Hero").length).toBeGreaterThan(0);
      expect(getAllByText("Curious Explorer").length).toBeGreaterThan(0);
    });

    // Root Instant Achievement Alert overlay must NOT duplicate CompletionScreen's own modal
    expect(queryByTestId("instant-achievement-overlay")).toBeNull();
    resetAchievementAlertState();
  });

  it("evaluates Routine achievements and unlocks Full Circle when completing a HIIT Timer belonging to a Routine", async () => {
    const { saveRoutines } = require("../../services/routineService");
    await saveRoutines([
      {
        id: "rt_hiit_1",
        name: "HIIT Routine",
        createdAt: 1000,
        headIndex: 0,
        slots: [
          { slotId: "slot_hiit_1", workoutType: "timer", workoutId: mockTimer.id },
        ],
      },
    ]);

    const { getByTestId, getAllByText } = render(
      <CompletionScreen
        navigation={{} as any}
        route={{
          params: {
            timer: mockTimer,
            performedSeconds: 90,
            completedIntervals: 4,
            qualifiesForCredit: true,
            routineId: "rt_hiit_1",
            routineSlotId: "slot_hiit_1",
          },
        } as any}
      />
    );

    await waitFor(() => {
      expect(getByTestId("badge-medal-routine_full_circle")).toBeTruthy();
      expect(getAllByText("Full Circle").length).toBeGreaterThan(0);
    });

    const stats = await getUserStats();
    expect(stats.totalRoutineCyclesCompleted).toBe(1);
    expect(stats.routineCyclesCompletedById?.rt_hiit_1).toBe(1);
    expect(stats.unlockedBadgeIds).toContain("routine_full_circle");
  });

  it("uses Design System Tokens exclusively with zero hardcoded hex colors", async () => {
    const fs = require("fs");
    const path = require("path");
    const source = fs.readFileSync(
      path.join(__dirname, "..", "CompletionScreen.tsx"),
      "utf8"
    );
    expect(source).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);

    const { getByTestId } = render(
      <CompletionScreen
        navigation={{} as any}
        route={{ params: { timer: mockTimer } } as any}
      />
    );

    await waitFor(() => {
      expect(getByTestId("completion-celebration-banner")).toBeTruthy();
    });

    const banner = getByTestId("completion-celebration-banner");
    expect(banner.props.colors).toEqual(Colors.celebration.gradient);
  });

  it("renders unified Weight Lifting completion with amber banner, lifting stats, streak, time range, Awards button, silent (no audio), close X, and 2-action Share+Rate pill (no Restart)", async () => {
    const mockNavigation: any = {
      navigate: jest.fn(),
      popToTop: jest.fn(),
      replace: jest.fn(),
    };
    const startMs = new Date(2026, 11, 3, 9, 0, 0).getTime();
    const endMs = new Date(2026, 11, 3, 9, 42, 0).getTime();
    const liftingWorkout = {
      id: "lift_upper_1",
      name: "Upper Strength",
      createdAt: 1700000000000,
      updatedAt: 1700000000000,
      exercises: [
        {
          id: "ex_bench",
          name: "Barbell Bench Press",
          sets: [
            { id: "s1", reps: 8, weightLbs: 135, resistanceType: "weight" as const },
            { id: "s2", reps: 8, weightLbs: 145, resistanceType: "weight" as const },
          ],
        },
      ],
    };
    const liftingSession = {
      id: "lsess_1",
      workoutId: "lift_upper_1",
      workoutName: "Upper Strength",
      startedAt: startMs,
      completedAt: endMs,
      durationSeconds: 42 * 60,
      totalVolumeLbs: 2240,
      exercises: [
        {
          id: "ex_bench",
          name: "Barbell Bench Press",
          sets: [
            { id: "s1", reps: 8, weightLbs: 135, resistanceType: "weight" as const, completed: true },
            { id: "s2", reps: 8, weightLbs: 145, resistanceType: "weight" as const, completed: true },
          ],
        },
      ],
    };
    const unlockedBadge = BADGE_CATALOG.find((b) => b.id === "lifting_1")!;
    const statsWithStreak = {
      ...DEFAULT_USER_STATS,
      totalWorkouts: 3,
      totalLiftingWorkouts: 1,
      currentStreak: 4,
      longestStreak: 4,
      unlockedBadgeIds: ["lifting_1"],
    };

    const recordTimerSpy = jest.spyOn(badgeService, "recordWorkoutCompletion");

    try {
      const { getByTestId, getByText, queryByTestId, queryByText } = render(
        <CompletionScreen
          navigation={mockNavigation}
          route={{
            params: {
              mode: "lifting",
              liftingSession,
              liftingWorkout,
              unlockedBadges: [unlockedBadge],
              userStats: statsWithStreak,
            },
          } as any}
        />
      );

      await waitFor(() => {
        expect(getByText("Workout Complete! ⚡️")).toBeTruthy();
        expect(getByText("Upper Strength")).toBeTruthy();
      });

      // Must NOT call HIIT timer recordWorkoutCompletion
      expect(recordTimerSpy).not.toHaveBeenCalled();

      // Amber celebration banner & silent completion (no beep_3 audio for Weight Lifting)
      expect(getByTestId("completion-celebration-banner").props.colors).toEqual(
        Colors.celebration.gradient
      );
      expect(setAudioModeAsync).not.toHaveBeenCalled();
      expect(createAudioPlayer).not.toHaveBeenCalled();

      // Lifting stats card: Total Volume (unit in label, comma-formatted integer value), Completed Sets, Exercises Logged, Time Range; Streak pill in banner
      expect(getByText("2,240")).toBeTruthy();
      expect(getByText("Total Volume (lbs)")).toBeTruthy();
      expect(queryByText("2240 lbs")).toBeNull();
      expect(queryByText("2,240 lbs")).toBeNull();
      expect(getByText("2")).toBeTruthy();
      expect(getByText("Completed Sets")).toBeTruthy();
      expect(getByText("1")).toBeTruthy();
      expect(getByText("Exercises")).toBeTruthy();
      expect(getByTestId("completion-streak-pill")).toBeTruthy();
      expect(getByText("🔥 4-Day Streak")).toBeTruthy();
      expect(queryByTestId("completion-stat-tile-streak")).toBeNull();

      const timeSummaryRow = getByTestId("lifting-completion-time-summary");
      expect(timeSummaryRow.props.accessible).toBe(true);
      expect(String(timeSummaryRow.props.accessibilityLabel)).toContain("→");
      expect(String(timeSummaryRow.props.accessibilityLabel)).toContain("42m");

      const startText = String(getByTestId("lifting-completion-time-start").props.children);
      const endText = String(getByTestId("lifting-completion-time-end").props.children);
      const durationText = String(getByTestId("lifting-completion-time-duration").props.children);
      expect(startText.length).toBeGreaterThan(0);
      expect(endText.length).toBeGreaterThan(0);
      expect(durationText).toContain("42m");
      expect(startText).not.toContain("→");
      expect(endText).not.toContain("→");
      expect(durationText).not.toContain("→");

      const arrowIcon = getByTestId("lifting-completion-time-arrow");
      expect(arrowIcon.props.children).toBe("arrow-forward");
      expect(arrowIcon.props.size).toBe(14);
      expect(arrowIcon.props.color).toBe(Colors.neutralAction.text);

      // Unlocked badge list + modal auto-opened
      expect(getByTestId("completion-modal-content")).toBeTruthy();
      fireEvent.press(getByTestId("completion-modal-continue-btn"));

      // Awards navigation button always accessible
      fireEvent.press(getByTestId("btn-completion-achievements"));
      expect(mockNavigation.navigate).toHaveBeenCalledWith("Awards");

      // 2-action floating bottom pill: Share + Rate, NO Restart
      expect(queryByTestId("btn-restart-workout")).toBeNull();
      expect(getByTestId("btn-share-workout")).toBeTruthy();
      expect(getByTestId("btn-rate-app")).toBeTruthy();

      // Upper-right X close button pops to top
      fireEvent.press(getByTestId("btn-close-completion"));
      expect(mockNavigation.popToTop).toHaveBeenCalledTimes(1);
    } finally {
      recordTimerSpy.mockRestore();
    }
  });

  it("shares completed Weight Lifting Workout with localized summary (name, sets, total volume) and credits recordShare()", async () => {
    const shareSpy = jest.spyOn(Share, "share").mockResolvedValueOnce({
      action: Share.sharedAction,
      activityType: "com.apple.UIKit.activity.Message",
    });
    const recordShareSpy = jest.spyOn(badgeService, "recordShare");

    const liftingWorkout = {
      id: "lift_upper_1",
      name: "Upper Strength",
      createdAt: 1700000000000,
      updatedAt: 1700000000000,
      exercises: [
        {
          id: "ex_bench",
          name: "Barbell Bench Press",
          sets: [
            { id: "s1", reps: 8, weightLbs: 135, resistanceType: "weight" as const },
            { id: "s2", reps: 8, weightLbs: 145, resistanceType: "weight" as const },
          ],
        },
      ],
    };
    const liftingSession = {
      id: "lsess_1",
      workoutId: "lift_upper_1",
      workoutName: "Upper Strength",
      startedAt: 1700000000000,
      completedAt: 1700001800000,
      durationSeconds: 1800,
      totalVolumeLbs: 2240,
      exercises: [
        {
          id: "ex_bench",
          name: "Barbell Bench Press",
          sets: [
            { id: "s1", reps: 8, weightLbs: 135, resistanceType: "weight" as const, completed: true },
            { id: "s2", reps: 8, weightLbs: 145, resistanceType: "weight" as const, completed: true },
          ],
        },
      ],
    };

    try {
      const { getByTestId } = render(
        <CompletionScreen
          navigation={{ navigate: jest.fn(), popToTop: jest.fn() } as any}
          route={{
            params: {
              mode: "lifting",
              liftingSession,
              liftingWorkout,
            },
          } as any}
        />
      );

      await waitFor(() => {
        expect(getByTestId("btn-share-workout")).toBeTruthy();
      });

      fireEvent.press(getByTestId("btn-share-workout"));

      await waitFor(() => {
        expect(shareSpy).toHaveBeenCalledTimes(1);
        expect(recordShareSpy).toHaveBeenCalledWith(
          "com.apple.UIKit.activity.Message",
          { suppressImmediateAlert: true }
        );
      });

      const payload = shareSpy.mock.calls[0][0] as Record<string, unknown>;
      expect(payload.title).toBe("Share Workout: Upper Strength");
      expect(payload.url).toBe("file:///mock/cache/Upper%20Strength.interval");

      const message = payload.message as string;
      expect(message).toContain("Upper Strength");
      expect(message).toContain("2 sets");
      expect(message).toContain("2240 lbs");
      expect(message).not.toContain("interval://");
      expect(message).toContain(".interval");
      expect(message).toContain(APP_STORE_LINK);
      expect(message).toContain(PLAY_STORE_LINK);
      expect(message.indexOf(APP_STORE_LINK)).toBeLessThan(
        message.indexOf(PLAY_STORE_LINK)
      );
      expect(message).not.toContain("[missing");

      const statsAfter = await getUserStats();
      expect(statsAfter.totalShares).toBe(1);
      expect(statsAfter.unlockedBadgeIds).toContain("megaphone_maestro");
    } finally {
      shareSpy.mockRestore();
      recordShareSpy.mockRestore();
    }
  });

  it("records a non-fatal Crashlytics error and displays a localized error alert when sharing fails", async () => {
    const originalDev = (global as any).__DEV__;
    (global as any).__DEV__ = false;
    const shareError = new Error("Completion share sheet failed");
    const shareSpy = jest.spyOn(Share, "share").mockRejectedValueOnce(shareError);

    try {
      const { getByTestId, getByText } = render(
        <CompletionScreen
          navigation={{} as any}
          route={{ params: { timer: mockTimer } } as any}
        />
      );

      await waitFor(() => {
        expect(getByTestId("btn-share-workout")).toBeTruthy();
      });

      fireEvent.press(getByTestId("btn-share-workout"));

      await waitFor(() => {
        expect(getByText("Unable to Share")).toBeTruthy();
        expect(
          getByText("Something went wrong while preparing the workout file. Please try again.")
        ).toBeTruthy();
      });

      expect(firebaseRecordError).toHaveBeenCalledWith(
        expect.anything(),
        shareError,
        "share.completion"
      );
    } finally {
      (global as any).__DEV__ = originalDev;
      shareSpy.mockRestore();
    }
  });

  it("forwards startedAt and completedAt timestamps from route params to recordWorkoutCompletion", async () => {
    const recordSpy = jest.spyOn(badgeService, "recordWorkoutCompletion");
    const startedAt = new Date(2026, 10, 10, 8, 0, 0).getTime();
    const completedAt = new Date(2026, 10, 10, 8, 5, 0).getTime();

    try {
      render(
        <CompletionScreen
          navigation={{} as any}
          route={{
            params: {
              timer: mockTimer,
              performedSeconds: 80,
              completedIntervals: 3,
              qualifiesForCredit: true,
              startedAt,
              completedAt,
            },
          } as any}
        />
      );

      await waitFor(() => {
        expect(recordSpy).toHaveBeenCalledWith(
          mockTimer,
          80,
          expect.objectContaining({
            startedAt,
            completedAt,
          })
        );
      });
    } finally {
      recordSpy.mockRestore();
    }
  });

  describe("unpresented achievements on Completion screen", () => {
    it("drains queued unpresented achievements in HIIT Timer mode, deduplicates against current-session unlocks, opens inspection modal on tap, and does not repeat on next visit", async () => {
      const prevLocale = getLocale();
      setLocale("en");
      try {
        // Pre-unlock all badges except first_step_hero so current workout unlocks only first_step_hero
        await saveUserStats({
          ...DEFAULT_USER_STATS,
          totalWorkouts: 0,
          unlockedBadgeIds: BADGE_CATALOG.filter(
            (b) => b.id !== "first_step_hero"
          ).map((b) => b.id),
        });

        const dec14 = new Date(2026, 11, 14, 9, 30, 0).getTime();
        await badgeService.enqueueUnpresentedBadgeUnlocks([
          // Duplicate of current-session unlock (should be deduplicated without achieved date)
          { badgeId: "first_step_hero", unlockedAt: dec14 },
          // Previously unpresented achievement (should appear with Achieved Dec 14, 2026)
          { badgeId: "ten_minute_tornado", unlockedAt: dec14 },
        ]);

        const { getByText, getAllByText, getByTestId, queryByTestId, unmount } = render(
          <CompletionScreen
            navigation={{ navigate: jest.fn(), popToTop: jest.fn(), replace: jest.fn() } as any}
            route={{ params: { timer: mockTimer } } as any}
          />
        );

        await waitFor(() => {
          expect(getAllByText("First Step Hero").length).toBeGreaterThanOrEqual(1);
          expect(getByText("Ten-Minute Tornado")).toBeTruthy();
          expect(getByText("Double-digit endurance!")).toBeTruthy();
          expect(getByText("Achieved Dec 14, 2026")).toBeTruthy();
        });

        // Current-session unlock should NOT show an achieved-date line
        expect(queryByTestId("unpresented-badge-date-first_step_hero")).toBeNull();
        expect(getByTestId("unpresented-badge-date-ten_minute_tornado")).toBeTruthy();

        // Dismiss auto-opened modal for newly unlocked badge, then tap previously unpresented line item
        fireEvent.press(getByTestId("completion-modal-continue-btn"));
        await act(async () => {
          await new Promise((resolve) => setTimeout(resolve, 150));
        });
        expect(queryByTestId("completion-modal-content")).toBeNull();

        fireEvent.press(getByText("Ten-Minute Tornado"));
        await waitFor(() => {
          expect(getByTestId("completion-modal-content")).toBeTruthy();
          expect(getByTestId("modal-badge-medal-ten_minute_tornado")).toBeTruthy();
        });

        // Queue is now empty
        expect(await badgeService.getUnpresentedBadgeUnlocks()).toEqual([]);

        unmount();

        // Second Completion screen visit should NOT repeat Ten-Minute Tornado
        const secondRender = render(
          <CompletionScreen
            navigation={{ navigate: jest.fn(), popToTop: jest.fn(), replace: jest.fn() } as any}
            route={{ params: { timer: mockTimer } } as any}
          />
        );

        await waitFor(() => {
          expect(secondRender.getByTestId("centered-trophy-row")).toBeTruthy();
        });
        expect(secondRender.queryByText("Ten-Minute Tornado")).toBeNull();
        expect(secondRender.queryByText("Achieved Dec 14, 2026")).toBeNull();
      } finally {
        setLocale(prevLocale);
      }
    });

    it("drains queued unpresented achievements in Weight Lifting mode, deduplicates against route unlockedBadges, opens modal on tap, and does not repeat", async () => {
      const prevLocale = getLocale();
      setLocale("en");
      try {
        const dec14 = new Date(2026, 11, 14, 18, 0, 0).getTime();
        const firstLiftingBadge = BADGE_CATALOG.find(
          (b) => b.id === "first_step_hero"
        )!;

        await badgeService.enqueueUnpresentedBadgeUnlocks([
          // Duplicate of current-session lifting unlock
          { badgeId: "first_step_hero", unlockedAt: dec14 },
          // Previously unpresented achievement
          { badgeId: "weekend_warrior", unlockedAt: dec14 },
          // Unknown badge ID should be safely ignored
          { badgeId: "nonexistent_badge_id", unlockedAt: dec14 },
        ]);

        const liftingWorkout = {
          id: "lift_1",
          name: "Push Day",
          createdAt: 1700000000000,
          updatedAt: 1700000000000,
          exercises: [
            {
              id: "ex_1",
              name: "Bench Press",
              sets: [{ id: "s1", reps: 8, weightLbs: 135, resistanceType: "weight" as const }],
            },
          ],
        };
        const liftingSession = {
          id: "lsess_unpresented",
          workoutId: "lift_1",
          workoutName: "Push Day",
          startedAt: 1700000000000,
          completedAt: 1700001800000,
          durationSeconds: 1800,
          totalVolumeLbs: 1080,
          exercises: [
            {
              id: "ex_1",
              name: "Bench Press",
              sets: [
                {
                  id: "s1",
                  reps: 8,
                  weightLbs: 135,
                  resistanceType: "weight" as const,
                  completed: true,
                },
              ],
            },
          ],
        };

        const { getByText, getByTestId, queryByTestId, unmount } = render(
          <CompletionScreen
            navigation={{ navigate: jest.fn(), popToTop: jest.fn() } as any}
            route={{
              params: {
                mode: "lifting",
                liftingSession,
                liftingWorkout,
                unlockedBadges: [firstLiftingBadge],
                userStats: { ...DEFAULT_USER_STATS, totalWorkouts: 2, currentStreak: 2 },
              },
            } as any}
          />
        );

        await waitFor(() => {
          expect(getByText("Weekend Warrior")).toBeTruthy();
          expect(getByText("No days off for greatness!")).toBeTruthy();
          expect(getByText("Achieved Dec 14, 2026")).toBeTruthy();
        });

        // Deduplicated current-session badge has no achieved-date line
        expect(queryByTestId("unpresented-badge-date-first_step_hero")).toBeNull();
        expect(getByTestId("unpresented-badge-date-weekend_warrior")).toBeTruthy();

        // Dismiss auto-opened modal for current-session badge, then inspect previously unpresented badge
        fireEvent.press(getByTestId("completion-modal-continue-btn"));
        await act(async () => {
          await new Promise((resolve) => setTimeout(resolve, 150));
        });
        expect(queryByTestId("completion-modal-content")).toBeNull();

        fireEvent.press(getByText("Weekend Warrior"));
        await waitFor(() => {
          expect(getByTestId("completion-modal-content")).toBeTruthy();
          expect(getByTestId("modal-badge-medal-weekend_warrior")).toBeTruthy();
        });

        expect(await badgeService.getUnpresentedBadgeUnlocks()).toEqual([]);

        unmount();

        // Next lifting Completion screen with no new unlocks shows centered trophy and no repeated badge
        const secondRender = render(
          <CompletionScreen
            navigation={{ navigate: jest.fn(), popToTop: jest.fn() } as any}
            route={{
              params: {
                mode: "lifting",
                liftingSession,
                liftingWorkout,
                unlockedBadges: [],
                userStats: { ...DEFAULT_USER_STATS, totalWorkouts: 3, currentStreak: 2 },
              },
            } as any}
          />
        );

        await waitFor(() => {
          expect(secondRender.getByTestId("centered-trophy-row")).toBeTruthy();
        });
        expect(secondRender.queryByText("Weekend Warrior")).toBeNull();
      } finally {
        setLocale(prevLocale);
      }
    });

    it("shows localized 'Achieved on' subtitle in both the card and celebratory alert modal for a prior-day unpresented achievement, and omits it in the modal for current-session unlocks", async () => {
      const prevLocale = getLocale();
      setLocale("en");
      try {
        await saveUserStats({
          ...DEFAULT_USER_STATS,
          totalWorkouts: 0,
          unlockedBadgeIds: BADGE_CATALOG.filter(
            (b) => b.id !== "first_step_hero"
          ).map((b) => b.id),
        });

        const now = new Date();
        const priorDay = new Date(
          now.getFullYear(),
          now.getMonth(),
          now.getDate() - 2,
          9,
          30,
          0
        );
        const expectedDateText = `Achieved ${priorDay.toLocaleDateString("en", {
          month: "short",
          day: "numeric",
          year: "numeric",
        })}`;

        await badgeService.enqueueUnpresentedBadgeUnlocks([
          { badgeId: "ten_minute_tornado", unlockedAt: priorDay.getTime() },
        ]);

        const { getByText, getByTestId, queryByTestId } = render(
          <CompletionScreen
            navigation={{ navigate: jest.fn(), popToTop: jest.fn(), replace: jest.fn() } as any}
            route={{ params: { timer: mockTimer } } as any}
          />
        );

        // Auto-opened modal for current-session unlock (First Step Hero) omits the date subtitle
        await waitFor(() => {
          expect(getByTestId("completion-modal-content")).toBeTruthy();
          expect(getByTestId("unpresented-badge-date-ten_minute_tornado")).toBeTruthy();
        });
        expect(queryByTestId("completion-modal-badge-date")).toBeNull();
        expect(getByTestId("unpresented-badge-date-ten_minute_tornado").props.children).toBe(
          expectedDateText
        );

        // Dismiss current-session modal and inspect the prior-day unpresented achievement
        fireEvent.press(getByTestId("completion-modal-continue-btn"));
        await act(async () => {
          await new Promise((resolve) => setTimeout(resolve, 150));
        });
        expect(queryByTestId("completion-modal-content")).toBeNull();

        fireEvent.press(getByText("Ten-Minute Tornado"));
        await waitFor(() => {
          expect(getByTestId("completion-modal-content")).toBeTruthy();
          expect(getByTestId("completion-modal-badge-date")).toBeTruthy();
        });
        expect(getByTestId("completion-modal-badge-date").props.children).toBe(
          expectedDateText
        );
      } finally {
        setLocale(prevLocale);
      }
    });

    it("omits 'Achieved on' subtitle in both the card and celebratory alert modal for a same-day unpresented achievement while still showing it for a prior-day achievement", async () => {
      const prevLocale = getLocale();
      setLocale("en");
      try {
        await saveUserStats({
          ...DEFAULT_USER_STATS,
          totalWorkouts: 5,
          unlockedBadgeIds: BADGE_CATALOG.map((b) => b.id),
        });

        const now = new Date();
        const earlierToday = new Date(
          now.getFullYear(),
          now.getMonth(),
          now.getDate(),
          0,
          5,
          0
        );
        const yesterday = new Date(
          now.getFullYear(),
          now.getMonth(),
          now.getDate() - 1,
          23,
          55,
          0
        );
        const expectedYesterdayText = `Achieved ${yesterday.toLocaleDateString("en", {
          month: "short",
          day: "numeric",
          year: "numeric",
        })}`;

        await badgeService.enqueueUnpresentedBadgeUnlocks([
          { badgeId: "weekend_warrior", unlockedAt: earlierToday.getTime() },
          { badgeId: "ten_minute_tornado", unlockedAt: yesterday.getTime() },
        ]);

        const { getByText, getByTestId, queryByTestId } = render(
          <CompletionScreen
            navigation={{ navigate: jest.fn(), popToTop: jest.fn(), replace: jest.fn() } as any}
            route={{ params: { timer: mockTimer } } as any}
          />
        );

        await waitFor(() => {
          expect(getByText("Weekend Warrior")).toBeTruthy();
          expect(getByText("Ten-Minute Tornado")).toBeTruthy();
        });

        // Same-day unpresented badge omits achieved date on its card; prior-day badge shows it
        expect(queryByTestId("unpresented-badge-date-weekend_warrior")).toBeNull();
        expect(getByTestId("unpresented-badge-date-ten_minute_tornado").props.children).toBe(
          expectedYesterdayText
        );

        // Opening the modal for the same-day unpresented badge omits the achieved date subtitle
        fireEvent.press(getByText("Weekend Warrior"));
        await waitFor(() => {
          expect(getByTestId("completion-modal-content")).toBeTruthy();
          expect(getByTestId("modal-badge-medal-weekend_warrior")).toBeTruthy();
        });
        expect(queryByTestId("completion-modal-badge-date")).toBeNull();

        // Dismiss and open the modal for the prior-day unpresented badge -> shows the achieved date
        fireEvent.press(getByTestId("completion-modal-continue-btn"));
        fireEvent.press(getByText("Ten-Minute Tornado"));
        await waitFor(() => {
          expect(getByTestId("completion-modal-content")).toBeTruthy();
          expect(getByTestId("completion-modal-badge-date")).toBeTruthy();
        });
        expect(getByTestId("completion-modal-badge-date").props.children).toBe(
          expectedYesterdayText
        );
      } finally {
        setLocale(prevLocale);
      }
    });
  });

  it("uses the shared snappy alert entrance and retains badge content during the 100ms exit animation", async () => {
    const springSpy = jest.spyOn(Animated, "spring");
    const timingSpy = jest.spyOn(Animated, "timing");

    try {
      const { getByTestId, queryByTestId, UNSAFE_getByType } = render(
        <CompletionScreen
          navigation={{} as any}
          route={{ params: { timer: mockTimer } } as any}
        />
      );

      await waitFor(() => {
        expect(getByTestId("completion-modal-content")).toBeTruthy();
      });

      expect(UNSAFE_getByType(Modal).props.animationType).toBe("none");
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

      timingSpy.mockClear();

      // Dismiss -> remains mounted with retained badge content while 100ms exit animation runs
      fireEvent.press(getByTestId("completion-modal-continue-btn"));
      expect(getByTestId("completion-modal-content")).toBeTruthy();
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
      await act(async () => {
        await new Promise((resolve) => setTimeout(resolve, 150));
      });
      expect(queryByTestId("completion-modal-content")).toBeNull();
    } finally {
      springSpy.mockRestore();
      timingSpy.mockRestore();
    }
  });

  describe("stat tile ordering", () => {
    const getRenderedStatTileIds = (statsGrid: any): string[] =>
      statsGrid
        .findAll(
          (node: any) =>
            typeof node.type === "string" &&
            typeof node.props?.testID === "string" &&
            node.props.testID.startsWith("completion-stat-tile-")
        )
        .map((node: any) => node.props.testID);

    const sampleLiftingWorkout = {
      id: "lift_order_1",
      name: "Push Day",
      createdAt: 1700000000000,
      updatedAt: 1700000000000,
      exercises: [
        {
          id: "ex_1",
          name: "Bench Press",
          sets: [{ id: "s1", reps: 8, weightLbs: 185, resistanceType: "weight" as const }],
        },
      ],
    };

    const sampleLiftingSession = {
      id: "lsess_order_1",
      workoutId: "lift_order_1",
      workoutName: "Push Day",
      startedAt: new Date(2026, 11, 3, 9, 0, 0).getTime(),
      completedAt: new Date(2026, 11, 3, 9, 30, 0).getTime(),
      durationSeconds: 30 * 60,
      totalVolumeLbs: 1480,
      exercises: [
        {
          id: "ex_1",
          name: "Bench Press",
          sets: [
            {
              id: "s1",
              reps: 8,
              weightLbs: 185,
              resistanceType: "weight" as const,
              completed: true,
            },
          ],
        },
      ],
    };

    it("keeps Weight Lifting stats card session-only (Completed Sets, Exercises, Total Volume) with 2 inner dividers and renders streak pill in the banner when streak > 0", async () => {
      const { getByTestId, queryByTestId } = render(
        <CompletionScreen
          navigation={{ navigate: jest.fn(), popToTop: jest.fn() } as any}
          route={{
            params: {
              mode: "lifting",
              liftingSession: sampleLiftingSession,
              liftingWorkout: sampleLiftingWorkout,
              userStats: {
                ...DEFAULT_USER_STATS,
                currentStreak: 5,
                longestStreak: 5,
              },
            },
          } as any}
        />
      );

      await waitFor(() => {
        expect(getByTestId("completion-streak-pill")).toBeTruthy();
      });

      expect(queryByTestId("completion-stat-tile-streak")).toBeNull();
      expect(getRenderedStatTileIds(getByTestId("completion-stats-grid"))).toEqual([
        "completion-stat-tile-sets",
        "completion-stat-tile-exercises",
        "completion-stat-tile-volume",
      ]);

      // Banner contains the non-interactive streak pill below the motivational subtitle
      const banner = getByTestId("completion-celebration-banner");
      const bannerChildTestIds = banner
        .findAll((node: any) => typeof node.type === "string" && typeof node.props?.testID === "string")
        .map((node: any) => node.props.testID);
      expect(bannerChildTestIds.indexOf("completion-streak-pill")).toBeGreaterThan(
        bannerChildTestIds.indexOf("completion-hero-subtitle")
      );

      const streakPill = getByTestId("completion-streak-pill");
      expect(streakPill.props.onPress).toBeUndefined();
      expect(streakPill.props.accessibilityRole).toBeUndefined();
      const pillStyle = StyleSheet.flatten(streakPill.props.style);
      expect(pillStyle.backgroundColor).toBe(Colors.celebration.surface);
      expect(pillStyle.borderColor).toBe(Colors.celebration.border);
      expect(pillStyle.borderRadius).toBe(RADIUS.full);

      const streakPillText = getByTestId("completion-streak-pill-text");
      expect(streakPillText.props.children).toBe("🔥 5-Day Streak");
      const pillTextStyle = StyleSheet.flatten(streakPillText.props.style);
      expect(pillTextStyle.color).toBe(Colors.celebration.accentDark);
      expect(pillTextStyle.fontFamily).toBe("Poppins-Bold");
      expect(pillTextStyle.includeFontPadding).toBe(false);
      expect(pillTextStyle.textAlignVertical).toBe("center");

      // Row 0 has 3 tiles separated by 2 inner 1px vertical dividers (never on outer edges)
      const row0 = getByTestId("completion-stats-row-0");
      expect(row0.children.map((child: any) => child.props?.testID)).toEqual([
        "completion-stat-tile-sets",
        "completion-stat-divider-0-0",
        "completion-stat-tile-exercises",
        "completion-stat-divider-0-1",
        "completion-stat-tile-volume",
      ]);
      const dividerStyle = StyleSheet.flatten(
        getByTestId("completion-stat-divider-0-0").props.style
      );
      expect(dividerStyle.width).toBe(1);
      expect(dividerStyle.backgroundColor).toBe(Colors.borderDefault);
      expect(dividerStyle.marginHorizontal).toBe(Spacing.sm);

      const secondDividerStyle = StyleSheet.flatten(
        getByTestId("completion-stat-divider-0-1").props.style
      );
      expect(secondDividerStyle.marginHorizontal).toBe(Spacing.sm);

      // Each stat tile box has comfortable horizontal padding around the dividers
      for (const tileId of [
        "completion-stat-tile-sets",
        "completion-stat-tile-exercises",
        "completion-stat-tile-volume",
      ]) {
        const tileStyle = StyleSheet.flatten(getByTestId(tileId).props.style);
        expect(tileStyle.paddingHorizontal).toBe(Spacing.sm);
      }

      // Unit-qualified "Total Volume (lbs)" label with comma-formatted value and horizontal divider above the time summary row
      const volumeTile = getByTestId("completion-stat-tile-volume");
      const volumeTexts = volumeTile.findAllByType(Text).map((n: any) => String(n.props.children));
      expect(volumeTexts[0]).toBe("Total Volume (lbs)");
      expect(volumeTexts[1]).toBe("1,480");

      const infoRow = getByTestId("lifting-completion-info-row");
      const infoRowStyle = StyleSheet.flatten(infoRow.props.style);
      expect(infoRowStyle.borderTopWidth).toBe(1);
      expect(infoRowStyle.borderTopColor).toBe(Colors.neutralAction.surface);
      expect(infoRowStyle.paddingTop).toBe(Spacing.md);
    });

    it("omits the banner streak pill and keeps Weight Lifting stats as Completed Sets, Exercises, Total Volume when streak === 0", async () => {
      const { getByTestId, queryByTestId } = render(
        <CompletionScreen
          navigation={{ navigate: jest.fn(), popToTop: jest.fn() } as any}
          route={{
            params: {
              mode: "lifting",
              liftingSession: sampleLiftingSession,
              liftingWorkout: sampleLiftingWorkout,
              userStats: {
                ...DEFAULT_USER_STATS,
                currentStreak: 0,
              },
            },
          } as any}
        />
      );

      await waitFor(() => {
        expect(getByTestId("completion-stats-grid")).toBeTruthy();
      });

      expect(queryByTestId("completion-streak-pill")).toBeNull();
      expect(queryByTestId("completion-stat-tile-streak")).toBeNull();
      expect(getRenderedStatTileIds(getByTestId("completion-stats-grid"))).toEqual([
        "completion-stat-tile-sets",
        "completion-stat-tile-exercises",
        "completion-stat-tile-volume",
      ]);
    });

    it("keeps HIIT Timer stats card session-only (Total Time | Rounds with numeric-only value) and renders streak pill in banner when streak > 0", async () => {
      await saveUserStats({
        ...DEFAULT_USER_STATS,
        currentStreak: 3,
        longestStreak: 3,
      });

      const { getByTestId, queryByTestId, queryByText } = render(
        <CompletionScreen
          navigation={{ navigate: jest.fn(), popToTop: jest.fn() } as any}
          route={{
            params: {
              timer: mockTimer,
              performedSeconds: 90,
              completedIntervals: 4,
              qualifiesForCredit: false,
            },
          } as any}
        />
      );

      await waitFor(() => {
        expect(getByTestId("completion-streak-pill")).toBeTruthy();
      });

      expect(queryByTestId("completion-stat-tile-streak")).toBeNull();
      expect(getRenderedStatTileIds(getByTestId("completion-stats-grid"))).toEqual([
        "completion-stat-tile-time",
        "completion-stat-tile-rounds",
      ]);

      // Rounds tile displays numeric count only without repeating "Rounds"
      const roundsTile = getByTestId("completion-stat-tile-rounds");
      const roundsTexts = roundsTile.findAllByType(Text).map((n: any) => String(n.props.children));
      expect(roundsTexts).toEqual(["Rounds", "2"]);
      expect(queryByText("2 Rounds")).toBeNull();

      // Row 0 has 2 tiles separated by 1 inner divider
      const row0 = getByTestId("completion-stats-row-0");
      expect(row0.children.map((child: any) => child.props?.testID)).toEqual([
        "completion-stat-tile-time",
        "completion-stat-divider-0-0",
        "completion-stat-tile-rounds",
      ]);
    });

    it("omits banner streak pill and keeps HIIT Timer stats as Total Time, Rounds when streak === 0", async () => {
      await saveUserStats({
        ...DEFAULT_USER_STATS,
        currentStreak: 0,
      });

      const { getByTestId, queryByTestId } = render(
        <CompletionScreen
          navigation={{ navigate: jest.fn(), popToTop: jest.fn() } as any}
          route={{
            params: {
              timer: mockTimer,
              performedSeconds: 90,
              completedIntervals: 4,
              qualifiesForCredit: false,
            },
          } as any}
        />
      );

      await waitFor(() => {
        expect(getByTestId("completion-stats-grid")).toBeTruthy();
      });

      expect(queryByTestId("completion-streak-pill")).toBeNull();
      expect(queryByTestId("completion-stat-tile-streak")).toBeNull();
      expect(getRenderedStatTileIds(getByTestId("completion-stats-grid"))).toEqual([
        "completion-stat-tile-time",
        "completion-stat-tile-rounds",
      ]);
    });

    it.each([
      ["en", 1, "🔥 1-Day Streak"],
      ["en", 5, "🔥 5-Day Streak"],
      ["es", 1, "🔥 Racha de 1 Día"],
      ["es", 5, "🔥 Racha de 5 Días"],
      ["fr", 1, "🔥 Série de 1 Jour"],
      ["fr", 5, "🔥 Série de 5 Jours"],
    ] as const)(
      "renders localized banner streak pill in %s for streak=%d (%s)",
      async (locale, streak, expectedCopy) => {
        setLocale(locale);
        try {
          const { getByTestId } = render(
            <CompletionScreen
              navigation={{ navigate: jest.fn(), popToTop: jest.fn() } as any}
              route={{
                params: {
                  mode: "lifting",
                  liftingSession: sampleLiftingSession,
                  liftingWorkout: sampleLiftingWorkout,
                  userStats: {
                    ...DEFAULT_USER_STATS,
                    currentStreak: streak,
                    longestStreak: streak,
                  },
                },
              } as any}
            />
          );

          await waitFor(() => {
            expect(getByTestId("completion-streak-pill-text").props.children).toBe(expectedCopy);
          });
        } finally {
          setLocale("en");
        }
      }
    );
  });

  describe("info row vertical text centering", () => {
    it("applies VERTICAL_CENTER_TEXT_STYLE to Weight Lifting start/end time summary text", async () => {
      const { getByTestId } = render(
        <CompletionScreen
          navigation={{ navigate: jest.fn(), popToTop: jest.fn() } as any}
          route={{
            params: {
              mode: "lifting",
              liftingSession: {
                id: "lsess_vc_1",
                workoutId: "lift_vc_1",
                workoutName: "Pull Day",
                startedAt: new Date(2026, 11, 3, 9, 0, 0).getTime(),
                completedAt: new Date(2026, 11, 3, 9, 40, 0).getTime(),
                durationSeconds: 40 * 60,
                totalVolumeLbs: 3200,
                exercises: [],
              },
              liftingWorkout: {
                id: "lift_vc_1",
                name: "Pull Day",
                createdAt: 1700000000000,
                updatedAt: 1700000000000,
                exercises: [],
              },
            },
          } as any}
        />
      );

      await waitFor(() => {
        expect(getByTestId("lifting-completion-time-summary")).toBeTruthy();
      });

      const summaryRow = getByTestId("lifting-completion-time-summary");
      const rowStyle = StyleSheet.flatten(summaryRow.props.style);
      expect(rowStyle.flexDirection).toBe("row");
      expect(rowStyle.alignItems).toBe("center");
      expect(rowStyle.flexWrap).toBe("wrap");
      expect(rowStyle.flexShrink).toBe(1);
      expect(summaryRow.props.accessible).toBe(true);
      expect(String(summaryRow.props.accessibilityLabel)).toContain("→");
      expect(String(summaryRow.props.accessibilityLabel)).toContain("40m");

      const arrowIcon = getByTestId("lifting-completion-time-arrow");
      expect(arrowIcon.props.children).toBe("arrow-forward");
      expect(arrowIcon.props.size).toBe(14);
      expect(arrowIcon.props.color).toBe(Colors.neutralAction.text);
      expect(arrowIcon.props.accessible).toBe(false);
      expect(arrowIcon.props.importantForAccessibility).toBe("no");

      for (const testId of [
        "lifting-completion-time-start",
        "lifting-completion-time-end",
        "lifting-completion-time-duration",
      ]) {
        const textNode = getByTestId(testId);
        const textStyle = StyleSheet.flatten(textNode.props.style);
        expect(textStyle.includeFontPadding).toBe(false);
        expect(textStyle.textAlignVertical).toBe("center");
        expect(String(textNode.props.children)).not.toContain("→");
        expect(textNode.props.accessible).toBe(false);
        expect(textNode.props.importantForAccessibility).toBe("no");
      }
    });

    it("applies VERTICAL_CENTER_TEXT_STYLE to HIIT intervals completed summary text", async () => {
      const { getByTestId } = render(
        <CompletionScreen
          navigation={{ navigate: jest.fn(), popToTop: jest.fn() } as any}
          route={{
            params: {
              timer: mockTimer,
              performedSeconds: 90,
              completedIntervals: 4,
              qualifiesForCredit: false,
            },
          } as any}
        />
      );

      await waitFor(() => {
        expect(getByTestId("hiit-completion-intervals-summary")).toBeTruthy();
      });

      const style = StyleSheet.flatten(
        getByTestId("hiit-completion-intervals-summary").props.style
      );
      expect(style.includeFontPadding).toBe(false);
      expect(style.textAlignVertical).toBe("center");
    });
  });

  describe("Total Volume stat tile formatting", () => {
    const prevLocale = getLocale();

    afterEach(() => {
      setLocale(prevLocale);
    });

    function buildLiftingParams(totalVolumeLbs: number, bandOnly = false) {
      return {
        mode: "lifting" as const,
        liftingSession: {
          id: "lsess_vol_1",
          workoutId: "lift_vol_1",
          workoutName: bandOnly ? "Band Mobility" : "Heavy Compound Day",
          startedAt: new Date(2026, 11, 3, 9, 0, 0).getTime(),
          completedAt: new Date(2026, 11, 3, 9, 45, 0).getTime(),
          durationSeconds: 45 * 60,
          totalVolumeLbs,
          exercises: [
            {
              id: "ex_1",
              name: bandOnly ? "Banded Pull-Aparts" : "Back Squat",
              sets: [
                bandOnly
                  ? {
                      id: "s1",
                      reps: 15,
                      weightLbs: 0,
                      resistanceType: "band" as const,
                      bandColor: "green" as const,
                      completed: true,
                    }
                  : {
                      id: "s1",
                      reps: 10,
                      weightLbs: 225,
                      resistanceType: "weight" as const,
                      completed: true,
                    },
              ],
            },
          ],
        },
        liftingWorkout: {
          id: "lift_vol_1",
          name: bandOnly ? "Band Mobility" : "Heavy Compound Day",
          createdAt: 1700000000000,
          updatedAt: 1700000000000,
          exercises: [],
        },
        userStats: { ...DEFAULT_USER_STATS },
      };
    }

    it("renders Total Volume (lbs) with comma-formatted integer value and no inline unit suffix for imperial preference", async () => {
      setLocale("en");
      await setWeightUnitPreference("lbs");

      const { getByTestId } = render(
        <CompletionScreen
          navigation={{ navigate: jest.fn(), popToTop: jest.fn() } as any}
          route={{ params: buildLiftingParams(14500) } as any}
        />
      );

      await waitFor(() => {
        const volumeTile = getByTestId("completion-stat-tile-volume");
        const [label, value] = volumeTile
          .findAllByType(Text)
          .map((n: any) => String(n.props.children));
        expect(label).toBe("Total Volume (lbs)");
        expect(value).toBe("14,500");
        expect(value).not.toContain("lbs");
      });
    });

    it("renders Total Volume (kg) with converted comma-formatted integer value and no inline unit suffix for metric preference", async () => {
      setLocale("en");
      await setWeightUnitPreference("kg");

      const { getByTestId } = render(
        <CompletionScreen
          navigation={{ navigate: jest.fn(), popToTop: jest.fn() } as any}
          route={{ params: buildLiftingParams(14500) } as any}
        />
      );

      // 14500 lbs * 0.45359237 = 6577.089... -> rounds to 6,577
      await waitFor(() => {
        const volumeTile = getByTestId("completion-stat-tile-volume");
        const [label, value] = volumeTile
          .findAllByType(Text)
          .map((n: any) => String(n.props.children));
        expect(label).toBe("Total Volume (kg)");
        expect(value).toBe("6,577");
        expect(value).not.toContain("kg");
      });
    });

    it("renders 0 cleanly under the unit-qualified Total Volume label for zero-volume band-only workouts", async () => {
      setLocale("en");
      await setWeightUnitPreference("lbs");

      const { getByTestId, unmount } = render(
        <CompletionScreen
          navigation={{ navigate: jest.fn(), popToTop: jest.fn() } as any}
          route={{ params: buildLiftingParams(0, true) } as any}
        />
      );

      await waitFor(() => {
        const volumeTile = getByTestId("completion-stat-tile-volume");
        const [label, value] = volumeTile
          .findAllByType(Text)
          .map((n: any) => String(n.props.children));
        expect(label).toBe("Total Volume (lbs)");
        expect(value).toBe("0");
      });
      unmount();

      await setWeightUnitPreference("kg");
      const metricRender = render(
        <CompletionScreen
          navigation={{ navigate: jest.fn(), popToTop: jest.fn() } as any}
          route={{ params: buildLiftingParams(0, true) } as any}
        />
      );

      await waitFor(() => {
        const volumeTile = metricRender.getByTestId("completion-stat-tile-volume");
        const [label, value] = volumeTile
          .findAllByType(Text)
          .map((n: any) => String(n.props.children));
        expect(label).toBe("Total Volume (kg)");
        expect(value).toBe("0");
      });
    });

    it.each([
      { locale: "es", unit: "lbs" as const, expectedLabel: "Volumen Total (lbs)" },
      { locale: "es", unit: "kg" as const, expectedLabel: "Volumen Total (kg)" },
      { locale: "fr", unit: "lbs" as const, expectedLabel: "Volume Total (lbs)" },
      { locale: "fr", unit: "kg" as const, expectedLabel: "Volume Total (kg)" },
    ])(
      "renders localized unit-qualified Total Volume label in $locale for $unit",
      async ({ locale, unit, expectedLabel }) => {
        setLocale(locale);
        await setWeightUnitPreference(unit);

        const { getByTestId } = render(
          <CompletionScreen
            navigation={{ navigate: jest.fn(), popToTop: jest.fn() } as any}
            route={{ params: buildLiftingParams(14500) } as any}
          />
        );

        await waitFor(() => {
          const volumeTile = getByTestId("completion-stat-tile-volume");
          const [label, value] = volumeTile
            .findAllByType(Text)
            .map((n: any) => String(n.props.children));
          expect(label).toBe(expectedLabel);
          expect(value).not.toContain(unit);
        });
      }
    );
  });
});
