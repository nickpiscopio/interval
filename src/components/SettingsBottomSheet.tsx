import React from "react";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { BottomSheetFrame } from "./BottomSheetFrame";
import Colors from "../constants/Colors";
import Spacing, { RADIUS, SHADOWS, TOUCH_TARGET } from "../constants/Spacing";
import FontSize, { FONT_FAMILY } from "../constants/FontSize";
import { WeightUnit } from "../utils/weightUnits";
import { WorkoutLayout } from "../services/preferencesService";
import { logEvent } from "../services/analyticsService";
import { t } from "../i18n";

export interface SettingsBottomSheetProps {
  visible: boolean;
  weightUnit: WeightUnit;
  workoutLayout?: WorkoutLayout;
  acceptedDate?: string | null;
  onChangeWeightUnit: (unit: WeightUnit) => void;
  onChangeWorkoutLayout?: (layout: WorkoutLayout) => void;
  onOpenLegalReview: () => void;
  onClose: () => void;
}

export function SettingsBottomSheet({
  visible,
  weightUnit,
  workoutLayout = "compact",
  acceptedDate,
  onChangeWeightUnit,
  onChangeWorkoutLayout,
  onOpenLegalReview,
  onClose,
}: SettingsBottomSheetProps) {
  function handleSelectUnit(nextUnit: WeightUnit) {
    if (nextUnit === weightUnit) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    void logEvent("weight_unit_changed", { unit: nextUnit });
    onChangeWeightUnit(nextUnit);
  }

  function handleSelectLayout(nextLayout: WorkoutLayout) {
    if (nextLayout === workoutLayout) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    void logEvent("workout_layout_changed", { layout: nextLayout });
    onChangeWorkoutLayout?.(nextLayout);
  }

  function handleOpenLegal() {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    onOpenLegalReview();
  }

  function handleClose() {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    onClose();
  }

  return (
    <BottomSheetFrame visible={visible} onClose={handleClose}>
      {visible && (
        <>
          {/* Header Row */}
          <View testID="settings-sheet-header" style={styles.headerRow}>
            <Text accessibilityRole="header" style={styles.title}>
              {t("settings.title")}
            </Text>
            <TouchableOpacity
              testID="settings-modal-close-btn"
              accessibilityRole="button"
              accessibilityLabel={t("common.close")}
              style={styles.closeButton}
              activeOpacity={0.7}
              onPress={handleClose}
            >
              <Ionicons name="close" size={24} color={Colors.textScale.secondary} />
            </TouchableOpacity>
          </View>

          {/* Weight Unit Section */}
          <View style={styles.section}>
            <Text style={styles.sectionLabel}>{t("settings.weightUnitLabel")}</Text>
            <Text style={styles.sectionDescription}>
              {t("settings.weightUnitDescription")}
            </Text>

            <View
              testID="settings-unit-toggle"
              style={styles.segmentedControl}
              accessibilityRole="radiogroup"
              accessibilityLabel={t("settings.weightUnitLabel")}
            >
              <TouchableOpacity
                testID="settings-unit-lbs"
                accessibilityRole="radio"
                accessibilityLabel={t("settings.unitLbs")}
                accessibilityState={{ selected: weightUnit === "lbs" }}
                style={[
                  styles.segmentOption,
                  weightUnit === "lbs" && styles.segmentOptionActive,
                ]}
                activeOpacity={0.8}
                onPress={() => handleSelectUnit("lbs")}
              >
                <Text
                  style={[
                    styles.segmentText,
                    weightUnit === "lbs" && styles.segmentTextActive,
                  ]}
                >
                  {t("settings.unitLbs")}
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                testID="settings-unit-kg"
                accessibilityRole="radio"
                accessibilityLabel={t("settings.unitKg")}
                accessibilityState={{ selected: weightUnit === "kg" }}
                style={[
                  styles.segmentOption,
                  weightUnit === "kg" && styles.segmentOptionActive,
                ]}
                activeOpacity={0.8}
                onPress={() => handleSelectUnit("kg")}
              >
                <Text
                  style={[
                    styles.segmentText,
                    weightUnit === "kg" && styles.segmentTextActive,
                  ]}
                >
                  {t("settings.unitKg")}
                </Text>
              </TouchableOpacity>
            </View>
          </View>

          {/* Workout View Section */}
          <View style={styles.section}>
            <Text style={styles.sectionLabel}>
              {t("settings.workoutLayoutLabel")}
            </Text>
            <Text style={styles.sectionDescription}>
              {t("settings.workoutLayoutDescription")}
            </Text>

            <View
              testID="settings-workout-layout-toggle"
              style={styles.segmentedControl}
              accessibilityRole="radiogroup"
              accessibilityLabel={t("settings.workoutLayoutLabel")}
            >
              <TouchableOpacity
                testID="settings-layout-compact"
                accessibilityRole="radio"
                accessibilityLabel={t("settings.layoutCompact")}
                accessibilityState={{ selected: workoutLayout === "compact" }}
                style={[
                  styles.segmentOption,
                  workoutLayout === "compact" && styles.segmentOptionActive,
                ]}
                activeOpacity={0.8}
                onPress={() => handleSelectLayout("compact")}
              >
                <Text
                  style={[
                    styles.segmentText,
                    workoutLayout === "compact" && styles.segmentTextActive,
                  ]}
                >
                  {t("settings.layoutCompact")}
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                testID="settings-layout-expanded"
                accessibilityRole="radio"
                accessibilityLabel={t("settings.layoutExpanded")}
                accessibilityState={{ selected: workoutLayout === "expanded" }}
                style={[
                  styles.segmentOption,
                  workoutLayout === "expanded" && styles.segmentOptionActive,
                ]}
                activeOpacity={0.8}
                onPress={() => handleSelectLayout("expanded")}
              >
                <Text
                  style={[
                    styles.segmentText,
                    workoutLayout === "expanded" && styles.segmentTextActive,
                  ]}
                >
                  {t("settings.layoutExpanded")}
                </Text>
              </TouchableOpacity>
            </View>
          </View>

          {/* About & Legal Section */}
          <View style={styles.section}>
            <Text style={styles.sectionLabel}>
              {t("settings.legalSectionLabel")}
            </Text>

            <TouchableOpacity
              testID="settings-legal-row"
              accessibilityRole="button"
              accessibilityLabel={t("settings.legalDisclaimerRow")}
              style={styles.actionCard}
              activeOpacity={0.8}
              onPress={handleOpenLegal}
            >
              <View style={styles.actionIconWrap}>
                <Ionicons
                  name="document-text-outline"
                  size={20}
                  color={Colors.primary}
                />
              </View>
              <View style={styles.actionTextWrap}>
                <Text style={styles.actionTitle}>
                  {t("settings.legalDisclaimerRow")}
                </Text>
                <Text style={styles.actionSubtitle}>
                  {acceptedDate
                    ? t("legal.agreedOnDate", { date: acceptedDate })
                    : t("settings.legalDisclaimerSubtitle")}
                </Text>
              </View>
              <Ionicons
                name="chevron-forward"
                size={20}
                color={Colors.textScale.muted}
              />
            </TouchableOpacity>
          </View>
        </>
      )}
    </BottomSheetFrame>
  );
}

const styles = StyleSheet.create({
  headerRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: Spacing.md,
  },
  title: {
    flex: 1,
    fontSize: FontSize.xl,
    fontFamily: FONT_FAMILY.bold,
    color: Colors.textScale.primary,
  },
  closeButton: {
    width: TOUCH_TARGET.icon,
    height: TOUCH_TARGET.icon,
    alignItems: "center",
    justifyContent: "center",
    marginRight: -10,
  },
  section: {
    marginBottom: Spacing.lg,
  },
  sectionLabel: {
    fontSize: FontSize.xs,
    fontFamily: FONT_FAMILY.bold,
    color: Colors.textScale.secondary,
    marginBottom: Spacing.inputLabelGap,
    textTransform: "uppercase",
    letterSpacing: 0.4,
  },
  sectionDescription: {
    fontSize: FontSize.sm,
    fontFamily: FONT_FAMILY.regular,
    color: Colors.textScale.secondary,
    marginBottom: Spacing.sm,
    lineHeight: FontSize.lineHeight.sm,
  },
  segmentedControl: {
    flexDirection: "row",
    backgroundColor: Colors.surface.screen,
    borderRadius: RADIUS.md,
    padding: Spacing.xs,
    gap: Spacing.xs,
  },
  segmentOption: {
    flex: 1,
    minHeight: TOUCH_TARGET.min,
    borderRadius: RADIUS.md,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: Colors.neutralAction.surface,
  },
  segmentOptionActive: {
    backgroundColor: Colors.primary,
    ...SHADOWS.card,
  },
  segmentText: {
    fontSize: FontSize.base,
    fontFamily: FONT_FAMILY.bold,
    color: Colors.textScale.secondary,
  },
  segmentTextActive: {
    color: Colors.textScale.inverse,
  },
  actionCard: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: Colors.surface.screen,
    borderRadius: RADIUS.md,
    padding: Spacing.md,
    minHeight: TOUCH_TARGET.min,
    gap: Spacing.sm,
  },
  actionIconWrap: {
    width: 36,
    height: 36,
    borderRadius: RADIUS.sm,
    backgroundColor: Colors.surface.tintActive,
    alignItems: "center",
    justifyContent: "center",
  },
  actionTextWrap: {
    flex: 1,
  },
  actionTitle: {
    fontSize: FontSize.base,
    fontFamily: FONT_FAMILY.bold,
    color: Colors.textScale.primary,
  },
  actionSubtitle: {
    fontSize: FontSize.xs,
    fontFamily: FONT_FAMILY.regular,
    color: Colors.textScale.secondary,
    marginTop: 2,
  },
});
