import React from "react";
import {
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { StatusBar } from "expo-status-bar";
import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import * as Haptics from "expo-haptics";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { RootStackScreenProps } from "../types";
import { useAlert } from "../context/AlertContext";
import { t } from "../i18n";
import Colors from "../constants/Colors";
import FontSize from "../constants/FontSize";
import Spacing, { RADIUS, SHADOWS, TOUCH_TARGET } from "../constants/Spacing";

export default function AddWorkoutChooserScreen({
  navigation,
}: RootStackScreenProps<"AddWorkoutChooser">) {
  const insets = useSafeAreaInsets();
  const { showAlert } = useAlert();

  function handleGenerateLifting() {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    showAlert({
      title: t("addWorkoutChooser.comingSoonTitle"),
      message: t("addWorkoutChooser.comingSoonMessage"),
      icon: "info",
      buttons: [{ text: t("common.ok") }],
    });
  }

  function handleGenerateHiit() {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    navigation.navigate("GenerateTimer");
  }

  function handleCreateLifting() {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    showAlert({
      title: t("addWorkoutChooser.comingSoonTitle"),
      message: t("addWorkoutChooser.comingSoonMessage"),
      icon: "info",
      buttons: [{ text: t("common.ok") }],
    });
  }

  function handleCreateTimer() {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    navigation.navigate("CreateTimer");
  }

  return (
    <View style={styles.screen}>
      <StatusBar style="dark" />

      <View
        style={[
          styles.header,
          { paddingTop: Math.max(insets.top, 16) + Spacing.xs },
        ]}
      >
        <TouchableOpacity
          testID="header-back-button"
          accessibilityLabel={t("common.back")}
          activeOpacity={0.6}
          onPress={() => navigation.goBack()}
          style={styles.backButton}
          hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
        >
          <Ionicons
            name="arrow-back"
            size={24}
            color={Colors.textScale.primary}
          />
        </TouchableOpacity>
        <Text style={styles.headerTitle} numberOfLines={1} ellipsizeMode="tail">
          {t("addWorkoutChooser.title")}
        </Text>
        <View style={styles.headerRightPlaceholder} />
      </View>

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={[
          styles.content,
          { paddingBottom: Math.max(insets.bottom, Spacing.md) + Spacing.lg },
        ]}
      >
        <Text style={styles.subtitle}>{t("addWorkoutChooser.subtitle")}</Text>

        <TouchableOpacity
          testID="chooser-generate-lifting"
          accessibilityLabel={t("addWorkoutChooser.generateLiftingTitle")}
          style={styles.card}
          activeOpacity={0.85}
          onPress={handleGenerateLifting}
        >
          <LinearGradient
            colors={Colors.aiGradient}
            start={Colors.aiGradientCoordinates.start}
            end={Colors.aiGradientCoordinates.end}
            style={styles.iconContainer}
          >
            <Ionicons name="sparkles" size={22} color={Colors.white} />
          </LinearGradient>
          <View style={styles.cardBody}>
            <Text style={styles.cardTitle}>
              {t("addWorkoutChooser.generateLiftingTitle")}
            </Text>
            <Text style={styles.cardSubtitle}>
              {t("addWorkoutChooser.generateLiftingSubtitle")}
            </Text>
          </View>
          <Ionicons
            name="chevron-forward"
            size={20}
            color={Colors.textScale.muted}
          />
        </TouchableOpacity>

        <TouchableOpacity
          testID="chooser-generate-hiit"
          accessibilityLabel={t("addWorkoutChooser.generateHiitTitle")}
          style={styles.card}
          activeOpacity={0.85}
          onPress={handleGenerateHiit}
        >
          <LinearGradient
            colors={Colors.aiGradient}
            start={Colors.aiGradientCoordinates.start}
            end={Colors.aiGradientCoordinates.end}
            style={styles.iconContainer}
          >
            <Ionicons name="flash" size={22} color={Colors.white} />
          </LinearGradient>
          <View style={styles.cardBody}>
            <Text style={styles.cardTitle}>
              {t("addWorkoutChooser.generateHiitTitle")}
            </Text>
            <Text style={styles.cardSubtitle}>
              {t("addWorkoutChooser.generateHiitSubtitle")}
            </Text>
          </View>
          <Ionicons
            name="chevron-forward"
            size={20}
            color={Colors.textScale.muted}
          />
        </TouchableOpacity>

        <TouchableOpacity
          testID="chooser-create-lifting"
          accessibilityLabel={t("addWorkoutChooser.createLiftingTitle")}
          style={styles.card}
          activeOpacity={0.85}
          onPress={handleCreateLifting}
        >
          <View style={[styles.iconContainer, styles.manualIconContainer]}>
            <Ionicons name="barbell" size={22} color={Colors.primary} />
          </View>
          <View style={styles.cardBody}>
            <Text style={styles.cardTitle}>
              {t("addWorkoutChooser.createLiftingTitle")}
            </Text>
            <Text style={styles.cardSubtitle}>
              {t("addWorkoutChooser.createLiftingSubtitle")}
            </Text>
          </View>
          <Ionicons
            name="chevron-forward"
            size={20}
            color={Colors.textScale.muted}
          />
        </TouchableOpacity>

        <TouchableOpacity
          testID="chooser-create-timer"
          accessibilityLabel={t("addWorkoutChooser.createTimerTitle")}
          style={styles.card}
          activeOpacity={0.85}
          onPress={handleCreateTimer}
        >
          <View style={[styles.iconContainer, styles.manualIconContainer]}>
            <Ionicons name="timer-outline" size={22} color={Colors.primary} />
          </View>
          <View style={styles.cardBody}>
            <Text style={styles.cardTitle}>
              {t("addWorkoutChooser.createTimerTitle")}
            </Text>
            <Text style={styles.cardSubtitle}>
              {t("addWorkoutChooser.createTimerSubtitle")}
            </Text>
          </View>
          <Ionicons
            name="chevron-forward"
            size={20}
            color={Colors.textScale.muted}
          />
        </TouchableOpacity>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: Colors.surface.screen,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: Spacing.screen,
    paddingVertical: Spacing.sm,
    backgroundColor: Colors.surface.screen,
  },
  backButton: {
    width: TOUCH_TARGET.icon,
    height: TOUCH_TARGET.icon,
    alignItems: "center",
    justifyContent: "center",
    marginLeft: -10,
  },
  headerTitle: {
    fontSize: FontSize.lg,
    fontFamily: FontSize.fontFamily.bold,
    color: Colors.textScale.primary,
    maxWidth: "70%",
    textAlign: "center",
  },
  headerRightPlaceholder: {
    width: TOUCH_TARGET.icon,
  },
  scroll: {
    flex: 1,
  },
  content: {
    paddingTop: Spacing.sm,
  },
  subtitle: {
    fontSize: FontSize.sm,
    color: Colors.textScale.secondary,
    marginHorizontal: Spacing.screen,
    marginBottom: Spacing.md,
  },
  card: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: Colors.surface.card,
    borderRadius: RADIUS.md,
    padding: Spacing.md,
    marginHorizontal: Spacing.screen,
    marginBottom: Spacing.sm,
    gap: Spacing.md,
    ...SHADOWS.card,
  },
  iconContainer: {
    width: TOUCH_TARGET.min,
    height: TOUCH_TARGET.min,
    borderRadius: RADIUS.md,
    alignItems: "center",
    justifyContent: "center",
  },
  manualIconContainer: {
    backgroundColor: Colors.surface.tintActive,
  },
  cardBody: {
    flex: 1,
  },
  cardTitle: {
    fontSize: FontSize.base,
    fontFamily: FontSize.fontFamily.bold,
    color: Colors.textScale.primary,
    marginBottom: 2,
  },
  cardSubtitle: {
    fontSize: FontSize.xs,
    color: Colors.textScale.secondary,
    lineHeight: FontSize.lineHeight.xs,
  },
});
