import React from "react";
import {
  StyleProp,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  ViewStyle,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { t } from "../i18n";
import Colors from "../constants/Colors";
import FontSize from "../constants/FontSize";
import Spacing, { TOUCH_TARGET } from "../constants/Spacing";

export interface ScreenHeaderProps {
  title: string;
  subtitle?: string;
  onBack?: () => void;
  rightAction?: React.ReactNode;
  tintColor?: string;
  subtitleColor?: string;
  backgroundColor?: string;
  includeTopInset?: boolean;
  backTestID?: string;
  backAccessibilityLabel?: string;
  titleTestID?: string;
  subtitleTestID?: string;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

export function ScreenHeader({
  title,
  subtitle,
  onBack,
  rightAction,
  tintColor = Colors.textScale.primary,
  subtitleColor = Colors.textScale.secondary,
  backgroundColor = Colors.surface.screen,
  includeTopInset = true,
  backTestID = "header-back-button",
  backAccessibilityLabel,
  titleTestID,
  subtitleTestID,
  style,
  testID,
}: ScreenHeaderProps) {
  const insets = useSafeAreaInsets();
  const topPaddingStyle = includeTopInset
    ? { paddingTop: Math.max(insets.top, Spacing.md) + Spacing.xs }
    : undefined;

  return (
    <View
      testID={testID}
      style={[
        styles.header,
        { backgroundColor },
        topPaddingStyle,
        style,
      ]}
    >
      {onBack ? (
        <TouchableOpacity
          testID={backTestID}
          accessibilityRole="button"
          accessibilityLabel={backAccessibilityLabel ?? t("common.back")}
          activeOpacity={0.6}
          onPress={onBack}
          style={styles.backButton}
          hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
        >
          <Ionicons
            name="arrow-back"
            size={24}
            color={tintColor}
            accessible={false}
            importantForAccessibility="no"
          />
        </TouchableOpacity>
      ) : null}

      <View
        style={[
          styles.titleContainer,
          onBack ? styles.titleContainerWithBack : undefined,
        ]}
      >
        <Text
          testID={titleTestID}
          accessibilityRole="header"
          numberOfLines={1}
          ellipsizeMode="tail"
          style={[styles.title, { color: tintColor }]}
        >
          {title}
        </Text>
        {subtitle ? (
          <Text
            testID={subtitleTestID}
            numberOfLines={1}
            ellipsizeMode="tail"
            style={[styles.subtitle, { color: subtitleColor }]}
          >
            {subtitle}
          </Text>
        ) : null}
      </View>

      {rightAction ? <View style={styles.rightSlot}>{rightAction}</View> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: Spacing.screen,
    paddingVertical: Spacing.sm,
  },
  backButton: {
    width: TOUCH_TARGET.icon,
    height: TOUCH_TARGET.icon,
    alignItems: "center",
    justifyContent: "center",
    marginLeft: -10,
    backgroundColor: Colors.transparent,
  },
  titleContainer: {
    flex: 1,
    justifyContent: "center",
  },
  titleContainerWithBack: {
    marginLeft: Spacing.xs,
  },
  title: {
    fontSize: FontSize.lg,
    lineHeight: FontSize.lineHeight.lg,
    fontFamily: FontSize.fontFamily.bold,
    fontWeight: "700",
    textAlign: "left",
  },
  subtitle: {
    fontSize: FontSize.xs,
    lineHeight: FontSize.lineHeight.xs,
    fontFamily: FontSize.fontFamily.regular,
    textAlign: "left",
  },
  rightSlot: {
    marginLeft: Spacing.sm,
    flexDirection: "row",
    alignItems: "center",
  },
});
