import React, { useCallback, useState } from "react";
import { Keyboard, LayoutChangeEvent, StyleSheet, View } from "react-native";
import { CommonActions } from "@react-navigation/native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { PrimaryButton } from "./PrimaryButton";
import Colors from "../constants/Colors";
import Spacing, { TOUCH_TARGET } from "../constants/Spacing";
import { PRIMARY_FAB_SIZE } from "../hooks/useCollapsibleEditorHeader";
import { t } from "../i18n";

export const DEFAULT_DONE_FOOTER_CONTENT_HEIGHT =
  Spacing.sm + TOUCH_TARGET.cta;

export interface EditorDoneFooterNavigationLike {
  canGoBack?: () => boolean;
  popToTop?: () => void;
  goBack: () => void;
  dispatch?: (action: any) => void;
}

export function navigateToEditorRoot(
  navigation: EditorDoneFooterNavigationLike
): void {
  if (typeof navigation.canGoBack === "function" && !navigation.canGoBack()) {
    navigation.dispatch?.(
      CommonActions.reset({
        index: 0,
        routes: [{ name: "Root" }],
      })
    );
  } else if (typeof navigation.popToTop === "function") {
    navigation.popToTop();
  } else {
    navigation.goBack();
  }
}

export async function executeEditorDonePress({
  hasUnsavedChanges,
  persistDraft,
  allowNextExit,
  navigation,
}: {
  hasUnsavedChanges: boolean;
  persistDraft: (options: {
    silent: boolean;
    onDiscard: () => void;
  }) => Promise<unknown>;
  allowNextExit: () => void;
  navigation: EditorDoneFooterNavigationLike;
}): Promise<void> {
  Keyboard.dismiss();
  const exitToRoot = () => {
    allowNextExit();
    navigateToEditorRoot(navigation);
  };
  if (hasUnsavedChanges) {
    const saved = await persistDraft({
      silent: false,
      onDiscard: exitToRoot,
    });
    if (!saved) return;
  }
  exitToRoot();
}

export function useEditorDoneFooterMetrics(
  isDoneMode: boolean,
  defaultMetrics: { fabBottomOffset: number; listBottomPadding: number }
) {
  const insets = useSafeAreaInsets();
  const [measuredFooterHeight, setMeasuredFooterHeight] = useState<
    number | null
  >(null);

  const handleFooterLayout = useCallback((event: LayoutChangeEvent) => {
    const height = event.nativeEvent?.layout?.height;
    if (!Number.isFinite(height) || height <= 0) return;
    setMeasuredFooterHeight((prev) => (prev === height ? prev : height));
  }, []);

  if (!isDoneMode) {
    return {
      fabBottomOffset: defaultMetrics.fabBottomOffset,
      listBottomPadding: defaultMetrics.listBottomPadding,
      handleFooterLayout,
    };
  }

  const fallbackFooterHeight =
    DEFAULT_DONE_FOOTER_CONTENT_HEIGHT + Math.max(insets.bottom, Spacing.md);
  const effectiveFooterHeight = measuredFooterHeight ?? fallbackFooterHeight;

  return {
    fabBottomOffset: effectiveFooterHeight + Spacing.md,
    listBottomPadding: Spacing.md + PRIMARY_FAB_SIZE + Spacing.md,
    handleFooterLayout,
  };
}

export interface EditorDoneFooterProps {
  onPress: () => void;
  onLayout?: (event: LayoutChangeEvent) => void;
  containerTestID?: string;
  buttonTestID?: string;
}

export function EditorDoneFooter({
  onPress,
  onLayout,
  containerTestID = "editor-done-footer",
  buttonTestID = "btn-editor-done",
}: EditorDoneFooterProps) {
  const insets = useSafeAreaInsets();

  return (
    <View
      testID={containerTestID}
      onLayout={onLayout}
      style={[
        styles.footer,
        { paddingBottom: Math.max(insets.bottom, Spacing.md) },
      ]}
    >
      <PrimaryButton
        testID={buttonTestID}
        title={t("common.done")}
        onPress={onPress}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  footer: {
    paddingHorizontal: Spacing.screen,
    paddingTop: Spacing.sm,
    backgroundColor: Colors.surface.screen,
  },
});
