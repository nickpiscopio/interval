import React, { useEffect, useState } from "react";
import {
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";

import {
  BAND_COLORS,
  BAND_COLOR_HEX,
  BandColor,
  SetResistanceType,
  normalizeBandColors,
} from "../model/LiftingWorkout";
import { WeightUnit } from "../utils/weightUnits";
import { ResistanceBandIcon } from "./ResistanceBandIcon";
import { useKeyboardViewportFocus } from "./KeyboardViewport";
import { t } from "../i18n";
import Colors from "../constants/Colors";
import FontSize, { VERTICAL_CENTER_TEXT_STYLE } from "../constants/FontSize";
import Spacing, { RADIUS, TOUCH_TARGET } from "../constants/Spacing";

export const SET_ROW_COL_INDEX_WIDTH = 24;
export const SET_ROW_COL_MODE_WIDTH = TOUCH_TARGET.icon;
export const SET_ROW_COL_ACTION_WIDTH = TOUCH_TARGET.icon;

export interface SetResistanceRowProps {
  setNumber: number;
  resistanceType: SetResistanceType;
  weightText: string;
  bandColors: BandColor[];
  repsText: string;
  weightUnit: WeightUnit;
  canRemove: boolean;
  onToggleResistanceType: () => void;
  onChangeWeight: (text: string) => void;
  onToggleBandColor: (color: BandColor) => void;
  onChangeReps: (text: string) => void;
  onRemove: () => void;
  weightInputTestID: string;
  repsInputTestID: string;
  modeToggleTestID: string;
  bandPillTestID: string;
  bandPickerTestID: string;
  bandColorTestIDPrefix: string;
  removeButtonTestID: string;
  /** Optional TextInput replacement (e.g. BottomSheetTextInput inside @gorhom/bottom-sheet). */
  TextInputComponent?: React.ComponentType<any>;
}

export function formatBandPillLabel(bandColors: BandColor[]): string {
  const normalized = normalizeBandColors(bandColors);
  if (normalized.length === 1) {
    return t(`lifting.bandColors.${normalized[0]}`);
  }
  if (normalized.length === 2) {
    return `${t(`lifting.bandColors.${normalized[0]}`)} + ${t(
      `lifting.bandColors.${normalized[1]}`
    )}`;
  }
  return t("lifting.bandsCountSummary", { count: normalized.length });
}

export function SetResistanceRow({
  setNumber,
  resistanceType,
  weightText,
  bandColors,
  repsText,
  weightUnit,
  canRemove,
  onToggleResistanceType,
  onChangeWeight,
  onToggleBandColor,
  onChangeReps,
  onRemove,
  weightInputTestID,
  repsInputTestID,
  modeToggleTestID,
  bandPillTestID,
  bandPickerTestID,
  bandColorTestIDPrefix,
  removeButtonTestID,
  TextInputComponent = TextInput,
}: SetResistanceRowProps) {
  const notifyInputFocus = useKeyboardViewportFocus();
  const [isColorPickerOpen, setIsColorPickerOpen] = useState(false);

  useEffect(() => {
    if (resistanceType !== "band" && isColorPickerOpen) {
      setIsColorPickerOpen(false);
    }
  }, [resistanceType, isColorPickerOpen]);

  const isBand = resistanceType === "band";
  const normalizedBandColors = normalizeBandColors(bandColors);
  const localizedColorNames = normalizedBandColors
    .map((color) => t(`lifting.bandColors.${color}`))
    .join(", ");
  const bandPillLabel = formatBandPillLabel(normalizedBandColors);

  return (
    <View style={styles.container}>
      <View style={styles.setRow}>
        <View style={styles.setColIndex}>
          <Text style={styles.setNumber}>{setNumber}</Text>
        </View>

        <TextInputComponent
          testID={repsInputTestID}
          accessibilityLabel={t("lifting.repsHeader")}
          style={[styles.setInput, styles.setColReps]}
          keyboardType="number-pad"
          placeholder="10"
          placeholderTextColor={Colors.textScale.muted}
          value={repsText}
          onChangeText={onChangeReps}
          onFocus={notifyInputFocus}
        />

        {isBand ? (
          <TouchableOpacity
            testID={bandPillTestID}
            accessibilityRole="button"
            accessibilityLabel={t("lifting.selectBandColor", {
              set: setNumber,
              color: localizedColorNames,
            })}
            accessibilityState={{ expanded: isColorPickerOpen }}
            activeOpacity={0.7}
            style={[
              styles.bandPill,
              styles.setColWeight,
              isColorPickerOpen && styles.bandPillOpen,
            ]}
            onPress={() => {
              Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
              setIsColorPickerOpen((prev) => !prev);
            }}
          >
            <View style={styles.bandDotsGroup}>
              {normalizedBandColors.map((color, dotIdx) => (
                <View
                  key={color}
                  testID={`${bandPillTestID}-dot-${color}`}
                  style={[
                    styles.bandPillDot,
                    dotIdx > 0 && styles.bandPillDotOverlap,
                    { backgroundColor: BAND_COLOR_HEX[color] },
                  ]}
                />
              ))}
            </View>
            <Text style={styles.bandPillText} numberOfLines={1}>
              {bandPillLabel}
            </Text>
            <Ionicons
              name={isColorPickerOpen ? "chevron-up" : "chevron-down"}
              size={14}
              color={Colors.textScale.secondary}
            />
          </TouchableOpacity>
        ) : (
          <TextInputComponent
            testID={weightInputTestID}
            accessibilityLabel={t("lifting.weightHeader", { unit: weightUnit })}
            style={[styles.setInput, styles.setColWeight]}
            keyboardType="decimal-pad"
            placeholder="0"
            placeholderTextColor={Colors.textScale.muted}
            value={weightText}
            onChangeText={onChangeWeight}
            onFocus={notifyInputFocus}
          />
        )}

        <TouchableOpacity
          testID={modeToggleTestID}
          accessibilityRole="button"
          accessibilityLabel={
            isBand
              ? t("lifting.switchToWeight", { set: setNumber })
              : t("lifting.switchToBand", { set: setNumber })
          }
          accessibilityState={{ selected: isBand }}
          hitSlop={{ top: 4, bottom: 4, left: 4, right: 4 }}
          activeOpacity={0.7}
          style={[
            styles.modeToggleBtn,
            isBand && styles.modeToggleBtnBand,
          ]}
          onPress={() => {
            Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
            onToggleResistanceType();
          }}
        >
          {isBand ? (
            <ResistanceBandIcon size={18} color={Colors.primary} />
          ) : (
            <Ionicons
              name="barbell-outline"
              size={18}
              color={Colors.textScale.secondary}
            />
          )}
        </TouchableOpacity>

        <View style={styles.setColAction}>
          {canRemove && (
            <TouchableOpacity
              testID={removeButtonTestID}
              accessibilityRole="button"
              accessibilityLabel={t("lifting.removeSet")}
              hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
              style={styles.removeSetBtn}
              onPress={onRemove}
            >
              <Ionicons
                name="close-circle-outline"
                size={20}
                color={Colors.textScale.muted}
              />
            </TouchableOpacity>
          )}
        </View>
      </View>

      {isBand && isColorPickerOpen && (
        <View testID={bandPickerTestID} style={styles.dotPickerRow}>
          {BAND_COLORS.map((color) => {
            const selected = normalizedBandColors.includes(color);
            return (
              <TouchableOpacity
                key={color}
                testID={`${bandColorTestIDPrefix}-${color}`}
                accessibilityRole="button"
                accessibilityLabel={t(`lifting.bandColors.${color}`)}
                accessibilityState={{ selected }}
                hitSlop={{ top: 4, bottom: 4, left: 4, right: 4 }}
                activeOpacity={0.7}
                style={[
                  styles.colorDotTouch,
                  selected && styles.colorDotTouchSelected,
                ]}
                onPress={() => {
                  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                  onToggleBandColor(color);
                }}
              >
                <View
                  style={[
                    styles.colorDot,
                    { backgroundColor: BAND_COLOR_HEX[color] },
                  ]}
                />
              </TouchableOpacity>
            );
          })}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    marginBottom: Spacing.sm,
  },
  setRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.xs,
  },
  setColIndex: {
    width: SET_ROW_COL_INDEX_WIDTH,
    alignItems: "center",
    justifyContent: "center",
  },
  setNumber: {
    fontSize: FontSize.sm,
    fontFamily: FontSize.fontFamily.bold,
    color: Colors.textScale.secondary,
  },
  modeToggleBtn: {
    width: SET_ROW_COL_MODE_WIDTH,
    minHeight: TOUCH_TARGET.min,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: Colors.borderInput,
    backgroundColor: Colors.neutralAction.surface,
    alignItems: "center",
    justifyContent: "center",
  },
  modeToggleBtnBand: {
    borderColor: Colors.primary,
    backgroundColor: Colors.surface.tintActive,
  },
  setColWeight: {
    flex: 1.25,
  },
  setColReps: {
    flex: 0.85,
  },
  setColAction: {
    width: SET_ROW_COL_ACTION_WIDTH,
    alignItems: "center",
    justifyContent: "center",
  },
  setInput: {
    borderWidth: 1,
    borderColor: Colors.borderInput,
    borderRadius: RADIUS.md,
    paddingHorizontal: Spacing.sm,
    paddingVertical: Spacing.sm,
    fontSize: FontSize.base,
    fontFamily: FontSize.fontFamily.medium,
    color: Colors.textScale.primary,
    textAlign: "center",
    textAlignVertical: "center",
    includeFontPadding: false,
    minHeight: TOUCH_TARGET.min,
  },
  bandPill: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: Spacing.xs,
    borderWidth: 1,
    borderColor: Colors.borderInput,
    borderRadius: RADIUS.md,
    paddingHorizontal: Spacing.sm,
    paddingVertical: Spacing.sm,
    backgroundColor: Colors.surface.card,
    minHeight: TOUCH_TARGET.min,
  },
  bandPillOpen: {
    borderColor: Colors.primary,
    backgroundColor: Colors.surface.tintActive,
  },
  bandDotsGroup: {
    flexDirection: "row",
    alignItems: "center",
  },
  bandPillDot: {
    width: 12,
    height: 12,
    borderRadius: RADIUS.full,
    borderWidth: 1.5,
    borderColor: Colors.surface.card,
  },
  bandPillDotOverlap: {
    marginLeft: -4,
  },
  bandPillText: {
    fontSize: FontSize.sm,
    fontFamily: FontSize.fontFamily.bold,
    fontWeight: "700",
    color: Colors.textScale.primary,
    flexShrink: 1,
    ...VERTICAL_CENTER_TEXT_STYLE,
  },
  removeSetBtn: {
    width: SET_ROW_COL_ACTION_WIDTH,
    height: TOUCH_TARGET.icon,
    alignItems: "center",
    justifyContent: "center",
  },
  dotPickerRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: Spacing.xs,
    paddingVertical: Spacing.xs,
    paddingHorizontal: Spacing.xs,
    borderRadius: RADIUS.md,
    backgroundColor: Colors.neutralAction.surface,
  },
  colorDotTouch: {
    width: TOUCH_TARGET.icon,
    height: TOUCH_TARGET.icon,
    borderRadius: RADIUS.full,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 2,
    borderColor: Colors.transparent,
  },
  colorDotTouchSelected: {
    borderColor: Colors.primary,
    backgroundColor: Colors.surface.tintActive,
  },
  colorDot: {
    width: 20,
    height: 20,
    borderRadius: RADIUS.full,
  },
});
