import React, { useEffect, useRef, useState } from "react";
import {
  StyleSheet,
  View,
  Text,
  ScrollView,
  ActivityIndicator,
} from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { CommonActions } from "@react-navigation/native";
import { Ionicons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { RootStackScreenProps } from "../types";
import { Timer } from "../model/Timer";
import {
  generateWorkoutWithWhimsicalName,
  GeneratorParams,
} from "../services/timerGenerator";
import { logEvent } from "../services/analyticsService";
import { recordNonFatalError } from "../services/crashlyticsService";
import { useAlert } from "../context/AlertContext";
import { useToast } from "../context/ToastContext";
import { PrimaryButton } from "../components/PrimaryButton";
import { ScreenHeader } from "../components/ScreenHeader";
import { ScrollShadow } from "../components/ScrollShadow";
import { SelectableChip } from "../components/SelectableChip";
import { useScrollShadow } from "../hooks/useScrollShadow";
import { t } from "../i18n";
import Spacing from "../constants/Spacing";
import FontSize from "../constants/FontSize";
import Colors from "../constants/Colors";

const MIN_LOADING_DURATION_MS = 2000;
const TIMERS_STORAGE_KEY = "@hiit_timers";

export default function GenerateTimerScreen({
  navigation,
}: RootStackScreenProps<"GenerateTimer">) {
  const insets = useSafeAreaInsets();
  const { showAlert } = useAlert();
  const { showToast } = useToast();
  const scrollShadow = useScrollShadow();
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

    try {
      const existingData = await AsyncStorage.getItem(TIMERS_STORAGE_KEY);
      const parsedTimers: Timer[] = existingData ? JSON.parse(existingData) : [];
      const savedTimers = Array.isArray(parsedTimers) ? parsedTimers : [];
      const nextTimers = savedTimers.some((item) => item.id === generatedTimer.id)
        ? savedTimers.map((item) =>
            item.id === generatedTimer.id ? generatedTimer : item
          )
        : [...savedTimers, generatedTimer];
      await AsyncStorage.setItem(TIMERS_STORAGE_KEY, JSON.stringify(nextTimers));

      if (!isMountedRef.current) {
        return;
      }

      const totalSeconds =
        generatedTimer.rounds *
        generatedTimer.intervals.reduce(
          (sum, interval) => sum + Math.max(0, interval.duration),
          0
        );
      void logEvent("timer_saved", {
        mode: "create",
        is_ai_generated: true,
        interval_count: generatedTimer.intervals.length,
        rounds: generatedTimer.rounds,
        total_seconds: totalSeconds,
      });
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      showToast(t("common.savedToast", { name: generatedTimer.name }));
      setGenerating(false);
      navigation.dispatch(
        CommonActions.reset({
          index: 1,
          routes: [
            { name: "Root" },
            {
              name: "CreateTimer",
              params: { timer: generatedTimer, doneMode: true },
            },
          ],
        })
      );
    } catch (e) {
      recordNonFatalError(e, "storage.saveGeneratedTimer");
      if (!isMountedRef.current) {
        return;
      }
      setGenerating(false);
      showAlert({
        title: t("common.appName"),
        message: t("createTimer.saveError"),
        icon: "error",
        buttons: [{ text: t("common.ok"), style: "default" }],
      });
    }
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
      <ScreenHeader
        title={t("generateTimer.title")}
        onBack={() => navigation.goBack()}
      />

      <View style={styles.scrollWrapper}>
        <ScrollView
          testID="generate-timer-scroll"
          style={styles.container}
          contentContainerStyle={styles.content}
          {...scrollShadow.scrollProps}
        >
      <Text style={styles.description}>
        {t("generateTimer.description")}
      </Text>

      {/* Fitness Goal */}
      <Text style={styles.sectionHeader}>{t("generateTimer.goalQuestion")}</Text>
      <View style={styles.chipRow}>
        <SelectableChip
          label={t("generateTimer.goalWeightLoss")}
          selected={goal === "weight_loss"}
          onPress={() => setGoal("weight_loss")}
        />
        <SelectableChip
          label={t("generateTimer.goalTone")}
          selected={goal === "tone"}
          onPress={() => setGoal("tone")}
        />
        <SelectableChip
          label={t("generateTimer.goalBulk")}
          selected={goal === "bulk"}
          onPress={() => setGoal("bulk")}
        />
      </View>

      {/* Target Focus Area */}
      <Text style={styles.sectionHeader}>{t("generateTimer.areaQuestion")}</Text>
      <View style={styles.chipRow}>
        <SelectableChip
          label={t("generateTimer.areaTotal")}
          selected={area === "total"}
          onPress={() => setArea("total")}
        />
        <SelectableChip
          label={t("generateTimer.areaAbs")}
          selected={area === "abs"}
          onPress={() => setArea("abs")}
        />
        <SelectableChip
          label={t("generateTimer.areaLower")}
          selected={area === "lower"}
          onPress={() => setArea("lower")}
        />
        <SelectableChip
          label={t("generateTimer.areaCardio")}
          selected={area === "cardio"}
          onPress={() => setArea("cardio")}
        />
        <SelectableChip
          label={t("generateTimer.areaUpper")}
          selected={area === "upper"}
          onPress={() => setArea("upper")}
        />
        <SelectableChip
          label={t("generateTimer.areaSurprise")}
          selected={area === "surprise"}
          onPress={() => setArea("surprise")}
        />
      </View>

      {/* Fitness Experience Level */}
      <Text style={styles.sectionHeader}>{t("generateTimer.experienceQuestion")}</Text>
      <View style={styles.chipRow}>
        <SelectableChip
          label={t("generateTimer.experienceBeginner")}
          selected={experience === "beginner"}
          onPress={() => setExperience("beginner")}
        />
        <SelectableChip
          label={t("generateTimer.experienceIntermediate")}
          selected={experience === "intermediate"}
          onPress={() => setExperience("intermediate")}
        />
        <SelectableChip
          label={t("generateTimer.experienceAdvanced")}
          selected={experience === "advanced"}
          onPress={() => setExperience("advanced")}
        />
      </View>
        </ScrollView>
        <ScrollShadow
          edge="top"
          visible={scrollShadow.showTopShadow}
          testID="generate-timer-header-shadow"
        />
        <ScrollShadow
          edge="bottom"
          visible={scrollShadow.showBottomShadow}
          testID="generate-timer-footer-shadow"
        />
      </View>

      {/* Bottom-Anchored Generate Action Footer */}
      <View
        testID="generate-timer-footer"
        style={[
          styles.footer,
          { paddingBottom: Math.max(insets.bottom, Spacing.md) },
        ]}
      >
        <PrimaryButton
          testID="generate-timer-button"
          variant="ai"
          title={t("generateTimer.generateButton")}
          icon={<Ionicons name="sparkles" size={18} color={Colors.white} />}
          onPress={handleGenerate}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: Colors.surface.screen,
  },
  scrollWrapper: {
    flex: 1,
    position: "relative",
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
  footer: {
    paddingHorizontal: Spacing.screen,
    paddingTop: Spacing.sm,
    backgroundColor: Colors.surface.screen,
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
