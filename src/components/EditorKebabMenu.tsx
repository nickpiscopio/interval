import React, { useCallback, useRef, useState } from "react";
import {
  Modal,
  Pressable,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import Colors from "../constants/Colors";
import FontSize from "../constants/FontSize";
import Spacing, { RADIUS, SHADOWS, TOUCH_TARGET } from "../constants/Spacing";
import { t } from "../i18n";

export interface EditorKebabMenuProps {
  onDelete: () => void;
  deleteLabel: string;
  triggerTestID?: string;
  menuTestID?: string;
  deleteItemTestID?: string;
  accessibilityLabel?: string;
}

export function EditorKebabMenu({
  onDelete,
  deleteLabel,
  triggerTestID = "btn-editor-menu",
  menuTestID = "editor-kebab-menu",
  deleteItemTestID = "btn-menu-delete",
  accessibilityLabel,
}: EditorKebabMenuProps) {
  const insets = useSafeAreaInsets();
  const triggerRef = useRef<React.ComponentRef<typeof View>>(null);
  const [isOpen, setIsOpen] = useState(false);
  const [measuredMenuTop, setMeasuredMenuTop] = useState<number | null>(null);

  const handleOpen = useCallback(() => {
    const triggerNode = triggerRef.current;
    if (triggerNode && typeof triggerNode.measureInWindow === "function") {
      let didMeasureSynchronously = false;
      triggerNode.measureInWindow((_x, y, _width, height) => {
        didMeasureSynchronously = true;
        if (Number.isFinite(y) && Number.isFinite(height) && height > 0) {
          setMeasuredMenuTop(y + height + Spacing.xs);
        } else {
          setMeasuredMenuTop(null);
        }
        setIsOpen(true);
      });
      if (!didMeasureSynchronously) {
        setMeasuredMenuTop(null);
        setIsOpen(true);
      }
      return;
    }

    setMeasuredMenuTop(null);
    setIsOpen(true);
  }, []);

  const handleClose = useCallback(() => {
    setIsOpen(false);
  }, []);

  const handleDeletePress = useCallback(() => {
    setIsOpen(false);
    onDelete();
  }, [onDelete]);

  const fallbackMenuTop =
    Math.max(insets.top, Spacing.md) + Spacing.sm + TOUCH_TARGET.min;
  const menuTop = measuredMenuTop ?? fallbackMenuTop;

  return (
    <>
      <View ref={triggerRef} collapsable={false}>
        <TouchableOpacity
          testID={triggerTestID}
          accessibilityRole="button"
          accessibilityLabel={accessibilityLabel ?? t("accessibility.moreOptions")}
          style={styles.triggerButton}
          activeOpacity={0.6}
          onPress={handleOpen}
        >
          <Ionicons
            name="ellipsis-vertical"
            size={22}
            color={Colors.textScale.primary}
          />
        </TouchableOpacity>
      </View>

      <Modal
        transparent
        statusBarTranslucent
        visible={isOpen}
        animationType="fade"
        onRequestClose={handleClose}
      >
        <View style={styles.modalRoot}>
          <Pressable
            testID="editor-kebab-menu-backdrop"
            style={StyleSheet.absoluteFill}
            onPress={handleClose}
          />
          <View
            testID={menuTestID}
            style={[styles.menuCard, { top: menuTop, right: Spacing.screen }]}
          >
            <TouchableOpacity
              testID={deleteItemTestID}
              accessibilityRole="button"
              accessibilityLabel={deleteLabel}
              style={styles.menuItem}
              activeOpacity={0.7}
              onPress={handleDeletePress}
            >
              <Ionicons
                name="trash-outline"
                size={18}
                color={Colors.destructive}
              />
              <Text style={styles.deleteText}>{deleteLabel}</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  triggerButton: {
    width: TOUCH_TARGET.icon,
    height: TOUCH_TARGET.icon,
    marginRight: -10,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: Colors.transparent,
  },
  modalRoot: {
    flex: 1,
  },
  menuCard: {
    position: "absolute",
    minWidth: 180,
    backgroundColor: Colors.surface.card,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: Colors.borderDefault,
    paddingVertical: Spacing.xs,
    ...SHADOWS.floating,
  },
  menuItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.sm,
    paddingHorizontal: Spacing.md,
    minHeight: TOUCH_TARGET.icon,
  },
  deleteText: {
    fontSize: FontSize.sm,
    fontFamily: FontSize.fontFamily.bold,
    color: Colors.destructive,
  },
});
