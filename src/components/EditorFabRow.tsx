import React from "react";
import { StyleSheet, TouchableOpacity, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";

import Colors from "../constants/Colors";
import Spacing, { RADIUS, SHADOWS } from "../constants/Spacing";
import {
  FAB_ROW_GAP,
  PRIMARY_FAB_SIZE,
  UNDO_FAB_SIZE,
} from "../hooks/useCollapsibleEditorHeader";
import { t } from "../i18n";

export interface EditorFabRowProps {
  bottomOffset: number;
  canUndo: boolean;
  onUndo: () => void;
  onAdd: () => void;
  addAccessibilityLabel: string;
  addTestID: string;
  containerTestID?: string;
  undoTestID?: string;
}

export function EditorFabRow({
  bottomOffset,
  canUndo,
  onUndo,
  onAdd,
  addAccessibilityLabel,
  addTestID,
  containerTestID = "editor-fab-row",
  undoTestID = "btn-editor-undo",
}: EditorFabRowProps) {
  return (
    <View
      testID={containerTestID}
      style={[styles.fabContainer, { bottom: bottomOffset }]}
    >
      {canUndo ? (
        <TouchableOpacity
          testID={undoTestID}
          accessibilityRole="button"
          accessibilityLabel={t("accessibility.undo")}
          style={styles.undoFab}
          activeOpacity={0.8}
          onPress={onUndo}
        >
          <Ionicons
            name="arrow-undo-outline"
            size={20}
            color={Colors.textScale.primary}
          />
        </TouchableOpacity>
      ) : null}

      <TouchableOpacity
        testID={addTestID}
        accessibilityRole="button"
        accessibilityLabel={addAccessibilityLabel}
        style={styles.primaryFab}
        activeOpacity={0.85}
        onPress={onAdd}
      >
        <Ionicons name="add" size={28} color={Colors.white} />
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  fabContainer: {
    position: "absolute",
    right: Spacing.screen,
    flexDirection: "row",
    alignItems: "center",
    gap: FAB_ROW_GAP,
    zIndex: 20,
  },
  undoFab: {
    width: UNDO_FAB_SIZE,
    height: UNDO_FAB_SIZE,
    borderRadius: RADIUS.md,
    backgroundColor: Colors.surface.card,
    borderWidth: 1,
    borderColor: Colors.borderDefault,
    alignItems: "center",
    justifyContent: "center",
    ...SHADOWS.fab,
  },
  primaryFab: {
    width: PRIMARY_FAB_SIZE,
    height: PRIMARY_FAB_SIZE,
    borderRadius: RADIUS.md,
    backgroundColor: Colors.primary,
    alignItems: "center",
    justifyContent: "center",
    ...SHADOWS.fab,
  },
});
