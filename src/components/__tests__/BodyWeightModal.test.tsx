import React from "react";
import {
  BackHandler,
  Dimensions,
  Keyboard,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  TextInput,
} from "react-native";
import {
  BottomSheetScrollView,
  BottomSheetTextInput,
} from "@gorhom/bottom-sheet";
import { act, render, fireEvent, within } from "@testing-library/react-native";
import Colors from "../../constants/Colors";
import FontSize, { VERTICAL_CENTER_TEXT_STYLE } from "../../constants/FontSize";
import Spacing, { RADIUS, TOUCH_TARGET } from "../../constants/Spacing";
import { BodyWeightModal } from "../BodyWeightModal";
import { RootKeyboardViewport } from "../RootKeyboardViewport";

describe("BodyWeightModal", () => {
  const baseProps = {
    visible: true,
    mode: "create" as const,
    weightUnit: "lbs" as const,
    weightInput: "180",
    dateInput: "2026-06-10",
    error: null,
    isSaving: false,
    onChangeWeight: jest.fn(),
    onChangeDate: jest.fn(),
    onPressToday: jest.fn(),
    onSave: jest.fn(),
    onClose: jest.fn(),
  };

  beforeEach(() => {
    jest.useFakeTimers();
    jest.setSystemTime(new Date(2026, 5, 15, 12, 0, 0)); // June 15, 2026
    jest.clearAllMocks();
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it("renders no sheet content when visible is false", () => {
    const { queryByTestId } = render(
      <BodyWeightModal {...baseProps} visible={false} />
    );
    expect(queryByTestId("body-weight-modal")).toBeNull();
  });

  it("renders inside BottomSheetFrame (scrollable) + BottomSheetScrollView with zero native Modal wrappers, matching BodyFatModal anatomy and standard TextInput", () => {
    const {
      getByTestId,
      getByText,
      queryByText,
      queryByTestId,
      getByRole,
      UNSAFE_queryAllByType,
    } = render(<BodyWeightModal {...baseProps} />);

    // Zero native <Modal> wrappers and hosted inside BottomSheetFrame + BottomSheetScrollView
    expect(UNSAFE_queryAllByType(Modal)).toHaveLength(0);
    expect(getByTestId("bottom-sheet-modal")).toBeTruthy();
    expect(UNSAFE_queryAllByType(BottomSheetScrollView)).toHaveLength(1);
    expect(getByTestId("body-weight-modal")).toBeTruthy();

    // Header matches BodyFatModal: left-aligned FontSize.xl bold title, upper-right close button, no centered icon circle
    const header = getByRole("header");
    expect(header.props.children).toBe("Log Body Weight");
    const headerStyle = StyleSheet.flatten(header.props.style);
    expect(headerStyle.fontSize).toBe(FontSize.xl);
    expect(headerStyle.fontFamily).toBe(FontSize.fontFamily.bold);
    expect(headerStyle.textAlign).not.toBe("center");
    expect(queryByTestId("icon-scale-outline")).toBeNull();

    const closeBtn = getByTestId("body-weight-modal-close-btn");
    expect(closeBtn.props.accessibilityRole).toBe("button");
    expect(closeBtn.props.accessibilityLabel).toBe("Close");
    expect(closeBtn.props.accessibilityState).toEqual({ disabled: false });
    const closeBtnStyle = StyleSheet.flatten(closeBtn.props.style);
    expect(closeBtnStyle.width).toBe(TOUCH_TARGET.icon);
    expect(closeBtnStyle.height).toBe(TOUCH_TARGET.icon);
    expect(closeBtnStyle.marginRight).toBe(-10);

    // No Cancel button
    expect(queryByText("Cancel")).toBeNull();
    expect(queryByTestId("btn-cancel-body-weight")).toBeNull();

    // Weight input uses standard TextInput (zero BottomSheetTextInput) with RADIUS.md and vertical text centering
    expect(UNSAFE_queryAllByType(BottomSheetTextInput)).toHaveLength(0);
    const textInputs = UNSAFE_queryAllByType(TextInput);
    expect(textInputs.map((node) => node.props.testID)).toEqual([
      "input-body-weight",
    ]);
    const weightInput = getByTestId("input-body-weight");
    const weightInputStyle = StyleSheet.flatten(weightInput.props.style);
    expect(weightInputStyle.borderRadius).toBe(RADIUS.md);
    expect(weightInputStyle.includeFontPadding).toBe(
      VERTICAL_CENTER_TEXT_STYLE.includeFontPadding
    );
    expect(weightInputStyle.textAlignVertical).toBe(
      VERTICAL_CENTER_TEXT_STYLE.textAlignVertical
    );
    expect(getByText("Weight (lbs)")).toBeTruthy();
    fireEvent.changeText(weightInput, "182.5");
    expect(baseProps.onChangeWeight).toHaveBeenCalledWith("182.5");

    // Date field is a tappable button with RADIUS.md (16px), not a manual text input
    const dateField = getByTestId("input-body-weight-date");
    expect(dateField.props.accessibilityRole).toBe("button");
    expect(StyleSheet.flatten(dateField.props.style).borderRadius).toBe(
      RADIUS.md
    );
    expect(getByText("06-10-2026")).toBeTruthy();
    expect(queryByTestId("body-weight-inline-calendar")).toBeNull();

    fireEvent.press(getByTestId("btn-body-weight-today"));
    expect(baseProps.onPressToday).toHaveBeenCalledTimes(1);

    // Full-width Save CTA uses standardized positive primary styling (solid brand blue, white bold vertically-centered text)
    const saveContainer = getByTestId("body-weight-save-container");
    expect(StyleSheet.flatten(saveContainer.props.style).width).toBe("100%");
    const saveBtn = getByTestId("btn-save-body-weight");
    const saveSurfaceStyle = StyleSheet.flatten(
      within(saveBtn).getByTestId("primary-button-surface").props.style
    );
    expect(saveSurfaceStyle.backgroundColor).toBe(Colors.primary);
    expect(saveSurfaceStyle.borderRadius).toBe(RADIUS.md);
    expect(saveSurfaceStyle.minHeight).toBe(TOUCH_TARGET.cta);

    const saveLabel = getByText("Save Weight");
    const saveLabelStyle = StyleSheet.flatten(saveLabel.props.style);
    expect(saveLabelStyle.color).toBe(Colors.white);
    expect(saveLabelStyle.fontFamily).toBe(FontSize.fontFamily.bold);
    expect(saveLabelStyle.includeFontPadding).toBe(
      VERTICAL_CENTER_TEXT_STYLE.includeFontPadding
    );
    expect(saveLabelStyle.textAlignVertical).toBe(
      VERTICAL_CENTER_TEXT_STYLE.textAlignVertical
    );
    fireEvent.press(saveBtn);
    expect(baseProps.onSave).toHaveBeenCalledTimes(1);

    // Dismiss via upper-right X
    fireEvent.press(closeBtn);
    expect(baseProps.onClose).toHaveBeenCalledTimes(1);
  });

  it("respects metric kg weightUnit preference in label and accessibilityLabel", () => {
    const { getByText, getByTestId } = render(
      <BodyWeightModal {...baseProps} weightUnit="kg" />
    );

    expect(getByText("Weight (kg)")).toBeTruthy();
    expect(getByTestId("input-body-weight").props.accessibilityLabel).toBe(
      "Weight (kg)"
    );
  });

  it("dismisses cleanly via backdrop tap and Android hardware back button", () => {
    const backListeners: (() => boolean | null | undefined)[] = [];
    const backSpy = jest
      .spyOn(BackHandler, "addEventListener")
      .mockImplementation((_event, handler) => {
        backListeners.push(handler);
        return {
          remove: () => {
            const idx = backListeners.indexOf(handler);
            if (idx >= 0) backListeners.splice(idx, 1);
          },
        } as ReturnType<typeof BackHandler.addEventListener>;
      });

    try {
      const onClose = jest.fn();
      const { getByTestId } = render(
        <BodyWeightModal {...baseProps} onClose={onClose} />
      );

      fireEvent.press(getByTestId("bottom-sheet-backdrop"));
      expect(onClose).toHaveBeenCalledTimes(1);

      expect(backListeners.length).toBeGreaterThan(0);
      act(() => {
        backListeners[backListeners.length - 1]();
      });
      expect(onClose).toHaveBeenCalledTimes(2);
    } finally {
      backSpy.mockRestore();
    }
  });

  it("toggles an embedded inline calendar inside the sheet with zero native popups, dismisses keyboard, supports prev/next month navigation, blocks future dates, and emits canonical YYYY-MM-DD", () => {
    const dismissSpy = jest.spyOn(Keyboard, "dismiss");

    try {
      const { UNSAFE_queryAllByType, getByTestId, queryByTestId } = render(
        <BodyWeightModal {...baseProps} dateInput="2026-06-15" />
      );

      // Open inline calendar
      fireEvent.press(getByTestId("input-body-weight-date"));
      expect(dismissSpy).toHaveBeenCalledTimes(1);
      expect(getByTestId("body-weight-inline-calendar")).toBeTruthy();
      expect(UNSAFE_queryAllByType(Modal)).toHaveLength(0);
      expect(getByTestId("calendar-month-label").props.children).toBe(
        "June 2026"
      );

      // Future date (June 16, 2026) is disabled and cannot be selected
      const futureDay = getByTestId("calendar-day-2026-06-16");
      expect(futureDay.props.accessibilityState).toMatchObject({
        disabled: true,
      });
      fireEvent.press(futureDay);
      expect(baseProps.onChangeDate).not.toHaveBeenCalled();

      // Verify calendar nav buttons and day cells meet 44px touch targets without fixed height
      const prevBtnStyle = StyleSheet.flatten(
        getByTestId("calendar-prev-month").props.style
      );
      const nextBtnStyle = StyleSheet.flatten(
        getByTestId("calendar-next-month").props.style
      );
      expect(prevBtnStyle.width).toBeGreaterThanOrEqual(TOUCH_TARGET.icon);
      expect(prevBtnStyle.height).toBeGreaterThanOrEqual(TOUCH_TARGET.icon);
      expect(nextBtnStyle.width).toBeGreaterThanOrEqual(TOUCH_TARGET.icon);
      expect(nextBtnStyle.height).toBeGreaterThanOrEqual(TOUCH_TARGET.icon);

      const dayCellStyle = StyleSheet.flatten(
        getByTestId("calendar-day-2026-06-15").props.style
      );
      expect(dayCellStyle.height).toBeUndefined();
      expect(dayCellStyle.minHeight).toBe(TOUCH_TARGET.icon);

      // Navigate backward to May 2026
      fireEvent.press(getByTestId("calendar-prev-month"));
      expect(getByTestId("calendar-month-label").props.children).toBe(
        "May 2026"
      );
      expect(getByTestId("calendar-day-2026-05-20")).toBeTruthy();

      // Navigate forward back to June 2026
      fireEvent.press(getByTestId("calendar-next-month"));
      expect(getByTestId("calendar-month-label").props.children).toBe(
        "June 2026"
      );

      // Navigate forward into July 2026 -> all days are in the future and disabled
      fireEvent.press(getByTestId("calendar-next-month"));
      expect(getByTestId("calendar-month-label").props.children).toBe(
        "July 2026"
      );
      const julyFirst = getByTestId("calendar-day-2026-07-01");
      expect(julyFirst.props.accessibilityState).toMatchObject({
        disabled: true,
      });
      fireEvent.press(julyFirst);
      expect(baseProps.onChangeDate).not.toHaveBeenCalled();

      // Navigate back to June 2026 and select a valid past day (June 8, 2026)
      fireEvent.press(getByTestId("calendar-prev-month"));
      fireEvent.press(getByTestId("calendar-day-2026-06-08"));
      expect(baseProps.onChangeDate).toHaveBeenCalledWith("2026-06-08");
      // Calendar collapses after selecting a day
      expect(queryByTestId("body-weight-inline-calendar")).toBeNull();
    } finally {
      dismissSpy.mockRestore();
    }
  });

  it("opens edit mode calendar to the saved entry month, displays Update CTA and validation error, and resets calendar state when reopened or mode changes", () => {
    const { getByRole, getByText, getByTestId, queryByTestId, rerender } =
      render(
        <BodyWeightModal
          {...baseProps}
          mode="edit"
          dateInput="2026-03-14"
          error="Select a valid date."
        />
      );

    expect(getByRole("header").props.children).toBe("Edit Body Weight");
    expect(getByText("Update Weight")).toBeTruthy();
    expect(getByText("03-14-2026")).toBeTruthy();
    expect(getByTestId("body-weight-form-error").props.children).toBe(
      "Select a valid date."
    );

    // Expanding calendar shows March 2026 with March 14 selected
    fireEvent.press(getByTestId("input-body-weight-date"));
    expect(getByTestId("calendar-month-label").props.children).toBe(
      "March 2026"
    );
    expect(
      getByTestId("calendar-day-2026-03-14").props.accessibilityState
    ).toMatchObject({ selected: true, disabled: false });

    // Switching mode collapses calendar cleanly
    rerender(
      <BodyWeightModal
        {...baseProps}
        mode="create"
        dateInput="2026-06-15"
      />
    );
    expect(queryByTestId("body-weight-inline-calendar")).toBeNull();

    // Open again, close sheet, reopen -> calendar stays collapsed
    fireEvent.press(getByTestId("input-body-weight-date"));
    expect(getByTestId("body-weight-inline-calendar")).toBeTruthy();
    rerender(
      <BodyWeightModal
        {...baseProps}
        visible={false}
        mode="create"
        dateInput="2026-06-15"
      />
    );
    rerender(
      <BodyWeightModal
        {...baseProps}
        visible={true}
        mode="create"
        dateInput="2026-06-15"
      />
    );
    expect(queryByTestId("body-weight-inline-calendar")).toBeNull();
  });

  it("omits bottom safe-area inset scroll padding while the soft keyboard is visible inside RootKeyboardViewport and restores it on hide", () => {
    const originalOS = Platform.OS;
    const listeners: Record<string, ((e: any) => void)[]> = {};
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

    try {
      Object.defineProperty(Platform, "OS", {
        configurable: true,
        value: "ios",
      });
      const { getByTestId } = render(
        <RootKeyboardViewport testID="root-kv-body-weight">
          <BodyWeightModal {...baseProps} />
        </RootKeyboardViewport>
      );

      // Keyboard closed -> includes safe-area bottom inset (34) + Spacing.md (16) = 50
      const initialPadding = StyleSheet.flatten(
        getByTestId("body-weight-modal").props.contentContainerStyle
      );
      expect(initialPadding.paddingBottom).toBe(34 + Spacing.md);

      // Keyboard open -> omits insets.bottom, leaving only Spacing.md (16)
      act(() => {
        (listeners.keyboardWillShow ?? []).forEach((cb) =>
          cb({ endCoordinates: { height: 290, screenY: 554 } })
        );
      });
      const openPadding = StyleSheet.flatten(
        getByTestId("body-weight-modal").props.contentContainerStyle
      );
      expect(openPadding.paddingBottom).toBe(Spacing.md);

      // Keyboard hidden -> restores safe-area bottom inset + Spacing.md
      act(() => {
        (listeners.keyboardWillHide ?? []).forEach((cb) =>
          cb({ endCoordinates: { height: 0, screenY: 844 } })
        );
      });
      const restoredPadding = StyleSheet.flatten(
        getByTestId("body-weight-modal").props.contentContainerStyle
      );
      expect(restoredPadding.paddingBottom).toBe(34 + Spacing.md);
    } finally {
      Object.defineProperty(Platform, "OS", {
        configurable: true,
        value: originalOS,
      });
      addListenerSpy.mockRestore();
    }
  });

  it("auto-scrolls the weight input into view when it falls below keyboardTopY", () => {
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

      const weightField = {
        measureInWindow: jest.fn(
          (cb: (x: number, y: number, w: number, h: number) => void) => {
            // bottom = 580 + 48 = 628; keyboardTopY = 554; extra = 24 -> offset = 98
            cb(16, 580, 358, 48);
          }
        ),
      };
      TextInput.State.currentlyFocusedInput = jest.fn(
        () => weightField
      ) as unknown as typeof TextInput.State.currentlyFocusedInput;

      const { getByTestId } = render(
        <RootKeyboardViewport>
          <BodyWeightModal {...baseProps} />
        </RootKeyboardViewport>
      );

      act(() => {
        (listeners.keyboardWillShow ?? []).forEach((cb) =>
          cb({ endCoordinates: { height: 290, screenY: 554 } })
        );
      });
      act(() => {
        Array.from(pendingRafs.values()).forEach((cb) => cb(Date.now()));
        pendingRafs.clear();
      });
      expect(scrollToSpy).toHaveBeenCalledWith({ y: 98, animated: true });

      // Re-focusing after manual scroll triggers auto-scroll from updated offset
      scrollToSpy.mockClear();
      fireEvent.scroll(getByTestId("body-weight-modal"), {
        nativeEvent: { contentOffset: { x: 0, y: 12 } },
      });
      fireEvent(getByTestId("input-body-weight"), "focus");
      act(() => {
        Array.from(pendingRafs.values()).forEach((cb) => cb(Date.now()));
        pendingRafs.clear();
      });
      expect(scrollToSpy).toHaveBeenCalledWith({ y: 110, animated: true });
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
