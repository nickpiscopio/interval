import React, { useCallback, useEffect, useMemo, useRef } from "react";
import {
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";

import { ResolvedRoutineSlot, Routine } from "../model/Routine";
import { Timer } from "../model/Timer";
import { LiftingWorkout } from "../model/LiftingWorkout";
import { resolveRoutineSlots, sortRoutines } from "../services/routineService";
import { EmptyState } from "./EmptyState";
import { CardHighlightOverlay } from "./CardHighlightOverlay";
import { t } from "../i18n";
import Colors from "../constants/Colors";
import FontSize from "../constants/FontSize";
import Spacing, { RADIUS, SHADOWS, TOUCH_TARGET } from "../constants/Spacing";

export interface RoutinesTabViewProps {
  routines: Routine[];
  timers: Timer[];
  liftingWorkouts: LiftingWorkout[];
  headerHeight: number;
  bottomDockOffset: number;
  onPressRoutine: (routine: Routine) => void;
  onStartNextSlot: (routine: Routine, nextSlot: ResolvedRoutineSlot) => void;
  onScrollChange?: (isScrolled: boolean) => void;
  isSelectionActive?: boolean;
  selectedRoutineIds?: string[];
  onLongPressRoutine?: (routineId: string) => void;
  onToggleSelectRoutine?: (routineId: string) => void;
  highlightedRoutineId?: string | null;
  highlightToken?: number;
  scrollToRoutineId?: string | null;
  scrollToRoutineToken?: number;
}

function formatLastPerformed(timestamp?: number): string {
  if (!timestamp) {
    return t("routines.neverPerformed");
  }
  const formatted = new Date(timestamp).toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
  });
  return t("routines.lastPerformed", { date: formatted });
}

export function RoutinesTabView({
  routines,
  timers,
  liftingWorkouts,
  headerHeight,
  bottomDockOffset,
  onPressRoutine,
  onStartNextSlot,
  onScrollChange,
  isSelectionActive = false,
  selectedRoutineIds = [],
  onLongPressRoutine,
  onToggleSelectRoutine,
  highlightedRoutineId = null,
  highlightToken = 0,
  scrollToRoutineId = null,
  scrollToRoutineToken = 0,
}: RoutinesTabViewProps) {
  const sortedRoutines = useMemo(() => sortRoutines(routines), [routines]);
  const scrollViewRef = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const cardLayoutsRef = useRef<Record<string, { y: number; height: number }>>({});
  const lastScrolledRequestKeyRef = useRef<string | null>(null);
  const pendingScrollRequestRef = useRef<{ routineId: string; key: string } | null>(null);

  const scrollToRoutineIfMeasured = useCallback(
    (routineId: string, requestKey: string) => {
      const layout = cardLayoutsRef.current[routineId];
      if (!layout) {
        return false;
      }
      const targetY = Math.max(0, layout.y - (headerHeight + Spacing.sm));
      scrollViewRef.current?.scrollTo({ y: targetY, animated: true });
      lastScrolledRequestKeyRef.current = requestKey;
      pendingScrollRequestRef.current = null;
      return true;
    },
    [headerHeight]
  );

  useEffect(() => {
    if (!scrollToRoutineId) {
      pendingScrollRequestRef.current = null;
      return;
    }
    const exists = sortedRoutines.some((r) => r.id === scrollToRoutineId);
    if (!exists) {
      return;
    }
    const requestKey = `${scrollToRoutineId}:${scrollToRoutineToken}`;
    if (lastScrolledRequestKeyRef.current === requestKey) {
      return;
    }
    if (!scrollToRoutineIfMeasured(scrollToRoutineId, requestKey)) {
      pendingScrollRequestRef.current = {
        routineId: scrollToRoutineId,
        key: requestKey,
      };
    }
  }, [
    scrollToRoutineId,
    scrollToRoutineToken,
    sortedRoutines,
    scrollToRoutineIfMeasured,
  ]);

  if (sortedRoutines.length === 0) {
    return (
      <EmptyState
        testID="routines-empty-state"
        icon="time-outline"
        title={t("selectTimer.routinesEmptyTitle")}
        subtitle={t("selectTimer.routinesEmptySubtitle")}
        style={{ paddingTop: headerHeight, paddingBottom: bottomDockOffset }}
      />
    );
  }

  return (
    <ScrollView
      ref={scrollViewRef}
      testID="routines-list"
      style={styles.scrollView}
      contentContainerStyle={[
        styles.listContent,
        {
          paddingTop: headerHeight + Spacing.sm,
          paddingBottom: bottomDockOffset + 80,
        },
      ]}
      onScroll={(e) => {
        onScrollChange?.(e.nativeEvent.contentOffset.y > 0);
      }}
      scrollEventThrottle={16}
    >
      {sortedRoutines.map((routine) => {
        const resolvedSlots = resolveRoutineSlots(
          routine,
          timers,
          liftingWorkouts
        );
        const nextSlot = resolvedSlots[0];
        const nextWorkoutName = nextSlot
          ? nextSlot.workoutType === "timer"
            ? nextSlot.timer?.name
            : nextSlot.liftingWorkout?.name
          : undefined;
        const nextWorkoutColor = nextSlot
          ? nextSlot.workoutType === "lifting"
            ? nextSlot.liftingWorkout?.color
            : nextSlot.timer?.color
          : undefined;
        const slotCount = resolvedSlots.length;
        const isSelected =
          isSelectionActive && selectedRoutineIds.includes(routine.id);

        return (
          <TouchableOpacity
            key={routine.id}
            testID={`routine-card-${routine.id}`}
            onLayout={(event) => {
              const { y, height } = event.nativeEvent.layout;
              cardLayoutsRef.current[routine.id] = { y, height };
              const pending = pendingScrollRequestRef.current;
              if (pending && pending.routineId === routine.id) {
                scrollToRoutineIfMeasured(pending.routineId, pending.key);
              }
            }}
            accessibilityRole="button"
            accessibilityLabel={routine.name}
            accessibilityState={
              isSelectionActive ? { selected: isSelected } : undefined
            }
            accessibilityHint={
              !isSelectionActive
                ? t("accessibility.longPressToSelectRoutinesHint")
                : undefined
            }
            style={styles.card}
            activeOpacity={0.8}
            onPress={() => {
              if (isSelectionActive) {
                onToggleSelectRoutine?.(routine.id);
              } else {
                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                onPressRoutine(routine);
              }
            }}
            onLongPress={() => {
              if (!isSelectionActive) {
                onLongPressRoutine?.(routine.id);
              }
            }}
            delayLongPress={250}
          >
            {isSelected && (
              <View
                testID="card-selected-border"
                style={styles.cardSelectedBorder}
                pointerEvents="none"
              />
            )}
            {highlightedRoutineId === routine.id && (
              <CardHighlightOverlay
                testID={`routine-card-highlight-${routine.id}`}
                token={highlightToken}
              />
            )}
            <View style={styles.cardRow}>
              {isSelectionActive && (
                <View style={styles.selectIndicator}>
                  <Ionicons
                    name={isSelected ? "checkmark-circle" : "ellipse-outline"}
                    size={24}
                    color={isSelected ? Colors.primary : Colors.textScale.muted}
                  />
                </View>
              )}
              <View style={styles.cardMeta}>
                <Text style={styles.cardTitle} numberOfLines={1}>
                  {routine.name}
                </Text>

                {nextWorkoutName ? (
                  <View style={styles.nextUpRow}>
                    <View
                      testID={`routine-next-up-dot-${routine.id}`}
                      style={[
                        styles.nextUpTypeDot,
                        nextWorkoutColor
                          ? { backgroundColor: nextWorkoutColor }
                          : undefined,
                      ]}
                    />
                    <Text
                      testID={`routine-next-up-${routine.id}`}
                      style={styles.nextUpText}
                      numberOfLines={1}
                    >
                      {t("routines.nextUpPrefix", { name: nextWorkoutName })}
                    </Text>
                  </View>
                ) : (
                  <Text style={styles.noWorkoutsText}>
                    {t("routines.noAvailableWorkouts")}
                  </Text>
                )}

                <View style={styles.badgeRow}>
                  <View style={styles.badge}>
                    <Ionicons
                      name="repeat"
                      size={12}
                      color={Colors.textScale.secondary}
                    />
                    <Text style={styles.badgeText}>
                      {slotCount === 1
                        ? t("routines.workoutCountSingular")
                        : t("routines.workoutCount", { count: slotCount })}
                    </Text>
                  </View>

                  <View style={styles.badge}>
                    <Ionicons
                      name="calendar-outline"
                      size={12}
                      color={Colors.textScale.secondary}
                    />
                    <Text style={styles.badgeText}>
                      {formatLastPerformed(routine.lastPerformedAt)}
                    </Text>
                  </View>
                </View>
              </View>

              {!isSelectionActive && nextSlot && (
                <TouchableOpacity
                  testID={`btn-play-routine-${routine.id}`}
                  accessibilityRole="button"
                  accessibilityLabel={t("routines.startNext")}
                  style={styles.playButton}
                  activeOpacity={0.75}
                  hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                  onPress={() => {
                    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
                    onStartNextSlot(routine, nextSlot);
                  }}
                >
                  <Ionicons name="play" size={20} color={Colors.white} />
                </TouchableOpacity>
              )}
            </View>
          </TouchableOpacity>
        );
      })}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scrollView: {
    flex: 1,
  },
  listContent: {
    paddingHorizontal: 0,
  },
  card: {
    backgroundColor: Colors.surface.card,
    borderRadius: RADIUS.md,
    marginHorizontal: Spacing.md,
    marginBottom: Spacing.cardGap,
    padding: Spacing.md,
    ...SHADOWS.card,
  },
  cardSelectedBorder: {
    ...StyleSheet.absoluteFill,
    borderRadius: RADIUS.md,
    borderWidth: 2,
    borderColor: Colors.primary,
    zIndex: 1,
  },
  selectIndicator: {
    marginRight: Spacing.xs,
    justifyContent: "center",
    alignItems: "center",
  },
  cardRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.sm,
  },
  cardMeta: {
    flex: 1,
  },
  cardTitle: {
    fontSize: FontSize.base,
    fontFamily: FontSize.fontFamily.bold,
    color: Colors.textScale.primary,
  },
  nextUpRow: {
    flexDirection: "row",
    alignItems: "center",
    marginTop: Spacing.xs,
    gap: 6,
  },
  nextUpTypeDot: {
    width: 8,
    height: 8,
    borderRadius: RADIUS.full,
    backgroundColor: Colors.primary,
  },
  nextUpText: {
    flex: 1,
    fontSize: FontSize.sm,
    fontFamily: FontSize.fontFamily.medium,
    color: Colors.primary,
  },
  noWorkoutsText: {
    marginTop: Spacing.xs,
    fontSize: FontSize.sm,
    fontFamily: FontSize.fontFamily.regular,
    color: Colors.textScale.muted,
  },
  badgeRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: Spacing.xs,
    marginTop: Spacing.sm,
  },
  badge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: Colors.surface.screen,
    paddingHorizontal: Spacing.sm,
    paddingVertical: 4,
    borderRadius: RADIUS.sm,
  },
  badgeText: {
    fontSize: FontSize.xs,
    fontFamily: FontSize.fontFamily.medium,
    color: Colors.textScale.secondary,
  },
  playButton: {
    width: TOUCH_TARGET.icon,
    height: TOUCH_TARGET.icon,
    borderRadius: RADIUS.md,
    backgroundColor: Colors.primary,
    alignItems: "center",
    justifyContent: "center",
  },
});
