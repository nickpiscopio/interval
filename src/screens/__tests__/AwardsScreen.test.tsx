import React from "react";
import { act, render, fireEvent, waitFor } from "@testing-library/react-native";
import { Animated, Share, StyleSheet, Modal } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import AwardsScreen from "../AwardsScreen";
import { ALERT_MODAL_ANIMATION } from "../../hooks/useAnimatedAlertModal";
import { saveUserStats, saveBadgeTimestamps, DEFAULT_USER_STATS } from "../../services/badgeService";
import { getLocale, setLocale } from "../../i18n";
import Colors from "../../constants/Colors";
import FontSize from "../../constants/FontSize";
import Spacing, { RADIUS, TOUCH_TARGET } from "../../constants/Spacing";

const SafeAreaContext = require("react-native-safe-area-context");

describe("AwardsScreen", () => {
  beforeEach(async () => {
    await AsyncStorage.clear();
    jest.clearAllMocks();
  });

  it("renders achievements with Unlocked section above Locked section, sorted newest-first, showing formatted unlock date instead of Done and omitting Locked label on locked cards", async () => {
    const aug25 = new Date(2026, 7, 25, 12, 0, 0).getTime(); // Aug 25, 2026
    const nov2 = new Date(2026, 10, 2, 12, 0, 0).getTime(); // Nov 2, 2026

    await saveUserStats({
      ...DEFAULT_USER_STATS,
      totalWorkouts: 3,
      totalSeconds: 3660,
      currentStreak: 2,
      longestStreak: 2,
      lastWorkoutDate: "2026-11-02",
      unlockedBadgeIds: ["first_step_hero", "back_to_back_beast"],
      totalShares: 1,
    });
    await saveBadgeTimestamps({
      first_step_hero: aug25,
      back_to_back_beast: nov2,
    });

    const mockNavigation: any = {
      goBack: jest.fn(),
    };

    const { getByText, getAllByText, getByTestId, getByRole, queryByText, toJSON } = render(
      <AwardsScreen navigation={mockNavigation} route={{} as any} />
    );

    await waitFor(() => {
      expect(getAllByText("Achievements").length).toBeGreaterThan(0);
      expect(getByTestId("unlocked-badges-section")).toBeTruthy();
      expect(getByTestId("locked-badges-section")).toBeTruthy();
      expect(getByText("Unlocked")).toBeTruthy();
      expect(getByText("Locked")).toBeTruthy();
    });

    // Unlocked cards display formatted date instead of "Done"
    expect(getByText("Nov 2, 2026")).toBeTruthy();
    expect(getByText("Aug 25, 2026")).toBeTruthy();
    expect(queryByText("Done")).toBeNull();

    // Locked cards do NOT display redundant "Locked" text inside the cards
    // (Only the single "Locked" section header should appear)
    expect(getAllByText("Locked")).toHaveLength(1);

    // Newest unlocked badge (Back-to-Back Beast, Nov 2) appears before older unlocked badge (First Step Hero, Aug 25)
    // and Unlocked section appears before Locked section
    const treeJson = JSON.stringify(toJSON());
    expect(treeJson.indexOf("Back-to-Back Beast")).toBeLessThan(
      treeJson.indexOf("First Step Hero")
    );
    expect(treeJson.indexOf("unlocked-badges-section")).toBeLessThan(
      treeJson.indexOf("locked-badges-section")
    );

    // Test unified left-aligned ScreenHeader and back button
    const headerTitle = getByRole("header");
    expect(headerTitle.props.children).toBe("Achievements");
    expect(StyleSheet.flatten(headerTitle.props.style).textAlign).toBe("left");

    const backButton = getByTestId("header-back-button");
    const style = StyleSheet.flatten(backButton.props.style);
    expect(style.marginLeft).toBe(-10);
    fireEvent.press(backButton);
    expect(mockNavigation.goBack).toHaveBeenCalled();
  }, 15000);

  it("hides the Unlocked section when zero achievements are unlocked", async () => {
    const { getByTestId, queryByTestId, queryByText, getByText } = render(
      <AwardsScreen navigation={{} as any} route={{} as any} />
    );

    await waitFor(() => {
      expect(getByTestId("locked-badges-section")).toBeTruthy();
      expect(getByText("Locked")).toBeTruthy();
    });

    expect(queryByTestId("unlocked-badges-section")).toBeNull();
    expect(queryByText("Unlocked")).toBeNull();
  });

  it("opens badge details modal when badge item is pressed", async () => {
    await saveUserStats({
      ...DEFAULT_USER_STATS,
      totalWorkouts: 1,
      totalSeconds: 600,
      currentStreak: 1,
      longestStreak: 1,
      unlockedBadgeIds: ["first_step_hero"],
      totalShares: 0,
    });

    const { getByText } = render(
      <AwardsScreen navigation={{} as any} route={{} as any} />
    );

    await waitFor(() => {
      expect(getByText("First Step Hero")).toBeTruthy();
    });

    const badgeItem = getByText("First Step Hero");
    fireEvent.press(badgeItem);

    await waitFor(() => {
      expect(getByText("Share Achievement")).toBeTruthy();
    });

    // Share achievement
    jest.spyOn(Share, "share").mockResolvedValueOnce({
      action: Share.sharedAction,
      activityType: "com.apple.UIKit.activity.PostToTwitter",
    });

    const shareBtn = getByText("Share Achievement");
    fireEvent.press(shareBtn);

    // Close modal
    const closeBtn = getByText("close");
    fireEvent.press(closeBtn);
  });

  it("handles sharing app from invite banner", async () => {
    jest.spyOn(Share, "share").mockResolvedValueOnce({
      action: Share.sharedAction,
      activityType: "com.apple.UIKit.activity.PostToTwitter",
    });

    const { getByText } = render(
      <AwardsScreen navigation={{} as any} route={{} as any} />
    );

    await waitFor(() => {
      expect(getByText("Workout With Friends 🚀")).toBeTruthy();
    });

    const inviteBanner = getByText("Workout With Friends 🚀");
    fireEvent.press(inviteBanner);

    await waitFor(() => {
      expect(Share.share).toHaveBeenCalled();
    });
  });

  it("dismisses badge modal when tapping outside on modal-overlay and omits How to Unlock tag for locked badges", async () => {
    const { getByText, getAllByText, getByTestId, queryByText, UNSAFE_getByType } = render(
      <AwardsScreen navigation={{} as any} route={{} as any} />
    );

    await waitFor(() => {
      expect(getByText("Rehab Rookie")).toBeTruthy();
    });

    // Rehab Rookie is locked by default
    fireEvent.press(getByText("Rehab Rookie"));

    await waitFor(() => {
      expect(getAllByText("Rehab Rookie").length).toBe(2);
    });

    // Modal spans behind both status bar and navigation bar
    const modal = UNSAFE_getByType(Modal);
    expect(modal.props.statusBarTranslucent).toBe(true);
    expect(modal.props.navigationBarTranslucent).toBe(true);

    // "How to Unlock" tag should NOT be displayed
    expect(queryByText("How to Unlock")).toBeNull();

    // Tap outside overlay to dismiss (wait for 100ms exit animation)
    const overlay = getByTestId("modal-overlay");
    fireEvent.press(overlay);

    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 150));
    });
    expect(getAllByText("Rehab Rookie").length).toBe(1);
  });

  it("renders SVG BadgeMedals for unlocked/locked cards and modals, unified 16px radii, and solid blue 48px CTAs", async () => {
    await saveUserStats({
      ...DEFAULT_USER_STATS,
      totalWorkouts: 1,
      totalSeconds: 600,
      currentStreak: 1,
      longestStreak: 1,
      unlockedBadgeIds: ["first_step_hero"],
      totalShares: 0,
    });

    const { getByTestId, getByText } = render(
      <AwardsScreen navigation={{} as any} route={{} as any} />
    );

    await waitFor(() => {
      expect(getByTestId("badge-medal-first_step_hero")).toBeTruthy();
      expect(getByTestId("badge-medal-rehab_rookie")).toBeTruthy();
    });

    // Grid card medals are 60px; unlocked card renders SVG emblem, locked card renders recessed padlock
    expect(
      StyleSheet.flatten(getByTestId("badge-medal-first_step_hero").props.style)
    ).toEqual(expect.objectContaining({ width: 60, height: 60 }));
    expect(getByTestId("badge-medal-emblem-sneaker")).toBeTruthy();
    expect(getByTestId("badge-medal-lock-rehab_rookie")).toBeTruthy();

    // Stats card uses unified 16px corner radius
    const statsCard = getByTestId("awards-stats-card");
    const statsCardStyle = StyleSheet.flatten(statsCard.props.style);
    expect(statsCardStyle.borderRadius).toBe(RADIUS.md);

    // Invite banner uses Pressable with solid Colors.primary -> Colors.primaryDark on press and 16px radius
    const inviteBanner = getByTestId("awards-invite-banner");
    const inviteBannerStyle = StyleSheet.flatten(
      typeof inviteBanner.props.style === "function"
        ? inviteBanner.props.style({ pressed: false })
        : inviteBanner.props.style
    );
    expect(inviteBannerStyle.backgroundColor).toBe(Colors.primary);
    expect(inviteBannerStyle.borderRadius).toBe(RADIUS.md);
    if (typeof inviteBanner.props.style === "function") {
      const pressedInviteStyle = StyleSheet.flatten(
        inviteBanner.props.style({ pressed: true })
      );
      expect(pressedInviteStyle.backgroundColor).toBe(Colors.primaryDark);
    }

    // Open unlocked badge modal and verify 96px SVG medal + solid blue 48px 16px-radius Share button
    fireEvent.press(getByText("First Step Hero"));
    await waitFor(() => {
      expect(getByTestId("modal-badge-medal-first_step_hero")).toBeTruthy();
      expect(getByTestId("awards-modal-share-btn")).toBeTruthy();
    });

    const modalMedal = getByTestId("modal-badge-medal-first_step_hero");
    expect(StyleSheet.flatten(modalMedal.props.style)).toEqual(
      expect.objectContaining({ width: 96, height: 96 })
    );

    const shareBtn = getByTestId("awards-modal-share-btn");
    expect(shareBtn).toBeTruthy();
    const shareSurfaceStyle = StyleSheet.flatten(
      getByTestId("primary-button-surface").props.style
    );
    expect(shareSurfaceStyle.backgroundColor).toBe(Colors.primary);
    expect(shareSurfaceStyle.borderRadius).toBe(RADIUS.md);
    expect(shareSurfaceStyle.minHeight).toBe(TOUCH_TARGET.min);

    const shareLabelStyle = StyleSheet.flatten(getByText("Share Achievement").props.style);
    expect(shareLabelStyle.fontSize).toBe(FontSize.button.title);
    expect(shareLabelStyle.lineHeight).toBe(FontSize.lineHeight.sm);
    expect(shareLabelStyle.fontFamily).toBe("Poppins-Bold");
  });

  it("applies centered-dialog spacing, 340 maxWidth, safe-area overlay insets, accessible 48x48 close button, and zero bottom dead space on locked badges", async () => {
    const insetsSpy = jest.spyOn(SafeAreaContext, "useSafeAreaInsets").mockReturnValue({
      top: 44,
      bottom: 34,
      left: 12,
      right: 12,
    });

    await saveUserStats({
      ...DEFAULT_USER_STATS,
      totalWorkouts: 1,
      totalSeconds: 600,
      currentStreak: 1,
      longestStreak: 1,
      unlockedBadgeIds: ["first_step_hero"],
      totalShares: 0,
    });

    try {
      const { getByText, getByTestId } = render(
        <AwardsScreen navigation={{} as any} route={{} as any} />
      );

      await waitFor(() => {
        expect(getByText("First Step Hero")).toBeTruthy();
        expect(getByText("Rehab Rookie")).toBeTruthy();
      });

      // Open unlocked badge modal
      fireEvent.press(getByText("First Step Hero"));

      await waitFor(() => {
        expect(getByTestId("awards-modal-content")).toBeTruthy();
      });

      // Safe-area-aware card container padding (Spacing.lg = 24 combined with safe-area insets)
      const cardContainerStyle = StyleSheet.flatten(
        getByTestId("awards-modal-card-container").props.style
      );
      expect(cardContainerStyle.paddingTop).toBe(44 + Spacing.lg);
      expect(cardContainerStyle.paddingBottom).toBe(34 + Spacing.lg);
      expect(cardContainerStyle.paddingLeft).toBe(12 + Spacing.lg);
      expect(cardContainerStyle.paddingRight).toBe(12 + Spacing.lg);

      // Centered-dialog card padding & maxWidth matching CustomAlertModal
      const contentStyle = StyleSheet.flatten(getByTestId("awards-modal-content").props.style);
      expect(contentStyle.maxWidth).toBe(340);
      expect(contentStyle.paddingTop).toBe(32);
      expect(contentStyle.paddingBottom).toBe(24);
      expect(contentStyle.paddingHorizontal).toBe(24);
      expect(contentStyle.padding).toBeUndefined();

      // Accessible close button: 48x48 (TOUCH_TARGET.min) positioned at Spacing.sm (8) from top-right
      const closeBtn = getByTestId("awards-modal-close-btn");
      const closeStyle = StyleSheet.flatten(closeBtn.props.style);
      expect(closeStyle.width).toBe(48);
      expect(closeStyle.height).toBe(48);
      expect(closeStyle.top).toBe(8);
      expect(closeStyle.right).toBe(8);

      // No extra top margin above medal
      const medalWrapStyle = StyleSheet.flatten(
        getByTestId("awards-modal-medal-wrap").props.style
      );
      expect(medalWrapStyle.marginTop).toBeUndefined();

      // Unlocked description has no extra horizontal padding and retains spacing above Share button
      const unlockedDescStyle = StyleSheet.flatten(
        getByTestId("awards-modal-badge-desc").props.style
      );
      expect(unlockedDescStyle.paddingHorizontal).toBeUndefined();
      expect(unlockedDescStyle.marginBottom).toBe(16);

      // Close modal and open a locked badge
      fireEvent.press(closeBtn);
      fireEvent.press(getByText("Rehab Rookie"));

      await waitFor(() => {
        expect(getByTestId("awards-modal-badge-desc")).toBeTruthy();
      });

      // Locked description omits trailing bottom margin so bottom padding stays strictly 24px
      const lockedDescStyle = StyleSheet.flatten(
        getByTestId("awards-modal-badge-desc").props.style
      );
      expect(lockedDescStyle.paddingHorizontal).toBeUndefined();
      expect(lockedDescStyle.marginBottom ?? 0).toBe(0);
    } finally {
      insetsSpy.mockRestore();
    }
  });

  it("shares app invite using centralized Play Store link with localized title, no duplicate url prop, and no iOS placeholder URL", async () => {
    const shareSpy = jest.spyOn(Share, "share").mockResolvedValueOnce({
      action: Share.dismissedAction,
    });

    try {
      const { getByTestId } = render(
        <AwardsScreen navigation={{} as any} route={{} as any} />
      );

      await waitFor(() => {
        expect(getByTestId("awards-invite-banner")).toBeTruthy();
      });

      fireEvent.press(getByTestId("awards-invite-banner"));

      await waitFor(() => {
        expect(shareSpy).toHaveBeenCalledTimes(1);
      });

      const payload = shareSpy.mock.calls[0][0] as Record<string, unknown>;
      expect(payload.title).toBe("Join me on Interval");
      expect("url" in payload).toBe(false);

      const message = payload.message as string;
      expect(message).toContain("https://apps.apple.com/app/id6478241901");
      expect(message).toContain(
        "https://play.google.com/store/apps/details?id=com.plyonest.interval"
      );
      expect(
        message.indexOf("https://apps.apple.com/app/id6478241901")
      ).toBeLessThan(
        message.indexOf(
          "https://play.google.com/store/apps/details?id=com.plyonest.interval"
        )
      );
      expect(message).not.toContain("[missing");
    } finally {
      shareSpy.mockRestore();
    }
  });

  it.each([
    ["en", "First Step Hero", " (🔥 5-Day Streak!)"],
    ["es", "Héroe del Primer Paso", " (🔥 ¡Racha de 5 Días!)"],
    ["fr", "Héros du Premier Pas", " (🔥 Série de 5 Jours !)"],
  ])(
    "shares unlocked badge in %s locale with localized streak suffix and both store URLs",
    async (locale, localizedBadgeName, expectedStreakSuffix) => {
      const originalLocale = getLocale();
      setLocale(locale);
      await saveUserStats({
        ...DEFAULT_USER_STATS,
        totalWorkouts: 5,
        totalSeconds: 1800,
        currentStreak: 5,
        longestStreak: 5,
        unlockedBadgeIds: ["first_step_hero"],
        totalShares: 0,
      });

      const shareSpy = jest.spyOn(Share, "share").mockResolvedValueOnce({
        action: Share.dismissedAction,
      });

      try {
        const { getByText, getByTestId } = render(
          <AwardsScreen navigation={{} as any} route={{} as any} />
        );

        await waitFor(() => {
          expect(getByText(localizedBadgeName)).toBeTruthy();
        });

        fireEvent.press(getByText(localizedBadgeName));

        await waitFor(() => {
          expect(getByTestId("awards-modal-share-btn")).toBeTruthy();
        });

        fireEvent.press(getByTestId("awards-modal-share-btn"));

        await waitFor(() => {
          expect(shareSpy).toHaveBeenCalledTimes(1);
        });

        const payload = shareSpy.mock.calls[0][0] as Record<string, unknown>;
        expect(payload.title).toBe(localizedBadgeName);
        expect("url" in payload).toBe(false);

        const message = payload.message as string;
        expect(message).toContain(expectedStreakSuffix);
        if (locale !== "en") {
          expect(message).not.toContain("-Day Streak!");
        }
        expect(message).toContain("https://apps.apple.com/app/id6478241901");
        expect(message).toContain(
          "https://play.google.com/store/apps/details?id=com.plyonest.interval"
        );
        expect(
          message.indexOf("https://apps.apple.com/app/id6478241901")
        ).toBeLessThan(
          message.indexOf(
            "https://play.google.com/store/apps/details?id=com.plyonest.interval"
          )
        );
        expect(message).not.toContain("[missing");
      } finally {
        setLocale(originalLocale);
        shareSpy.mockRestore();
      }
    }
  );

  it("renders all 9 Routine badges with custom SVG medals in Unlocked and Locked sections and displays localized detail modal", async () => {
    await saveUserStats({
      ...DEFAULT_USER_STATS,
      totalRoutinesCreated: 1,
      totalRoutineCyclesCompleted: 1,
      routineCyclesCompletedById: { rt_1: 1 },
      unlockedBadgeIds: ["routine_architect", "routine_full_circle"],
    });
    await saveBadgeTimestamps({
      routine_architect: new Date(2026, 10, 1, 12, 0, 0).getTime(),
      routine_full_circle: new Date(2026, 10, 2, 12, 0, 0).getTime(),
    });

    const { getByText, getByTestId } = render(
      <AwardsScreen navigation={{ goBack: jest.fn() } as any} route={{} as any} />
    );

    const routineBadgeIds = [
      "routine_architect",
      "routine_full_circle",
      "routine_mastery_5",
      "routine_mastery_10",
      "routine_mastery_25",
      "routine_mastery_50",
      "routine_consistency_2",
      "routine_consistency_4",
      "routine_consistency_8",
    ];

    await waitFor(() => {
      expect(getByText("Routine Architect")).toBeTruthy();
      expect(getByText("Full Circle")).toBeTruthy();
      expect(getByText("Routine Grandmaster")).toBeTruthy();
      expect(getByText("Unbroken Schedule")).toBeTruthy();
    });

    for (const id of routineBadgeIds) {
      expect(getByTestId(`badge-medal-${id}`)).toBeTruthy();
    }

    fireEvent.press(getByText("Routine Architect"));
    await waitFor(() => {
      expect(getByTestId("modal-badge-medal-routine_architect")).toBeTruthy();
      expect(getByText("Structure builds strength!")).toBeTruthy();
      expect(getByText("Created your very first workout Routine.")).toBeTruthy();
    });
  });

  it("uses the shared snappy alert entrance and retains badge content during the 100ms exit animation", async () => {
    const springSpy = jest.spyOn(Animated, "spring");
    const timingSpy = jest.spyOn(Animated, "timing");

    try {
      const { getByText, getByTestId, queryByTestId, UNSAFE_getByType } = render(
        <AwardsScreen navigation={{} as any} route={{} as any} />
      );

      await waitFor(() => {
        expect(getByText("Rehab Rookie")).toBeTruthy();
      });

      fireEvent.press(getByText("Rehab Rookie"));

      await waitFor(() => {
        expect(getByTestId("awards-modal-content")).toBeTruthy();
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
      fireEvent.press(getByTestId("awards-modal-close-btn"));
      expect(getByTestId("awards-modal-content")).toBeTruthy();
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
      expect(queryByTestId("awards-modal-content")).toBeNull();
    } finally {
      springSpy.mockRestore();
      timingSpy.mockRestore();
    }
  });
});
