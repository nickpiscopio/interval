import React from "react";
import {
  Dimensions,
  Keyboard,
  Platform,
  ScrollView,
  StyleSheet,
  TextInput,
} from "react-native";
import { BottomSheetTextInput } from "@gorhom/bottom-sheet";
import { act, render, fireEvent, waitFor } from "@testing-library/react-native";
import { logEvent as firebaseLogEvent } from "@react-native-firebase/analytics";
import { SettingsBottomSheet } from "../SettingsBottomSheet";
import { RootKeyboardViewport } from "../RootKeyboardViewport";
import Colors from "../../constants/Colors";
import Spacing, { RADIUS } from "../../constants/Spacing";
import FontSize, { FONT_FAMILY } from "../../constants/FontSize";

describe("SettingsBottomSheet", () => {
  it("renders weight unit toggle with active selection and toggles between lbs and kg", () => {
    const onChangeWeightUnit = jest.fn();
    const onOpenLegalReview = jest.fn();
    const onClose = jest.fn();

    const { getByTestId, getByText } = render(
      <SettingsBottomSheet
        visible={true}
        weightUnit="lbs"
        acceptedDate="Aug 27, 2026"
        onChangeWeightUnit={onChangeWeightUnit}
        onOpenLegalReview={onOpenLegalReview}
        onClose={onClose}
      />
    );

    expect(getByText("Settings")).toBeTruthy();
    expect(getByText("Weight Unit")).toBeTruthy();

    const lbsBtn = getByTestId("settings-unit-lbs");
    const kgBtn = getByTestId("settings-unit-kg");

    expect(lbsBtn.props.accessibilityState).toEqual({ selected: true });
    expect(kgBtn.props.accessibilityState).toEqual({ selected: false });

    // Tapping already-selected unit does not trigger redundant write
    fireEvent.press(lbsBtn);
    expect(onChangeWeightUnit).not.toHaveBeenCalled();

    // Tapping kg triggers callback with "kg"
    fireEvent.press(kgBtn);
    expect(onChangeWeightUnit).toHaveBeenCalledWith("kg");
  });

  it("displays accepted legal date when present and opens legal disclaimer review on press", () => {
    const onOpenLegalReview = jest.fn();
    const onClose = jest.fn();

    const { getByTestId, getByText } = render(
      <SettingsBottomSheet
        visible={true}
        weightUnit="kg"
        acceptedDate="Aug 27, 2026"
        onChangeWeightUnit={jest.fn()}
        onOpenLegalReview={onOpenLegalReview}
        onClose={onClose}
      />
    );

    expect(getByTestId("settings-unit-kg").props.accessibilityState).toEqual({
      selected: true,
    });
    expect(getByText("Legal & Medical Disclaimer")).toBeTruthy();
    expect(getByText("Agreed on Aug 27, 2026")).toBeTruthy();

    fireEvent.press(getByTestId("settings-legal-row"));
    expect(onOpenLegalReview).toHaveBeenCalledTimes(1);

    fireEvent.press(getByTestId("settings-modal-close-btn"));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("shows fallback subtitle when legal acceptedDate is null", () => {
    const { getByText } = render(
      <SettingsBottomSheet
        visible={true}
        weightUnit="lbs"
        acceptedDate={null}
        onChangeWeightUnit={jest.fn()}
        onOpenLegalReview={jest.fn()}
        onClose={jest.fn()}
      />
    );

    expect(getByText("Review terms and medical disclaimer")).toBeTruthy();
  });

  it("renders Weight Unit and About & Legal section labels in normal case using standard Input Label typography", () => {
    const { getByText } = render(
      <SettingsBottomSheet
        visible={true}
        weightUnit="lbs"
        acceptedDate={null}
        onChangeWeightUnit={jest.fn()}
        onOpenLegalReview={jest.fn()}
        onClose={jest.fn()}
      />
    );

    const weightUnitStyle = StyleSheet.flatten(
      getByText("Weight Unit").props.style
    );
    const legalSectionStyle = StyleSheet.flatten(
      getByText("About & Legal").props.style
    );

    for (const labelStyle of [weightUnitStyle, legalSectionStyle]) {
      expect(labelStyle.fontSize).toBe(FontSize.xs);
      expect(labelStyle.lineHeight).toBe(FontSize.lineHeight.xs);
      expect(labelStyle.fontFamily).toBe(FONT_FAMILY.bold);
      expect(labelStyle.color).toBe(Colors.textScale.secondary);
      expect(labelStyle.marginBottom).toBe(Spacing.inputLabelGap);
      expect(labelStyle.textTransform).toBeUndefined();
      expect(labelStyle.letterSpacing).toBeUndefined();
    }
  });

  it("styles weight unit segmented control with neutral gray deselected surface, primary blue selected surface, and RADIUS.md corners on outer and inner elements", () => {
    const { getByTestId } = render(
      <SettingsBottomSheet
        visible={true}
        weightUnit="lbs"
        acceptedDate={null}
        onChangeWeightUnit={jest.fn()}
        onOpenLegalReview={jest.fn()}
        onClose={jest.fn()}
      />
    );

    const outerStyle = StyleSheet.flatten(
      getByTestId("settings-unit-toggle").props.style
    );
    const activeStyle = StyleSheet.flatten(
      getByTestId("settings-unit-lbs").props.style
    );
    const inactiveStyle = StyleSheet.flatten(
      getByTestId("settings-unit-kg").props.style
    );

    expect(outerStyle.borderRadius).toBe(RADIUS.md);
    expect(activeStyle.borderRadius).toBe(RADIUS.md);
    expect(activeStyle.backgroundColor).toBe(Colors.primary);
    expect(inactiveStyle.borderRadius).toBe(RADIUS.md);
    expect(inactiveStyle.backgroundColor).toBe(Colors.neutralAction.surface);
  });

  it("does not render the retired Workout View / Workout Layout control", () => {
    const { queryByTestId, queryByText } = render(
      <SettingsBottomSheet
        visible={true}
        weightUnit="lbs"
        acceptedDate={null}
        onChangeWeightUnit={jest.fn()}
        onOpenLegalReview={jest.fn()}
        onClose={jest.fn()}
      />
    );

    expect(queryByTestId("settings-workout-layout-toggle")).toBeNull();
    expect(queryByTestId("settings-layout-compact")).toBeNull();
    expect(queryByTestId("settings-layout-expanded")).toBeNull();
    expect(queryByText("Workout View")).toBeNull();
  });

  it("exposes header role, close button role, radio labels, and legal row button semantics", () => {
    const { getByRole, getByTestId, getByLabelText } = render(
      <SettingsBottomSheet
        visible={true}
        weightUnit="lbs"
        acceptedDate={null}
        onChangeWeightUnit={jest.fn()}
        onOpenLegalReview={jest.fn()}
        onClose={jest.fn()}
      />
    );

    expect(getByRole("header").props.children).toBe("Settings");
    expect(getByTestId("settings-modal-close-btn").props.accessibilityRole).toBe(
      "button"
    );
    expect(getByLabelText("lbs").props.accessibilityRole).toBe("radio");
    expect(getByLabelText("kg").props.accessibilityRole).toBe("radio");
    expect(getByTestId("settings-legal-row").props.accessibilityRole).toBe(
      "button"
    );
  });

  it("emits weight_unit_changed analytics event only when weight unit actually changes", async () => {
    const originalDev = (global as any).__DEV__;
    (global as any).__DEV__ = false;
    (firebaseLogEvent as jest.Mock).mockClear();
    try {
      const { getByTestId } = render(
        <SettingsBottomSheet
          visible={true}
          weightUnit="lbs"
          acceptedDate={null}
          onChangeWeightUnit={jest.fn()}
          onOpenLegalReview={jest.fn()}
          onClose={jest.fn()}
        />
      );

      // No-op press should not emit
      fireEvent.press(getByTestId("settings-unit-lbs"));
      expect(firebaseLogEvent).not.toHaveBeenCalled();

      // Changing unit emits GA4 event
      fireEvent.press(getByTestId("settings-unit-kg"));

      await waitFor(() => {
        expect(firebaseLogEvent).toHaveBeenCalledWith(
          expect.anything(),
          "weight_unit_changed",
          { unit: "kg" }
        );
      });
    } finally {
      (global as any).__DEV__ = originalDev;
    }
  });

  it("renders biological sex toggle and imperial ft/in height inputs when weightUnit is lbs", () => {
    const onChangeBodyFatSex = jest.fn();
    const onChangeHeightCm = jest.fn();

    const { getByTestId, queryByTestId } = render(
      <SettingsBottomSheet
        visible={true}
        weightUnit="lbs"
        bodyFatSex="male"
        heightCm={177.8}
        acceptedDate={null}
        onChangeWeightUnit={jest.fn()}
        onChangeBodyFatSex={onChangeBodyFatSex}
        onChangeHeightCm={onChangeHeightCm}
        onOpenLegalReview={jest.fn()}
        onClose={jest.fn()}
      />
    );

    expect(getByTestId("settings-sex-male").props.accessibilityState).toEqual({
      selected: true,
    });
    expect(getByTestId("settings-sex-female").props.accessibilityState).toEqual({
      selected: false,
    });

    fireEvent.press(getByTestId("settings-sex-female"));
    expect(onChangeBodyFatSex).toHaveBeenCalledWith("female");

    expect(getByTestId("settings-height-feet").props.value).toBe("5");
    expect(getByTestId("settings-height-inches").props.value).toBe("10");
    expect(queryByTestId("settings-height-cm")).toBeNull();

    fireEvent.changeText(getByTestId("settings-height-feet"), "6");
    fireEvent.changeText(getByTestId("settings-height-inches"), "0");
    expect(onChangeHeightCm).toHaveBeenLastCalledWith(182.88);
  });

  it("renders metric cm height input when weightUnit is kg", () => {
    const onChangeHeightCm = jest.fn();

    const { getByTestId, queryByTestId } = render(
      <SettingsBottomSheet
        visible={true}
        weightUnit="kg"
        bodyFatSex="female"
        heightCm={165}
        acceptedDate={null}
        onChangeWeightUnit={jest.fn()}
        onChangeBodyFatSex={jest.fn()}
        onChangeHeightCm={onChangeHeightCm}
        onOpenLegalReview={jest.fn()}
        onClose={jest.fn()}
      />
    );

    expect(getByTestId("settings-height-cm").props.value).toBe("165");
    expect(queryByTestId("settings-height-feet")).toBeNull();

    fireEvent.changeText(getByTestId("settings-height-cm"), "170");
    expect(onChangeHeightCm).toHaveBeenCalledWith(170);
  });

  it("preserves trailing decimal point when typing metric height despite parent echoing heightCm prop", () => {
    function StatefulMetricSheet() {
      const [heightCm, setHeightCm] = React.useState<number | undefined>(165);
      return (
        <SettingsBottomSheet
          visible={true}
          weightUnit="kg"
          heightCm={heightCm}
          acceptedDate={null}
          onChangeWeightUnit={jest.fn()}
          onChangeHeightCm={setHeightCm}
          onOpenLegalReview={jest.fn()}
          onClose={jest.fn()}
        />
      );
    }

    const { getByTestId } = render(<StatefulMetricSheet />);
    const cmInput = getByTestId("settings-height-cm");
    expect(cmInput.props.value).toBe("165");

    fireEvent.changeText(cmInput, "175.");
    expect(getByTestId("settings-height-cm").props.value).toBe("175.");

    fireEvent.changeText(getByTestId("settings-height-cm"), "175.5");
    expect(getByTestId("settings-height-cm").props.value).toBe("175.5");
  });

  it("does not refill '0' when clearing inches while feet is set in imperial mode", () => {
    function StatefulImperialSheet() {
      const [heightCm, setHeightCm] = React.useState<number | undefined>(177.8);
      return (
        <SettingsBottomSheet
          visible={true}
          weightUnit="lbs"
          heightCm={heightCm}
          acceptedDate={null}
          onChangeWeightUnit={jest.fn()}
          onChangeHeightCm={setHeightCm}
          onOpenLegalReview={jest.fn()}
          onClose={jest.fn()}
        />
      );
    }

    const { getByTestId } = render(<StatefulImperialSheet />);
    expect(getByTestId("settings-height-feet").props.value).toBe("5");
    expect(getByTestId("settings-height-inches").props.value).toBe("10");

    fireEvent.changeText(getByTestId("settings-height-inches"), "");
    expect(getByTestId("settings-height-feet").props.value).toBe("5");
    expect(getByTestId("settings-height-inches").props.value).toBe("");
  });

  it("renders imperial and metric height fields via standard TextInput (zero BottomSheetTextInput) with vertical text centering", () => {
    const imperial = render(
      <SettingsBottomSheet
        visible={true}
        weightUnit="lbs"
        acceptedDate={null}
        onChangeWeightUnit={jest.fn()}
        onOpenLegalReview={jest.fn()}
        onClose={jest.fn()}
      />
    );

    expect(imperial.UNSAFE_queryAllByType(BottomSheetTextInput)).toHaveLength(0);
    const imperialInputs = imperial.UNSAFE_queryAllByType(TextInput);
    expect(imperialInputs.map((node) => node.props.testID)).toEqual([
      "settings-height-feet",
      "settings-height-inches",
    ]);
    for (const input of imperialInputs) {
      const style = StyleSheet.flatten(input.props.style);
      expect(style.includeFontPadding).toBe(false);
      expect(style.textAlignVertical).toBe("center");
    }

    const metric = render(
      <SettingsBottomSheet
        visible={true}
        weightUnit="kg"
        acceptedDate={null}
        onChangeWeightUnit={jest.fn()}
        onOpenLegalReview={jest.fn()}
        onClose={jest.fn()}
      />
    );

    expect(metric.UNSAFE_queryAllByType(BottomSheetTextInput)).toHaveLength(0);
    const metricInputs = metric.UNSAFE_queryAllByType(TextInput);
    expect(metricInputs.map((node) => node.props.testID)).toEqual([
      "settings-height-cm",
    ]);
    for (const input of metricInputs) {
      const style = StyleSheet.flatten(input.props.style);
      expect(style.includeFontPadding).toBe(false);
      expect(style.textAlignVertical).toBe("center");
    }
  });

  it("auto-scrolls obscured height fields above keyboardTopY and drops/restores bottom safe-area padding cleanly", () => {
    const originalOS = Platform.OS;
    const originalCurrentlyFocusedInput = TextInput.State.currentlyFocusedInput;
    const originalRaf = global.requestAnimationFrame;
    const originalCancelRaf = global.cancelAnimationFrame;
    const listeners: Record<string, ((e: any) => void)[]> = {};
    const pendingRafs = new Map<number, FrameRequestCallback>();
    let rafId = 1;

    const addListenerSpy = jest
      .spyOn(Keyboard, "addListener")
      .mockImplementation((eventName: string, cb: (e: any) => void) => {
        listeners[eventName] = listeners[eventName] ?? [];
        listeners[eventName].push(cb);
        return {
          remove: jest.fn(() => {
            listeners[eventName] = (listeners[eventName] ?? []).filter(
              (fn) => fn !== cb
            );
          }),
        } as unknown as ReturnType<typeof Keyboard.addListener>;
      });
    const scrollToSpy = jest
      .spyOn(ScrollView.prototype, "scrollTo")
      .mockImplementation(jest.fn());
    const dimsSpy = jest.spyOn(Dimensions, "get").mockReturnValue({
      width: 390,
      height: 844,
      scale: 3,
      fontScale: 1,
    });

    try {
      Object.defineProperty(Platform, "OS", { configurable: true, value: "ios" });
      global.requestAnimationFrame = jest.fn((cb: FrameRequestCallback) => {
        const id = rafId++;
        pendingRafs.set(id, cb);
        return id;
      });
      global.cancelAnimationFrame = jest.fn((id: number) => {
        pendingRafs.delete(id);
      });

      const feetField = {
        measureInWindow: jest.fn(
          (cb: (x: number, y: number, w: number, h: number) => void) => {
            // bottom = 600 + 48 = 648; keyboardTopY = 544; extra = 24 -> offset = 128
            cb(16, 600, 170, 48);
          }
        ),
      };
      const inchesField = {
        measureInWindow: jest.fn(
          (cb: (x: number, y: number, w: number, h: number) => void) => {
            // bottom = 620 + 48 = 668; keyboardTopY = 544; extra = 24; currentOffset = 25 -> offset = 173
            cb(200, 620, 170, 48);
          }
        ),
      };

      let focusedField = feetField;
      TextInput.State.currentlyFocusedInput = jest.fn(
        () => focusedField
      ) as unknown as typeof TextInput.State.currentlyFocusedInput;

      const { getByTestId } = render(
        <RootKeyboardViewport>
          <SettingsBottomSheet
            visible={true}
            weightUnit="lbs"
            acceptedDate={null}
            onChangeWeightUnit={jest.fn()}
            onOpenLegalReview={jest.fn()}
            onClose={jest.fn()}
          />
        </RootKeyboardViewport>
      );

      expect(
        StyleSheet.flatten(
          getByTestId("settings-scroll").props.contentContainerStyle
        ).paddingBottom
      ).toBe(34 + Spacing.md);

      // Keyboard opens -> drops insets.bottom and scrolls feet input into view
      act(() => {
        (listeners.keyboardWillShow ?? []).forEach((cb) =>
          cb({ endCoordinates: { height: 300, screenY: 544 } })
        );
      });
      expect(
        StyleSheet.flatten(
          getByTestId("settings-scroll").props.contentContainerStyle
        ).paddingBottom
      ).toBe(Spacing.md);

      act(() => {
        Array.from(pendingRafs.values()).forEach((cb) => cb(Date.now()));
        pendingRafs.clear();
      });
      expect(scrollToSpy).toHaveBeenCalledWith({ y: 128, animated: true });

      // Focus transitions to inches input while keyboard stays open
      scrollToSpy.mockClear();
      fireEvent.scroll(getByTestId("settings-scroll"), {
        nativeEvent: { contentOffset: { x: 0, y: 25 } },
      });
      focusedField = inchesField;
      fireEvent(getByTestId("settings-height-inches"), "focus");
      act(() => {
        Array.from(pendingRafs.values()).forEach((cb) => cb(Date.now()));
        pendingRafs.clear();
      });
      expect(scrollToSpy).toHaveBeenCalledWith({ y: 173, animated: true });

      // Keyboard hides -> restores resting safe-area bottom padding
      act(() => {
        (listeners.keyboardWillHide ?? []).forEach((cb) =>
          cb({ endCoordinates: { height: 0, screenY: 844 } })
        );
      });
      expect(
        StyleSheet.flatten(
          getByTestId("settings-scroll").props.contentContainerStyle
        ).paddingBottom
      ).toBe(34 + Spacing.md);
    } finally {
      Object.defineProperty(Platform, "OS", {
        configurable: true,
        value: originalOS,
      });
      TextInput.State.currentlyFocusedInput = originalCurrentlyFocusedInput;
      global.requestAnimationFrame = originalRaf;
      global.cancelAnimationFrame = originalCancelRaf;
      addListenerSpy.mockRestore();
      scrollToSpy.mockRestore();
      dimsSpy.mockRestore();
    }
  });
});
