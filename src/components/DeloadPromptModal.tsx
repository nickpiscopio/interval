import React, { useEffect, useState } from "react";
import {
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
import { t } from "../i18n";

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
  const [selectedPercent, setSelectedPercent] = useState<DeloadPercent>(
    DEFAULT_DELOAD_PERCENT
  );

  useEffect(() => {
    if (visible) {
      setSelectedPercent(DEFAULT_DELOAD_PERCENT);
    }
  }, [visible]);

  if (!visible) {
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
  const dismissLabel = isInactivity
    ? t("deload.noThanksButton")
    : t("common.cancel");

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
    onDismiss();
  }

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      statusBarTranslucent
      onRequestClose={handleDismiss}
    >
      <View style={styles.overlay} testID="deload-prompt-modal">
        <Pressable style={StyleSheet.absoluteFill} onPress={handleDismiss} />

        <View style={styles.card}>
          <View style={styles.iconCircle}>
            <Ionicons name="barbell" size={28} color={Colors.primary} />
          </View>

          <Text style={styles.title}>{title}</Text>
          <Text style={styles.message}>{message}</Text>

          <View
            style={styles.optionsRow}
            accessibilityRole="radiogroup"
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
                  accessibilityState={{ selected: isSelected }}
                  style={[
                    styles.optionPill,
                    isSelected && styles.optionPillSelected,
                  ]}
                  activeOpacity={0.8}
                  onPress={() => handleSelectPercent(percent)}
                >
                  {isDefault && (
                    <View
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
                        numberOfLines={1}
                      >
                        {t("deload.recommendedBadge")}
                      </Text>
                    </View>
                  )}
                  <Text
                    style={[
                      styles.optionPercentText,
                      isSelected && styles.optionPercentTextSelected,
                    ]}
                  >
                    -{percent}%
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          <Text style={styles.roundingHint}>{roundingHint}</Text>

          <Pressable
            testID="deload-apply-btn"
            accessibilityRole="button"
            style={({ pressed }) => [
              styles.primaryButton,
              {
                backgroundColor: pressed ? Colors.primaryDark : Colors.primary,
              },
            ]}
            onPress={handleApply}
          >
            <Text style={styles.primaryButtonText}>
              {t("deload.applyButton", { percent: selectedPercent })}
            </Text>
          </Pressable>

          <TouchableOpacity
            testID="deload-dismiss-btn"
            accessibilityRole="button"
            style={styles.secondaryButton}
            activeOpacity={0.7}
            onPress={handleDismiss}
          >
            <Text style={styles.secondaryButtonText}>{dismissLabel}</Text>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: Colors.surface.overlay,
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: Spacing.md,
  },
  card: {
    width: "100%",
    maxWidth: 360,
    backgroundColor: Colors.surface.card,
    borderRadius: RADIUS.md,
    padding: Spacing.lg,
    alignItems: "center",
    ...SHADOWS.modal,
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
  optionsRow: {
    flexDirection: "row",
    gap: Spacing.sm,
    width: "100%",
    marginBottom: Spacing.sm,
  },
  optionPill: {
    flex: 1,
    minHeight: 68,
    borderRadius: RADIUS.md,
    backgroundColor: Colors.surface.screen,
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: Spacing.sm,
    paddingHorizontal: Spacing.xs,
    borderWidth: 1.5,
    borderColor: Colors.borderDefault,
  },
  optionPillSelected: {
    backgroundColor: Colors.surface.tintActive,
    borderColor: Colors.primary,
  },
  recommendedTag: {
    backgroundColor: Colors.borderDefault,
    borderRadius: RADIUS.full,
    paddingHorizontal: Spacing.xs,
    paddingVertical: Spacing.xs,
    marginBottom: Spacing.xs,
  },
  recommendedTagSelected: {
    backgroundColor: Colors.primary,
  },
  recommendedText: {
    fontSize: FontSize.xs,
    fontFamily: FONT_FAMILY.bold,
    color: Colors.textScale.secondary,
  },
  recommendedTextSelected: {
    color: Colors.textScale.inverse,
  },
  optionPercentText: {
    fontSize: FontSize.lg,
    fontFamily: FONT_FAMILY.bold,
    color: Colors.textScale.primary,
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
  primaryButton: {
    width: "100%",
    minHeight: TOUCH_TARGET.cta,
    borderRadius: RADIUS.md,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: Spacing.md,
    marginBottom: Spacing.sm,
  },
  primaryButtonText: {
    fontSize: FontSize.base,
    fontFamily: FONT_FAMILY.bold,
    color: Colors.textScale.inverse,
  },
  secondaryButton: {
    width: "100%",
    minHeight: TOUCH_TARGET.cta,
    borderRadius: RADIUS.md,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: Colors.neutralAction.surface,
    paddingHorizontal: Spacing.md,
  },
  secondaryButtonText: {
    fontSize: FontSize.base,
    fontFamily: FONT_FAMILY.bold,
    color: Colors.neutralAction.text,
  },
});
