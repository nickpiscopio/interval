import React, { useEffect } from "react";
import {
  StyleSheet,
  View,
  Text,
  TouchableOpacity,
  Modal,
  Animated,
  Pressable,
  ScrollView,
  useWindowDimensions,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Spacing, { RADIUS, TOUCH_TARGET, SHADOWS } from "../constants/Spacing";
import FontSize, { VERTICAL_CENTER_TEXT_STYLE } from "../constants/FontSize";
import Colors from "../constants/Colors";
import { t } from "../i18n";
import {
  useAnimatedAlertModal,
  useRetainedModalData,
} from "../hooks/useAnimatedAlertModal";

export type AlertButtonVariant =
  | "positivePrimary"
  | "secondary"
  | "negativePrimary"
  | "negativeSecondary";

export const MODAL_BUTTON_BORDER_WIDTH = 1.5;

export interface AlertButton {
  text: string;
  style?: "default" | "cancel" | "destructive";
  emphasis?: "primary" | "secondary";
  onPress?: () => void;
}

function hasPositivePrimaryButton(buttons: AlertButton[]): boolean {
  return buttons.some(
    (b) =>
      (b.style === "default" || b.style === undefined) &&
      b.emphasis !== "secondary"
  );
}

function resolveAlertButtonVariant(
  btn: AlertButton,
  allButtons: AlertButton[]
): AlertButtonVariant {
  if (btn.style === "cancel") {
    return "secondary";
  }
  if (btn.style === "destructive") {
    if (btn.emphasis === "primary") {
      return "negativePrimary";
    }
    if (btn.emphasis === "secondary") {
      return "negativeSecondary";
    }
    return hasPositivePrimaryButton(allButtons)
      ? "negativeSecondary"
      : "negativePrimary";
  }
  if (btn.emphasis === "secondary") {
    return "secondary";
  }
  return "positivePrimary";
}

export interface AlertOptions {
  title: string;
  message?: string;
  icon?: "warning" | "error" | "trash" | "info" | "success" | "help" | "pause";
  buttons?: AlertButton[];
  cancelable?: boolean;
  showCloseButton?: boolean;
  onDismiss?: () => void;
}

interface CustomAlertModalProps {
  visible: boolean;
  options: AlertOptions | null;
  onDismiss: () => void;
}

const MAX_ALERT_WIDTH = 340;
const MAX_ALERT_HEIGHT_RATIO = 0.85;

export function CustomAlertModal({
  visible,
  options,
  onDismiss,
}: CustomAlertModalProps) {
  const { width: windowWidth, height: windowHeight } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const { shouldRender, backdropAnimatedStyle, cardAnimatedStyle } =
    useAnimatedAlertModal(visible);
  const activeOptions = useRetainedModalData(options, shouldRender);

  useEffect(() => {
    if (visible) {
      // Haptic feedback when alert pops up
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    }
  }, [visible]);

  if (!shouldRender || !activeOptions) {
    return null;
  }

  const {
    title,
    message,
    icon = "info",
    buttons = [{ text: "OK", style: "default" }],
    cancelable = true,
    showCloseButton = false,
    onDismiss: onOptionDismiss,
  } = activeOptions;

  // Derive icon configuration
  function getIconConfig() {
    switch (icon) {
      case "trash":
        return {
          name: "trash-outline" as const,
          color: "#EF4444",
          bgColor: "#FEE2E2",
        };
      case "warning":
        return {
          name: "alert-circle-outline" as const,
          color: "#F59E0B",
          bgColor: "#FEF3C7",
        };
      case "error":
        return {
          name: "close-circle-outline" as const,
          color: "#EF4444",
          bgColor: "#FEE2E2",
        };
      case "success":
        return {
          name: "checkmark-circle-outline" as const,
          color: "#10B981",
          bgColor: "#D1FAE5",
        };
      case "help":
        return {
          name: "help-circle-outline" as const,
          color: "#3B82F6",
          bgColor: "#DBEAFE",
        };
      case "pause":
        return {
          name: "pause-circle-outline" as const,
          color: Colors.primary,
          bgColor: Colors.surface.tintActive,
        };
      case "info":
      default:
        return {
          name: "information-circle-outline" as const,
          color: "#3B82F6",
          bgColor: "#DBEAFE",
        };
    }
  }

  const iconConfig = getIconConfig();

  function handleClosePress() {
    const cancelBtn = buttons.find((b) => b.style === "cancel");
    if (cancelBtn && cancelBtn.onPress) {
      cancelBtn.onPress();
    }
    if (onOptionDismiss) {
      onOptionDismiss();
    }
    onDismiss();
  }

  function handleBackdropPress() {
    if (!cancelable) return;
    handleClosePress();
  }

  function handleRequestClose() {
    if (!visible) return;
    handleBackdropPress();
  }

  function handleButtonPress(btn: AlertButton) {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    onDismiss();
    if (btn.onPress) {
      btn.onPress();
    }
  }

  const isTwoButtons = buttons.length === 2;
  const paddingLeft = insets.left + Spacing.lg;
  const paddingRight = insets.right + Spacing.lg;
  const availableWidth = Math.max(0, windowWidth - paddingLeft - paddingRight);
  const cardWidth = Math.min(MAX_ALERT_WIDTH, availableWidth);
  const safeViewportHeight = Math.max(0, windowHeight - insets.top - insets.bottom);
  const maxCardHeight = safeViewportHeight * MAX_ALERT_HEIGHT_RATIO;

  return (
    <Modal
      visible={shouldRender}
      transparent
      statusBarTranslucent
      navigationBarTranslucent
      animationType="none"
      onRequestClose={handleRequestClose}
    >
      <View style={styles.root} pointerEvents={visible ? "auto" : "none"}>
        <Animated.View
          style={[StyleSheet.absoluteFill, backdropAnimatedStyle]}
        >
          <Pressable
            testID="custom-alert-backdrop"
            style={[StyleSheet.absoluteFill, styles.backdrop]}
            onPress={handleBackdropPress}
          />
        </Animated.View>

        <View
          testID="custom-alert-card-container"
          pointerEvents="box-none"
          style={[
            styles.cardContainer,
            {
              paddingTop: insets.top,
              paddingBottom: insets.bottom,
              paddingLeft,
              paddingRight,
            },
          ]}
        >
          <Animated.View
            testID="custom-alert-card"
            style={[
              styles.alertCard,
              {
                width: cardWidth,
                maxWidth: MAX_ALERT_WIDTH,
                maxHeight: maxCardHeight,
              },
              cardAnimatedStyle,
            ]}
          >
            {/* Optional Upper-Right Close Button */}
            {showCloseButton ? (
              <TouchableOpacity
                testID="custom-alert-close-button"
                accessibilityRole="button"
                accessibilityLabel={t("common.close")}
                style={styles.closeButton}
                activeOpacity={0.7}
                onPress={handleClosePress}
              >
                <Ionicons name="close" size={24} color={Colors.textScale.secondary} />
              </TouchableOpacity>
            ) : null}

            {/* Pinned Header: Contextual Icon Bubble & Title */}
            <View testID="custom-alert-header" style={styles.header}>
              <View style={[styles.iconContainer, { backgroundColor: iconConfig.bgColor }]}>
                <Ionicons name={iconConfig.name} size={32} color={iconConfig.color} />
              </View>
              <Text accessibilityRole="header" style={styles.title}>
                {title}
              </Text>
            </View>

            {/* Scrollable Message Body */}
            {message ? (
              <ScrollView
                testID="custom-alert-message-scroll"
                style={styles.messageScroll}
                contentContainerStyle={styles.messageScrollContent}
                showsVerticalScrollIndicator={true}
                bounces={false}
              >
                <Text style={styles.message}>{message}</Text>
              </ScrollView>
            ) : null}

            {/* Pinned Action Buttons */}
            <View
              testID="custom-alert-buttons"
              style={[
                styles.buttonContainer,
                !message && styles.buttonContainerNoMessage,
                isTwoButtons && styles.buttonContainerRow,
              ]}
            >
              {buttons.map((btn, index) => {
                const variant = resolveAlertButtonVariant(btn, buttons);

                let btnStyle = styles.positivePrimaryButton;
                let textStyle = styles.positivePrimaryButtonText;

                if (variant === "secondary") {
                  btnStyle = styles.secondaryButton;
                  textStyle = styles.secondaryButtonText;
                } else if (variant === "negativePrimary") {
                  btnStyle = styles.negativePrimaryButton;
                  textStyle = styles.negativePrimaryButtonText;
                } else if (variant === "negativeSecondary") {
                  btnStyle = styles.negativeSecondaryButton;
                  textStyle = styles.negativeSecondaryButtonText;
                }

                return (
                  <TouchableOpacity
                    key={`${btn.text}-${index}`}
                    accessibilityRole="button"
                    accessibilityLabel={btn.text}
                    style={[
                      styles.baseButton,
                      btnStyle,
                      isTwoButtons && styles.twoButtonFlex,
                    ]}
                    activeOpacity={0.8}
                    onPress={() => handleButtonPress(btn)}
                  >
                    <Text style={[styles.baseButtonText, textStyle]}>{btn.text}</Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </Animated.View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  backdrop: {
    backgroundColor: Colors.surface.overlay,
  },
  cardContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
  },
  alertCard: {
    position: "relative",
    maxWidth: MAX_ALERT_WIDTH,
    backgroundColor: Colors.surface.card,
    borderRadius: RADIUS.md,
    paddingTop: Spacing.xl,
    paddingBottom: Spacing.lg,
    paddingHorizontal: Spacing.lg,
    alignItems: "center",
    ...SHADOWS.modal,
  },
  closeButton: {
    position: "absolute",
    top: Spacing.sm,
    right: Spacing.sm,
    width: TOUCH_TARGET.min,
    height: TOUCH_TARGET.min,
    justifyContent: "center",
    alignItems: "center",
    zIndex: 1,
  },
  header: {
    width: "100%",
    alignItems: "center",
    flexShrink: 0,
  },
  iconContainer: {
    width: TOUCH_TARGET.cta,
    height: TOUCH_TARGET.cta,
    borderRadius: RADIUS.full,
    justifyContent: "center",
    alignItems: "center",
    marginBottom: Spacing.md,
  },
  title: {
    fontSize: FontSize.lg,
    lineHeight: FontSize.lineHeight.lg,
    fontFamily: "Poppins-Bold",
    color: Colors.textScale.primary,
    textAlign: "center",
    marginBottom: Spacing.xs,
  },
  messageScroll: {
    width: "100%",
    flexGrow: 0,
    flexShrink: 1,
    marginBottom: Spacing.lg,
  },
  messageScrollContent: {
    flexGrow: 0,
    paddingHorizontal: Spacing.xs,
  },
  message: {
    fontSize: FontSize.sm,
    lineHeight: FontSize.lineHeight.sm + 2,
    fontFamily: "Poppins-Regular",
    color: Colors.textScale.secondary,
    textAlign: "center",
  },
  buttonContainer: {
    width: "100%",
    flexShrink: 0,
    gap: Spacing.sm,
  },
  buttonContainerNoMessage: {
    marginTop: Spacing.md,
  },
  buttonContainerRow: {
    flexDirection: "row",
    gap: Spacing.sm,
  },
  twoButtonFlex: {
    flex: 1,
  },
  baseButton: {
    paddingVertical: Spacing.sm,
    paddingHorizontal: Spacing.md,
    borderRadius: RADIUS.md,
    alignItems: "center",
    justifyContent: "center",
    minHeight: TOUCH_TARGET.min,
  },
  baseButtonText: {
    fontSize: FontSize.button.title,
    lineHeight: FontSize.lineHeight.sm,
    fontFamily: FontSize.fontFamily.bold,
    fontWeight: "700",
    ...VERTICAL_CENTER_TEXT_STYLE,
  },
  positivePrimaryButton: {
    backgroundColor: Colors.primary,
  },
  positivePrimaryButtonText: {
    color: Colors.white,
  },
  secondaryButton: {
    backgroundColor: Colors.neutralAction.surface,
    borderWidth: MODAL_BUTTON_BORDER_WIDTH,
    borderColor: Colors.neutralAction.border,
  },
  secondaryButtonText: {
    color: Colors.neutralAction.text,
  },
  negativePrimaryButton: {
    backgroundColor: Colors.destructive,
  },
  negativePrimaryButtonText: {
    color: Colors.white,
  },
  negativeSecondaryButton: {
    backgroundColor: Colors.destructiveSurface,
    borderWidth: MODAL_BUTTON_BORDER_WIDTH,
    borderColor: Colors.destructive,
  },
  negativeSecondaryButtonText: {
    color: Colors.destructive,
  },
});
