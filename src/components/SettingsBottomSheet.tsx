import React, { useEffect, useRef, useState } from "react";
import {
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { BottomSheetScrollView } from "@gorhom/bottom-sheet";
import { Ionicons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import {
  BottomSheetFrame,
  useBottomSheetFrameScrollPadding,
} from "./BottomSheetFrame";
import { useBottomSheetKeyboardScroll } from "../hooks/useBottomSheetKeyboardScroll";
import Colors from "../constants/Colors";
import Spacing, { RADIUS, SHADOWS, TOUCH_TARGET } from "../constants/Spacing";
import FontSize, {
  FONT_FAMILY,
  VERTICAL_CENTER_TEXT_STYLE,
} from "../constants/FontSize";
import { WeightUnit } from "../utils/weightUnits";
import {
  BodyFatSex,
  cmToFeetAndInches,
  feetAndInchesToCm,
} from "../services/bodyFatService";
import { logEvent } from "../services/analyticsService";
import { t } from "../i18n";

export interface SettingsBottomSheetProps {
  visible: boolean;
  weightUnit: WeightUnit;
  bodyFatSex?: BodyFatSex;
  heightCm?: number;
  acceptedDate?: string | null;
  onChangeWeightUnit: (unit: WeightUnit) => void;
  onChangeBodyFatSex?: (sex: BodyFatSex) => void;
  onChangeHeightCm?: (heightCm: number | undefined) => void;
  onOpenLegalReview: () => void;
  onClose: () => void;
}

function formatCmInput(heightCm?: number): string {
  if (!heightCm || !Number.isFinite(heightCm) || heightCm <= 0) {
    return "";
  }
  const rounded = Math.round(heightCm * 10) / 10;
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1);
}

export function SettingsBottomSheet({
  visible,
  weightUnit,
  bodyFatSex,
  heightCm,
  acceptedDate,
  onChangeWeightUnit,
  onChangeBodyFatSex,
  onChangeHeightCm,
  onOpenLegalReview,
  onClose,
}: SettingsBottomSheetProps) {
  const scrollPadding = useBottomSheetFrameScrollPadding();
  const keyboardScroll = useBottomSheetKeyboardScroll({ enabled: visible });

  const [feetInput, setFeetInput] = useState("");
  const [inchesInput, setInchesInput] = useState("");
  const [cmInput, setCmInput] = useState("");

  const lastEmittedHeightCmRef = useRef<number | undefined>(undefined);
  const hasEmittedHeightRef = useRef(false);
  const prevVisibleRef = useRef(false);
  const prevWeightUnitRef = useRef(weightUnit);

  useEffect(() => {
    const justOpened = visible && !prevVisibleRef.current;
    const unitChanged = weightUnit !== prevWeightUnitRef.current;
    prevVisibleRef.current = visible;
    prevWeightUnitRef.current = weightUnit;

    if (!visible) {
      hasEmittedHeightRef.current = false;
      return;
    }

    const isSelfEcho =
      !justOpened &&
      !unitChanged &&
      hasEmittedHeightRef.current &&
      heightCm === lastEmittedHeightCmRef.current;

    if (isSelfEcho) {
      return;
    }

    hasEmittedHeightRef.current = false;

    if (heightCm && Number.isFinite(heightCm) && heightCm > 0) {
      const { feet, inches } = cmToFeetAndInches(heightCm);
      setFeetInput(String(feet));
      setInchesInput(
        Number.isInteger(inches) ? String(inches) : inches.toFixed(1)
      );
      setCmInput(formatCmInput(heightCm));
    } else {
      setFeetInput("");
      setInchesInput("");
      setCmInput("");
    }
  }, [visible, weightUnit, heightCm]);

  function emitHeightCm(nextHeightCm: number | undefined) {
    hasEmittedHeightRef.current = true;
    lastEmittedHeightCmRef.current = nextHeightCm;
    onChangeHeightCm?.(nextHeightCm);
  }

  function handleSelectUnit(nextUnit: WeightUnit) {
    if (nextUnit === weightUnit) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    void logEvent("weight_unit_changed", { unit: nextUnit });
    onChangeWeightUnit(nextUnit);
  }

  function handleSelectSex(nextSex: BodyFatSex) {
    if (nextSex === bodyFatSex) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    onChangeBodyFatSex?.(nextSex);
  }

  function commitImperialHeight(nextFeet: string, nextInches: string) {
    const trimmedFeet = nextFeet.trim();
    const trimmedInches = nextInches.trim();
    if (!trimmedFeet && !trimmedInches) {
      emitHeightCm(undefined);
      return;
    }
    const parsedFeet = trimmedFeet ? Number(trimmedFeet.replace(",", ".")) : 0;
    const parsedInches = trimmedInches
      ? Number(trimmedInches.replace(",", "."))
      : 0;
    if (
      !Number.isFinite(parsedFeet) ||
      !Number.isFinite(parsedInches) ||
      parsedFeet < 0 ||
      parsedInches < 0 ||
      parsedInches >= 12
    ) {
      return;
    }
    const totalCm = feetAndInchesToCm(parsedFeet, parsedInches);
    if (totalCm > 0) {
      emitHeightCm(totalCm);
    }
  }

  function handleChangeFeet(text: string) {
    setFeetInput(text);
    commitImperialHeight(text, inchesInput);
  }

  function handleChangeInches(text: string) {
    setInchesInput(text);
    commitImperialHeight(feetInput, text);
  }

  function handleChangeCm(text: string) {
    setCmInput(text);
    const trimmed = text.trim();
    if (!trimmed) {
      emitHeightCm(undefined);
      return;
    }
    const parsed = Number(trimmed.replace(",", "."));
    if (Number.isFinite(parsed) && parsed > 0) {
      emitHeightCm(Math.round(parsed * 100) / 100);
    }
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
    <BottomSheetFrame visible={visible} onClose={handleClose} scrollable>
      {visible && (
        <BottomSheetScrollView
          ref={keyboardScroll.scrollViewRef}
          testID="settings-scroll"
          contentContainerStyle={scrollPadding}
          onScroll={keyboardScroll.onScroll}
          onTouchEnd={keyboardScroll.onTouchEnd}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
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
              <Ionicons
                name="close"
                size={24}
                color={Colors.textScale.secondary}
              />
            </TouchableOpacity>
          </View>

          {/* Weight Unit Section */}
          <View style={styles.section}>
            <Text style={styles.sectionLabel}>
              {t("settings.weightUnitLabel")}
            </Text>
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

          {/* Body Measurements Section */}
          <View style={styles.section}>
            <Text style={styles.sectionLabel}>
              {t("settings.bodyMeasurementsLabel")}
            </Text>
            <Text style={styles.sectionDescription}>
              {t("settings.bodyMeasurementsDescription")}
            </Text>

            <Text style={styles.subFieldLabel}>
              {t("settings.biologicalSexLabel")}
            </Text>
            <View
              testID="settings-sex-toggle"
              style={[styles.segmentedControl, styles.sexToggleSpacing]}
              accessibilityRole="radiogroup"
              accessibilityLabel={t("settings.biologicalSexLabel")}
            >
              <TouchableOpacity
                testID="settings-sex-male"
                accessibilityRole="radio"
                accessibilityLabel={t("settings.sexMale")}
                accessibilityState={{ selected: bodyFatSex === "male" }}
                style={[
                  styles.segmentOption,
                  bodyFatSex === "male" && styles.segmentOptionActive,
                ]}
                activeOpacity={0.8}
                onPress={() => handleSelectSex("male")}
              >
                <Text
                  style={[
                    styles.segmentText,
                    bodyFatSex === "male" && styles.segmentTextActive,
                  ]}
                >
                  {t("settings.sexMale")}
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                testID="settings-sex-female"
                accessibilityRole="radio"
                accessibilityLabel={t("settings.sexFemale")}
                accessibilityState={{ selected: bodyFatSex === "female" }}
                style={[
                  styles.segmentOption,
                  bodyFatSex === "female" && styles.segmentOptionActive,
                ]}
                activeOpacity={0.8}
                onPress={() => handleSelectSex("female")}
              >
                <Text
                  style={[
                    styles.segmentText,
                    bodyFatSex === "female" && styles.segmentTextActive,
                  ]}
                >
                  {t("settings.sexFemale")}
                </Text>
              </TouchableOpacity>
            </View>

            <Text style={styles.subFieldLabel}>{t("settings.heightLabel")}</Text>
            {weightUnit === "lbs" ? (
              <View style={styles.imperialHeightRow}>
                <View style={styles.heightFieldWrap}>
                  <TextInput
                    testID="settings-height-feet"
                    accessibilityLabel={`${t("settings.heightLabel")} (${t("settings.heightFeetPlaceholder")})`}
                    style={styles.textInput}
                    value={feetInput}
                    onChangeText={handleChangeFeet}
                    onFocus={keyboardScroll.onInputFocus}
                    placeholder={t("settings.heightFeetPlaceholder")}
                    placeholderTextColor={Colors.textScale.muted}
                    keyboardType="number-pad"
                    returnKeyType="done"
                  />
                </View>
                <View style={styles.heightFieldWrap}>
                  <TextInput
                    testID="settings-height-inches"
                    accessibilityLabel={`${t("settings.heightLabel")} (${t("settings.heightInchesPlaceholder")})`}
                    style={styles.textInput}
                    value={inchesInput}
                    onChangeText={handleChangeInches}
                    onFocus={keyboardScroll.onInputFocus}
                    placeholder={t("settings.heightInchesPlaceholder")}
                    placeholderTextColor={Colors.textScale.muted}
                    keyboardType="decimal-pad"
                    returnKeyType="done"
                  />
                </View>
              </View>
            ) : (
              <TextInput
                testID="settings-height-cm"
                accessibilityLabel={`${t("settings.heightLabel")} (${t("settings.heightCmPlaceholder")})`}
                style={styles.textInput}
                value={cmInput}
                onChangeText={handleChangeCm}
                onFocus={keyboardScroll.onInputFocus}
                placeholder={t("settings.heightCmPlaceholder")}
                placeholderTextColor={Colors.textScale.muted}
                keyboardType="decimal-pad"
                returnKeyType="done"
              />
            )}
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
        </BottomSheetScrollView>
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
    lineHeight: FontSize.lineHeight.xs,
    fontFamily: FONT_FAMILY.bold,
    color: Colors.textScale.secondary,
    marginBottom: Spacing.inputLabelGap,
  },
  subFieldLabel: {
    fontSize: FontSize.xs,
    lineHeight: FontSize.lineHeight.xs,
    fontFamily: FONT_FAMILY.bold,
    color: Colors.textScale.secondary,
    marginBottom: Spacing.inputLabelGap,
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
  sexToggleSpacing: {
    marginBottom: Spacing.sm,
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
    ...VERTICAL_CENTER_TEXT_STYLE,
  },
  segmentTextActive: {
    color: Colors.textScale.inverse,
  },
  imperialHeightRow: {
    flexDirection: "row",
    gap: Spacing.sm,
  },
  heightFieldWrap: {
    flex: 1,
  },
  textInput: {
    minHeight: TOUCH_TARGET.min,
    backgroundColor: Colors.surface.screen,
    borderRadius: RADIUS.sm,
    borderWidth: 1,
    borderColor: Colors.borderInput,
    paddingHorizontal: Spacing.md,
    fontFamily: FONT_FAMILY.medium,
    fontSize: FontSize.sm,
    color: Colors.textScale.primary,
    ...VERTICAL_CENTER_TEXT_STYLE,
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
