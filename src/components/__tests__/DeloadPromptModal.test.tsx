import React from "react";
import { Animated, Modal, StyleSheet } from "react-native";
import { act, render, fireEvent, waitFor, within } from "@testing-library/react-native";
import { logEvent as firebaseLogEvent } from "@react-native-firebase/analytics";
import Colors from "../../constants/Colors";
import FontSize, { VERTICAL_CENTER_TEXT_STYLE } from "../../constants/FontSize";
import { RADIUS, TOUCH_TARGET } from "../../constants/Spacing";
import { setLocale } from "../../i18n";
import { ALERT_MODAL_ANIMATION } from "../../hooks/useAnimatedAlertModal";
import { DeloadPromptModal } from "../DeloadPromptModal";

describe("DeloadPromptModal", () => {
  afterEach(() => {
    setLocale("en");
  });

  it("renders nothing when visible is false", () => {
    const { queryByTestId } = render(
      <DeloadPromptModal
        visible={false}
        mode="inactivity"
        daysInactive={9}
        weightUnit="lbs"
        onApply={jest.fn()}
        onDismiss={jest.fn()}
      />
    );

    expect(queryByTestId("deload-prompt-modal")).toBeNull();
  });

  it("highlights 10% by default in inactivity mode, stacks 3 full-width option rows, has upper-right close icon with no bottom No thanks button, and applies selected percent", () => {
    const onApply = jest.fn();
    const onDismiss = jest.fn();

    const { getByTestId, getByText, queryByTestId, queryByText } = render(
      <DeloadPromptModal
        visible={true}
        mode="inactivity"
        daysInactive={9}
        weightUnit="lbs"
        onApply={onApply}
        onDismiss={onDismiss}
      />
    );

    expect(getByText("Welcome Back! Time to Deload?")).toBeTruthy();
    expect(getByText(/9 days/)).toBeTruthy();
    expect(getByText(/5 lbs/)).toBeTruthy();

    // Upper-right X close button and no bottom No thanks / Cancel button
    const closeBtn = getByTestId("deload-close-btn");
    expect(closeBtn.props.accessibilityRole).toBe("button");
    expect(closeBtn.props.accessibilityLabel).toBe("Close");
    expect(queryByTestId("deload-dismiss-btn")).toBeNull();
    expect(queryByText("No thanks")).toBeNull();
    expect(queryByText("Cancel")).toBeNull();

    // Stacked full-width option rows with inline Recommended pill on -10%
    const optionsContainer = getByTestId("deload-percent-options");
    expect(StyleSheet.flatten(optionsContainer.props.style).flexDirection).not.toBe(
      "row"
    );

    const opt5 = getByTestId("deload-option-5");
    const opt10 = getByTestId("deload-option-10");
    const opt15 = getByTestId("deload-option-15");

    for (const opt of [opt5, opt10, opt15]) {
      const flat = StyleSheet.flatten(opt.props.style);
      expect(flat.width).toBe("100%");
      expect(flat.flexDirection).toBe("row");
    }

    expect(opt10.props.accessibilityState.selected).toBe(true);
    expect(opt5.props.accessibilityState.selected).toBe(false);
    expect(within(opt10).getByTestId("deload-recommended-pill")).toBeTruthy();
    expect(within(opt10).getByText("Recommended")).toBeTruthy();

    // Apply default 10% — verify positive primary CTA treatment (solid brand blue, white bold vertically-centered text)
    const applyBtn = getByTestId("deload-apply-btn");
    const applySurfaceStyle = StyleSheet.flatten(
      within(applyBtn).getByTestId("primary-button-surface").props.style
    );
    expect(applySurfaceStyle.backgroundColor).toBe(Colors.primary);
    expect(applySurfaceStyle.borderRadius).toBe(RADIUS.md);
    expect(applySurfaceStyle.minHeight).toBe(TOUCH_TARGET.cta);

    const applyLabelStyle = StyleSheet.flatten(
      within(applyBtn).getByText("Apply 10% Deload").props.style
    );
    expect(applyLabelStyle.color).toBe(Colors.white);
    expect(applyLabelStyle.fontFamily).toBe(FontSize.fontFamily.bold);
    expect(applyLabelStyle.includeFontPadding).toBe(
      VERTICAL_CENTER_TEXT_STYLE.includeFontPadding
    );
    expect(applyLabelStyle.textAlignVertical).toBe(
      VERTICAL_CENTER_TEXT_STYLE.textAlignVertical
    );

    fireEvent.press(applyBtn);
    expect(onApply).toHaveBeenCalledWith(10);

    // Switch to 15% and apply
    fireEvent.press(opt15);
    expect(opt15.props.accessibilityState.selected).toBe(true);
    fireEvent.press(getByTestId("deload-apply-btn"));
    expect(onApply).toHaveBeenCalledWith(15);

    // Dismiss via upper-right X
    fireEvent.press(closeBtn);
    expect(onDismiss).toHaveBeenCalledTimes(1);
  });

  it("shows manual mode copy, 2.5 kg rounding hint, upper-right close icon, and no Cancel button when kg is active", () => {
    const onApply = jest.fn();
    const onDismiss = jest.fn();

    const { getByTestId, getByText, queryByText, queryByTestId } = render(
      <DeloadPromptModal
        visible={true}
        mode="manual"
        weightUnit="kg"
        onApply={onApply}
        onDismiss={onDismiss}
      />
    );

    expect(getByText("Deload Workout")).toBeTruthy();
    expect(getByText(/2\.5 kg/)).toBeTruthy();
    expect(queryByText("Cancel")).toBeNull();
    expect(queryByTestId("deload-dismiss-btn")).toBeNull();

    fireEvent.press(getByTestId("deload-option-5"));
    fireEvent.press(getByTestId("deload-apply-btn"));
    expect(onApply).toHaveBeenCalledWith(5);

    fireEvent.press(getByTestId("deload-close-btn"));
    expect(onDismiss).toHaveBeenCalledTimes(1);
  });

  it("renders untruncated Recommended pill across en, es, and fr locales", () => {
    const expectedByLocale = [
      { locale: "en", badge: "Recommended" },
      { locale: "es", badge: "Recomendado" },
      { locale: "fr", badge: "Recommandé" },
    ] as const;

    for (const { locale, badge } of expectedByLocale) {
      setLocale(locale);
      const { getByTestId, unmount } = render(
        <DeloadPromptModal
          visible={true}
          mode="inactivity"
          daysInactive={7}
          weightUnit="lbs"
          onApply={jest.fn()}
          onDismiss={jest.fn()}
        />
      );

      const pill = getByTestId("deload-recommended-pill");
      const pillText = within(pill).getByText(badge);
      expect(pillText).toBeTruthy();
      expect(StyleSheet.flatten(pill.props.style).flexShrink).toBe(0);
      unmount();
    }
  });

  it("emits deload_prompt_dismissed with matching source for inactivity and manual modes", async () => {
    const originalDev = (global as any).__DEV__;
    (global as any).__DEV__ = false;
    (firebaseLogEvent as jest.Mock).mockClear();
    try {
      const { getByTestId, rerender } = render(
        <DeloadPromptModal
          visible={true}
          mode="inactivity"
          daysInactive={10}
          weightUnit="lbs"
          onApply={jest.fn()}
          onDismiss={jest.fn()}
        />
      );

      fireEvent.press(getByTestId("deload-close-btn"));

      await waitFor(() => {
        expect(firebaseLogEvent).toHaveBeenCalledWith(
          expect.anything(),
          "deload_prompt_dismissed",
          { source: "inactivity_prompt" }
        );
      });

      rerender(
        <DeloadPromptModal
          visible={true}
          mode="manual"
          weightUnit="kg"
          onApply={jest.fn()}
          onDismiss={jest.fn()}
        />
      );

      fireEvent.press(getByTestId("deload-close-btn"));

      await waitFor(() => {
        expect(firebaseLogEvent).toHaveBeenCalledWith(
          expect.anything(),
          "deload_prompt_dismissed",
          { source: "manual" }
        );
      });
    } finally {
      (global as any).__DEV__ = originalDev;
    }
  });

  it("centers percentage option labels and recommended badge vertically without altering horizontal layout", () => {
    const { getByTestId, getByText } = render(
      <DeloadPromptModal
        visible={true}
        mode="inactivity"
        daysInactive={8}
        weightUnit="lbs"
        onApply={jest.fn()}
        onDismiss={jest.fn()}
      />
    );

    const opt10 = getByTestId("deload-option-10");
    const optRowStyle = StyleSheet.flatten(opt10.props.style);
    expect(optRowStyle.flexDirection).toBe("row");
    expect(optRowStyle.alignItems).toBe("center");
    expect(optRowStyle.justifyContent).toBe("space-between");

    const percentText = getByText("-10%");
    const percentStyle = StyleSheet.flatten(percentText.props.style);
    expect(percentStyle.includeFontPadding).toBe(false);
    expect(percentStyle.textAlignVertical).toBe("center");
    expect(typeof percentStyle.lineHeight).toBe("number");

    const recommendedPill = getByTestId("deload-recommended-pill");
    const pillStyle = StyleSheet.flatten(recommendedPill.props.style);
    expect(pillStyle.alignItems).toBe("center");
    expect(pillStyle.justifyContent).toBe("center");

    const recommendedText = within(recommendedPill).getByText("Recommended");
    const recommendedTextStyle = StyleSheet.flatten(recommendedText.props.style);
    expect(recommendedTextStyle.includeFontPadding).toBe(false);
    expect(recommendedTextStyle.textAlignVertical).toBe("center");
    expect(typeof recommendedTextStyle.lineHeight).toBe("number");
  });

  it("uses the shared snappy alert entrance and 100ms exit animation instead of native fade", () => {
    jest.useFakeTimers();
    const springSpy = jest.spyOn(Animated, "spring");
    const timingSpy = jest.spyOn(Animated, "timing");

    try {
      const { UNSAFE_getByType, getByTestId, queryByTestId, rerender } = render(
        <DeloadPromptModal
          visible={true}
          mode="inactivity"
          daysInactive={9}
          weightUnit="lbs"
          onApply={jest.fn()}
          onDismiss={jest.fn()}
        />
      );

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

      act(() => {
        jest.advanceTimersByTime(200);
      });
      timingSpy.mockClear();

      rerender(
        <DeloadPromptModal
          visible={false}
          mode="inactivity"
          daysInactive={9}
          weightUnit="lbs"
          onApply={jest.fn()}
          onDismiss={jest.fn()}
        />
      );

      expect(getByTestId("deload-prompt-modal")).toBeTruthy();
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

      act(() => {
        jest.advanceTimersByTime(150);
      });
      expect(queryByTestId("deload-prompt-modal")).toBeNull();
    } finally {
      springSpy.mockRestore();
      timingSpy.mockRestore();
      jest.useRealTimers();
    }
  });

  it("ignores Android onRequestClose while exiting so onDismiss and analytics are not double-invoked", () => {
    jest.useFakeTimers();
    const originalDev = (global as any).__DEV__;
    (global as any).__DEV__ = false;
    (firebaseLogEvent as jest.Mock).mockClear();

    try {
      const onDismiss = jest.fn();
      const { UNSAFE_getByType, rerender } = render(
        <DeloadPromptModal
          visible={true}
          mode="inactivity"
          daysInactive={9}
          weightUnit="lbs"
          onApply={jest.fn()}
          onDismiss={onDismiss}
        />
      );

      act(() => {
        jest.advanceTimersByTime(200);
      });

      rerender(
        <DeloadPromptModal
          visible={false}
          mode="inactivity"
          daysInactive={9}
          weightUnit="lbs"
          onApply={jest.fn()}
          onDismiss={onDismiss}
        />
      );

      const modal = UNSAFE_getByType(Modal);
      expect(modal.props.visible).toBe(true);
      modal.props.onRequestClose();

      expect(onDismiss).not.toHaveBeenCalled();
      expect(firebaseLogEvent).not.toHaveBeenCalled();
    } finally {
      (global as any).__DEV__ = originalDev;
      jest.useRealTimers();
    }
  });

  it("pre-selects stale exercises in staleness mode, lets users toggle individual checkboxes or select all weighted exercises, and passes selected IDs to onApply", () => {
    const onApply = jest.fn();
    const onDismiss = jest.fn();

    const { getByTestId, getByText } = render(
      <DeloadPromptModal
        visible={true}
        mode="staleness"
        weightUnit="lbs"
        exercises={[
          { id: "ex_squat", name: "Barbell Back Squat", isStale: true },
          { id: "ex_rdl", name: "Romanian Deadlift", isStale: true },
          { id: "ex_bench", name: "Barbell Bench Press", isStale: false },
        ]}
        onApply={onApply}
        onDismiss={onDismiss}
      />
    );

    expect(getByText("Time to Deload?")).toBeTruthy();

    const squatCheckbox = getByTestId("deload-exercise-option-ex_squat");
    const rdlCheckbox = getByTestId("deload-exercise-option-ex_rdl");
    const benchCheckbox = getByTestId("deload-exercise-option-ex_bench");

    // Stale exercises pre-selected; recently trained exercise unchecked
    expect(squatCheckbox.props.accessibilityState.checked).toBe(true);
    expect(rdlCheckbox.props.accessibilityState.checked).toBe(true);
    expect(benchCheckbox.props.accessibilityState.checked).toBe(false);

    // Toggle off one stale exercise and apply -> only remaining stale exercise is passed
    fireEvent.press(rdlCheckbox);
    expect(rdlCheckbox.props.accessibilityState.checked).toBe(false);

    fireEvent.press(getByTestId("deload-apply-btn"));
    expect(onApply).toHaveBeenCalledWith(10, ["ex_squat"]);

    // Stale exercises render the shared MetadataPill badge and select-all meets 44px touch target
    const stalePill = getByTestId("deload-stale-pill-ex_squat");
    expect(within(stalePill).getByText("7+ days")).toBeTruthy();
    expect(StyleSheet.flatten(stalePill.props.style).backgroundColor).toBe(
      Colors.surface.tintActive
    );

    const selectAllBtn = getByTestId("deload-select-all-btn");
    expect(StyleSheet.flatten(selectAllBtn.props.style).minHeight).toBeGreaterThanOrEqual(
      TOUCH_TARGET.icon
    );

    // Tap Select All -> all weighted exercises in the workout are selected
    fireEvent.press(selectAllBtn);
    expect(squatCheckbox.props.accessibilityState.checked).toBe(true);
    expect(rdlCheckbox.props.accessibilityState.checked).toBe(true);
    expect(benchCheckbox.props.accessibilityState.checked).toBe(true);

    fireEvent.press(getByTestId("deload-option-15"));
    fireEvent.press(getByTestId("deload-apply-btn"));
    expect(onApply).toHaveBeenCalledWith(15, ["ex_squat", "ex_rdl", "ex_bench"]);

    // Uncheck all -> apply button does not invoke onApply
    onApply.mockClear();
    fireEvent.press(squatCheckbox);
    fireEvent.press(rdlCheckbox);
    fireEvent.press(benchCheckbox);
    fireEvent.press(getByTestId("deload-apply-btn"));
    expect(onApply).not.toHaveBeenCalled();
  });
});
