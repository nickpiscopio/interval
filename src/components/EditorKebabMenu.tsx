import React, { useCallback, useEffect, useRef, useState } from "react";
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
import FontSize, { VERTICAL_CENTER_TEXT_STYLE } from "../constants/FontSize";
import Spacing, { RADIUS, SHADOWS, TOUCH_TARGET } from "../constants/Spacing";
import { t } from "../i18n";

export const MEASURE_FALLBACK_TIMEOUT_MS = 100;

export interface EditorKebabMenuProps {
  onDelete: () => void;
  deleteLabel: string;
  onShare?: () => void;
  shareLabel?: string;
  onDuplicate?: () => void;
  duplicateLabel?: string;
  triggerTestID?: string;
  menuTestID?: string;
  shareItemTestID?: string;
  duplicateItemTestID?: string;
  deleteItemTestID?: string;
  accessibilityLabel?: string;
}

export function EditorKebabMenu({
  onDelete,
  deleteLabel,
  onShare,
  shareLabel,
  onDuplicate,
  duplicateLabel,
  triggerTestID = "btn-editor-menu",
  menuTestID = "editor-kebab-menu",
  shareItemTestID = "btn-menu-share",
  duplicateItemTestID = "btn-menu-duplicate",
  deleteItemTestID = "btn-menu-delete",
  accessibilityLabel,
}: EditorKebabMenuProps) {
  const insets = useSafeAreaInsets();
  const triggerRef = useRef<React.ComponentRef<typeof View>>(null);
  const requestIdRef = useRef(0);
  const measureFallbackTimerRef = useRef<ReturnType<typeof setTimeout> | null>(
    null
  );
  const [isOpen, setIsOpen] = useState(false);
  const [measuredMenuTop, setMeasuredMenuTop] = useState<number | null>(null);

  const clearMeasureFallbackTimer = useCallback(() => {
    if (measureFallbackTimerRef.current) {
      clearTimeout(measureFallbackTimerRef.current);
      measureFallbackTimerRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => {
      requestIdRef.current += 1;
      clearMeasureFallbackTimer();
    };
  }, [clearMeasureFallbackTimer]);

  const handleOpen = useCallback(() => {
    const requestId = ++requestIdRef.current;
    clearMeasureFallbackTimer();

    const triggerNode = triggerRef.current;
    if (triggerNode && typeof triggerNode.measureInWindow === "function") {
      let settled = false;
      const openWithTop = (top: number | null) => {
        if (settled || requestIdRef.current !== requestId) return;
        settled = true;
        clearMeasureFallbackTimer();
        setMeasuredMenuTop(top);
        setIsOpen(true);
      };

      measureFallbackTimerRef.current = setTimeout(() => {
        openWithTop(null);
      }, MEASURE_FALLBACK_TIMEOUT_MS);

      triggerNode.measureInWindow((_x, y, _width, height) => {
        if (Number.isFinite(y) && Number.isFinite(height) && height > 0) {
          openWithTop(y + height + Spacing.xs);
        } else {
          openWithTop(null);
        }
      });
      return;
    }

    setMeasuredMenuTop(null);
    setIsOpen(true);
  }, [clearMeasureFallbackTimer]);

  const handleClose = useCallback(() => {
    requestIdRef.current += 1;
    clearMeasureFallbackTimer();
    setIsOpen(false);
  }, [clearMeasureFallbackTimer]);

  const handleSharePress = useCallback(() => {
    handleClose();
    onShare?.();
  }, [handleClose, onShare]);

  const handleDuplicatePress = useCallback(() => {
    handleClose();
    onDuplicate?.();
  }, [handleClose, onDuplicate]);

  const handleDeletePress = useCallback(() => {
    handleClose();
    onDelete();
  }, [handleClose, onDelete]);

  const resolvedShareLabel = shareLabel ?? t("common.share");
  const resolvedDuplicateLabel = duplicateLabel ?? t("common.duplicate");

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
          accessibilityState={{ expanded: isOpen }}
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
            {onShare ? (
              <TouchableOpacity
                testID={shareItemTestID}
                accessibilityRole="button"
                accessibilityLabel={resolvedShareLabel}
                style={styles.menuItem}
                activeOpacity={0.7}
                onPress={handleSharePress}
              >
                <Ionicons
                  name="share-outline"
                  size={18}
                  color={Colors.textScale.primary}
                />
                <Text style={styles.duplicateText}>{resolvedShareLabel}</Text>
              </TouchableOpacity>
            ) : null}
            {onDuplicate ? (
              <TouchableOpacity
                testID={duplicateItemTestID}
                accessibilityRole="button"
                accessibilityLabel={resolvedDuplicateLabel}
                style={styles.menuItem}
                activeOpacity={0.7}
                onPress={handleDuplicatePress}
              >
                <Ionicons
                  name="copy-outline"
                  size={18}
                  color={Colors.textScale.primary}
                />
                <Text style={styles.duplicateText}>
                  {resolvedDuplicateLabel}
                </Text>
              </TouchableOpacity>
            ) : null}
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
  duplicateText: {
    fontSize: FontSize.sm,
    fontFamily: FontSize.fontFamily.bold,
    color: Colors.textScale.primary,
    ...VERTICAL_CENTER_TEXT_STYLE,
  },
  deleteText: {
    fontSize: FontSize.sm,
    fontFamily: FontSize.fontFamily.bold,
    color: Colors.destructive,
    ...VERTICAL_CENTER_TEXT_STYLE,
  },
});
