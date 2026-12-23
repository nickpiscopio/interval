import React from "react";
import { StyleSheet } from "react-native";
import { render, fireEvent, within } from "@testing-library/react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";

import AddWorkoutChooserScreen from "../screens/AddWorkoutChooserScreen";
import NotFoundScreen from "../screens/NotFoundScreen";
import { CustomAlertModal } from "../components/CustomAlertModal";
import { DeloadPromptModal } from "../components/DeloadPromptModal";
import { LegalDisclaimerModal } from "../components/LegalDisclaimerModal";
import { BandColorPicker } from "../components/BandColorPicker";
import ErrorBoundary from "../components/ErrorBoundary";
import { ImageButton } from "../components/ImageButton";
import { Input } from "../components/Input";
import { PrimaryButton } from "../components/PrimaryButton";
import { ScreenHeader } from "../components/ScreenHeader";
import { SelectableChip } from "../components/SelectableChip";
import { COMPACT_CONTROL, TOUCH_TARGET } from "../constants/Spacing";
import { AchievementAlertProvider, useAchievementAlert } from "../context/AchievementAlertContext";
import { BADGE_CATALOG } from "../constants/badges";
import { IntervalImage } from "../enum/IntervalImage";

const safeAreaMetrics = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 44, left: 0, right: 0, bottom: 34 },
};

function renderWithSafeArea(ui: React.ReactElement) {
  return render(
    <SafeAreaProvider initialMetrics={safeAreaMetrics}>{ui}</SafeAreaProvider>
  );
}

describe("App-Wide Accessibility Baseline Compliance", () => {
  it("AddWorkoutChooserScreen exposes header and button roles on all chooser cards", () => {
    const { getByRole, getByTestId } = renderWithSafeArea(
      <AddWorkoutChooserScreen
        navigation={{ navigate: jest.fn(), goBack: jest.fn() } as any}
        route={{} as any}
      />
    );

    expect(getByRole("header")).toBeTruthy();
    expect(getByTestId("chooser-generate-lifting").props.accessibilityRole).toBe(
      "button"
    );
    expect(getByTestId("chooser-generate-hiit").props.accessibilityRole).toBe(
      "button"
    );
    expect(getByTestId("chooser-create-lifting").props.accessibilityRole).toBe(
      "button"
    );
    expect(getByTestId("chooser-create-timer").props.accessibilityRole).toBe(
      "button"
    );
  });

  it("NotFoundScreen exposes header and home navigation button role", () => {
    const { getByRole } = renderWithSafeArea(
      <NotFoundScreen
        navigation={{ replace: jest.fn() } as any}
        route={{} as any}
      />
    );

    expect(getByRole("header")).toBeTruthy();
    expect(getByRole("button")).toBeTruthy();
  });

  it("CustomAlertModal exposes header role and button roles for actions", () => {
    const { getByRole, getByLabelText } = renderWithSafeArea(
      <CustomAlertModal
        visible={true}
        options={{
          title: "Confirm Delete",
          message: "Are you sure?",
          buttons: [
            { text: "Cancel", style: "cancel" },
            { text: "Delete", style: "destructive" },
          ],
        }}
        onDismiss={jest.fn()}
      />
    );

    expect(getByRole("header").props.children).toBe("Confirm Delete");
    expect(getByLabelText("Cancel").props.accessibilityRole).toBe("button");
    expect(getByLabelText("Delete").props.accessibilityRole).toBe("button");
  });

  it("DeloadPromptModal exposes header role, labeled radio options, and labeled close button", () => {
    const { getByRole, getByLabelText, getByTestId, queryByTestId } =
      renderWithSafeArea(
        <DeloadPromptModal
          visible={true}
          mode="manual"
          weightUnit="lbs"
          onApply={jest.fn()}
          onDismiss={jest.fn()}
        />
      );

    expect(getByRole("header")).toBeTruthy();
    const tenPct = getByLabelText("-10%, Recommended");
    expect(tenPct.props.accessibilityRole).toBe("radio");
    expect(tenPct.props.accessibilityState).toEqual({ selected: true });
    const closeBtn = getByTestId("deload-close-btn");
    expect(closeBtn.props.accessibilityRole).toBe("button");
    expect(closeBtn.props.accessibilityLabel).toBe("Close");
    expect(queryByTestId("deload-dismiss-btn")).toBeNull();
  });

  it("LegalDisclaimerModal exposes header role and close button semantics when visible and hides header when closed", () => {
    const { getByRole, getByTestId, queryByRole, rerender } = renderWithSafeArea(
      <LegalDisclaimerModal
        visible={true}
        mode="review"
        onClose={jest.fn()}
      />
    );

    expect(getByRole("header")).toBeTruthy();
    const closeBtn = getByTestId("legal-modal-close-btn");
    expect(closeBtn.props.accessibilityRole).toBe("button");
    expect(closeBtn.props.accessibilityLabel).toBe("Close");

    rerender(
      <SafeAreaProvider initialMetrics={safeAreaMetrics}>
        <LegalDisclaimerModal
          visible={false}
          mode="review"
          onClose={jest.fn()}
        />
      </SafeAreaProvider>
    );
    expect(queryByRole("header")).toBeNull();
  });

  it("BandColorPicker exposes switch label and color chip labels", () => {
    const { getByTestId } = render(
      <BandColorPicker
        usedBand={true}
        bandColor="red"
        onToggleBand={jest.fn()}
        onSelectColor={jest.fn()}
        toggleTestID="band-toggle"
        colorTestIDPrefix="band-color"
      />
    );

    const toggle = getByTestId("band-toggle");
    expect(toggle.props.accessibilityRole).toBe("switch");
    expect(toggle.props.accessibilityLabel).toBeTruthy();
    expect(toggle.props.accessibilityState).toEqual({ checked: true });

    const redChip = getByTestId("band-color-red");
    expect(redChip.props.accessibilityRole).toBe("button");
    expect(redChip.props.accessibilityLabel).toBe("Red");
    expect(redChip.props.accessibilityState).toEqual({ selected: true });
    const redChipStyle = StyleSheet.flatten(redChip.props.style);
    expect(redChipStyle.minHeight).toBe(COMPACT_CONTROL.chip.minHeight);
    expect(redChipStyle.paddingVertical).toBe(COMPACT_CONTROL.chip.paddingVertical);
    expect(redChipStyle.paddingHorizontal).toBe(
      COMPACT_CONTROL.chip.paddingHorizontal
    );
    expect(redChip.props.hitSlop).toEqual(COMPACT_CONTROL.chip.hitSlop);
    expect(
      redChipStyle.minHeight +
        redChip.props.hitSlop.top +
        redChip.props.hitSlop.bottom
    ).toBeGreaterThanOrEqual(TOUCH_TARGET.icon);
  });

  it("Compact chips, compact primary buttons, full-width CTAs, and icon buttons satisfy visual and >= 44px touch target rules", () => {
    const { getByTestId } = renderWithSafeArea(
      <>
        <ScreenHeader
          title="Workouts"
          onBack={jest.fn()}
          backTestID="a11y-header-icon-button"
        />
        <SelectableChip
          testID="a11y-compact-chip"
          label="Tone"
          selected={false}
          onPress={jest.fn()}
        />
        <PrimaryButton
          testID="a11y-compact-primary"
          title="Log Weight"
          size="compact"
          onPress={jest.fn()}
        />
        <PrimaryButton
          testID="a11y-fullwidth-primary"
          title="Save Workout"
          onPress={jest.fn()}
        />
      </>
    );

    const chip = getByTestId("a11y-compact-chip");
    const chipStyle = StyleSheet.flatten(chip.props.style);
    expect(chipStyle.minHeight).toBe(36);
    expect(chipStyle.paddingVertical).toBe(6);
    expect(chipStyle.paddingHorizontal).toBe(14);
    expect(
      chipStyle.minHeight + chip.props.hitSlop.top + chip.props.hitSlop.bottom
    ).toBeGreaterThanOrEqual(TOUCH_TARGET.icon);

    const compactBtn = getByTestId("a11y-compact-primary");
    const compactSurfaceStyle = StyleSheet.flatten(
      within(compactBtn).getByTestId("primary-button-surface").props.style
    );
    expect(compactSurfaceStyle.minHeight).toBe(40);
    expect(compactSurfaceStyle.paddingVertical).toBe(8);
    expect(compactSurfaceStyle.paddingHorizontal).toBe(16);
    expect(
      compactSurfaceStyle.minHeight +
        compactBtn.props.hitSlop.top +
        compactBtn.props.hitSlop.bottom
    ).toBeGreaterThanOrEqual(TOUCH_TARGET.icon);

    const fullWidthBtn = getByTestId("a11y-fullwidth-primary");
    const fullWidthSurfaceStyle = StyleSheet.flatten(
      within(fullWidthBtn).getByTestId("primary-button-surface").props.style
    );
    expect(fullWidthSurfaceStyle.minHeight).toBe(TOUCH_TARGET.cta);

    const iconBtn = getByTestId("a11y-header-icon-button");
    const iconStyle = StyleSheet.flatten(iconBtn.props.style);
    expect(iconStyle.width).toBe(TOUCH_TARGET.icon);
    expect(iconStyle.height).toBe(TOUCH_TARGET.icon);
  });

  it("ErrorBoundary fallback exposes header role and retry button", () => {
    const consoleErrorSpy = jest
      .spyOn(console, "error")
      .mockImplementation(() => {});
    const ThrowingChild = () => {
      throw new Error("Boom");
    };

    try {
      const { getByRole, getByTestId } = render(
        <ErrorBoundary>
          <ThrowingChild />
        </ErrorBoundary>
      );

      expect(getByRole("header")).toBeTruthy();
      expect(getByTestId("error-boundary-retry-button").props.accessibilityRole).toBe(
        "button"
      );
    } finally {
      consoleErrorSpy.mockRestore();
    }
  });

  it("ImageButton and Input expose accessible button and input labels", () => {
    const { getByRole, getByLabelText } = render(
      <>
        <ImageButton
          intervalImage={IntervalImage.PLAY}
          accessibilityLabel="Play interval"
          onPress={jest.fn()}
        />
        <Input title="Workout Title" />
      </>
    );

    expect(getByRole("button").props.accessibilityLabel).toBe("Play interval");
    expect(getByLabelText("Workout Title")).toBeTruthy();
  });

  it("AchievementAlertProvider modal exposes header role and button roles on share and dismiss", () => {
    const Trigger = () => {
      const { showBadges } = useAchievementAlert();
      return (
        <ImageButton
          intervalImage={IntervalImage.PLAY}
          accessibilityLabel="Trigger badge"
          onPress={() => showBadges([BADGE_CATALOG[0]])}
        />
      );
    };

    const { getByLabelText, getByRole, getByTestId } = renderWithSafeArea(
      <AchievementAlertProvider>
        <Trigger />
      </AchievementAlertProvider>
    );

    fireEvent.press(getByLabelText("Trigger badge"));
    expect(getByRole("header")).toBeTruthy();
    expect(getByTestId("instant-achievement-share-btn").props.accessibilityRole).toBe(
      "button"
    );
    expect(
      getByTestId("instant-achievement-dismiss-btn").props.accessibilityRole
    ).toBe("button");
  });
});
