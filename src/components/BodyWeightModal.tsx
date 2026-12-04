import React from "react";
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import Colors from "../constants/Colors";
import FontSize, { FONT_FAMILY } from "../constants/FontSize";
import Spacing, { RADIUS, SHADOWS, TOUCH_TARGET } from "../constants/Spacing";
import { t } from "../i18n";
import { WeightUnit } from "../utils/weightUnits";
import { PrimaryButton } from "./PrimaryButton";

export interface BodyWeightModalProps {
  visible: boolean;
  mode: "create" | "edit";
  weightUnit: WeightUnit;
  weightInput: string;
  dateInput: string;
  error: string | null;
  isSaving: boolean;
  onChangeWeight: (value: string) => void;
  onChangeDate: (value: string) => void;
  onPressToday: () => void;
  onSave: () => void;
  onClose: () => void;
}

export function BodyWeightModal({
  visible,
  mode,
  weightUnit,
  weightInput,
  dateInput,
  error,
  isSaving,
  onChangeWeight,
  onChangeDate,
  onPressToday,
  onSave,
  onClose,
}: BodyWeightModalProps) {
  if (!visible) {
    return null;
  }

  const isEdit = mode === "edit";
  const title = isEdit
    ? t("analytics.editWeightTitle")
    : t("analytics.logBodyWeight");
  const ctaTitle = isEdit ? t("analytics.updateEntry") : t("analytics.saveEntry");

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      statusBarTranslucent
      navigationBarTranslucent
      onRequestClose={onClose}
    >
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : undefined}
        style={styles.overlay}
        testID="body-weight-modal"
      >
        <Pressable
          testID="body-weight-modal-backdrop"
          style={StyleSheet.absoluteFill}
          onPress={onClose}
        />

        <View style={styles.card}>
          <TouchableOpacity
            testID="body-weight-modal-close-btn"
            accessibilityRole="button"
            accessibilityLabel={t("common.close")}
            style={styles.closeButton}
            activeOpacity={0.7}
            onPress={onClose}
            disabled={isSaving}
          >
            <Ionicons
              name="close"
              size={24}
              color={Colors.textScale.secondary}
            />
          </TouchableOpacity>

          <View style={styles.iconCircle}>
            <Ionicons name="scale-outline" size={28} color={Colors.primary} />
          </View>

          <Text accessibilityRole="header" style={styles.title}>
            {title}
          </Text>

          <View style={styles.fieldsStack}>
            <View style={styles.fieldGroup}>
              <Text style={styles.inputLabel}>
                {t("analytics.weightInputLabel", { unit: weightUnit })}
              </Text>
              <TextInput
                testID="input-body-weight"
                accessibilityLabel={t("analytics.weightInputLabel", {
                  unit: weightUnit,
                })}
                style={styles.textInput}
                value={weightInput}
                onChangeText={onChangeWeight}
                placeholder={t("analytics.weightPlaceholder")}
                placeholderTextColor={Colors.textScale.muted}
                keyboardType="decimal-pad"
                returnKeyType="done"
              />
            </View>

            <View style={styles.fieldGroup}>
              <View style={styles.dateLabelRow}>
                <Text style={styles.inputLabel}>
                  {t("analytics.dateInputLabel")}
                </Text>
                <TouchableOpacity
                  testID="btn-body-weight-today"
                  accessibilityRole="button"
                  accessibilityLabel={t("analytics.today")}
                  hitSlop={{
                    top: Spacing.md,
                    bottom: Spacing.md,
                    left: Spacing.md,
                    right: Spacing.md,
                  }}
                  onPress={onPressToday}
                >
                  <Text style={styles.todayLink}>{t("analytics.today")}</Text>
                </TouchableOpacity>
              </View>
              <TextInput
                testID="input-body-weight-date"
                accessibilityLabel={t("analytics.dateInputLabel")}
                style={styles.textInput}
                value={dateInput}
                onChangeText={onChangeDate}
                placeholder={t("analytics.datePlaceholder")}
                placeholderTextColor={Colors.textScale.muted}
                autoCapitalize="none"
                autoCorrect={false}
              />
            </View>
          </View>

          {error ? (
            <Text testID="body-weight-form-error" style={styles.formErrorText}>
              {error}
            </Text>
          ) : null}

          <View testID="body-weight-save-container" style={styles.saveButton}>
            <PrimaryButton
              testID="btn-save-body-weight"
              title={ctaTitle}
              accessibilityLabel={ctaTitle}
              disabled={isSaving}
              onPress={onSave}
            />
          </View>
        </View>
      </KeyboardAvoidingView>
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
    width: Spacing["4xl"],
    height: Spacing["4xl"],
    borderRadius: RADIUS.full,
    backgroundColor: Colors.surface.tintActive,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: Spacing.md,
  },
  title: {
    fontSize: FontSize.lg,
    lineHeight: FontSize.lineHeight.lg,
    fontFamily: FONT_FAMILY.bold,
    color: Colors.textScale.primary,
    textAlign: "center",
    marginBottom: Spacing.md,
  },
  fieldsStack: {
    width: "100%",
    gap: Spacing.md,
  },
  fieldGroup: {
    width: "100%",
  },
  inputLabel: {
    fontFamily: FONT_FAMILY.bold,
    fontSize: FontSize.xs,
    color: Colors.textScale.secondary,
    marginBottom: Spacing.inputLabelGap,
  },
  dateLabelRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  todayLink: {
    fontFamily: FONT_FAMILY.bold,
    fontSize: FontSize.xs,
    color: Colors.primary,
    marginBottom: Spacing.inputLabelGap,
  },
  textInput: {
    minHeight: TOUCH_TARGET.min,
    backgroundColor: Colors.surface.screen,
    borderRadius: RADIUS.sm,
    borderWidth: 1,
    borderColor: Colors.borderInput,
    paddingHorizontal: Spacing.sm,
    fontFamily: FONT_FAMILY.medium,
    fontSize: FontSize.sm,
    color: Colors.textScale.primary,
  },
  formErrorText: {
    width: "100%",
    fontFamily: FONT_FAMILY.medium,
    fontSize: FontSize.xs,
    color: Colors.destructive,
    marginTop: Spacing.sm,
  },
  saveButton: {
    width: "100%",
    marginTop: Spacing.lg,
  },
});
