import React from "react";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";

import {
  BAND_COLORS,
  BAND_COLOR_HEX,
  BandColor,
} from "../model/LiftingWorkout";
import { t } from "../i18n";
import Colors from "../constants/Colors";
import FontSize, { VERTICAL_CENTER_TEXT_STYLE } from "../constants/FontSize";
import Spacing, { COMPACT_CONTROL, RADIUS, TOUCH_TARGET } from "../constants/Spacing";

export interface BandColorPickerProps {
  usedBand: boolean;
  bandColor: BandColor;
  onToggleBand: () => void;
  onSelectColor: (color: BandColor) => void;
  toggleTestID: string;
  colorTestIDPrefix: string;
  showColorLabel?: boolean;
}

export function BandColorPicker({
  usedBand,
  bandColor,
  onToggleBand,
  onSelectColor,
  toggleTestID,
  colorTestIDPrefix,
  showColorLabel = false,
}: BandColorPickerProps) {
  return (
    <View style={styles.bandSection}>
      <TouchableOpacity
        testID={toggleTestID}
        accessibilityRole="switch"
        accessibilityLabel={t("lifting.fitnessBandLabel")}
        accessibilityState={{ checked: usedBand }}
        style={styles.bandToggleRow}
        activeOpacity={0.7}
        onPress={() => {
          Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
          onToggleBand();
        }}
      >
        <Ionicons
          name={usedBand ? "checkbox" : "square-outline"}
          size={22}
          color={usedBand ? Colors.primary : Colors.textScale.muted}
        />
        <Text style={styles.bandToggleText}>
          {t("lifting.fitnessBandLabel")}
        </Text>
      </TouchableOpacity>

      {usedBand && (
        <View style={styles.bandColorPalette}>
          {showColorLabel && (
            <Text style={styles.inputLabel}>{t("lifting.bandColorLabel")}</Text>
          )}
          <View style={styles.bandColorRow}>
            {BAND_COLORS.map((color) => {
              const selected = bandColor === color;
              return (
                <TouchableOpacity
                  key={color}
                  testID={`${colorTestIDPrefix}-${color}`}
                  accessibilityRole="button"
                  accessibilityLabel={t(`lifting.bandColors.${color}`)}
                  accessibilityState={{ selected }}
                  hitSlop={COMPACT_CONTROL.chip.hitSlop}
                  style={[
                    styles.bandColorChip,
                    selected && styles.bandColorChipSelected,
                  ]}
                  onPress={() => {
                    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                    onSelectColor(color);
                  }}
                >
                  <View
                    style={[
                      styles.bandColorDot,
                      { backgroundColor: BAND_COLOR_HEX[color] },
                    ]}
                  />
                  <Text
                    style={[
                      styles.bandColorLabel,
                      selected && styles.bandColorLabelSelected,
                    ]}
                  >
                    {t(`lifting.bandColors.${color}`)}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  bandSection: {
    gap: Spacing.sm,
  },
  bandToggleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.sm,
    minHeight: TOUCH_TARGET.icon,
  },
  bandToggleText: {
    fontSize: FontSize.sm,
    fontFamily: FontSize.fontFamily.bold,
    color: Colors.textScale.primary,
  },
  bandColorPalette: {
    gap: Spacing.xs,
  },
  inputLabel: {
    fontSize: FontSize.xs,
    fontFamily: FontSize.fontFamily.bold,
    color: Colors.textScale.secondary,
    marginBottom: Spacing.inputLabelGap,
  },
  bandColorRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: Spacing.sm,
  },
  bandColorChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.xs,
    minHeight: COMPACT_CONTROL.chip.minHeight,
    paddingHorizontal: COMPACT_CONTROL.chip.paddingHorizontal,
    paddingVertical: COMPACT_CONTROL.chip.paddingVertical,
    borderRadius: RADIUS.full,
    borderWidth: 1,
    borderColor: Colors.borderDefault,
    backgroundColor: Colors.surface.card,
  },
  bandColorChipSelected: {
    borderColor: Colors.primary,
    backgroundColor: Colors.surface.tintActive,
  },
  bandColorDot: {
    width: 12,
    height: 12,
    borderRadius: RADIUS.full,
  },
  bandColorLabel: {
    fontSize: FontSize.xs,
    fontFamily: FontSize.fontFamily.medium,
    color: Colors.textScale.secondary,
    ...VERTICAL_CENTER_TEXT_STYLE,
  },
  bandColorLabelSelected: {
    fontFamily: FontSize.fontFamily.bold,
    color: Colors.primary,
  },
});
