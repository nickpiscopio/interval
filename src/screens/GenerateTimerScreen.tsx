import React, { useEffect, useRef, useState } from "react";
import {
  StyleSheet,
  View,
  Text,
  TouchableOpacity,
  ScrollView,
  ActivityIndicator,
} from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { Ionicons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { RootStackScreenProps } from "../types";
import {
  generateWorkoutWithWhimsicalName,
  GeneratorParams,
} from "../services/timerGenerator";
import { logEvent } from "../services/analyticsService";
import { t } from "../i18n";
import Spacing, { RADIUS, TOUCH_TARGET, SHADOWS } from "../constants/Spacing";
import FontSize from "../constants/FontSize";
import Colors from "../constants/Colors";

const MIN_LOADING_DURATION_MS = 2000;

export default function GenerateTimerScreen({
  navigation,
}: RootStackScreenProps<"GenerateTimer">) {
  const insets = useSafeAreaInsets();
  const isMountedRef = useRef(true);
  const minDelayTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  // Survey Selections
  const [goal, setGoal] = useState<GeneratorParams["goal"]>("weight_loss");
  const [area, setArea] = useState<GeneratorParams["area"]>("total");
  const [experience, setExperience] = useState<GeneratorParams["experience"]>("beginner");
  const [generating, setGenerating] = useState(false);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      if (minDelayTimerRef.current !== null) {
        clearTimeout(minDelayTimerRef.current);
        minDelayTimerRef.current = null;
      }
    };
  }, []);

  // Run generation rules-engine + on-device whimsical naming and navigate
  async function handleGenerate() {
    if (generating) {
      return;
    }
    setGenerating(true);
    const minDelayPromise = new Promise<void>((resolve) => {
      minDelayTimerRef.current = setTimeout(() => {
        minDelayTimerRef.current = null;
        resolve();
      }, MIN_LOADING_DURATION_MS);
    });
    const [generatedTimer] = await Promise.all([
      generateWorkoutWithWhimsicalName({
        goal,
        area,
        experience,
      }),
      minDelayPromise,
    ]);
    if (!isMountedRef.current) {
      return;
    }
    void logEvent("timer_generated", {
      goal,
      area,
      experience,
      interval_count: generatedTimer.intervals.length,
      rounds: generatedTimer.rounds,
    });
    setGenerating(false);
    // Route to CreateTimer in preview state
    navigation.navigate("CreateTimer", { timer: generatedTimer });
  }

  if (generating) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color="#10B981" />
        <Text style={styles.loadingTitle}>{t("generateTimer.loadingTitle")}</Text>
        <Text style={styles.loadingSubtitle}>
          {t("generateTimer.loadingSubtitle")}
        </Text>
      </View>
    );
  }

  return (
    <View style={styles.screen}>
      {/* Custom In-Screen Navigation Header */}
      <View style={[styles.header, { paddingTop: Math.max(insets.top, 16) + Spacing.xs }]}>
        <TouchableOpacity
          testID="header-back-button"
          accessibilityLabel={t("common.back", { defaultValue: "Back" })}
          activeOpacity={0.6}
          onPress={() => navigation.goBack()}
          style={styles.backButton}
          hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
        >
          <Ionicons name="arrow-back" size={24} color={Colors.textScale.primary} />
        </TouchableOpacity>
        <Text style={styles.headerTitle} numberOfLines={1} ellipsizeMode="tail">
          {t("generateTimer.title")}
        </Text>
        <View style={styles.headerRightPlaceholder} />
      </View>

      <ScrollView testID="generate-timer-scroll" style={styles.container} contentContainerStyle={styles.content}>
      <Text style={styles.description}>
        {t("generateTimer.description")}
      </Text>

      {/* Fitness Goal */}
      <Text style={styles.sectionHeader}>{t("generateTimer.goalQuestion")}</Text>
      <View style={styles.chipRow}>
        <TouchableOpacity
          style={[styles.chip, goal === "weight_loss" && styles.chipActive]}
          onPress={() => setGoal("weight_loss")}
        >
          <Text
            textBreakStrategy="simple"
            style={[styles.chipText, goal === "weight_loss" && styles.chipTextActive]}
          >
            {t("generateTimer.goalWeightLoss")}
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.chip, goal === "tone" && styles.chipActive]}
          onPress={() => setGoal("tone")}
        >
          <Text
            textBreakStrategy="simple"
            style={[styles.chipText, goal === "tone" && styles.chipTextActive]}
          >
            {t("generateTimer.goalTone")}
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.chip, goal === "bulk" && styles.chipActive]}
          onPress={() => setGoal("bulk")}
        >
          <Text
            textBreakStrategy="simple"
            style={[styles.chipText, goal === "bulk" && styles.chipTextActive]}
          >
            {t("generateTimer.goalBulk")}
          </Text>
        </TouchableOpacity>
      </View>

      {/* Target Focus Area */}
      <Text style={styles.sectionHeader}>{t("generateTimer.areaQuestion")}</Text>
      <View style={styles.chipRow}>
        <TouchableOpacity
          style={[styles.chip, area === "total" && styles.chipActive]}
          onPress={() => setArea("total")}
        >
          <Text
            textBreakStrategy="simple"
            style={[styles.chipText, area === "total" && styles.chipTextActive]}
          >
            {t("generateTimer.areaTotal")}
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.chip, area === "abs" && styles.chipActive]}
          onPress={() => setArea("abs")}
        >
          <Text
            textBreakStrategy="simple"
            style={[styles.chipText, area === "abs" && styles.chipTextActive]}
          >
            {t("generateTimer.areaAbs")}
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.chip, area === "lower" && styles.chipActive]}
          onPress={() => setArea("lower")}
        >
          <Text
            textBreakStrategy="simple"
            style={[styles.chipText, area === "lower" && styles.chipTextActive]}
          >
            {t("generateTimer.areaLower")}
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.chip, area === "cardio" && styles.chipActive]}
          onPress={() => setArea("cardio")}
        >
          <Text
            textBreakStrategy="simple"
            style={[styles.chipText, area === "cardio" && styles.chipTextActive]}
          >
            {t("generateTimer.areaCardio")}
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.chip, area === "upper" && styles.chipActive]}
          onPress={() => setArea("upper")}
        >
          <Text
            textBreakStrategy="simple"
            style={[styles.chipText, area === "upper" && styles.chipTextActive]}
          >
            {t("generateTimer.areaUpper")}
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.chip, area === "surprise" && styles.chipActive]}
          onPress={() => setArea("surprise")}
        >
          <Text
            textBreakStrategy="simple"
            style={[styles.chipText, area === "surprise" && styles.chipTextActive]}
          >
            {t("generateTimer.areaSurprise")}
          </Text>
        </TouchableOpacity>
      </View>

      {/* Fitness Experience Level */}
      <Text style={styles.sectionHeader}>{t("generateTimer.experienceQuestion")}</Text>
      <View style={styles.chipRow}>
        <TouchableOpacity
          style={[styles.chip, experience === "beginner" && styles.chipActive]}
          onPress={() => setExperience("beginner")}
        >
          <Text
            textBreakStrategy="simple"
            style={[styles.chipText, experience === "beginner" && styles.chipTextActive]}
          >
            {t("generateTimer.experienceBeginner")}
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.chip, experience === "intermediate" && styles.chipActive]}
          onPress={() => setExperience("intermediate")}
        >
          <Text
            textBreakStrategy="simple"
            style={[styles.chipText, experience === "intermediate" && styles.chipTextActive]}
          >
            {t("generateTimer.experienceIntermediate")}
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.chip, experience === "advanced" && styles.chipActive]}
          onPress={() => setExperience("advanced")}
        >
          <Text
            textBreakStrategy="simple"
            style={[styles.chipText, experience === "advanced" && styles.chipTextActive]}
          >
            {t("generateTimer.experienceAdvanced")}
          </Text>
        </TouchableOpacity>
      </View>

      {/* Generate Action Button */}
      <TouchableOpacity
        testID="generate-timer-button"
        style={styles.generateButtonContainer}
        activeOpacity={0.9}
        onPress={handleGenerate}
      >
        <LinearGradient
          testID="generate-timer-gradient"
          colors={Colors.aiGradient}
          start={Colors.aiGradientCoordinates.start}
          end={Colors.aiGradientCoordinates.end}
          style={styles.generateButton}
        >
          <Ionicons name="sparkles" size={18} color="#FFFFFF" style={styles.buttonIcon} />
          <Text style={styles.generateButtonText}>{t("generateTimer.generateButton")}</Text>
        </LinearGradient>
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
    fontWeight: "700",
    color: Colors.textScale.primary,
    maxWidth: "70%",
    textAlign: "center",
  },
  headerRightPlaceholder: {
    width: TOUCH_TARGET.icon,
  },
  container: {
    flex: 1,
    backgroundColor: Colors.surface.screen,
  },
  content: {
    padding: Spacing.md,
    paddingBottom: Spacing["2xl"],
  },
  description: {
    fontSize: FontSize.md,
    lineHeight: FontSize.lineHeight.md,
    fontFamily: "Poppins-Regular",
    color: Colors.textScale.secondary,
    marginBottom: Spacing.lg,
  },
  sectionHeader: {
    fontSize: FontSize.md,
    lineHeight: FontSize.lineHeight.md,
    fontFamily: "Poppins-Bold",
    color: Colors.textScale.primary,
    marginBottom: Spacing.sm,
    marginTop: Spacing.sm,
  },
  chipRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: Spacing.sm,
    marginBottom: Spacing.lg,
  },
  chip: {
    minHeight: TOUCH_TARGET.min,
    paddingVertical: Spacing.sm,
    paddingHorizontal: Spacing.md,
    borderRadius: RADIUS.full,
    borderWidth: 2,
    borderColor: Colors.borderInput,
    backgroundColor: Colors.surface.card,
    justifyContent: "center",
    alignItems: "center",
    flexShrink: 0,
  },
  chipActive: {
    borderColor: Colors.primary,
    backgroundColor: Colors.surface.tintActive,
  },
  chipText: {
    fontSize: FontSize.sm,
    lineHeight: FontSize.lineHeight.sm,
    fontFamily: "Poppins-Bold",
    color: Colors.textScale.primary,
    textAlign: "center",
    flexShrink: 0,
    includeFontPadding: false,
    paddingHorizontal: 2,
  },
  chipTextActive: {
    color: Colors.primary,
  },
  generateButtonContainer: {
    minHeight: TOUCH_TARGET.min,
    borderRadius: RADIUS.md,
    overflow: "hidden",
    marginTop: Spacing.md,
    ...SHADOWS.fab,
  },
  generateButton: {
    width: "100%",
    minHeight: TOUCH_TARGET.min,
    borderRadius: RADIUS.md,
    paddingVertical: Spacing.sm,
    paddingHorizontal: Spacing.md,
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
  },
  buttonIcon: {
    marginRight: Spacing.xs,
  },
  generateButtonText: {
    fontSize: FontSize.md,
    lineHeight: FontSize.lineHeight.md,
    fontFamily: "Poppins-Bold",
    color: Colors.white,
  },
  loadingContainer: {
    flex: 1,
    backgroundColor: Colors.surface.screen,
    justifyContent: "center",
    alignItems: "center",
    padding: Spacing.xl,
  },
  loadingTitle: {
    fontSize: FontSize.xl,
    lineHeight: FontSize.lineHeight.xl,
    fontFamily: "Poppins-Bold",
    color: Colors.textScale.primary,
    marginTop: Spacing.lg,
    marginBottom: Spacing.xs,
  },
  loadingSubtitle: {
    fontSize: FontSize.sm,
    lineHeight: FontSize.lineHeight.sm,
    fontFamily: "Poppins-Regular",
    color: Colors.textScale.secondary,
    textAlign: "center",
  },
});
