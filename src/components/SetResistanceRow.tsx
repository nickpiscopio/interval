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
} from "../model/LiftingWorkout";
import { WeightUnit } from "../utils/weightUnits";
import { t } from "../i18n";
import Colors from "../constants/Colors";
import FontSize from "../constants/FontSize";
import Spacing, { RADIUS, TOUCH_TARGET } from "../constants/Spacing";

export const SET_ROW_COL_INDEX_WIDTH = 24;
export const SET_ROW_COL_MODE_WIDTH = TOUCH_TARGET.icon;
export const SET_ROW_COL_ACTION_WIDTH = TOUCH_TARGET.icon;
export const SET_ROW_WEIGHT_OFFSET =
  SET_ROW_COL_INDEX_WIDTH +
  Spacing.xs +
  SET_ROW_COL_MODE_WIDTH +
  Spacing.xs;

export interface SetResistanceRowProps {
  setNumber: number;
  resistanceType: SetResistanceType;
  weightText: string;
  bandColor: BandColor;
  repsText: string;
  weightUnit: WeightUnit;
  canRemove: boolean;
  onToggleResistanceType: () => void;
  onChangeWeight: (text: string) => void;
  onSelectBandColor: (color: BandColor) => void;
  onChangeReps: (text: string) => void;
  onRemove: () => void;
  weightInputTestID: string;
  repsInputTestID: string;
  modeToggleTestID: string;
  bandPillTestID: string;
  bandPickerTestID: string;
  bandColorTestIDPrefix: string;
  removeButtonTestID: string;
}

export function SetResistanceRow({
  setNumber,
  resistanceType,
  weightText,
  bandColor,
  repsText,
  weightUnit,
  canRemove,
  onToggleResistanceType,
  onChangeWeight,
  onSelectBandColor,
  onChangeReps,
  onRemove,
  weightInputTestID,
  repsInputTestID,
  modeToggleTestID,
  bandPillTestID,
  bandPickerTestID,
  bandColorTestIDPrefix,
  removeButtonTestID,
}: SetResistanceRowProps) {
  const [isColorPickerOpen, setIsColorPickerOpen] = useState(false);

  useEffect(() => {
    if (resistanceType !== "band" && isColorPickerOpen) {
      setIsColorPickerOpen(false);
    }
  }, [resistanceType, isColorPickerOpen]);

  const isBand = resistanceType === "band";
  const bandColorName = t(`lifting.bandColors.${bandColor}`);

  return (
    <View style={styles.container}>
      <View style={styles.setRow}>
        <View style={styles.setColIndex}>
          <Text style={styles.setNumber}>{setNumber}</Text>
        </View>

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
          <Ionicons
            name={isBand ? "fitness-outline" : "barbell-outline"}
            size={18}
            color={isBand ? Colors.primary : Colors.textScale.secondary}
          />
        </TouchableOpacity>

        {isBand ? (
          <TouchableOpacity
            testID={bandPillTestID}
            accessibilityRole="button"
            accessibilityLabel={t("lifting.selectBandColor", {
              set: setNumber,
              color: bandColorName,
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
            <View
              style={[
                styles.bandPillDot,
                { backgroundColor: BAND_COLOR_HEX[bandColor] },
              ]}
            />
            <Text style={styles.bandPillText} numberOfLines={1}>
              {bandColorName}
            </Text>
            <Ionicons
              name={isColorPickerOpen ? "chevron-up" : "chevron-down"}
              size={14}
              color={Colors.textScale.secondary}
            />
          </TouchableOpacity>
        ) : (
          <TextInput
            testID={weightInputTestID}
            accessibilityLabel={t("lifting.weightHeader", { unit: weightUnit })}
            style={[styles.setInput, styles.setColWeight]}
            keyboardType="decimal-pad"
            placeholder="0"
            placeholderTextColor={Colors.textScale.muted}
            value={weightText}
            onChangeText={onChangeWeight}
          />
        )}

        <TextInput
          testID={repsInputTestID}
          accessibilityLabel={t("lifting.repsHeader")}
          style={[styles.setInput, styles.setColReps]}
          keyboardType="number-pad"
          placeholder="10"
          placeholderTextColor={Colors.textScale.muted}
          value={repsText}
          onChangeText={onChangeReps}
        />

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
            const selected = bandColor === color;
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
                  onSelectBandColor(color);
                  setIsColorPickerOpen(false);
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
    borderRadius: RADIUS.sm,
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
    borderRadius: RADIUS.sm,
    paddingHorizontal: Spacing.sm,
    paddingVertical: Spacing.sm,
    fontSize: FontSize.base,
    fontFamily: FontSize.fontFamily.medium,
    color: Colors.textScale.primary,
    textAlign: "center",
    minHeight: TOUCH_TARGET.min,
  },
  bandPill: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: Spacing.xs,
    borderWidth: 1,
    borderColor: Colors.borderInput,
    borderRadius: RADIUS.sm,
    paddingHorizontal: Spacing.sm,
    paddingVertical: Spacing.sm,
    backgroundColor: Colors.surface.card,
    minHeight: TOUCH_TARGET.min,
  },
  bandPillOpen: {
    borderColor: Colors.primary,
    backgroundColor: Colors.surface.tintActive,
  },
  bandPillDot: {
    width: 12,
    height: 12,
    borderRadius: RADIUS.full,
  },
  bandPillText: {
    fontSize: FontSize.sm,
    fontFamily: FontSize.fontFamily.bold,
    fontWeight: "700",
    color: Colors.textScale.primary,
    flexShrink: 1,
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
    justifyContent: "space-around",
    marginTop: Spacing.xs,
    paddingVertical: Spacing.xs,
    paddingHorizontal: Spacing.sm,
    borderRadius: RADIUS.sm,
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
    width: 22,
    height: 22,
    borderRadius: RADIUS.full,
  },
});
