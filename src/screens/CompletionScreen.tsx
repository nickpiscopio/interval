import React, { useEffect, useState, useMemo } from "react";
import {
  Animated,
  StyleSheet,
  View,
  Text,
  TouchableOpacity,
  Share,
  Modal,
  ScrollView,
  Pressable,
  Platform,
  Linking,
  useWindowDimensions,
} from "react-native";
import { StatusBar } from "expo-status-bar";
import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import * as Haptics from "expo-haptics";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { createAudioPlayer, setAudioModeAsync } from "expo-audio";

import { RootStackScreenProps } from "../types";
import { APP_STORE_LINK, PLAY_STORE_LINK } from "../constants/storeLinks";
import {
  buildBadgeShareMessage,
  buildPostLiftingShareMessage,
  buildPostWorkoutShareMessage,
  encodeLiftingIntervalFile,
  encodeTimerIntervalFile,
} from "../utils/timerSharing";
import { shareIntervalFile } from "../services/intervalFileService";
import {
  recordWorkoutCompletion,
  recordShare,
  getUserStats,
  drainUnpresentedBadgeUnlocks,
  UnpresentedBadgeUnlock,
} from "../services/badgeService";
import { recordRoutineSlotCompletion } from "../services/routineService";
import {
  consumeDeferredBadgeUnlocks,
  runWithSuppressedInstantAlerts,
} from "../services/achievementAlertBus";
import { getMotivationalCompletionMessage } from "../services/motivationalMessageService";
import { logEvent } from "../services/analyticsService";
import { recordNonFatalError } from "../services/crashlyticsService";
import { Badge, UserStats } from "../model/Badge";
import { Routine } from "../model/Routine";
import { BADGE_CATALOG, getLocalizedBadge } from "../constants/badges";
import { resolveSoundSource } from "../constants/Sounds";
import { usePreferences } from "../context/PreferencesContext";
import { useAlert } from "../context/AlertContext";
import { formatWeight, fromCanonicalLbs, WeightUnit } from "../utils/weightUnits";
import { t, getLocale } from "../i18n";
import Spacing, { RADIUS, TOUCH_TARGET, SHADOWS } from "../constants/Spacing";
import FontSize, { VERTICAL_CENTER_TEXT_STYLE } from "../constants/FontSize";
import Colors from "../constants/Colors";
import BadgeMedal from "../components/BadgeMedal";
import { MODAL_BUTTON_BORDER_WIDTH } from "../components/CustomAlertModal";
import { PrimaryButton } from "../components/PrimaryButton";
import {
  useAnimatedAlertModal,
  useRetainedModalData,
} from "../hooks/useAnimatedAlertModal";

const MAX_MODAL_WIDTH = 340;
const DEFAULT_ACTIONS_BAR_HEIGHT = TOUCH_TARGET.cta + Spacing.xl + Spacing.md;
const MIN_THREE_COLUMN_STAT_WIDTH = 64;
const MIN_TWO_COLUMN_STAT_WIDTH = 72;
const STAT_DIVIDER_TOTAL_WIDTH = 1 + Spacing.sm * 2;

interface StatTileItem {
  testID: string;
  label: string;
  value: string;
}

interface PresentedBadgeItem {
  badge: Badge;
  achievedAt?: number;
}

function getLocalDateKey(timestampMs: number): string {
  const d = new Date(timestampMs);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function isPriorCalendarDate(
  timestampMs: number,
  nowMs: number = Date.now()
): boolean {
  return getLocalDateKey(timestampMs) < getLocalDateKey(nowMs);
}

function formatTotalVolumeValue(
  totalVolumeLbs: number,
  unit: WeightUnit
): string {
  const converted = fromCanonicalLbs(totalVolumeLbs, unit);
  const rounded = Math.round(converted);
  const normalized =
    Object.is(rounded, -0) || !Number.isFinite(rounded) ? 0 : rounded;
  const locale = getLocale() || "en-US";
  return normalized.toLocaleString(locale, { maximumFractionDigits: 0 });
}

function formatAchievedDate(timestampMs: number): string {
  const locale = getLocale() || "en-US";
  return new Date(timestampMs).toLocaleDateString(locale, {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

function resolveUnpresentedBadgeItems(
  entries: UnpresentedBadgeUnlock[]
): PresentedBadgeItem[] {
  const items: PresentedBadgeItem[] = [];
  for (const entry of entries) {
    const badgeDef = BADGE_CATALOG.find((b) => b.id === entry.badgeId);
    if (!badgeDef) continue;
    const localized = getLocalizedBadge(badgeDef);
    items.push({
      badge: { ...localized, unlockedAt: entry.unlockedAt },
      achievedAt: entry.unlockedAt,
    });
  }
  return items;
}

function mergePresentedBadges(
  primaryItems: PresentedBadgeItem[],
  secondaryItems: PresentedBadgeItem[]
): PresentedBadgeItem[] {
  const seen = new Set<string>();
  const merged: PresentedBadgeItem[] = [];
  for (const item of [...primaryItems, ...secondaryItems]) {
    if (!seen.has(item.badge.id)) {
      seen.add(item.badge.id);
      merged.push(item);
    }
  }
  return merged;
}

function formatClockTime(timestampMs: number): string {
  return new Date(timestampMs).toLocaleTimeString(undefined, {
    hour: "numeric",
    minute: "2-digit",
  });
}

function formatElapsedDuration(durationSeconds: number): string {
  const safeSeconds = Math.max(1, Math.round(durationSeconds));
  if (safeSeconds < 60) {
    return t("lifting.durationSecondsShort", { seconds: safeSeconds });
  }
  if (safeSeconds < 3600) {
    return t("lifting.durationMinutesShort", {
      minutes: Math.round(safeSeconds / 60),
    });
  }
  const hours = Math.floor(safeSeconds / 3600);
  const minutes = Math.round((safeSeconds % 3600) / 60);
  return t("lifting.durationHoursMinutesShort", { hours, minutes });
}

export default function CompletionScreen({
  route,
  navigation,
}: RootStackScreenProps<"Completion">) {
  const insets = useSafeAreaInsets();
  const { width: windowWidth, fontScale } = useWindowDimensions();
  const { weightUnit } = usePreferences();
  const { showAlert } = useAlert();
  const params = route.params;
  const isLiftingMode = params.mode === "lifting";
  const timer = isLiftingMode ? undefined : params.timer;
  const liftingSession = isLiftingMode ? params.liftingSession : undefined;
  const liftingWorkout = isLiftingMode ? params.liftingWorkout : undefined;
  const performedSeconds = isLiftingMode ? undefined : params.performedSeconds;
  const completedIntervals = isLiftingMode ? undefined : params.completedIntervals;
  const startedAt = isLiftingMode ? undefined : params.startedAt;
  const completedAt = isLiftingMode ? undefined : params.completedAt;
  const qualifiesForCredit = isLiftingMode
    ? true
    : (params.qualifiesForCredit ?? true);
  const routineId = params.routineId;
  const routineSlotId = params.routineSlotId;

  const initialLiftingBadges = useMemo<PresentedBadgeItem[]>(() => {
    if (!isLiftingMode || !params.unlockedBadges?.length) {
      return [];
    }
    return params.unlockedBadges.map((badge) => ({
      badge: getLocalizedBadge(badge),
    }));
  }, [isLiftingMode, params]);

  const [presentedBadges, setPresentedBadges] =
    useState<PresentedBadgeItem[]>(initialLiftingBadges);
  const [activeModalItem, setActiveModalItem] =
    useState<PresentedBadgeItem | null>(initialLiftingBadges[0] ?? null);
  const isBadgeModalVisible = Boolean(activeModalItem);
  const {
    shouldRender: shouldRenderBadgeModal,
    backdropAnimatedStyle,
    cardAnimatedStyle,
  } = useAnimatedAlertModal(isBadgeModalVisible);
  const displayedModalItem = useRetainedModalData(
    activeModalItem,
    shouldRenderBadgeModal
  );
  const [userStats, setUserStats] = useState<UserStats | null>(
    isLiftingMode && params.userStats ? params.userStats : null
  );
  const [actionsHeight, setActionsHeight] = useState<number>(0);

  // Calculate total configured and performed seconds/intervals for HIIT Timer mode
  const totalSeconds = timer
    ? timer.intervals.reduce((sum, int) => sum + int.duration, 0) * timer.rounds
    : 0;
  const displaySeconds = isLiftingMode
    ? (liftingSession?.durationSeconds ?? 0)
    : (performedSeconds ?? totalSeconds);
  const displayCompletedIntervals = timer
    ? (completedIntervals ?? timer.intervals.length * timer.rounds)
    : 0;

  const completedSetsCount = useMemo(() => {
    if (!liftingSession) return 0;
    return liftingSession.exercises.reduce(
      (sum, ex) => sum + ex.sets.filter((s) => s.completed).length,
      0
    );
  }, [liftingSession]);

  const liftingTimeSummary = useMemo(() => {
    if (!liftingSession) {
      return {
        start: "",
        end: "",
        duration: "",
        accessibilityLabel: "",
      };
    }
    const sessionStartedAt =
      liftingSession.startedAt ??
      liftingSession.completedAt - liftingSession.durationSeconds * 1000;
    const start = formatClockTime(sessionStartedAt);
    const end = formatClockTime(liftingSession.completedAt);
    const duration = formatElapsedDuration(liftingSession.durationSeconds);
    return {
      start,
      end,
      duration,
      accessibilityLabel: t("lifting.sessionTimeSummary", {
        start,
        end,
        duration,
      }),
    };
  }, [liftingSession]);

  const workoutDisplayName = isLiftingMode
    ? (liftingSession?.workoutName ?? liftingWorkout?.name ?? "")
    : (timer?.name ?? "");

  // Format seconds to mm:ss
  function formatTime(seconds: number): string {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}:${secs < 10 ? "0" : ""}${secs}`;
  }

  // Play completion triple beep on mount for HIIT Timer completions only
  useEffect(() => {
    if (isLiftingMode) {
      return;
    }

    let player: ReturnType<typeof createAudioPlayer> | null = null;
    const source = resolveSoundSource("beep_3");
    if (source) {
      try {
        setAudioModeAsync({
          playsInSilentMode: true,
          interruptionMode: "mixWithOthers",
        }).catch(() => {});
        player = createAudioPlayer(source);
        player.play();
      } catch (error) {
        recordNonFatalError(error, "audio.completion_sound");
        console.warn("Failed to play completion sound:", error);
      }
    }
    return () => {
      if (player) {
        try {
          player.release();
        } catch {
          // ignore cleanup errors
        }
      }
    };
  }, [isLiftingMode]);

  // Record workout completion and check for new badges (HIIT mode) or hydrate stats (Lifting mode)
  useEffect(() => {
    let isCancelled = false;

    if (isLiftingMode) {
      if (!params.userStats) {
        getUserStats()
          .then((stats) => {
            if (!isCancelled) {
              setUserStats(stats);
            }
          })
          .catch((error) => {
            recordNonFatalError(error, "completion.loadLiftingStats");
          });
      }

      drainUnpresentedBadgeUnlocks()
        .then((unpresentedEntries) => {
          if (isCancelled || unpresentedEntries.length === 0) return;
          const unpresentedItems = resolveUnpresentedBadgeItems(unpresentedEntries);
          if (unpresentedItems.length > 0) {
            setPresentedBadges((prev) =>
              mergePresentedBadges(prev, unpresentedItems)
            );
          }
        })
        .catch((error) => {
          recordNonFatalError(error, "completion.drainUnpresentedLifting");
        });

      return () => {
        isCancelled = true;
      };
    }

    if (!timer) {
      return;
    }

    const activeTimer = timer;
    void logEvent("timer_completed", {
      is_ai_generated: Boolean(activeTimer.isAiGenerated),
      total_seconds: totalSeconds,
      performed_seconds: displaySeconds,
      qualifies_for_credit: qualifiesForCredit,
    });

    async function processCompletion() {
      try {
        const deferredBadges = consumeDeferredBadgeUnlocks();

        if (!qualifiesForCredit) {
          const [stats, unpresentedEntries] = await Promise.all([
            getUserStats(),
            drainUnpresentedBadgeUnlocks(),
          ]);
          if (isCancelled) return;
          setUserStats(stats);
          const localizedDeferred: PresentedBadgeItem[] = deferredBadges.map(
            (badge) => ({ badge: getLocalizedBadge(badge) })
          );
          const unpresentedItems = resolveUnpresentedBadgeItems(unpresentedEntries);
          const merged = mergePresentedBadges(localizedDeferred, unpresentedItems);
          if (merged.length > 0) {
            setPresentedBadges(merged);
            if (localizedDeferred.length > 0) {
              setActiveModalItem(localizedDeferred[0]);
              Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
            }
          }
          return;
        }

        let updatedRoutine: Routine | undefined;
        if (routineId && routineSlotId) {
          updatedRoutine = await recordRoutineSlotCompletion(routineId, routineSlotId);
        }

        const hasCompletionOptions =
          Boolean(routineId && routineSlotId) ||
          startedAt !== undefined ||
          completedAt !== undefined;
        const completionOptions = hasCompletionOptions
          ? {
              ...(routineId && routineSlotId
                ? { routineContext: { routineId, routineSlotId, routine: updatedRoutine } }
                : {}),
              ...(startedAt !== undefined ? { startedAt } : {}),
              ...(completedAt !== undefined ? { completedAt } : {}),
            }
          : undefined;
        const { newlyUnlocked, stats } = await runWithSuppressedInstantAlerts(() =>
          completionOptions
            ? recordWorkoutCompletion(activeTimer, displaySeconds, completionOptions)
            : recordWorkoutCompletion(activeTimer, displaySeconds)
        );
        const unpresentedEntries = await drainUnpresentedBadgeUnlocks();
        if (isCancelled) return;
        setUserStats(stats);

        const currentSessionItems: PresentedBadgeItem[] = mergePresentedBadges(
          [...newlyUnlocked, ...deferredBadges].map((badge) => ({
            badge: getLocalizedBadge(badge),
          })),
          []
        );
        const unpresentedItems = resolveUnpresentedBadgeItems(unpresentedEntries);
        const merged = mergePresentedBadges(currentSessionItems, unpresentedItems);

        if (merged.length > 0) {
          setPresentedBadges(merged);
          if (currentSessionItems.length > 0) {
            setActiveModalItem(currentSessionItems[0]);
            Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
          }
        }
      } catch (error) {
        recordNonFatalError(error, "completion.processCompletion");
        console.warn("Failed to record workout completion stats:", error);
      }
    }
    processCompletion();

    return () => {
      isCancelled = true;
    };
  }, []);

  // Handle native sharing triggers
  async function handleShare() {
    try {
      let shareMessage: string;
      let shareTitle: string;
      let fileName: string;
      let fileContent: string;

      if (isLiftingMode && liftingWorkout && liftingSession) {
        shareMessage = buildPostLiftingShareMessage({
          workout: liftingWorkout,
          completedSets: completedSetsCount,
          formattedVolume: formatWeight(
            liftingSession.totalVolumeLbs,
            weightUnit,
            0
          ),
          currentStreak: userStats?.currentStreak,
          newlyUnlockedBadgeNames: presentedBadges.map((item) => item.badge.name),
        });
        shareTitle = t("completion.shareWorkoutTitle", {
          name: workoutDisplayName,
        });
        fileName = liftingWorkout.name;
        fileContent = encodeLiftingIntervalFile(liftingWorkout);
      } else if (timer) {
        shareMessage = buildPostWorkoutShareMessage({
          timer,
          durationSeconds: displaySeconds,
          currentStreak: userStats?.currentStreak,
          newlyUnlockedBadgeNames: presentedBadges.map((item) => item.badge.name),
        });
        shareTitle = t("completion.shareWorkoutTitle", { name: timer.name });
        fileName = timer.name;
        fileContent = encodeTimerIntervalFile(timer);
      } else {
        return;
      }

      const result = await shareIntervalFile({
        title: shareTitle,
        message: shareMessage,
        fileName,
        fileContent,
      });

      if (result.action === Share.sharedAction) {
        void logEvent(
          isLiftingMode ? "lifting_workout_shared" : "timer_shared",
          { method: "completion_card", count: 1 }
        );
        const { newlyUnlocked, stats } = await recordShare(result.activityType, {
          suppressImmediateAlert: true,
        });
        setUserStats(stats);
        if (newlyUnlocked.length > 0) {
          const localizedList = newlyUnlocked.map(getLocalizedBadge);
          setPresentedBadges((prev) =>
            mergePresentedBadges(
              prev,
              localizedList.map((badge) => ({ badge }))
            )
          );
          setActiveModalItem({ badge: localizedList[0] });
          Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        }
      }
    } catch (error) {
      recordNonFatalError(error, "share.completion");
      showAlert({
        title: t("common.shareErrorTitle"),
        message: t("common.shareErrorMessage"),
        buttons: [{ text: t("common.ok"), style: "default" }],
      });
    }
  }

  async function handleRateApp() {
    void logEvent("completion_rate_app_tapped", { platform: Platform.OS });
    try {
      const storeUrl = Platform.OS === "ios" ? APP_STORE_LINK : PLAY_STORE_LINK;
      await Linking.openURL(storeUrl);
    } catch (error) {
      console.warn("Error opening store link:", error);
    }
  }

  async function handleShareBadge(badge: Badge) {
    try {
      const message = buildBadgeShareMessage({
        name: badge.name,
        description: badge.description,
        currentStreak: userStats?.currentStreak,
      });

      const result = await Share.share({
        message,
        title: badge.name,
      });

      if (result.action === Share.sharedAction) {
        void logEvent("badge_shared", {
          badge_id: badge.id,
          category: badge.category,
        });
        const { newlyUnlocked, stats } = await recordShare(result.activityType, {
          suppressImmediateAlert: true,
        });
        setUserStats(stats);
        if (newlyUnlocked.length > 0) {
          const localizedList = newlyUnlocked.map(getLocalizedBadge);
          setPresentedBadges((prev) =>
            mergePresentedBadges(
              prev,
              localizedList.map((badge) => ({ badge }))
            )
          );
          setActiveModalItem({ badge: localizedList[0] });
          Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        }
      }
    } catch (error) {
      console.warn("Error sharing badge:", error);
    }
  }

  const motivationalMessage = useMemo(() => {
    return getMotivationalCompletionMessage({
      durationSeconds: displaySeconds,
      rounds: isLiftingMode
        ? Math.max(1, completedSetsCount)
        : (timer?.rounds ?? 1),
    });
  }, [displaySeconds, isLiftingMode, completedSetsCount, timer?.rounds]);

  const unlockedTitle =
    presentedBadges.length === 1
      ? t("completion.newAchievementUnlocked")
      : t("completion.newAchievementsUnlocked");

  const shareIconName =
    Platform.OS === "ios" ? "share-outline" : "share-social-outline";

  function renderTrophyButton() {
    return (
      <TouchableOpacity
        testID="btn-completion-achievements"
        accessibilityRole="button"
        accessibilityLabel={t("awards.title")}
        style={styles.trophyIconWrap}
        activeOpacity={0.8}
        onPress={() => {
          void logEvent("completion_awards_tapped", {
            newly_unlocked_count: presentedBadges.length,
          });
          navigation.navigate("Awards");
        }}
      >
        <Ionicons name="trophy" size={22} color={Colors.celebration.accent} />
      </TouchableOpacity>
    );
  }

  const actionsBarHeight = actionsHeight || DEFAULT_ACTIONS_BAR_HEIGHT;

  const hasActiveStreak = Boolean(userStats && userStats.currentStreak > 0);
  const streakPillText =
    hasActiveStreak && userStats
      ? userStats.currentStreak === 1
        ? t("completion.streakPillSingular")
        : t("completion.streakPillPlural", { count: userStats.currentStreak })
      : null;

  const statItems: StatTileItem[] =
    isLiftingMode && liftingSession
      ? [
          {
            testID: "completion-stat-tile-sets",
            label: t("lifting.completedSetsLabel"),
            value: String(completedSetsCount),
          },
          {
            testID: "completion-stat-tile-exercises",
            label: t("lifting.exercisesLoggedLabel"),
            value: String(liftingSession.exercises.length),
          },
          {
            testID: "completion-stat-tile-volume",
            label: t("lifting.totalVolumeLabel", { unit: weightUnit }),
            value: formatTotalVolumeValue(
              liftingSession.totalVolumeLbs,
              weightUnit
            ),
          },
        ]
      : [
          {
            testID: "completion-stat-tile-time",
            label: t("completion.totalTime"),
            value: formatTime(displaySeconds),
          },
          {
            testID: "completion-stat-tile-rounds",
            label: t("common.rounds"),
            value: String(timer?.rounds ?? 0),
          },
        ];

  const availableStatsCardWidth = Math.max(0, windowWidth - Spacing.md * 4);
  const threeColumnWidth =
    (availableStatsCardWidth - STAT_DIVIDER_TOTAL_WIDTH * 2) / 3;
  const twoColumnWidth =
    (availableStatsCardWidth - STAT_DIVIDER_TOTAL_WIDTH) / 2;

  let columnsPerRow = 1;
  if (
    statItems.length >= 3 &&
    threeColumnWidth >= MIN_THREE_COLUMN_STAT_WIDTH * fontScale
  ) {
    columnsPerRow = 3;
  } else if (
    statItems.length >= 2 &&
    twoColumnWidth >= MIN_TWO_COLUMN_STAT_WIDTH * fontScale
  ) {
    columnsPerRow = 2;
  }

  const statRows: StatTileItem[][] = [];
  for (let i = 0; i < statItems.length; i += columnsPerRow) {
    statRows.push(statItems.slice(i, i + columnsPerRow));
  }

  const statsGridContent = (
    <View testID="completion-stats-grid" style={styles.statsGrid}>
      {statRows.map((row, rowIndex) => (
        <View
          key={`row-${rowIndex}`}
          testID={`completion-stats-row-${rowIndex}`}
          style={styles.statsRow}
        >
          {row.map((item, tileIndex) => (
            <React.Fragment key={item.testID}>
              <View testID={item.testID} style={styles.statBox}>
                <Text style={styles.statLabel}>{item.label}</Text>
                <Text style={styles.statValue}>{item.value}</Text>
              </View>
              {tileIndex < row.length - 1 ? (
                <View
                  testID={`completion-stat-divider-${rowIndex}-${tileIndex}`}
                  style={styles.statDivider}
                />
              ) : null}
            </React.Fragment>
          ))}
        </View>
      ))}
    </View>
  );

  return (
    <View style={styles.container}>
      <StatusBar style="dark" />

      {/* Upper-Right Close Button */}
      <TouchableOpacity
        testID="btn-close-completion"
        accessibilityRole="button"
        accessibilityLabel={t("common.close")}
        style={[
          styles.closeHeaderButton,
          { top: Math.max(insets.top, Spacing.md) + Spacing.xs },
        ]}
        activeOpacity={0.7}
        onPress={() => navigation.popToTop()}
      >
        <Ionicons name="close" size={24} color={Colors.textScale.primary} />
      </TouchableOpacity>

      <ScrollView
        testID="unlocked-badges-scroll"
        style={styles.contentScroll}
        contentContainerStyle={[
          styles.contentScrollContainer,
          { paddingBottom: actionsBarHeight + Spacing.md },
        ]}
        showsVerticalScrollIndicator={false}
      >
        {/* Top Celebration Banner */}
        <LinearGradient
          testID="completion-celebration-banner"
          colors={Colors.celebration.gradient}
          style={[
            styles.celebrationBg,
            { paddingTop: Math.max(insets.top + Spacing.sm, Spacing["4xl"]) },
          ]}
        >
          <View style={styles.trophyContainer}>
            <View style={styles.trophyBubble}>
              <Ionicons name="trophy" size={44} color={Colors.celebration.accent} />
            </View>
          </View>

          <Text
            testID="completion-hero-title"
            accessibilityRole="header"
            style={styles.title}
          >
            {t("completion.title")}
          </Text>
          <Text testID="completion-hero-subtitle" style={styles.subtitle}>
            {motivationalMessage}
          </Text>
          {streakPillText ? (
            <View testID="completion-streak-pill" style={styles.streakPill}>
              <Text
                testID="completion-streak-pill-text"
                style={styles.streakPillText}
              >
                {streakPillText}
              </Text>
            </View>
          ) : null}
        </LinearGradient>

        {/* Workout Stats Details */}
        <View testID="completion-stats-card" style={styles.statsCard}>
          <Text testID="completion-workout-title" style={styles.workoutTitle}>
            {workoutDisplayName}
          </Text>

          {isLiftingMode && liftingSession ? (
            <>
              {statsGridContent}

              <View testID="lifting-completion-info-row" style={styles.infoRow}>
                <Ionicons
                  name="time-outline"
                  size={18}
                  color={Colors.neutralAction.text}
                  accessible={false}
                  importantForAccessibility="no"
                />
                <View
                  testID="lifting-completion-time-summary"
                  accessible
                  accessibilityLabel={liftingTimeSummary.accessibilityLabel}
                  style={styles.liftingTimeSummaryRow}
                >
                  <Text
                    testID="lifting-completion-time-start"
                    style={styles.infoText}
                    accessible={false}
                    importantForAccessibility="no"
                  >
                    {liftingTimeSummary.start}
                  </Text>
                  <Ionicons
                    testID="lifting-completion-time-arrow"
                    name="arrow-forward"
                    size={14}
                    color={Colors.neutralAction.text}
                    accessible={false}
                    importantForAccessibility="no"
                  />
                  <Text
                    testID="lifting-completion-time-end"
                    style={styles.infoText}
                    accessible={false}
                    importantForAccessibility="no"
                  >
                    {liftingTimeSummary.end}
                  </Text>
                  <Text
                    testID="lifting-completion-time-duration"
                    style={styles.infoText}
                    accessible={false}
                    importantForAccessibility="no"
                  >
                    {`• ${liftingTimeSummary.duration}`}
                  </Text>
                </View>
              </View>
            </>
          ) : (
            <>
              {statsGridContent}

              <View testID="hiit-completion-info-row" style={styles.infoRow}>
                <Ionicons name="fitness-outline" size={18} color={Colors.neutralAction.text} />
                <Text
                  testID="hiit-completion-intervals-summary"
                  style={styles.infoText}
                >
                  {t("completion.intervalsCompleted")}: {displayCompletedIntervals}
                </Text>
              </View>
            </>
          )}
        </View>

        {/* Newly Unlocked Badges Section or Centered Trophy Button */}
        {presentedBadges.length > 0 ? (
          <View style={styles.unlockedSection}>
            <View testID="unlocked-section-header" style={styles.unlockedSectionHeader}>
              <View style={styles.unlockedSectionTitleRow}>
                <Ionicons name="sparkles" size={18} color={Colors.celebration.accent} />
                <Text style={styles.unlockedSectionTitle}>{unlockedTitle}</Text>
              </View>
              {renderTrophyButton()}
            </View>
            <View style={styles.badgeCardsRow}>
              {presentedBadges.map(({ badge, achievedAt }) => (
                <TouchableOpacity
                  key={badge.id}
                  accessibilityRole="button"
                  accessibilityLabel={badge.name}
                  style={styles.unlockedBadgeCard}
                  activeOpacity={0.85}
                  onPress={() => {
                    void logEvent("completion_badge_inspected", {
                      badge_id: badge.id,
                      category: badge.category,
                    });
                    setActiveModalItem({ badge, achievedAt });
                  }}
                >
                  <BadgeMedal badge={badge} size={44} locked={false} />
                  <View style={styles.unlockedBadgeTextWrap}>
                    <Text style={styles.unlockedBadgeName}>{badge.name}</Text>
                    <Text style={styles.unlockedBadgeTagline}>{badge.tagline}</Text>
                    {achievedAt !== undefined && isPriorCalendarDate(achievedAt) && (
                      <Text
                        testID={`unpresented-badge-date-${badge.id}`}
                        style={styles.unlockedBadgeDate}
                      >
                        {t("completion.achievedOn", {
                          date: formatAchievedDate(achievedAt),
                        })}
                      </Text>
                    )}
                  </View>
                  <Ionicons name="chevron-forward" size={18} color={Colors.textScale.muted} />
                </TouchableOpacity>
              ))}
            </View>
          </View>
        ) : (
          <View testID="centered-trophy-row" style={styles.centeredTrophyRow}>
            {renderTrophyButton()}
          </View>
        )}
      </ScrollView>

      {/* Condensed Rounded Blue Bottom Action Pill */}
      <View
        testID="completion-actions-container"
        style={[
          styles.actionsContainer,
          { paddingBottom: Math.max(insets.bottom, Spacing.md) },
        ]}
        onLayout={(e) => setActionsHeight(e.nativeEvent.layout.height)}
      >
        <View testID="completion-action-bar" style={styles.actionPillCard}>
          {!isLiftingMode && timer && (
            <>
              <TouchableOpacity
                testID="btn-restart-workout"
                accessibilityRole="button"
                accessibilityLabel={t("completion.restartWorkout")}
                style={styles.actionIconButton}
                activeOpacity={0.8}
                onPress={() => {
                  void logEvent("completion_restart_tapped", {
                    is_ai_generated: Boolean(timer.isAiGenerated),
                    total_seconds: totalSeconds,
                  });
                  navigation.replace("Timer", { timer });
                }}
              >
                <Ionicons name="refresh-outline" size={24} color={Colors.white} />
              </TouchableOpacity>

              <View style={styles.actionPillDivider} />
            </>
          )}

          <TouchableOpacity
            testID="btn-share-workout"
            accessibilityRole="button"
            accessibilityLabel={t("completion.shareWorkout")}
            style={styles.actionIconButton}
            activeOpacity={0.8}
            onPress={handleShare}
          >
            <Ionicons name={shareIconName} size={24} color={Colors.white} />
          </TouchableOpacity>

          <View style={styles.actionPillDivider} />

          <TouchableOpacity
            testID="btn-rate-app"
            accessibilityRole="button"
            accessibilityLabel={t("completion.rateApp")}
            style={styles.actionIconButton}
            activeOpacity={0.8}
            onPress={handleRateApp}
          >
            <Ionicons name="star-outline" size={24} color={Colors.white} />
          </TouchableOpacity>
        </View>
      </View>

      {/* Celebratory Award Unlock Popup Modal */}
      {shouldRenderBadgeModal && displayedModalItem && (
        <Modal
          visible={shouldRenderBadgeModal}
          transparent
          animationType="none"
          statusBarTranslucent={true}
          navigationBarTranslucent={true}
          onRequestClose={() => {
            if (!isBadgeModalVisible) return;
            setActiveModalItem(null);
          }}
        >
          <View
            style={styles.modalRoot}
            pointerEvents={isBadgeModalVisible ? "auto" : "none"}
          >
            <Animated.View
              style={[StyleSheet.absoluteFill, backdropAnimatedStyle]}
            >
              <Pressable
                testID="modal-overlay"
                style={[StyleSheet.absoluteFill, styles.modalOverlay]}
                onPress={() => setActiveModalItem(null)}
              />
            </Animated.View>

            <View
              testID="completion-modal-card-container"
              pointerEvents="box-none"
              style={[
                styles.modalCardContainer,
                {
                  paddingTop: insets.top + Spacing.lg,
                  paddingBottom: insets.bottom + Spacing.lg,
                  paddingLeft: insets.left + Spacing.lg,
                  paddingRight: insets.right + Spacing.lg,
                },
              ]}
            >
              <Animated.View
                testID="completion-modal-content"
                style={[styles.modalContent, cardAnimatedStyle]}
              >
                <View style={styles.modalBadgeHeaderPill}>
                  <Ionicons name="sparkles" size={14} color={Colors.celebration.accentDark} />
                  <Text style={styles.modalBadgeHeaderText}>
                    {t("completion.newAchievementUnlocked").toUpperCase()}
                  </Text>
                </View>

                <View style={styles.modalMedalWrap}>
                  <BadgeMedal
                    badge={displayedModalItem.badge}
                    size={96}
                    locked={false}
                    testID={`modal-badge-medal-${displayedModalItem.badge.id}`}
                  />
                </View>

                <Text accessibilityRole="header" style={styles.modalBadgeName}>
                  {displayedModalItem.badge.name}
                </Text>
                <Text style={styles.modalBadgeTagline}>{displayedModalItem.badge.tagline}</Text>
                {displayedModalItem.achievedAt !== undefined &&
                  isPriorCalendarDate(displayedModalItem.achievedAt) && (
                    <Text
                      testID="completion-modal-badge-date"
                      style={styles.modalBadgeDate}
                    >
                      {t("completion.achievedOn", {
                        date: formatAchievedDate(displayedModalItem.achievedAt),
                      })}
                    </Text>
                  )}
                <Text testID="completion-modal-badge-desc" style={styles.modalBadgeDesc}>
                  {displayedModalItem.badge.description}
                </Text>

                <PrimaryButton
                  testID="completion-modal-share-btn"
                  title={t("completion.shareBadge")}
                  icon={<Ionicons name="share-social" size={20} color={Colors.white} />}
                  onPress={() => handleShareBadge(displayedModalItem.badge)}
                  style={styles.modalShareBtnWrap}
                />

                <TouchableOpacity
                  testID="completion-modal-continue-btn"
                  accessibilityRole="button"
                  accessibilityLabel={t("common.ok")}
                  style={styles.modalContinueBtn}
                  activeOpacity={0.8}
                  onPress={() => setActiveModalItem(null)}
                >
                  <Text style={styles.modalContinueText}>{t("common.ok")}</Text>
                </TouchableOpacity>
              </Animated.View>
            </View>
          </View>
        </Modal>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.surface.screen,
  },
  contentScroll: {
    flex: 1,
  },
  contentScrollContainer: {
    flexGrow: 1,
  },
  closeHeaderButton: {
    position: "absolute",
    right: Spacing.md,
    width: TOUCH_TARGET.icon,
    height: TOUCH_TARGET.icon,
    borderRadius: RADIUS.full,
    backgroundColor: Colors.surface.closeButtonOverlay,
    justifyContent: "center",
    alignItems: "center",
    zIndex: 10,
  },
  celebrationBg: {
    alignItems: "center",
    paddingTop: Spacing["4xl"],
    paddingHorizontal: Spacing.screen,
    paddingBottom: Spacing["2xl"],
    borderBottomLeftRadius: RADIUS.md,
    borderBottomRightRadius: RADIUS.md,
    ...SHADOWS.card,
  },
  trophyContainer: {
    alignItems: "center",
    marginBottom: Spacing.sm,
  },
  trophyBubble: {
    width: Spacing["5xl"],
    height: Spacing["5xl"],
    borderRadius: RADIUS.full,
    backgroundColor: Colors.surface.card,
    justifyContent: "center",
    alignItems: "center",
    ...SHADOWS.card,
  },
  title: {
    fontSize: FontSize["2xl"],
    lineHeight: FontSize.lineHeight["2xl"],
    fontFamily: FontSize.fontFamily.bold,
    color: Colors.textScale.primary,
    textAlign: "center",
    marginTop: Spacing.xs,
  },
  subtitle: {
    fontSize: FontSize.sm,
    lineHeight: FontSize.lineHeight.sm,
    fontFamily: FontSize.fontFamily.medium,
    color: Colors.textScale.secondary,
    textAlign: "center",
    marginTop: Spacing.xs,
    paddingHorizontal: Spacing.md,
  },
  streakPill: {
    marginTop: Spacing.sm,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.xs,
    borderRadius: RADIUS.full,
    backgroundColor: Colors.celebration.surface,
    borderWidth: 1,
    borderColor: Colors.celebration.border,
    alignItems: "center",
    justifyContent: "center",
    maxWidth: "100%",
  },
  streakPillText: {
    fontSize: FontSize.xs,
    lineHeight: FontSize.lineHeight.xs,
    fontFamily: FontSize.fontFamily.bold,
    color: Colors.celebration.accentDark,
    textAlign: "center",
    flexShrink: 1,
    ...VERTICAL_CENTER_TEXT_STYLE,
  },
  statsCard: {
    backgroundColor: Colors.surface.card,
    borderRadius: RADIUS.md,
    marginHorizontal: Spacing.md,
    padding: Spacing.md,
    ...SHADOWS.card,
    marginTop: -Spacing.md,
  },
  workoutTitle: {
    fontSize: FontSize.lg,
    lineHeight: FontSize.lineHeight.lg,
    fontFamily: FontSize.fontFamily.bold,
    color: Colors.textScale.primary,
    textAlign: "center",
    marginBottom: Spacing.md,
  },
  statsGrid: {
    rowGap: Spacing.md,
    marginBottom: Spacing.md,
  },
  statsRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    width: "100%",
  },
  statBox: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    minWidth: 0,
    flexShrink: 1,
    maxWidth: "100%",
    paddingHorizontal: Spacing.sm,
    paddingVertical: Spacing.xs,
  },
  statDivider: {
    width: 1,
    height: Spacing.xl,
    alignSelf: "center",
    backgroundColor: Colors.borderDefault,
    marginHorizontal: Spacing.sm,
  },
  statLabel: {
    fontSize: FontSize.xs,
    lineHeight: FontSize.lineHeight.xs,
    fontFamily: FontSize.fontFamily.medium,
    color: Colors.textScale.secondary,
    textAlign: "center",
    marginBottom: Spacing.xs,
    flexShrink: 1,
  },
  statValue: {
    fontSize: FontSize.xl,
    lineHeight: FontSize.lineHeight.xl,
    fontFamily: FontSize.fontFamily.bold,
    color: Colors.textScale.primary,
    textAlign: "center",
    flexShrink: 1,
  },
  infoRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.sm,
    borderTopWidth: 1,
    borderTopColor: Colors.neutralAction.surface,
    paddingTop: Spacing.md,
    justifyContent: "center",
  },
  liftingTimeSummaryRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    flexWrap: "wrap",
    flexShrink: 1,
    columnGap: Spacing.xs,
    rowGap: Spacing.xxs,
  },
  infoText: {
    fontSize: FontSize.sm,
    lineHeight: FontSize.lineHeight.sm,
    fontFamily: FontSize.fontFamily.medium,
    color: Colors.neutralAction.text,
    textAlign: "center",
    flexShrink: 1,
    ...VERTICAL_CENTER_TEXT_STYLE,
  },
  trophyIconWrap: {
    width: TOUCH_TARGET.icon,
    height: TOUCH_TARGET.icon,
    borderRadius: RADIUS.full,
    backgroundColor: Colors.celebration.surface,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: Colors.celebration.border,
  },
  centeredTrophyRow: {
    alignItems: "center",
    justifyContent: "center",
    marginTop: Spacing.md,
  },
  unlockedSection: {
    marginTop: Spacing.lg,
  },
  unlockedSectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: Spacing.md,
    marginBottom: Spacing.sm,
  },
  unlockedSectionTitleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.xs,
    flex: 1,
    minWidth: 0,
    marginRight: Spacing.sm,
  },
  unlockedSectionTitle: {
    fontSize: FontSize.sm,
    lineHeight: FontSize.lineHeight.sm,
    fontFamily: FontSize.fontFamily.bold,
    color: Colors.textScale.primary,
    flexShrink: 1,
  },
  badgeCardsRow: {
    gap: Spacing.sm,
  },
  unlockedBadgeCard: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: Colors.surface.card,
    borderRadius: RADIUS.md,
    marginHorizontal: Spacing.md,
    padding: Spacing.sm,
    borderWidth: 1,
    borderColor: Colors.celebration.border,
    gap: Spacing.md,
    ...SHADOWS.card,
  },
  unlockedBadgeTextWrap: {
    flex: 1,
    minWidth: 0,
  },
  unlockedBadgeName: {
    fontSize: FontSize.sm,
    lineHeight: FontSize.lineHeight.sm,
    fontFamily: FontSize.fontFamily.bold,
    color: Colors.textScale.primary,
  },
  unlockedBadgeTagline: {
    fontSize: FontSize.xs,
    lineHeight: FontSize.lineHeight.xs,
    fontFamily: FontSize.fontFamily.regular,
    color: Colors.textScale.secondary,
  },
  unlockedBadgeDate: {
    fontSize: FontSize.xs,
    lineHeight: FontSize.lineHeight.xs,
    fontFamily: FontSize.fontFamily.medium,
    color: Colors.textScale.muted,
    marginTop: Spacing.xxs,
  },
  actionsContainer: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: Colors.transparent,
    paddingHorizontal: Spacing.screen,
    paddingTop: Spacing.xs,
  },
  actionPillCard: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-around",
    backgroundColor: Colors.primary,
    borderRadius: RADIUS.md,
    paddingVertical: Spacing.xs,
    paddingHorizontal: Spacing.md,
    minHeight: TOUCH_TARGET.cta,
    ...SHADOWS.floating,
  },
  actionIconButton: {
    flex: 1,
    minHeight: TOUCH_TARGET.icon,
    alignItems: "center",
    justifyContent: "center",
  },
  actionPillDivider: {
    width: 1,
    height: Spacing.lg,
    backgroundColor: Colors.surface.dividerInverse,
  },
  modalRoot: {
    flex: 1,
  },
  modalOverlay: {
    backgroundColor: Colors.surface.overlay,
  },
  modalCardContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
  },
  modalContent: {
    width: "100%",
    maxWidth: MAX_MODAL_WIDTH,
    backgroundColor: Colors.surface.card,
    borderRadius: RADIUS.md,
    paddingTop: Spacing.xl,
    paddingBottom: Spacing.lg,
    paddingHorizontal: Spacing.lg,
    alignItems: "center",
    ...SHADOWS.modal,
  },
  modalBadgeHeaderPill: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: Spacing.xs,
    maxWidth: "100%",
    backgroundColor: Colors.celebration.surface,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.xs,
    borderRadius: RADIUS.full,
    marginBottom: Spacing.md,
  },
  modalBadgeHeaderText: {
    fontSize: FontSize.xs,
    lineHeight: FontSize.lineHeight.xs,
    fontFamily: FontSize.fontFamily.bold,
    color: Colors.celebration.accentDark,
    letterSpacing: 1,
    textAlign: "center",
    flexShrink: 1,
    ...VERTICAL_CENTER_TEXT_STYLE,
  },
  modalMedalWrap: {
    marginBottom: Spacing.md,
    alignItems: "center",
    justifyContent: "center",
  },
  modalBadgeName: {
    fontSize: FontSize.xl,
    lineHeight: FontSize.lineHeight.xl,
    fontFamily: FontSize.fontFamily.bold,
    color: Colors.textScale.primary,
    textAlign: "center",
  },
  modalBadgeTagline: {
    fontSize: FontSize.sm,
    lineHeight: FontSize.lineHeight.sm,
    fontFamily: FontSize.fontFamily.bold,
    color: Colors.primary,
    textAlign: "center",
    marginBottom: Spacing.sm,
  },
  modalBadgeDate: {
    fontSize: FontSize.xs,
    lineHeight: FontSize.lineHeight.xs,
    fontFamily: FontSize.fontFamily.medium,
    color: Colors.textScale.muted,
    textAlign: "center",
    marginBottom: Spacing.sm,
  },
  modalBadgeDesc: {
    fontSize: FontSize.sm,
    lineHeight: FontSize.lineHeight.sm,
    fontFamily: FontSize.fontFamily.regular,
    color: Colors.neutralAction.text,
    textAlign: "center",
    marginBottom: Spacing.lg,
  },
  modalShareBtnWrap: {
    width: "100%",
    marginBottom: Spacing.sm,
  },
  modalContinueBtn: {
    width: "100%",
    minHeight: TOUCH_TARGET.min,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    justifyContent: "center",
    alignItems: "center",
    borderRadius: RADIUS.md,
    backgroundColor: Colors.neutralAction.surface,
    borderWidth: MODAL_BUTTON_BORDER_WIDTH,
    borderColor: Colors.neutralAction.border,
  },
  modalContinueText: {
    fontSize: FontSize.button.title,
    lineHeight: FontSize.lineHeight.sm,
    fontFamily: FontSize.fontFamily.bold,
    fontWeight: "700",
    color: Colors.neutralAction.text,
    textAlign: "center",
    ...VERTICAL_CENTER_TEXT_STYLE,
  },
});
