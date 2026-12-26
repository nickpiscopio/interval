import React from "react";
import { Animated, Keyboard, Modal, Platform, StyleSheet } from "react-native";
import { act, render, fireEvent, within } from "@testing-library/react-native";
import Colors from "../../constants/Colors";
import FontSize, { VERTICAL_CENTER_TEXT_STYLE } from "../../constants/FontSize";
import { RADIUS, TOUCH_TARGET } from "../../constants/Spacing";
import { ALERT_MODAL_ANIMATION } from "../../hooks/useAnimatedAlertModal";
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

  it("renders nothing when visible is false", () => {
    const { queryByTestId } = render(
      <BodyWeightModal {...baseProps} visible={false} />
    );
    expect(queryByTestId("body-weight-modal")).toBeNull();
  });

  it("renders create mode with upper-right close button, RADIUS.md inputs, tappable date field, Today shortcut, single full-width Save CTA, and no Cancel button", () => {
    const { getByTestId, getByText, queryByText, queryByTestId, getByRole } =
      render(<BodyWeightModal {...baseProps} />);

    expect(getByTestId("body-weight-modal")).toBeTruthy();
    expect(getByRole("header").props.children).toBe("Log Body Weight");

    const closeBtn = getByTestId("body-weight-modal-close-btn");
    expect(closeBtn.props.accessibilityRole).toBe("button");
    expect(closeBtn.props.accessibilityLabel).toBe("Close");
    expect(StyleSheet.flatten(closeBtn.props.style).width).toBeGreaterThanOrEqual(44);
    expect(StyleSheet.flatten(closeBtn.props.style).height).toBeGreaterThanOrEqual(44);

    // No Cancel button
    expect(queryByText("Cancel")).toBeNull();
    expect(queryByTestId("btn-cancel-body-weight")).toBeNull();

    // Weight input uses RADIUS.md (16px)
    const weightInput = getByTestId("input-body-weight");
    expect(StyleSheet.flatten(weightInput.props.style).borderRadius).toBe(
      RADIUS.md
    );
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

  it("toggles an embedded inline calendar inside the modal with zero stacked native popups, supports prev/next month navigation, blocks future dates, and emits canonical YYYY-MM-DD", () => {
    const { UNSAFE_getAllByType, getByTestId, queryByTestId } = render(
      <BodyWeightModal {...baseProps} dateInput="2026-06-15" />
    );

    // Open inline calendar
    fireEvent.press(getByTestId("input-body-weight-date"));
    expect(getByTestId("body-weight-inline-calendar")).toBeTruthy();
    // Single modal only (no stacked Modal popups)
    expect(UNSAFE_getAllByType(Modal)).toHaveLength(1);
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

    // Verify calendar nav buttons meet 44px icon touch target and day cells avoid fixed height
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
    expect(dayCellStyle.minHeight).toBeGreaterThanOrEqual(36);

    // Navigate backward to May 2026
    fireEvent.press(getByTestId("calendar-prev-month"));
    expect(getByTestId("calendar-month-label").props.children).toBe("May 2026");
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
  });

  it("opens edit mode calendar to the saved entry month and displays Update CTA and validation error", () => {
    const { getByRole, getByText, getByTestId } = render(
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
  });

  it("applies modal keyboard viewport padding on both iOS and Android and restores on hide", () => {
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
      // iOS
      Object.defineProperty(Platform, "OS", { configurable: true, value: "ios" });
      const iosView = render(<BodyWeightModal {...baseProps} />);
      act(() => {
        (listeners.keyboardWillShow ?? []).forEach((cb) =>
          cb({ endCoordinates: { height: 290, screenY: 554 } })
        );
      });
      expect(
        StyleSheet.flatten(iosView.getByTestId("body-weight-modal").props.style)
      ).toMatchObject({ paddingBottom: 290 });
      act(() => {
        (listeners.keyboardWillHide ?? []).forEach((cb) =>
          cb({ endCoordinates: { height: 0, screenY: 844 } })
        );
      });
      expect(
        StyleSheet.flatten(iosView.getByTestId("body-weight-modal").props.style)
          .paddingBottom ?? 0
      ).toBe(0);
      iosView.unmount();

      // Android modal still adjusts so centered card stays above keyboard
      Object.defineProperty(Platform, "OS", {
        configurable: true,
        value: "android",
      });
      const androidView = render(<BodyWeightModal {...baseProps} />);
      act(() => {
        (listeners.keyboardDidShow ?? []).forEach((cb) =>
          cb({ endCoordinates: { height: 270, screenY: 574 } })
        );
      });
      expect(
        StyleSheet.flatten(
          androidView.getByTestId("body-weight-modal").props.style
        )
      ).toMatchObject({ paddingBottom: 270 });
      act(() => {
        (listeners.keyboardDidHide ?? []).forEach((cb) =>
          cb({ endCoordinates: { height: 0, screenY: 844 } })
        );
      });
      expect(
        StyleSheet.flatten(
          androidView.getByTestId("body-weight-modal").props.style
        ).paddingBottom ?? 0
      ).toBe(0);
      androidView.unmount();
    } finally {
      Object.defineProperty(Platform, "OS", {
        configurable: true,
        value: originalOS,
      });
      addListenerSpy.mockRestore();
    }
  });

  it("clears the keyboard independently inside RootKeyboardViewport without being suppressed by isRootManaged", () => {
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
      // iOS: RootKeyboardViewport and native <Modal> KeyboardViewport both clear the keyboard
      Object.defineProperty(Platform, "OS", { configurable: true, value: "ios" });
      const iosView = render(
        <RootKeyboardViewport testID="root-kv-body-weight-ios">
          <BodyWeightModal {...baseProps} />
        </RootKeyboardViewport>
      );
      act(() => {
        (listeners.keyboardWillShow ?? []).forEach((cb) =>
          cb({ endCoordinates: { height: 290, screenY: 554 } })
        );
      });
      expect(
        StyleSheet.flatten(
          iosView.getByTestId("root-kv-body-weight-ios").props.style
        )
      ).toMatchObject({ paddingBottom: 290 });
      expect(
        StyleSheet.flatten(iosView.getByTestId("body-weight-modal").props.style)
      ).toMatchObject({ paddingBottom: 290 });
      act(() => {
        (listeners.keyboardWillHide ?? []).forEach((cb) =>
          cb({ endCoordinates: { height: 0, screenY: 844 } })
        );
      });
      expect(
        StyleSheet.flatten(
          iosView.getByTestId("root-kv-body-weight-ios").props.style
        ).paddingBottom ?? 0
      ).toBe(0);
      expect(
        StyleSheet.flatten(iosView.getByTestId("body-weight-modal").props.style)
          .paddingBottom ?? 0
      ).toBe(0);
      iosView.unmount();

      // Android: RootKeyboardViewport subtracts bottom inset (34), while native <Modal> clears full keyboard height
      Object.defineProperty(Platform, "OS", {
        configurable: true,
        value: "android",
      });
      const androidView = render(
        <RootKeyboardViewport testID="root-kv-body-weight-android">
          <BodyWeightModal {...baseProps} />
        </RootKeyboardViewport>
      );
      act(() => {
        (listeners.keyboardDidShow ?? []).forEach((cb) =>
          cb({ endCoordinates: { height: 270, screenY: 574 } })
        );
      });
      expect(
        StyleSheet.flatten(
          androidView.getByTestId("root-kv-body-weight-android").props.style
        )
      ).toMatchObject({ paddingBottom: 236 });
      expect(
        StyleSheet.flatten(
          androidView.getByTestId("body-weight-modal").props.style
        )
      ).toMatchObject({ paddingBottom: 270 });
      act(() => {
        (listeners.keyboardDidHide ?? []).forEach((cb) =>
          cb({ endCoordinates: { height: 0, screenY: 844 } })
        );
      });
      expect(
        StyleSheet.flatten(
          androidView.getByTestId("root-kv-body-weight-android").props.style
        ).paddingBottom ?? 0
      ).toBe(0);
      expect(
        StyleSheet.flatten(
          androidView.getByTestId("body-weight-modal").props.style
        ).paddingBottom ?? 0
      ).toBe(0);
      androidView.unmount();
    } finally {
      Object.defineProperty(Platform, "OS", {
        configurable: true,
        value: originalOS,
      });
      addListenerSpy.mockRestore();
    }
  });

  it("uses the shared snappy alert entrance and 100ms exit animation instead of native fade", () => {
    const springSpy = jest.spyOn(Animated, "spring");
    const timingSpy = jest.spyOn(Animated, "timing");

    try {
      const { UNSAFE_getByType, getByTestId, queryByTestId, rerender } = render(
        <BodyWeightModal {...baseProps} visible={true} />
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

      // Dismiss -> remains mounted while 100ms exit animation runs
      rerender(<BodyWeightModal {...baseProps} visible={false} />);
      expect(getByTestId("body-weight-modal")).toBeTruthy();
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
      expect(queryByTestId("body-weight-modal")).toBeNull();
    } finally {
      springSpy.mockRestore();
      timingSpy.mockRestore();
    }
  });
});
