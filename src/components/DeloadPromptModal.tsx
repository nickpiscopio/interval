import React, { useEffect, useState } from "react";
import {
  Animated,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import Colors from "../constants/Colors";
import FontSize, { FONT_FAMILY } from "../constants/FontSize";
import Spacing, { RADIUS, SHADOWS, TOUCH_TARGET } from "../constants/Spacing";
import { WeightUnit } from "../utils/weightUnits";
import {
  DEFAULT_DELOAD_PERCENT,
  DELOAD_PERCENT_OPTIONS,
  DeloadPercent,
} from "../services/deloadService";
import { logEvent } from "../services/analyticsService";
import { PrimaryButton } from "./PrimaryButton";
import { t } from "../i18n";
import { useAnimatedAlertModal } from "../hooks/useAnimatedAlertModal";

export interface DeloadPromptModalProps {
  visible: boolean;
  mode?: "inactivity" | "manual";
  daysInactive?: number;
  weightUnit: WeightUnit;
  onApply: (percent: DeloadPercent) => void;
  onDismiss: () => void;
}

export function DeloadPromptModal({
  visible,
  mode = "inactivity",
  daysInactive = 7,
  weightUnit,
  onApply,
  onDismiss,
}: DeloadPromptModalProps) {
  const { shouldRender, backdropAnimatedStyle, cardAnimatedStyle } =
    useAnimatedAlertModal(visible);
  const [selectedPercent, setSelectedPercent] = useState<DeloadPercent>(
    DEFAULT_DELOAD_PERCENT
  );

  useEffect(() => {
    if (visible) {
      setSelectedPercent(DEFAULT_DELOAD_PERCENT);
    }
  }, [visible]);

  if (!shouldRender) {
    return null;
  }

  const isInactivity = mode === "inactivity";
  const title = isInactivity
    ? t("deload.promptTitle")
    : t("deload.manualTitle");
  const message = isInactivity
    ? t("deload.promptMessage", { days: daysInactive })
    : t("deload.manualMessage");
  const roundingHint =
    weightUnit === "kg"
      ? t("deload.roundingHintKg")
      : t("deload.roundingHintLbs");

  function handleSelectPercent(percent: DeloadPercent) {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setSelectedPercent(percent);
  }

  function handleApply() {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    onApply(selectedPercent);
  }

  function handleDismiss() {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    void logEvent("deload_prompt_dismissed", {
      source: mode === "manual" ? "manual" : "inactivity_prompt",
    });
    onDismiss();
  }

  function handleRequestClose() {
    if (!visible) return;
    handleDismiss();
  }

  return (
    <Modal
      visible={shouldRender}
      transparent
      animationType="none"
      statusBarTranslucent
      navigationBarTranslucent
      onRequestClose={handleRequestClose}
    >
      <View
        style={styles.overlay}
        testID="deload-prompt-modal"
        pointerEvents={visible ? "auto" : "none"}
      >
        <Animated.View style={[StyleSheet.absoluteFill, backdropAnimatedStyle]}>
          <Pressable
            testID="deload-prompt-backdrop"
            style={[StyleSheet.absoluteFill, styles.backdrop]}
            onPress={handleDismiss}
          />
        </Animated.View>

        <Animated.View
          testID="deload-prompt-card"
          style={[styles.card, cardAnimatedStyle]}
        >
          <TouchableOpacity
            testID="deload-close-btn"
            accessibilityRole="button"
            accessibilityLabel={t("common.close")}
            style={styles.closeButton}
            activeOpacity={0.7}
            onPress={handleDismiss}
          >
            <Ionicons
              name="close"
              size={24}
              color={Colors.textScale.secondary}
            />
          </TouchableOpacity>

          <View style={styles.iconCircle}>
            <Ionicons name="barbell" size={28} color={Colors.primary} />
          </View>

          <Text accessibilityRole="header" style={styles.title}>
            {title}
          </Text>
          <Text style={styles.message}>{message}</Text>

          <View
            style={styles.optionsList}
            accessibilityRole="radiogroup"
            accessibilityLabel={title}
            testID="deload-percent-options"
          >
            {DELOAD_PERCENT_OPTIONS.map((percent) => {
              const isSelected = selectedPercent === percent;
              const isDefault = percent === DEFAULT_DELOAD_PERCENT;

              return (
                <TouchableOpacity
                  key={percent}
                  testID={`deload-option-${percent}`}
                  accessibilityRole="radio"
                  accessibilityLabel={`-${percent}%`}
                  accessibilityState={{ selected: isSelected }}
                  style={[
                    styles.optionRow,
                    isSelected && styles.optionRowSelected,
                  ]}
                  activeOpacity={0.8}
                  onPress={() => handleSelectPercent(percent)}
                >
                  <Text
                    style={[
                      styles.optionPercentText,
                      isSelected && styles.optionPercentTextSelected,
                    ]}
                  >
                    -{percent}%
                  </Text>
                  {isDefault && (
                    <View
                      testID="deload-recommended-pill"
                      style={[
                        styles.recommendedTag,
                        isSelected && styles.recommendedTagSelected,
                      ]}
                    >
                      <Text
                        style={[
                          styles.recommendedText,
                          isSelected && styles.recommendedTextSelected,
                        ]}
                      >
                        {t("deload.recommendedBadge")}
                      </Text>
                    </View>
                  )}
                </TouchableOpacity>
              );
            })}
          </View>

          <Text style={styles.roundingHint}>{roundingHint}</Text>

          <PrimaryButton
            testID="deload-apply-btn"
            title={t("deload.applyButton", { percent: selectedPercent })}
            onPress={handleApply}
            style={styles.primaryButtonWrap}
          />
        </Animated.View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    backgroundColor: Colors.surface.overlay,
  },
  overlay: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: Spacing.md,
  },
  card: {
    position: "relative",
    width: "100%",
    maxWidth: 360,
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
  iconCircle: {
    width: 56,
    height: 56,
    borderRadius: RADIUS.full,
    backgroundColor: Colors.surface.tintActive,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: Spacing.md,
  },
  title: {
    fontSize: FontSize.lg,
    fontFamily: FONT_FAMILY.bold,
    color: Colors.textScale.primary,
    textAlign: "center",
    marginBottom: Spacing.xs,
  },
  message: {
    fontSize: FontSize.sm,
    fontFamily: FONT_FAMILY.regular,
    color: Colors.textScale.secondary,
    textAlign: "center",
    lineHeight: FontSize.lineHeight.sm,
    marginBottom: Spacing.md,
  },
  optionsList: {
    width: "100%",
    gap: Spacing.sm,
    marginBottom: Spacing.sm,
  },
  optionRow: {
    width: "100%",
    minHeight: TOUCH_TARGET.cta,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    borderRadius: RADIUS.md,
    backgroundColor: Colors.surface.screen,
    paddingVertical: Spacing.sm,
    paddingHorizontal: Spacing.md,
    borderWidth: 1.5,
    borderColor: Colors.borderDefault,
  },
  optionRowSelected: {
    backgroundColor: Colors.surface.tintActive,
    borderColor: Colors.primary,
  },
  recommendedTag: {
    flexShrink: 0,
    backgroundColor: Colors.borderDefault,
    borderRadius: RADIUS.full,
    paddingHorizontal: Spacing.sm,
    paddingVertical: Spacing.xs,
    alignItems: "center",
    justifyContent: "center",
  },
  recommendedTagSelected: {
    backgroundColor: Colors.primary,
  },
  recommendedText: {
    fontSize: FontSize.xs,
    lineHeight: FontSize.lineHeight.xs,
    fontFamily: FONT_FAMILY.bold,
    color: Colors.textScale.secondary,
    textAlignVertical: "center",
    includeFontPadding: false,
  },
  recommendedTextSelected: {
    color: Colors.textScale.inverse,
  },
  optionPercentText: {
    fontSize: FontSize.lg,
    lineHeight: FontSize.lineHeight.md,
    fontFamily: FONT_FAMILY.bold,
    color: Colors.textScale.primary,
    textAlignVertical: "center",
    includeFontPadding: false,
  },
  optionPercentTextSelected: {
    color: Colors.primary,
  },
  roundingHint: {
    fontSize: FontSize.xs,
    fontFamily: FONT_FAMILY.regular,
    color: Colors.textScale.muted,
    textAlign: "center",
    marginBottom: Spacing.md,
  },
  primaryButtonWrap: {
    width: "100%",
  },
});
