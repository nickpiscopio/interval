import React from "react";
import { Animated, Modal, StyleSheet, TouchableOpacity, Text } from "react-native";
import { render, fireEvent, act } from "@testing-library/react-native";
import * as Haptics from "expo-haptics";
import { CustomAlertModal } from "../CustomAlertModal";
import { AlertProvider, useAlert } from "../../context/AlertContext";
import Colors from "../../constants/Colors";
import Spacing, { RADIUS, TOUCH_TARGET } from "../../constants/Spacing";
import { VERTICAL_CENTER_TEXT_STYLE } from "../../constants/FontSize";
import { ALERT_MODAL_ANIMATION } from "../../hooks/useAnimatedAlertModal";

const ReactNative = require("react-native");
const SafeAreaContext = require("react-native-safe-area-context");

describe("CustomAlertModal Component", () => {
  it("renders nothing when options is null or visible is false", () => {
    const { queryByText } = render(
      <CustomAlertModal visible={false} options={null} onDismiss={jest.fn()} />
    );
    expect(queryByText("Alert Title")).toBeNull();
  });

  it("renders alert modal with title, message, and buttons", () => {
    const onCancel = jest.fn();
    const onConfirm = jest.fn();
    const onDismiss = jest.fn();

    const { getByText } = render(
      <CustomAlertModal
        visible={true}
        options={{
          title: "Delete Workout?",
          message: "This action cannot be undone.",
          icon: "trash",
          buttons: [
            { text: "Cancel", style: "cancel", onPress: onCancel },
            { text: "Delete", style: "destructive", onPress: onConfirm },
          ],
        }}
        onDismiss={onDismiss}
      />
    );

    expect(getByText("Delete Workout?")).toBeTruthy();
    expect(getByText("This action cannot be undone.")).toBeTruthy();

    const cancelButton = getByText("Cancel");
    fireEvent.press(cancelButton);
    expect(onCancel).toHaveBeenCalled();
    expect(onDismiss).toHaveBeenCalled();

    const deleteButton = getByText("Delete");
    fireEvent.press(deleteButton);
    expect(onConfirm).toHaveBeenCalled();
  });

  it("handles backdrop press when cancelable is true and false", () => {
    const onCancel = jest.fn();
    const onDismiss = jest.fn();

    const { getByTestId } = render(
      <CustomAlertModal
        visible={true}
        options={{
          title: "Dismissible Alert",
          cancelable: true,
          buttons: [{ text: "Cancel", style: "cancel", onPress: onCancel }],
        }}
        onDismiss={onDismiss}
      />
    );

    // Press backdrop
    const backdrop = getByTestId("custom-alert-backdrop");
    fireEvent.press(backdrop);
    expect(onCancel).toHaveBeenCalled();
    expect(onDismiss).toHaveBeenCalled();
  });

  it("renders single default OK button when no buttons provided", () => {
    const onDismiss = jest.fn();
    const { getByText } = render(
      <CustomAlertModal
        visible={true}
        options={{
          title: "Notice",
          message: "Saved successfully.",
          icon: "success",
        }}
        onDismiss={onDismiss}
      />
    );

    expect(getByText("Notice")).toBeTruthy();
    const okButton = getByText("OK");
    fireEvent.press(okButton);
    expect(onDismiss).toHaveBeenCalled();
  });

  it("renders all icon variations correctly", () => {
    const icons = ["warning", "error", "info", "help", "trash", "success"] as const;
    for (const icon of icons) {
      const { getByText } = render(
        <CustomAlertModal
          visible={true}
          options={{
            title: `Title ${icon}`,
            icon,
          }}
          onDismiss={jest.fn()}
        />
      );
      expect(getByText(`Title ${icon}`)).toBeTruthy();
    }
  });

  it("configures Modal with statusBarTranslucent and navigationBarTranslucent and renders a full-bleed sibling backdrop behind the card", () => {
    const onDismiss = jest.fn();
    const { UNSAFE_getByType, getByTestId } = render(
      <CustomAlertModal
        visible={true}
        options={{
          title: "Non-cancelable Alert",
          message: "Please choose an option.",
          cancelable: false,
        }}
        onDismiss={onDismiss}
      />
    );

    const modal = UNSAFE_getByType(Modal);
    expect(modal.props.statusBarTranslucent).toBe(true);
    expect(modal.props.navigationBarTranslucent).toBe(true);

    const backdrop = getByTestId("custom-alert-backdrop");
    const backdropStyle = StyleSheet.flatten(backdrop.props.style);
    expect(backdropStyle.position).toBe("absolute");
    expect(backdropStyle.top).toBe(0);
    expect(backdropStyle.right).toBe(0);
    expect(backdropStyle.bottom).toBe(0);
    expect(backdropStyle.left).toBe(0);
    expect(backdropStyle.backgroundColor).toBe(Colors.surface.overlay);

    // Backdrop must be a sibling behind the card, not wrapping the card
    const card = getByTestId("custom-alert-card");
    let ancestor = card.parent;
    while (ancestor) {
      expect(ancestor).not.toBe(backdrop);
      ancestor = ancestor.parent;
    }

    // When cancelable is false, pressing backdrop does not dismiss
    fireEvent.press(backdrop);
    expect(onDismiss).not.toHaveBeenCalled();
  });

  it("enforces horizontal margins of at least Spacing.lg, 340px maxWidth, and 85% safe-area maxHeight without fixed height in portrait", () => {
    const dimSpy = jest.spyOn(ReactNative, "useWindowDimensions").mockReturnValue({
      width: 360,
      height: 640,
      scale: 2,
      fontScale: 1,
    });
    const insetsSpy = jest.spyOn(SafeAreaContext, "useSafeAreaInsets").mockReturnValue({
      top: 24,
      bottom: 16,
      left: 0,
      right: 0,
    });

    try {
      const { getByTestId, rerender } = render(
        <CustomAlertModal
          visible={true}
          options={{
            title: "Voice Control",
            message: "Say pause or resume.",
          }}
          onDismiss={jest.fn()}
        />
      );

      const containerStyle = StyleSheet.flatten(
        getByTestId("custom-alert-card-container").props.style
      );
      expect(containerStyle.paddingLeft).toBe(Spacing.lg);
      expect(containerStyle.paddingRight).toBe(Spacing.lg);
      expect(containerStyle.paddingTop).toBe(24);
      expect(containerStyle.paddingBottom).toBe(16);

      const cardStyle = StyleSheet.flatten(getByTestId("custom-alert-card").props.style);
      expect(cardStyle.width).toBe(360 - Spacing.lg * 2);
      expect(cardStyle.maxWidth).toBe(340);
      expect(cardStyle.maxHeight).toBeCloseTo((640 - 24 - 16) * 0.85, 5);
      expect(cardStyle.height).toBeUndefined();

      // On wider portrait screen, width is capped at 340px
      dimSpy.mockReturnValue({ width: 430, height: 932, scale: 3, fontScale: 1 });
      insetsSpy.mockReturnValue({ top: 59, bottom: 34, left: 0, right: 0 });
      rerender(
        <CustomAlertModal
          visible={true}
          options={{
            title: "Voice Control",
            message: "Say pause or resume.",
          }}
          onDismiss={jest.fn()}
        />
      );

      const wideCardStyle = StyleSheet.flatten(getByTestId("custom-alert-card").props.style);
      expect(wideCardStyle.width).toBe(340);
      expect(wideCardStyle.maxWidth).toBe(340);
      expect(wideCardStyle.maxHeight).toBeCloseTo((932 - 59 - 34) * 0.85, 5);
      expect(wideCardStyle.height).toBeUndefined();
    } finally {
      dimSpy.mockRestore();
      insetsSpy.mockRestore();
    }
  });

  it("respects landscape horizontal and vertical safe-area insets plus Spacing.lg margins", () => {
    const dimSpy = jest.spyOn(ReactNative, "useWindowDimensions").mockReturnValue({
      width: 420,
      height: 320,
      scale: 2,
      fontScale: 1,
    });
    const insetsSpy = jest.spyOn(SafeAreaContext, "useSafeAreaInsets").mockReturnValue({
      top: 0,
      bottom: 21,
      left: 44,
      right: 44,
    });

    try {
      const { getByTestId } = render(
        <CustomAlertModal
          visible={true}
          options={{
            title: "Landscape Alert",
            message: "Long message content.",
          }}
          onDismiss={jest.fn()}
        />
      );

      const containerStyle = StyleSheet.flatten(
        getByTestId("custom-alert-card-container").props.style
      );
      expect(containerStyle.paddingLeft).toBe(44 + Spacing.lg);
      expect(containerStyle.paddingRight).toBe(44 + Spacing.lg);
      expect(containerStyle.paddingTop).toBe(0);
      expect(containerStyle.paddingBottom).toBe(21);

      const cardStyle = StyleSheet.flatten(getByTestId("custom-alert-card").props.style);
      expect(cardStyle.width).toBe(420 - (44 + Spacing.lg) * 2);
      expect(cardStyle.maxWidth).toBe(340);
      expect(cardStyle.maxHeight).toBeCloseTo((320 - 0 - 21) * 0.85, 5);
    } finally {
      dimSpy.mockRestore();
      insetsSpy.mockRestore();
    }
  });

  it("pins header (icon and title) and action buttons outside a shrink-wrapping scrollable message ScrollView with visible scroll indicator", () => {
    const { getByTestId, getByText, queryByTestId, rerender } = render(
      <CustomAlertModal
        visible={true}
        options={{
          title: "Voice Control Commands",
          message: "Long voice control instructions that may overflow on compact screens.",
          icon: "info",
          buttons: [
            { text: "Cancel", style: "cancel" },
            { text: "Got It", style: "default" },
          ],
        }}
        onDismiss={jest.fn()}
      />
    );

    const scrollView = getByTestId("custom-alert-message-scroll");
    expect(scrollView.props.showsVerticalScrollIndicator).toBe(true);

    const scrollStyle = StyleSheet.flatten(scrollView.props.style);
    expect(scrollStyle.flexGrow).toBe(0);
    expect(scrollStyle.flexShrink).toBe(1);

    const isDescendantOf = (node: any, ancestor: any) => {
      let current = node.parent;
      while (current) {
        if (current === ancestor) return true;
        current = current.parent;
      }
      return false;
    };

    // Only message is inside the ScrollView
    expect(
      isDescendantOf(
        getByText("Long voice control instructions that may overflow on compact screens."),
        scrollView
      )
    ).toBe(true);

    // Header (icon + title) and buttons are pinned outside the ScrollView
    const header = getByTestId("custom-alert-header");
    const buttons = getByTestId("custom-alert-buttons");
    expect(isDescendantOf(getByTestId("icon-information-circle-outline"), scrollView)).toBe(false);
    expect(isDescendantOf(getByText("Voice Control Commands"), scrollView)).toBe(false);
    expect(isDescendantOf(getByText("Cancel"), scrollView)).toBe(false);
    expect(isDescendantOf(getByText("Got It"), scrollView)).toBe(false);
    expect(isDescendantOf(getByTestId("icon-information-circle-outline"), header)).toBe(true);
    expect(isDescendantOf(getByText("Voice Control Commands"), header)).toBe(true);
    expect(isDescendantOf(getByText("Cancel"), buttons)).toBe(true);
    expect(isDescendantOf(getByText("Got It"), buttons)).toBe(true);

    expect(StyleSheet.flatten(header.props.style).flexShrink).toBe(0);
    expect(StyleSheet.flatten(buttons.props.style).flexShrink).toBe(0);

    // Omitting message omits the ScrollView
    rerender(
      <CustomAlertModal
        visible={true}
        options={{
          title: "No Message Alert",
        }}
        onDismiss={jest.fn()}
      />
    );
    expect(queryByTestId("custom-alert-message-scroll")).toBeNull();
  });

  it("renders pause icon variant with pause-circle-outline", () => {
    const { getByTestId, getByText } = render(
      <CustomAlertModal
        visible={true}
        options={{
          title: "Timer Paused",
          message: "Tap Resume to continue.",
          icon: "pause",
        }}
        onDismiss={jest.fn()}
      />
    );

    expect(getByText("Timer Paused")).toBeTruthy();
    expect(getByTestId("icon-pause-circle-outline")).toBeTruthy();
  });

  it("hides upper-right close button by default and renders an accessible 44x44 X button when showCloseButton is true", () => {
    const onDismiss = jest.fn();
    const onOptionDismiss = jest.fn();
    const { queryByTestId, getByTestId, rerender } = render(
      <CustomAlertModal
        visible={true}
        options={{
          title: "Standard Alert",
          buttons: [{ text: "OK", style: "default" }],
        }}
        onDismiss={onDismiss}
      />
    );

    expect(queryByTestId("custom-alert-close-button")).toBeNull();

    rerender(
      <CustomAlertModal
        visible={true}
        options={{
          title: "Timer Paused",
          icon: "pause",
          showCloseButton: true,
          onDismiss: onOptionDismiss,
          buttons: [{ text: "Resume", style: "default" }],
        }}
        onDismiss={onDismiss}
      />
    );

    const closeBtn = getByTestId("custom-alert-close-button");
    const closeStyle = StyleSheet.flatten(closeBtn.props.style);
    expect(closeStyle.width).toBeGreaterThanOrEqual(Spacing.touchTarget.min);
    expect(closeStyle.height).toBeGreaterThanOrEqual(Spacing.touchTarget.min);
    expect(getByTestId("icon-close")).toBeTruthy();

    fireEvent.press(closeBtn);
    expect(onOptionDismiss).toHaveBeenCalledTimes(1);
    expect(onDismiss).toHaveBeenCalledTimes(1);
  });

  it("renders alert action buttons with standardized 16px (RADIUS.md) corner radius", () => {
    const { getByTestId } = render(
      <CustomAlertModal
        visible={true}
        options={{
          title: "Confirm Action",
          buttons: [
            { text: "Cancel", style: "cancel" },
            { text: "Delete", style: "destructive" },
          ],
        }}
        onDismiss={jest.fn()}
      />
    );

    const buttonsContainer = getByTestId("custom-alert-buttons");
    const actionButtons = buttonsContainer.children as any[];
    expect(actionButtons).toHaveLength(2);
    for (const button of actionButtons) {
      const style = StyleSheet.flatten(button.props.style);
      expect(style.borderRadius).toBe(16);
    }
  });

  it("renders 50/50 side-by-side positive primary (solid blue) and secondary neutral (outlined light grey) buttons with bold vertically-centered text and standard radius/touch targets", () => {
    const { getByTestId, getByText } = render(
      <CustomAlertModal
        visible={true}
        options={{
          title: "Save Changes?",
          buttons: [
            { text: "Cancel", style: "cancel" },
            { text: "Confirm", style: "default" },
          ],
        }}
        onDismiss={jest.fn()}
      />
    );

    const buttonsContainer = getByTestId("custom-alert-buttons");
    expect(StyleSheet.flatten(buttonsContainer.props.style).flexDirection).toBe("row");

    const [cancelButton, confirmButton] = buttonsContainer.children as any[];
    const cancelStyle = StyleSheet.flatten(cancelButton.props.style);
    const confirmStyle = StyleSheet.flatten(confirmButton.props.style);

    expect(cancelStyle.flex).toBe(1);
    expect(cancelStyle.borderRadius).toBe(RADIUS.md);
    expect(cancelStyle.minHeight).toBe(TOUCH_TARGET.min);
    expect(cancelStyle.backgroundColor).toBe(Colors.neutralAction.surface);
    expect(cancelStyle.borderWidth).toBe(1.5);
    expect(cancelStyle.borderColor).toBe(Colors.neutralAction.border);

    expect(confirmStyle.flex).toBe(1);
    expect(confirmStyle.borderRadius).toBe(RADIUS.md);
    expect(confirmStyle.minHeight).toBe(TOUCH_TARGET.min);
    expect(confirmStyle.backgroundColor).toBe(Colors.primary);
    expect(confirmStyle.borderWidth ?? 0).toBe(0);

    const cancelTextStyle = StyleSheet.flatten(getByText("Cancel").props.style);
    const confirmTextStyle = StyleSheet.flatten(getByText("Confirm").props.style);

    expect(cancelTextStyle.color).toBe(Colors.neutralAction.text);
    expect(cancelTextStyle.fontFamily).toBe("Poppins-Bold");
    expect(cancelTextStyle.includeFontPadding).toBe(VERTICAL_CENTER_TEXT_STYLE.includeFontPadding);
    expect(cancelTextStyle.textAlignVertical).toBe(VERTICAL_CENTER_TEXT_STYLE.textAlignVertical);

    expect(confirmTextStyle.color).toBe(Colors.white);
    expect(confirmTextStyle.fontFamily).toBe("Poppins-Bold");
    expect(confirmTextStyle.includeFontPadding).toBe(VERTICAL_CENTER_TEXT_STYLE.includeFontPadding);
    expect(confirmTextStyle.textAlignVertical).toBe(VERTICAL_CENTER_TEXT_STYLE.textAlignVertical);
  });

  it("renders negative primary (solid red, white bold text) when destructive is the primary confirmation action (paired with cancel or alone)", () => {
    const { getByTestId, getByText, rerender } = render(
      <CustomAlertModal
        visible={true}
        options={{
          title: "Delete Workout?",
          buttons: [
            { text: "Cancel", style: "cancel" },
            { text: "Delete", style: "destructive" },
          ],
        }}
        onDismiss={jest.fn()}
      />
    );

    const buttonsContainer = getByTestId("custom-alert-buttons");
    expect(StyleSheet.flatten(buttonsContainer.props.style).flexDirection).toBe("row");

    const [cancelButton, deleteButton] = buttonsContainer.children as any[];
    const cancelStyle = StyleSheet.flatten(cancelButton.props.style);
    const deleteStyle = StyleSheet.flatten(deleteButton.props.style);
    const deleteTextStyle = StyleSheet.flatten(getByText("Delete").props.style);

    expect(cancelStyle.backgroundColor).toBe(Colors.neutralAction.surface);
    expect(cancelStyle.borderWidth).toBe(1.5);
    expect(cancelStyle.borderColor).toBe(Colors.neutralAction.border);

    expect(deleteStyle.flex).toBe(1);
    expect(deleteStyle.borderRadius).toBe(RADIUS.md);
    expect(deleteStyle.minHeight).toBe(TOUCH_TARGET.min);
    expect(deleteStyle.backgroundColor).toBe(Colors.destructive);
    expect(deleteStyle.borderWidth ?? 0).toBe(0);

    expect(deleteTextStyle.color).toBe(Colors.white);
    expect(deleteTextStyle.fontFamily).toBe("Poppins-Bold");
    expect(deleteTextStyle.includeFontPadding).toBe(VERTICAL_CENTER_TEXT_STYLE.includeFontPadding);
    expect(deleteTextStyle.textAlignVertical).toBe(VERTICAL_CENTER_TEXT_STYLE.textAlignVertical);

    // Sole destructive button also renders as negative primary
    rerender(
      <CustomAlertModal
        visible={true}
        options={{
          title: "Remove Item?",
          buttons: [{ text: "Remove", style: "destructive" }],
        }}
        onDismiss={jest.fn()}
      />
    );

    const [soleDeleteButton] = getByTestId("custom-alert-buttons").children as any[];
    const soleDeleteStyle = StyleSheet.flatten(soleDeleteButton.props.style);
    const soleDeleteTextStyle = StyleSheet.flatten(getByText("Remove").props.style);
    expect(soleDeleteStyle.backgroundColor).toBe(Colors.destructive);
    expect(soleDeleteTextStyle.color).toBe(Colors.white);
  });

  it("renders negative secondary (light red fill, 1.5px red border, red bold text) when destructive is paired alongside a positive primary CTA", () => {
    const { getByTestId, getByText } = render(
      <CustomAlertModal
        visible={true}
        options={{
          title: "Missing Required Fields",
          buttons: [
            { text: "Discard", style: "destructive" },
            { text: "OK", style: "default" },
          ],
        }}
        onDismiss={jest.fn()}
      />
    );

    const [discardButton, okButton] = getByTestId("custom-alert-buttons").children as any[];
    const discardStyle = StyleSheet.flatten(discardButton.props.style);
    const discardTextStyle = StyleSheet.flatten(getByText("Discard").props.style);
    const okStyle = StyleSheet.flatten(okButton.props.style);
    const okTextStyle = StyleSheet.flatten(getByText("OK").props.style);

    expect(discardStyle.backgroundColor).toBe(Colors.destructiveSurface);
    expect(discardStyle.borderWidth).toBe(1.5);
    expect(discardStyle.borderColor).toBe(Colors.destructive);
    expect(discardTextStyle.color).toBe(Colors.destructive);
    expect(discardTextStyle.fontFamily).toBe("Poppins-Bold");
    expect(discardTextStyle.includeFontPadding).toBe(VERTICAL_CENTER_TEXT_STYLE.includeFontPadding);
    expect(discardTextStyle.textAlignVertical).toBe(VERTICAL_CENTER_TEXT_STYLE.textAlignVertical);

    expect(okStyle.backgroundColor).toBe(Colors.primary);
    expect(okTextStyle.color).toBe(Colors.white);
  });

  it("supports explicit emphasis overrides on alert buttons", () => {
    const { getByTestId, getByText, rerender } = render(
      <CustomAlertModal
        visible={true}
        options={{
          title: "Override Primary Destructive",
          buttons: [
            { text: "Keep", style: "default", emphasis: "secondary" },
            { text: "Delete Anyway", style: "destructive", emphasis: "primary" },
          ],
        }}
        onDismiss={jest.fn()}
      />
    );

    const [keepButton, deleteButton] = getByTestId("custom-alert-buttons").children as any[];
    const keepStyle = StyleSheet.flatten(keepButton.props.style);
    const keepTextStyle = StyleSheet.flatten(getByText("Keep").props.style);
    const deleteStyle = StyleSheet.flatten(deleteButton.props.style);
    const deleteTextStyle = StyleSheet.flatten(getByText("Delete Anyway").props.style);

    expect(keepStyle.backgroundColor).toBe(Colors.neutralAction.surface);
    expect(keepStyle.borderWidth).toBe(1.5);
    expect(keepStyle.borderColor).toBe(Colors.neutralAction.border);
    expect(keepTextStyle.color).toBe(Colors.neutralAction.text);

    expect(deleteStyle.backgroundColor).toBe(Colors.destructive);
    expect(deleteTextStyle.color).toBe(Colors.white);

    // Explicit secondary destructive even when paired with cancel
    rerender(
      <CustomAlertModal
        visible={true}
        options={{
          title: "Override Secondary Destructive",
          buttons: [
            { text: "Cancel", style: "cancel" },
            { text: "Discard Draft", style: "destructive", emphasis: "secondary" },
          ],
        }}
        onDismiss={jest.fn()}
      />
    );

    const [, secondaryDiscardBtn] = getByTestId("custom-alert-buttons").children as any[];
    const secondaryDiscardStyle = StyleSheet.flatten(secondaryDiscardBtn.props.style);
    const secondaryDiscardTextStyle = StyleSheet.flatten(getByText("Discard Draft").props.style);
    expect(secondaryDiscardStyle.backgroundColor).toBe(Colors.destructiveSurface);
    expect(secondaryDiscardStyle.borderWidth).toBe(1.5);
    expect(secondaryDiscardStyle.borderColor).toBe(Colors.destructive);
    expect(secondaryDiscardTextStyle.color).toBe(Colors.destructive);
  });

  it("keeps a follow-up alert visible when triggered synchronously from a previous alert button press", () => {
    jest.useFakeTimers();
    try {
      function Harness() {
        const { showAlert } = useAlert();
        return (
          <TouchableOpacity
            testID="open-first-alert"
            onPress={() =>
              showAlert({
                title: "Unsaved Changes",
                buttons: [
                  {
                    text: "Save",
                    style: "default",
                    onPress: () =>
                      showAlert({
                        title: "Validation Error",
                        message: "Name is required.",
                        buttons: [{ text: "OK" }],
                      }),
                  },
                ],
              })
            }
          >
            <Text>Open</Text>
          </TouchableOpacity>
        );
      }

      const { getByTestId, getByText } = render(
        <AlertProvider>
          <Harness />
        </AlertProvider>
      );

      fireEvent.press(getByTestId("open-first-alert"));
      expect(getByText("Unsaved Changes")).toBeTruthy();

      fireEvent.press(getByText("Save"));
      expect(getByText("Validation Error")).toBeTruthy();

      act(() => {
        jest.advanceTimersByTime(300);
      });

      expect(getByText("Validation Error")).toBeTruthy();
      expect(getByText("Name is required.")).toBeTruthy();
    } finally {
      jest.useRealTimers();
    }
  });

  it("uses the shared snappy entrance animation and preserves medium haptic pulse on presentation", () => {
    jest.useFakeTimers();
    const springSpy = jest.spyOn(Animated, "spring");
    const timingSpy = jest.spyOn(Animated, "timing");
    const hapticSpy = jest.spyOn(Haptics, "impactAsync");

    try {
      const { UNSAFE_getByType } = render(
        <CustomAlertModal
          visible={true}
          options={{
            title: "Snappy Alert",
            message: "Fast entrance.",
          }}
          onDismiss={jest.fn()}
        />
      );

      expect(UNSAFE_getByType(Modal).props.animationType).toBe("none");
      expect(hapticSpy).toHaveBeenCalledWith(Haptics.ImpactFeedbackStyle.Medium);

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
    } finally {
      springSpy.mockRestore();
      timingSpy.mockRestore();
      hapticSpy.mockRestore();
      jest.useRealTimers();
    }
  });

  it("animates out over 100ms before unmounting when dismissed, even if options becomes null", () => {
    jest.useFakeTimers();
    const timingSpy = jest.spyOn(Animated, "timing");

    try {
      const { getByText, queryByText, rerender } = render(
        <CustomAlertModal
          visible={true}
          options={{
            title: "Exiting Alert",
            message: "Goodbye.",
          }}
          onDismiss={jest.fn()}
        />
      );

      expect(getByText("Exiting Alert")).toBeTruthy();
      act(() => {
        jest.advanceTimersByTime(200);
      });

      timingSpy.mockClear();

      // Dismiss and clear options simultaneously
      rerender(
        <CustomAlertModal visible={false} options={null} onDismiss={jest.fn()} />
      );

      // Still mounted while exit transition runs
      expect(getByText("Exiting Alert")).toBeTruthy();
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
      expect(queryByText("Exiting Alert")).toBeNull();
    } finally {
      timingSpy.mockRestore();
      jest.useRealTimers();
    }
  });

  it("cancels an in-flight exit animation when a follow-up alert opens mid-dismissal", () => {
    jest.useFakeTimers();
    try {
      function Harness() {
        const { showAlert, hideAlert } = useAlert();
        return (
          <>
            <TouchableOpacity
              testID="open-alert-1"
              onPress={() => showAlert({ title: "First Alert" })}
            >
              <Text>Open 1</Text>
            </TouchableOpacity>
            <TouchableOpacity testID="dismiss-alert" onPress={hideAlert}>
              <Text>Dismiss</Text>
            </TouchableOpacity>
            <TouchableOpacity
              testID="open-alert-2"
              onPress={() => showAlert({ title: "Second Alert" })}
            >
              <Text>Open 2</Text>
            </TouchableOpacity>
          </>
        );
      }

      const { getByTestId, getByText } = render(
        <AlertProvider>
          <Harness />
        </AlertProvider>
      );

      fireEvent.press(getByTestId("open-alert-1"));
      expect(getByText("First Alert")).toBeTruthy();
      act(() => {
        jest.advanceTimersByTime(200);
      });

      // Start dismissing First Alert
      fireEvent.press(getByTestId("dismiss-alert"));
      expect(getByText("First Alert")).toBeTruthy();

      // Before exit completes, trigger Second Alert
      act(() => {
        jest.advanceTimersByTime(5);
      });
      fireEvent.press(getByTestId("open-alert-2"));
      expect(getByText("Second Alert")).toBeTruthy();

      // Well past both exit and hide timer durations, Second Alert stays visible
      act(() => {
        jest.advanceTimersByTime(400);
      });
      expect(getByText("Second Alert")).toBeTruthy();
    } finally {
      jest.useRealTimers();
    }
  });

  it("ignores Android onRequestClose while the 100ms exit animation is in flight", () => {
    jest.useFakeTimers();
    try {
      const onDismiss = jest.fn();
      const onOptionDismiss = jest.fn();
      const onCancel = jest.fn();

      const { UNSAFE_getByType, rerender } = render(
        <CustomAlertModal
          visible={true}
          options={{
            title: "Exiting Alert",
            onDismiss: onOptionDismiss,
            buttons: [{ text: "Cancel", style: "cancel", onPress: onCancel }],
          }}
          onDismiss={onDismiss}
        />
      );

      act(() => {
        jest.advanceTimersByTime(200);
      });

      // Begin 100ms exit transition: visible is false, Modal remains mounted (shouldRender === true)
      rerender(
        <CustomAlertModal
          visible={false}
          options={null}
          onDismiss={onDismiss}
        />
      );

      const modal = UNSAFE_getByType(Modal);
      expect(modal.props.visible).toBe(true);
      modal.props.onRequestClose();

      expect(onDismiss).not.toHaveBeenCalled();
      expect(onOptionDismiss).not.toHaveBeenCalled();
      expect(onCancel).not.toHaveBeenCalled();
    } finally {
      jest.useRealTimers();
    }
  });
});
