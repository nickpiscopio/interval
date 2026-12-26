import React from "react";
import {
  Dimensions,
  Keyboard,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  TextInput,
} from "react-native";
import { BottomSheetTextInput } from "@gorhom/bottom-sheet";
import { act, render, fireEvent } from "@testing-library/react-native";
import { BodyFatModal, BodyFatModalProps } from "../BodyFatModal";
import { RootKeyboardViewport } from "../RootKeyboardViewport";
import Colors from "../../constants/Colors";
import Spacing, { TOUCH_TARGET } from "../../constants/Spacing";

function buildProps(overrides?: Partial<BodyFatModalProps>): BodyFatModalProps {
  return {
    visible: true,
    mode: "create",
    weightUnit: "lbs",
    hasSavedProfile: false,
    sex: undefined,
    heightFeetInput: "",
    heightInchesInput: "",
    heightCmInput: "",
    neckInput: "",
    waistInput: "",
    hipInput: "",
    dateInput: "2026-04-15",
    error: null,
    isSaving: false,
    onChangeSex: jest.fn(),
    onChangeHeightFeet: jest.fn(),
    onChangeHeightInches: jest.fn(),
    onChangeHeightCm: jest.fn(),
    onChangeNeck: jest.fn(),
    onChangeWaist: jest.fn(),
    onChangeHip: jest.fn(),
    onChangeDate: jest.fn(),
    onPressToday: jest.fn(),
    onSave: jest.fn(),
    onClose: jest.fn(),
    ...overrides,
  };
}

describe("BodyFatModal", () => {
  it("expands sex and height inputs on first log when no profile is saved", () => {
    const onChangeSex = jest.fn();
    const { getByTestId, queryByTestId } = render(
      <BodyFatModal {...buildProps({ hasSavedProfile: false, onChangeSex })} />
    );

    expect(getByTestId("body-fat-modal")).toBeTruthy();
    expect(getByTestId("body-fat-sex-male")).toBeTruthy();
    expect(getByTestId("body-fat-sex-female")).toBeTruthy();
    expect(getByTestId("input-body-fat-height-feet")).toBeTruthy();
    expect(getByTestId("input-body-fat-height-inches")).toBeTruthy();
    expect(queryByTestId("input-body-fat-hip")).toBeNull();

    fireEvent.press(getByTestId("body-fat-sex-male"));
    expect(onChangeSex).toHaveBeenCalledWith("male");
  });

  it("shows hip input only when sex is female and respects kg metric units", () => {
    const { getByTestId, queryByTestId, getByText } = render(
      <BodyFatModal
        {...buildProps({
          weightUnit: "kg",
          hasSavedProfile: false,
          sex: "female",
          heightCmInput: "165",
        })}
      />
    );

    expect(getByTestId("input-body-fat-height-cm")).toBeTruthy();
    expect(queryByTestId("input-body-fat-height-feet")).toBeNull();
    expect(getByTestId("input-body-fat-hip")).toBeTruthy();
    expect(getByText("Neck (cm)")).toBeTruthy();
    expect(getByText("Waist (cm)")).toBeTruthy();
    expect(getByText("Hip (cm)")).toBeTruthy();
  });

  it("collapses saved profile into a compact summary row with an Edit toggle on subsequent logs", () => {
    const { getByTestId, queryByTestId, getByText } = render(
      <BodyFatModal
        {...buildProps({
          weightUnit: "lbs",
          hasSavedProfile: true,
          sex: "male",
          heightFeetInput: "5",
          heightInchesInput: "10",
        })}
      />
    );

    expect(getByTestId("body-fat-profile-summary")).toBeTruthy();
    expect(getByText("Male · 5'10\"")).toBeTruthy();
    expect(queryByTestId("body-fat-sex-male")).toBeNull();

    fireEvent.press(getByTestId("btn-toggle-body-fat-profile"));
    expect(getByTestId("body-fat-sex-male")).toBeTruthy();
    expect(getByTestId("input-body-fat-height-feet")).toBeTruthy();
  });

  it("renders validation errors, triggers save and close callbacks, and toggles inline calendar", () => {
    const onSave = jest.fn();
    const onClose = jest.fn();
    const { getByTestId, getByText, queryByTestId } = render(
      <BodyFatModal
        {...buildProps({
          mode: "edit",
          error: "Waist measurement must be larger than neck measurement.",
          onSave,
          onClose,
        })}
      />
    );

    expect(getByText("Edit Body Fat")).toBeTruthy();
    expect(getByTestId("body-fat-form-error")).toBeTruthy();

    fireEvent.press(getByTestId("input-body-fat-date"));
    expect(getByTestId("body-fat-inline-calendar")).toBeTruthy();
    fireEvent.press(getByTestId("input-body-fat-date"));
    expect(queryByTestId("body-fat-inline-calendar")).toBeNull();

    fireEvent.press(getByTestId("btn-save-body-fat"));
    expect(onSave).toHaveBeenCalledTimes(1);

    fireEvent.press(getByTestId("body-fat-modal-close-btn"));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("enforces design-system tokens, interactive pill border, and 44px calendar day touch targets", () => {
    const { getByTestId, getByText } = render(
      <BodyFatModal
        {...buildProps({
          weightUnit: "lbs",
          hasSavedProfile: true,
          sex: "male",
          heightFeetInput: "5",
          heightInchesInput: "10",
          dateInput: "2026-04-15",
        })}
      />
    );

    const closeBtn = getByTestId("body-fat-modal-close-btn");
    expect(closeBtn.props.accessibilityState).toEqual({ disabled: false });
    const closeBtnStyle = StyleSheet.flatten(closeBtn.props.style);
    expect(closeBtnStyle.marginRight).toBe(-10);

    const summaryValueStyle = StyleSheet.flatten(
      getByText("Male · 5'10\"").props.style
    );
    expect(summaryValueStyle.marginTop).toBe(Spacing.xxs);

    const profileToggleStyle = StyleSheet.flatten(
      getByTestId("btn-toggle-body-fat-profile").props.style
    );
    expect(profileToggleStyle.borderWidth).toBe(1.5);
    expect(profileToggleStyle.borderColor).toBe(Colors.primary);

    fireEvent.press(getByTestId("input-body-fat-date"));
    const dayCellStyle = StyleSheet.flatten(
      getByTestId("body-fat-calendar-day-2026-04-15").props.style
    );
    expect(dayCellStyle.minHeight).toBe(TOUCH_TARGET.icon);
  });

  it("renders all height and circumference fields via standard TextInput (zero BottomSheetTextInput) with vertical text centering", () => {
    const imperial = render(
      <BodyFatModal
        {...buildProps({
          weightUnit: "lbs",
          hasSavedProfile: false,
          sex: "female",
        })}
      />
    );

    expect(imperial.UNSAFE_queryAllByType(BottomSheetTextInput)).toHaveLength(0);
    const imperialInputs = imperial.UNSAFE_queryAllByType(TextInput);
    expect(imperialInputs.map((node) => node.props.testID)).toEqual([
      "input-body-fat-height-feet",
      "input-body-fat-height-inches",
      "input-body-fat-neck",
      "input-body-fat-waist",
      "input-body-fat-hip",
    ]);
    for (const input of imperialInputs) {
      const style = StyleSheet.flatten(input.props.style);
      expect(style.includeFontPadding).toBe(false);
      expect(style.textAlignVertical).toBe("center");
    }

    const metric = render(
      <BodyFatModal
        {...buildProps({
          weightUnit: "kg",
          hasSavedProfile: false,
          sex: "male",
        })}
      />
    );

    expect(metric.UNSAFE_queryAllByType(BottomSheetTextInput)).toHaveLength(0);
    const metricInputs = metric.UNSAFE_queryAllByType(TextInput);
    expect(metricInputs.map((node) => node.props.testID)).toEqual([
      "input-body-fat-height-cm",
      "input-body-fat-neck",
      "input-body-fat-waist",
    ]);
    for (const input of metricInputs) {
      const style = StyleSheet.flatten(input.props.style);
      expect(style.includeFontPadding).toBe(false);
      expect(style.textAlignVertical).toBe("center");
    }
  });

  it("supports inline calendar keyboard dismissal, prev/next month navigation, future-date blocking, Today shortcut, canonical YYYY-MM-DD emission, and reset on reopen/mode change", () => {
    jest.useFakeTimers();
    jest.setSystemTime(new Date(2026, 3, 20, 12, 0, 0)); // April 20, 2026
    const dismissSpy = jest.spyOn(Keyboard, "dismiss");

    try {
      const onChangeDate = jest.fn();
      const onPressToday = jest.fn();
      const {
        getByTestId,
        queryByTestId,
        UNSAFE_queryAllByType,
        rerender,
      } = render(
        <BodyFatModal
          {...buildProps({
            dateInput: "2026-04-15",
            onChangeDate,
            onPressToday,
          })}
        />
      );

      fireEvent.press(getByTestId("input-body-fat-date"));
      expect(dismissSpy).toHaveBeenCalledTimes(1);
      expect(getByTestId("body-fat-inline-calendar")).toBeTruthy();
      expect(UNSAFE_queryAllByType(Modal)).toHaveLength(0);
      expect(getByTestId("body-fat-calendar-month-label").props.children).toBe(
        "April 2026"
      );

      // Future date (April 21, 2026) is blocked
      const futureDay = getByTestId("body-fat-calendar-day-2026-04-21");
      expect(futureDay.props.accessibilityState).toMatchObject({
        disabled: true,
      });
      fireEvent.press(futureDay);
      expect(onChangeDate).not.toHaveBeenCalled();

      // Navigate prev/next months
      fireEvent.press(getByTestId("body-fat-calendar-prev-month"));
      expect(getByTestId("body-fat-calendar-month-label").props.children).toBe(
        "March 2026"
      );
      fireEvent.press(getByTestId("body-fat-calendar-next-month"));
      expect(getByTestId("body-fat-calendar-month-label").props.children).toBe(
        "April 2026"
      );

      // Today shortcut triggers callback
      fireEvent.press(getByTestId("btn-body-fat-today"));
      expect(onPressToday).toHaveBeenCalledTimes(1);

      // Select valid past date emits canonical YYYY-MM-DD and collapses calendar
      fireEvent.press(getByTestId("body-fat-calendar-day-2026-04-10"));
      expect(onChangeDate).toHaveBeenCalledWith("2026-04-10");
      expect(queryByTestId("body-fat-inline-calendar")).toBeNull();

      // Reopen calendar then switch mode -> collapses cleanly
      fireEvent.press(getByTestId("input-body-fat-date"));
      expect(getByTestId("body-fat-inline-calendar")).toBeTruthy();
      rerender(
        <BodyFatModal
          {...buildProps({
            mode: "edit",
            dateInput: "2026-04-10",
            onChangeDate,
            onPressToday,
          })}
        />
      );
      expect(queryByTestId("body-fat-inline-calendar")).toBeNull();
    } finally {
      dismissSpy.mockRestore();
      jest.useRealTimers();
    }
  });

  it("auto-scrolls obscured measurement fields above keyboardTopY on keyboard open and focus transition without adding bottom whitespace", () => {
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

      const waistField = {
        measureInWindow: jest.fn(
          (cb: (x: number, y: number, w: number, h: number) => void) => {
            // bottom = 590 + 48 = 638; keyboardTopY = 544; extra = 24 -> offset = 118
            cb(200, 590, 160, 48);
          }
        ),
      };
      const hipField = {
        measureInWindow: jest.fn(
          (cb: (x: number, y: number, w: number, h: number) => void) => {
            // bottom = 630 + 48 = 678; keyboardTopY = 544; extra = 24; currentOffset = 50 -> offset = 208
            cb(16, 630, 358, 48);
          }
        ),
      };

      let focusedField = waistField;
      TextInput.State.currentlyFocusedInput = jest.fn(
        () => focusedField
      ) as unknown as typeof TextInput.State.currentlyFocusedInput;

      const { getByTestId } = render(
        <RootKeyboardViewport>
          <BodyFatModal {...buildProps({ sex: "female" })} />
        </RootKeyboardViewport>
      );

      expect(
        StyleSheet.flatten(
          getByTestId("body-fat-modal").props.contentContainerStyle
        ).paddingBottom
      ).toBe(34 + Spacing.md);

      // Keyboard opens -> drops insets.bottom and scrolls waist into view
      act(() => {
        (listeners.keyboardWillShow ?? []).forEach((cb) =>
          cb({ endCoordinates: { height: 300, screenY: 544 } })
        );
      });
      expect(
        StyleSheet.flatten(
          getByTestId("body-fat-modal").props.contentContainerStyle
        ).paddingBottom
      ).toBe(Spacing.md);

      act(() => {
        Array.from(pendingRafs.values()).forEach((cb) => cb(Date.now()));
        pendingRafs.clear();
      });
      expect(scrollToSpy).toHaveBeenCalledWith({ y: 118, animated: true });

      // Focus transitions to hip input while keyboard stays open
      scrollToSpy.mockClear();
      fireEvent.scroll(getByTestId("body-fat-modal"), {
        nativeEvent: { contentOffset: { x: 0, y: 50 } },
      });
      focusedField = hipField;
      fireEvent(getByTestId("input-body-fat-hip"), "focus");
      act(() => {
        Array.from(pendingRafs.values()).forEach((cb) => cb(Date.now()));
        pendingRafs.clear();
      });
      expect(scrollToSpy).toHaveBeenCalledWith({ y: 208, animated: true });

      // Keyboard hides -> restores resting safe-area bottom padding
      act(() => {
        (listeners.keyboardWillHide ?? []).forEach((cb) =>
          cb({ endCoordinates: { height: 0, screenY: 844 } })
        );
      });
      expect(
        StyleSheet.flatten(
          getByTestId("body-fat-modal").props.contentContainerStyle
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
