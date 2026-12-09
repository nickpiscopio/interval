import React, { useEffect, useMemo, useState } from "react";
import {
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { StatusBar } from "expo-status-bar";
import { Ionicons, MaterialIcons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { useIsFocused } from "@react-navigation/native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { RootStackScreenProps } from "../types";
import { ResolvedRoutineSlot, Routine } from "../model/Routine";
import { normalizeWorkoutColor } from "../model/Interval";
import { Timer } from "../model/Timer";
import { LiftingWorkout } from "../model/LiftingWorkout";
import { getRoutineById, resolveRoutineSlots } from "../services/routineService";
import { getLiftingWorkouts } from "../services/liftingService";
import { logEvent } from "../services/analyticsService";
import { EmptyState } from "../components/EmptyState";
import { PrimaryButton } from "../components/PrimaryButton";
import { ScreenHeader } from "../components/ScreenHeader";
import { ScrollShadow } from "../components/ScrollShadow";
import { useScrollShadow } from "../hooks/useScrollShadow";
import { t } from "../i18n";
import Colors from "../constants/Colors";
import FontSize from "../constants/FontSize";
import Spacing, { RADIUS, SHADOWS, TOUCH_TARGET } from "../constants/Spacing";

const TIMERS_STORAGE_KEY = "@hiit_timers";

export default function RoutineDetailScreen({
  route,
  navigation,
}: RootStackScreenProps<"RoutineDetail">) {
  const insets = useSafeAreaInsets();
  const isFocused = useIsFocused();
  const { routineId } = route.params;

  const [routine, setRoutine] = useState<Routine | null>(null);
  const [timers, setTimers] = useState<Timer[]>([]);
  const [liftingWorkouts, setLiftingWorkouts] = useState<LiftingWorkout[]>([]);
  const [loaded, setLoaded] = useState(false);
  const scrollShadow = useScrollShadow();

  useEffect(() => {
    if (!isFocused) return;
    let mounted = true;
    async function load() {
      let loadedTimers: Timer[] = [];
      try {
        const raw = await AsyncStorage.getItem(TIMERS_STORAGE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (Array.isArray(parsed)) {
            loadedTimers = (parsed as Timer[]).map((item) => ({
              ...item,
              color: normalizeWorkoutColor(item.color),
            }));
          }
        }
      } catch {
        loadedTimers = [];
      }

      const [loadedRoutine, loadedLifting] = await Promise.all([
        getRoutineById(routineId),
        getLiftingWorkouts(),
      ]);

      if (!mounted) return;
      setRoutine(loadedRoutine ?? null);
      setTimers(loadedTimers);
      setLiftingWorkouts(loadedLifting);
      setLoaded(true);
    }
    void load();
    return () => {
      mounted = false;
    };
  }, [isFocused, routineId]);

  const resolvedSlots = useMemo(() => {
    if (!routine) return [];
    return resolveRoutineSlots(routine, timers, liftingWorkouts);
  }, [routine, timers, liftingWorkouts]);

  function handleLaunchSlot(resolved: ResolvedRoutineSlot) {
    if (!routine) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);

    if (resolved.workoutType === "timer" && resolved.timer) {
      void logEvent("routine_started", {
        workout_type: "timer",
        slot_count: routine.slots.length,
        source: "routine_detail",
      });
      navigation.navigate("Timer", {
        timer: resolved.timer,
        routineId: routine.id,
        routineSlotId: resolved.slot.slotId,
      });
    } else if (resolved.workoutType === "lifting" && resolved.liftingWorkout) {
      void logEvent("routine_started", {
        workout_type: "lifting",
        slot_count: routine.slots.length,
        source: "routine_detail",
      });
      navigation.navigate("LiftingWorkout", {
        workout: resolved.liftingWorkout,
        routineId: routine.id,
        routineSlotId: resolved.slot.slotId,
      });
    }
  }

  return (
    <View style={styles.container}>
      <StatusBar style="dark" />

      <ScreenHeader
        title={routine?.name ?? t("selectTimer.routinesTitle")}
        onBack={() => navigation.goBack()}
        backTestID="btn-back-routine-detail"
        rightAction={
          routine ? (
            <TouchableOpacity
              testID="btn-edit-routine"
              accessibilityRole="button"
              accessibilityLabel={t("routines.editTitle")}
              style={styles.editButton}
              onPress={() => {
                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                navigation.navigate("CreateRoutine", {
                  routine,
                  returnTo: "RoutineDetail",
                });
              }}
            >
              <MaterialIcons
                name="mode-edit-outline"
                size={24}
                color={Colors.textScale.primary}
              />
            </TouchableOpacity>
          ) : undefined
        }
      />

      {loaded && !routine ? (
        <EmptyState
          testID="routine-not-found"
          icon="alert-circle-outline"
          title={t("routines.notFoundTitle")}
        />
      ) : loaded && resolvedSlots.length === 0 && routine ? (
        <EmptyState
          testID="routine-empty-detail"
          icon="layers-outline"
          title={t("routines.emptyDetailTitle")}
          subtitle={t("routines.emptyDetailSubtitle")}
          action={
            <View style={styles.emptyCtaWrap}>
              <PrimaryButton
                size="compact"
                title={t("routines.editRoutineButton")}
                onPress={() => navigation.navigate("CreateRoutine", {
                  routine,
                  returnTo: "RoutineDetail",
                })}
              />
            </View>
          }
        />
      ) : (
        <View style={styles.listContainer}>
          <ScrollView
            testID="routine-detail-list"
            style={styles.scrollView}
            contentContainerStyle={{
              paddingTop: Spacing.sm,
              paddingBottom: Math.max(insets.bottom, Spacing.lg) + Spacing.lg,
            }}
            {...scrollShadow.scrollProps}
          >
          <View style={styles.sectionIntro}>
            <Text style={styles.sectionTitle}>{t("routines.queueTitle")}</Text>
            <Text style={styles.sectionSubtitle}>
              {t("routines.queueSubtitle")}
            </Text>
          </View>

          {resolvedSlots.map((resolved, index) => {
            const isUpNext = index === 0;
            const isLifting = resolved.workoutType === "lifting";
            const workoutColor = isLifting
              ? resolved.liftingWorkout?.color
              : resolved.timer?.color;
            const title = isLifting
              ? resolved.liftingWorkout?.name ?? ""
              : resolved.timer?.name ?? "";

            const detailMeta = isLifting
              ? (() => {
                  const exCount = resolved.liftingWorkout?.exercises.length ?? 0;
                  return exCount === 1
                    ? t("selectTimer.exerciseCountSingular")
                    : t("selectTimer.exerciseCount", { count: exCount });
                })()
              : `${resolved.timer?.rounds ?? 1} ${t("common.rounds")}`;

            return (
              <TouchableOpacity
                key={resolved.slot.slotId}
                testID={`routine-detail-slot-${resolved.slot.slotId}`}
                accessibilityRole="button"
                accessibilityLabel={title}
                style={[
                  styles.slotCard,
                  workoutColor && {
                    borderLeftWidth: 6,
                    borderLeftColor: workoutColor,
                  },
                ]}
                activeOpacity={0.8}
                onPress={() => handleLaunchSlot(resolved)}
              >
                <View style={styles.slotHeaderRow}>
                  <View
                    style={[
                      styles.positionBadge,
                      isUpNext && styles.upNextPositionBadge,
                    ]}
                  >
                    <Text
                      maxFontSizeMultiplier={1.3}
                      style={[
                        styles.positionText,
                        isUpNext && styles.upNextPositionText,
                      ]}
                    >
                      {index + 1}
                    </Text>
                  </View>

                  <View style={styles.slotBody}>
                    {isUpNext && (
                      <Text
                        testID="routine-up-next-badge"
                        style={styles.upNextLabel}
                      >
                        {t("routines.upNextLabel")}
                      </Text>
                    )}
                    <Text style={styles.slotTitle} numberOfLines={1}>
                      {title}
                    </Text>
                    <View style={styles.metaRow}>
                      <View
                        style={[
                          styles.typeBadge,
                          isLifting
                            ? styles.liftingTypeBadge
                            : styles.timerTypeBadge,
                        ]}
                      >
                        <Ionicons
                          name={isLifting ? "barbell" : "timer-outline"}
                          size={12}
                          color={isLifting ? Colors.primaryDark : Colors.primary}
                        />
                        <Text
                          style={[
                            styles.typeBadgeText,
                            isLifting && styles.liftingTypeBadgeText,
                          ]}
                        >
                          {isLifting
                            ? t("selectTimer.liftingTypeBadge")
                            : t("selectTimer.timerTypeBadge")}
                        </Text>
                      </View>
                      <Text style={styles.metaDetailText}>{detailMeta}</Text>
                    </View>
                  </View>

                  <TouchableOpacity
                    testID={`btn-start-slot-${resolved.slot.slotId}`}
                    accessibilityRole="button"
                    accessibilityLabel={t("routines.startSlot")}
                    style={[
                      styles.startIconButton,
                      isLifting && styles.liftingPlayButton,
                    ]}
                    onPress={() => handleLaunchSlot(resolved)}
                  >
                    <Ionicons name="play" size={18} color={Colors.white} />
                  </TouchableOpacity>
                </View>
              </TouchableOpacity>
            );
          })}
          </ScrollView>
          <ScrollShadow
            edge="top"
            visible={scrollShadow.showTopShadow}
            testID="routine-detail-header-shadow"
          />
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.surface.screen,
  },
  editButton: {
    width: TOUCH_TARGET.icon,
    height: TOUCH_TARGET.icon,
    marginRight: -10,
    alignItems: "center",
    justifyContent: "center",
  },
  listContainer: {
    flex: 1,
    position: "relative",
  },
  scrollView: {
    flex: 1,
  },
  sectionIntro: {
    paddingHorizontal: Spacing.md,
    marginBottom: Spacing.md,
  },
  sectionTitle: {
    fontSize: FontSize.base,
    fontFamily: FontSize.fontFamily.bold,
    color: Colors.textScale.heading,
  },
  sectionSubtitle: {
    fontSize: FontSize.xs,
    fontFamily: FontSize.fontFamily.regular,
    color: Colors.textScale.secondary,
    marginTop: 2,
    lineHeight: FontSize.lineHeight.xs,
  },
  slotCard: {
    backgroundColor: Colors.surface.card,
    borderRadius: RADIUS.md,
    marginHorizontal: Spacing.md,
    marginBottom: Spacing.cardGap,
    padding: Spacing.md,
    ...SHADOWS.card,
  },
  slotHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.sm,
  },
  positionBadge: {
    width: 30,
    height: 30,
    borderRadius: RADIUS.full,
    backgroundColor: Colors.surface.screen,
    alignItems: "center",
    justifyContent: "center",
  },
  upNextPositionBadge: {
    backgroundColor: Colors.primary,
  },
  positionText: {
    fontSize: FontSize.sm,
    lineHeight: FontSize.lineHeight.xs,
    fontFamily: FontSize.fontFamily.bold,
    color: Colors.textScale.secondary,
    textAlign: "center",
    textAlignVertical: "center",
    includeFontPadding: false,
    fontVariant: ["tabular-nums"],
  },
  upNextPositionText: {
    color: Colors.white,
  },
  slotBody: {
    flex: 1,
  },
  upNextLabel: {
    fontSize: FontSize.xs,
    fontFamily: FontSize.fontFamily.bold,
    color: Colors.primary,
    textTransform: "uppercase",
    letterSpacing: 0.4,
    marginBottom: 2,
  },
  slotTitle: {
    fontSize: FontSize.base,
    fontFamily: FontSize.fontFamily.bold,
    color: Colors.textScale.primary,
  },
  metaRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.sm,
    marginTop: Spacing.xs,
  },
  typeBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: Spacing.sm,
    paddingVertical: 3,
    borderRadius: RADIUS.sm,
  },
  timerTypeBadge: {
    backgroundColor: Colors.surface.tintActive,
  },
  liftingTypeBadge: {
    backgroundColor: Colors.surface.tintActive,
  },
  typeBadgeText: {
    fontSize: FontSize.xs,
    fontFamily: FontSize.fontFamily.medium,
    color: Colors.primary,
  },
  liftingTypeBadgeText: {
    color: Colors.primaryDark,
  },
  metaDetailText: {
    fontSize: FontSize.xs,
    fontFamily: FontSize.fontFamily.regular,
    color: Colors.textScale.secondary,
  },
  startIconButton: {
    width: TOUCH_TARGET.icon,
    height: TOUCH_TARGET.icon,
    borderRadius: RADIUS.md,
    backgroundColor: Colors.primary,
    alignItems: "center",
    justifyContent: "center",
  },
  liftingPlayButton: {
    backgroundColor: Colors.primaryDark,
  },
  emptyCtaWrap: {
    width: "100%",
  },
});
