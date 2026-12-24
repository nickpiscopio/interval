import React, { useEffect, useState } from "react";
import { StatusBar } from "expo-status-bar";
import {
  StyleSheet,
  View,
  Text,
  TouchableOpacity,
  ActivityIndicator,
  Share,
} from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { Ionicons, MaterialIcons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { useIsFocused } from "@react-navigation/native";
import { ScrollShadow } from "../components/ScrollShadow";
import { useScrollShadow } from "../hooks/useScrollShadow";
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from "react-native-reanimated";
import ReorderableList, {
  ReorderableListRef,
  ReorderableListRenderItemParams,
} from "../components/ReorderableList";
import {
  CardHighlightOverlay,
  RETURN_HIGHLIGHT_DURATION_MS,
} from "../components/CardHighlightOverlay";

import { RootReturnFocusTab, RootStackScreenProps } from "../types";
import { Timer } from "../model/Timer";
import { generateLiftingId, LiftingWorkout } from "../model/LiftingWorkout";
import { ResolvedRoutineSlot, Routine } from "../model/Routine";
import {
  INTERVAL_COLORS,
  normalizeInterval,
  normalizeWorkoutColor,
} from "../model/Interval";
import { Exercise } from "../model/Exercise";
import {
  UnifiedWorkoutItem,
  deleteLiftingWorkouts,
  getLiftingWorkouts,
  getUnifiedWorkoutOrder,
  mergeUnifiedWorkouts,
  saveLiftingWorkouts,
  saveUnifiedWorkoutOrder,
} from "../services/liftingService";
import {
  cleanupDeletedWorkoutsFromRoutines,
  deleteRoutines,
  getRoutines,
  upsertRoutine,
} from "../services/routineService";
import {
  cloneLiftingWorkoutAsNew,
  cloneRoutineAsNew,
  cloneTimerAsNew,
  resolveSaveAsNewName,
} from "../utils/workoutCopyHelpers";
import { DEFAULT_AI_TIMERS } from "../constants/defaultTimers";
import {
  buildLiftingWorkoutShareMessage,
  buildPreWorkoutShareMessage,
  buildRoutineShareMessage,
} from "../utils/timerSharing";
import {
  handleShareError,
  shareWorkoutLink,
} from "../services/shareService";
import Spacing, { RADIUS, TOUCH_TARGET, SHADOWS, REORDER_SPRING_CONFIG } from "../constants/Spacing";
import FontSize from "../constants/FontSize";
import Colors from "../constants/Colors";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { getUserStats, recordShare } from "../services/badgeService";
import { UserStats } from "../model/Badge";
import { ExerciseLibraryView } from "../components/ExerciseLibraryView";
import { AnalyticsTabView } from "../components/AnalyticsTabView";
import { RoutinesTabView } from "../components/RoutinesTabView";
import { EmptyState } from "../components/EmptyState";
import { LegalDisclaimerModal } from "../components/LegalDisclaimerModal";
import { SettingsBottomSheet } from "../components/SettingsBottomSheet";
import { WorkoutsTabIcon } from "../components/WorkoutsTabIcon";
import { getWorkoutColorAccentStyle } from "../components/WorkoutColorDropdown";
import { useAlert } from "../context/AlertContext";
import { usePreferences } from "../context/PreferencesContext";
import { t } from "../i18n";
import { logEvent } from "../services/analyticsService";
import { recordNonFatalError } from "../services/crashlyticsService";
import {
  getInFlightKilledSessionRecovery,
  subscribeKilledSessionRecovery,
} from "../services/workoutCheckpointService";
import { RootTabScreen, trackRootTabScreen } from "../navigation/screenTracking";

const STORAGE_KEY = "@hiit_timers";
const INITIALIZED_KEY = "@hiit_initialized";
const LEGAL_ACCEPTED_KEY = "@legal_disclaimer_accepted";
const LEGAL_ACCEPTED_DATE_KEY = "@legal_disclaimer_accepted_date";
const PRIMARY_FAB_SIZE = 56;
const TAB_COUNT = 4;
const TAB_INDICATOR_SPRING_CONFIG = {
  damping: 20,
  stiffness: 240,
  mass: 0.8,
};

type RootTab = "routines" | "workouts" | "analytics" | "library";

const TAB_INDEX: Record<RootTab, number> = {
  routines: 0,
  workouts: 1,
  analytics: 2,
  library: 3,
};

const TAB_SCREEN_NAME: Record<RootTab, RootTabScreen> = {
  routines: "Routines",
  workouts: "Workouts",
  analytics: "Analytics",
  library: "ExerciseLibrary",
};

export default function SelectTimerScreen({
  navigation,
  route,
}: RootStackScreenProps<"Root">) {
  const { showAlert } = useAlert();
  const [activeTab, setActiveTab] = useState<RootTab>("workouts");
  const [timers, setTimers] = useState<Timer[]>([]);
  const [liftingWorkouts, setLiftingWorkouts] = useState<LiftingWorkout[]>([]);
  const [routines, setRoutines] = useState<Routine[]>([]);
  const [unifiedWorkouts, setUnifiedWorkouts] = useState<UnifiedWorkoutItem[]>(
    []
  );
  const [userStats, setUserStats] = useState<UserStats | null>(null);
  const [loading, setLoading] = useState(true);
  const scrollShadow = useScrollShadow();
  const [headerHeight, setHeaderHeight] = useState(120);
  const [showLegalGate, setShowLegalGate] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [showLegalReview, setShowLegalReview] = useState(false);
  const [legalAcceptedDate, setLegalAcceptedDate] = useState<string | null>(null);
  const [selectedWorkoutKeys, setSelectedWorkoutKeys] = useState<string[]>([]);
  const [selectedRoutineIds, setSelectedRoutineIds] = useState<string[]>([]);
  const [isReorderMode, setIsReorderMode] = useState<boolean>(false);
  const [tabSlotWidth, setTabSlotWidth] = useState(0);
  const [pendingReturnFocus, setPendingReturnFocus] = useState<{
    targetTab: RootReturnFocusTab;
    itemId: string;
    token: number;
  } | null>(null);
  const [highlightedItem, setHighlightedItem] = useState<{
    targetTab: RootReturnFocusTab;
    itemId: string;
    token: number;
  } | null>(null);
  const [routineScrollRequest, setRoutineScrollRequest] = useState<{
    routineId: string;
    token: number;
  } | null>(null);
  const isSelectionActive =
    activeTab === "workouts" && !isReorderMode && selectedWorkoutKeys.length > 0;
  const isRoutineSelectionActive =
    activeTab === "routines" && selectedRoutineIds.length > 0;
  const isContextualHeaderActive =
    isSelectionActive ||
    isRoutineSelectionActive ||
    (activeTab === "workouts" && isReorderMode);
  const selectedSingleWorkout =
    selectedWorkoutKeys.length === 1
      ? unifiedWorkouts.find((item) => item.key === selectedWorkoutKeys[0])
      : undefined;
  const selectedSingleTimer =
    selectedSingleWorkout?.kind === "timer"
      ? selectedSingleWorkout.timer
      : undefined;
  const selectedSingleRoutine =
    selectedRoutineIds.length === 1
      ? routines.find((item) => item.id === selectedRoutineIds[0])
      : undefined;
  const canShareSelected =
    !isReorderMode &&
    ((isSelectionActive && Boolean(selectedSingleWorkout)) ||
      (isRoutineSelectionActive && Boolean(selectedSingleRoutine)));
  const canDuplicateSelected = canShareSelected;
  const isFocused = useIsFocused();
  const insets = useSafeAreaInsets();
  const hasStartedInitialLoadRef = React.useRef(false);
  const isFocusedRef = React.useRef(isFocused);
  isFocusedRef.current = isFocused;
  const isAwaitingRecoveryRef = React.useRef(false);
  const loadRequestIdRef = React.useRef(0);
  const userSelectedTabRef = React.useRef(false);
  const workoutListRef = React.useRef<ReorderableListRef>(null);
  const lastHandledReturnKeyRef = React.useRef<string | null>(null);
  const highlightClearTimeoutRef = React.useRef<ReturnType<
    typeof setTimeout
  > | null>(null);
  const activeTabProgress = useSharedValue(TAB_INDEX.workouts);
  const tabSlotWidthShared = useSharedValue(0);

  const indicatorAnimatedStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: activeTabProgress.value * tabSlotWidthShared.value }],
  }));

  function handleSelectTab(tab: RootTab) {
    userSelectedTabRef.current = true;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    if (activeTab !== tab) {
      if (isSelectionActive || isRoutineSelectionActive || isReorderMode) {
        exitSelectionMode();
      }
      activeTabProgress.value = withSpring(
        TAB_INDEX[tab],
        TAB_INDICATOR_SPRING_CONFIG
      );
      scrollShadow.reset();
      setActiveTab(tab);
      trackRootTabScreen(TAB_SCREEN_NAME[tab]);
    }
  }

  function handleCreateRoutine() {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    navigation.navigate("CreateRoutine");
  }

  function handleStartNextRoutineSlot(
    routine: Routine,
    nextSlot: ResolvedRoutineSlot
  ) {
    if (nextSlot.workoutType === "timer" && nextSlot.timer) {
      void logEvent("routine_started", {
        workout_type: "timer",
        slot_count: routine.slots.length,
        source: "routines_tab",
      });
      navigation.navigate("Timer", {
        timer: nextSlot.timer,
        routineId: routine.id,
        routineSlotId: nextSlot.slot.slotId,
      });
    } else if (
      nextSlot.workoutType === "lifting" &&
      nextSlot.liftingWorkout
    ) {
      void logEvent("routine_started", {
        workout_type: "lifting",
        slot_count: routine.slots.length,
        source: "routines_tab",
      });
      navigation.navigate("LiftingWorkout", {
        workout: nextSlot.liftingWorkout,
        routineId: routine.id,
        routineSlotId: nextSlot.slot.slotId,
      });
    }
  }

  useEffect(() => {
    if (isFocused) {
      void refreshHomeData();
    }
  }, [isFocused]);

  useEffect(() => {
    return () => {
      if (highlightClearTimeoutRef.current !== null) {
        clearTimeout(highlightClearTimeoutRef.current);
        highlightClearTimeoutRef.current = null;
      }
    };
  }, []);

  const activateReturnHighlight = React.useCallback(
    (target: {
      targetTab: RootReturnFocusTab;
      itemId: string;
      token: number;
    }) => {
      if (highlightClearTimeoutRef.current !== null) {
        clearTimeout(highlightClearTimeoutRef.current);
      }
      setHighlightedItem(target);
      highlightClearTimeoutRef.current = setTimeout(() => {
        highlightClearTimeoutRef.current = null;
        setHighlightedItem((current) =>
          current?.token === target.token ? null : current
        );
      }, RETURN_HIGHLIGHT_DURATION_MS);
    },
    []
  );

  const returnTargetTab = route?.params?.targetTab;
  const returnHighlightItemId = route?.params?.highlightItemId;
  const returnHighlightToken = route?.params?.highlightToken;

  useEffect(() => {
    if (returnTargetTab !== "routines" && returnTargetTab !== "workouts") {
      return;
    }
    const token = returnHighlightToken ?? 0;
    const requestKey = `${returnTargetTab}:${returnHighlightItemId ?? ""}:${token}`;
    if (lastHandledReturnKeyRef.current === requestKey) {
      return;
    }
    lastHandledReturnKeyRef.current = requestKey;
    userSelectedTabRef.current = true;

    if (isSelectionActive || isRoutineSelectionActive || isReorderMode) {
      exitSelectionMode();
    }
    if (activeTab !== returnTargetTab) {
      activeTabProgress.value = withSpring(
        TAB_INDEX[returnTargetTab],
        TAB_INDICATOR_SPRING_CONFIG
      );
      scrollShadow.reset();
      setActiveTab(returnTargetTab);
      trackRootTabScreen(TAB_SCREEN_NAME[returnTargetTab]);
    }

    if (returnHighlightItemId) {
      setPendingReturnFocus({
        targetTab: returnTargetTab,
        itemId: returnHighlightItemId,
        token: returnHighlightToken ?? Date.now(),
      });
    }
  }, [
    returnTargetTab,
    returnHighlightItemId,
    returnHighlightToken,
    activeTab,
    activeTabProgress,
    isSelectionActive,
    isRoutineSelectionActive,
    isReorderMode,
    scrollShadow,
  ]);

  useEffect(() => {
    if (!pendingReturnFocus) {
      return;
    }

    if (pendingReturnFocus.targetTab === "workouts") {
      if (activeTab !== "workouts" || loading) {
        return;
      }
      const targetIndex = unifiedWorkouts.findIndex(
        (item) => item.id === pendingReturnFocus.itemId
      );
      if (targetIndex < 0) {
        return;
      }
      workoutListRef.current?.scrollToIndex({
        index: targetIndex,
        animated: true,
        viewOffset: headerHeight + Spacing.sm,
      });
      activateReturnHighlight(pendingReturnFocus);
      setPendingReturnFocus(null);
      return;
    }

    if (pendingReturnFocus.targetTab === "routines") {
      if (activeTab !== "routines") {
        return;
      }
      const hasRoutine = routines.some(
        (item) => item.id === pendingReturnFocus.itemId
      );
      if (!hasRoutine) {
        return;
      }
      setRoutineScrollRequest({
        routineId: pendingReturnFocus.itemId,
        token: pendingReturnFocus.token,
      });
      activateReturnHighlight(pendingReturnFocus);
      setPendingReturnFocus(null);
    }
  }, [
    pendingReturnFocus,
    activeTab,
    loading,
    unifiedWorkouts,
    routines,
    headerHeight,
    activateReturnHighlight,
  ]);

  useEffect(() => {
    return subscribeKilledSessionRecovery((result) => {
      if (
        result.status === "recovered" &&
        isFocusedRef.current &&
        !isAwaitingRecoveryRef.current
      ) {
        void refreshHomeData();
      }
    });
  }, []);

  const { weightUnit, setWeightUnit, bodyFatSex, heightCm, setBodyFatSex, setHeightCm } = usePreferences();

  async function refreshHomeData() {
    const startTime = Date.now();
    const inFlightRecovery = getInFlightKilledSessionRecovery();
    if (inFlightRecovery) {
      isAwaitingRecoveryRef.current = true;
      try {
        await inFlightRecovery;
      } finally {
        isAwaitingRecoveryRef.current = false;
      }
    }

    const requestId = ++loadRequestIdRef.current;
    await Promise.all([
      loadTimers(requestId, startTime),
      getUserStats()
        .then((stats) => {
          if (loadRequestIdRef.current === requestId) {
            setUserStats(stats);
          }
        })
        .catch(() => {
          // Ignore stats load errors so home screen remains interactive.
        }),
    ]);
  }

  async function loadTimers(requestId: number, startTime = Date.now()) {
    const isInitial = !hasStartedInitialLoadRef.current;
    if (isInitial) {
      hasStartedInitialLoadRef.current = true;
    }
    try {
      if (isInitial) {
        setLoading(true);
      }
      const isLegalAccepted = await AsyncStorage.getItem(LEGAL_ACCEPTED_KEY);
      if (loadRequestIdRef.current !== requestId) {
        return;
      }
      if (!isLegalAccepted) {
        setShowLegalGate(true);
      } else {
        const savedDate = await AsyncStorage.getItem(LEGAL_ACCEPTED_DATE_KEY);
        if (loadRequestIdRef.current !== requestId) {
          return;
        }
        if (savedDate) {
          setLegalAcceptedDate(savedDate);
        }
      }

      let loadedTimers: Timer[] = [];
      const isInitialized = await AsyncStorage.getItem(INITIALIZED_KEY);
      if (!isInitialized) {
        await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(DEFAULT_AI_TIMERS));
        await AsyncStorage.setItem(INITIALIZED_KEY, "true");
        loadedTimers = DEFAULT_AI_TIMERS;
      } else {
        const data = await AsyncStorage.getItem(STORAGE_KEY);
        if (data) {
          const parsed = JSON.parse(data) as Timer[];
          loadedTimers = parsed.map((t) => ({
            ...t,
            color: normalizeWorkoutColor(t.color),
            intervals: t.intervals.map((int, idx) => normalizeInterval(int, idx)),
          }));
        }
      }
      if (loadRequestIdRef.current !== requestId) {
        return;
      }
      setTimers(loadedTimers);

      const [loadedLifting, savedOrder, loadedRoutines] = await Promise.all([
        getLiftingWorkouts(),
        getUnifiedWorkoutOrder(),
        getRoutines(),
      ]);
      if (loadRequestIdRef.current !== requestId) {
        return;
      }
      setLiftingWorkouts(loadedLifting);
      setRoutines(loadedRoutines);
      setUnifiedWorkouts(
        mergeUnifiedWorkouts(loadedTimers, loadedLifting, savedOrder)
      );

      if (isInitial) {
        if (!userSelectedTabRef.current && loadedRoutines.length > 0) {
          activeTabProgress.value = TAB_INDEX.routines;
          setActiveTab("routines");
          trackRootTabScreen("Routines");
        }
      }
    } catch (e) {
      recordNonFatalError(e, "storage.loadTimers");
      console.warn("Failed to load timers from AsyncStorage:", e);
    } finally {
      if (isInitial) {
        const elapsed = Date.now() - startTime;
        const remaining = Math.max(0, 1500 - elapsed);
        if (remaining > 0) {
          await new Promise((resolve) => setTimeout(resolve, remaining));
        }
        setLoading(false);
      }
    }
  }

  async function handleAcceptLegal() {
    try {
      const todayFormatted = new Date().toLocaleDateString(undefined, {
        year: "numeric",
        month: "short",
        day: "numeric",
      });
      await AsyncStorage.setItem(LEGAL_ACCEPTED_KEY, "true");
      await AsyncStorage.setItem(LEGAL_ACCEPTED_DATE_KEY, todayFormatted);
      setLegalAcceptedDate(todayFormatted);
    } catch (e) {
      recordNonFatalError(e, "storage.saveLegalAcceptance");
      console.warn("Failed to save legal acceptance:", e);
    } finally {
      setShowLegalGate(false);
    }
  }

  function calculateTotalDuration(timer: Timer): number {
    const intervalsDuration = timer.intervals.reduce(
      (sum, int) => sum + int.duration,
      0
    );
    return intervalsDuration * timer.rounds;
  }

  function formatTime(seconds: number): string {
    const hours = Math.floor(seconds / 3600);
    const mins = Math.floor((seconds % 3600) / 60);
    const secs = seconds % 60;
    if (hours > 0) {
      const minsStr = mins > 0 ? `${mins}m` : "";
      const secsStr = secs > 0 ? `${secs}s` : "";
      return [`${hours}h`, minsStr, secsStr].filter(Boolean).join(" ");
    }
    if (mins > 0) {
      return `${mins}m ${secs > 0 ? `${secs}s` : ""}`.trim();
    }
    return `${secs}s`;
  }

  async function handleShareTimer(timer: Timer) {
    try {
      const message = buildPreWorkoutShareMessage(timer);
      const result = await shareWorkoutLink({
        title: t("selectTimer.shareTimerTitle", { name: timer.name }),
        message,
      });

      if (result.action === Share.sharedAction) {
        await recordShare(result.activityType);
        void logEvent("timer_shared", { method: "link", count: 1 });
      }
    } catch (e) {
      handleShareError(e, "share.timer", showAlert);
    }
  }

  async function handleShareLiftingWorkout(workout: LiftingWorkout) {
    try {
      const message = buildLiftingWorkoutShareMessage(workout);
      const result = await shareWorkoutLink({
        title: t("selectTimer.shareLiftingTitle", { name: workout.name }),
        message,
      });

      if (result.action === Share.sharedAction) {
        await recordShare(result.activityType);
        void logEvent("lifting_workout_shared", {
          method: "link",
          exercise_count: workout.exercises.length,
        });
      }
    } catch (e) {
      handleShareError(e, "share.liftingWorkout", showAlert);
    }
  }

  async function handleShareRoutine(routine: Routine) {
    try {
      const message = buildRoutineShareMessage(routine, timers, liftingWorkouts);
      const result = await shareWorkoutLink({
        title: t("selectTimer.shareRoutineTitle", { name: routine.name }),
        message,
      });

      if (result.action === Share.sharedAction) {
        await recordShare(result.activityType);
        void logEvent("routine_shared", {
          method: "link",
          slot_count: routine.slots.length,
        });
      }
    } catch (e) {
      handleShareError(e, "share.routine", showAlert);
    }
  }

  function handleStartQuickRoutine(exercise: Exercise) {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    const quickTimer: Timer = {
      id: `quick_${exercise.id}`,
      name: exercise.name,
      rounds: 3,
      intervals: [
        {
          id: "prep",
          name: t("timer.prep", { defaultValue: "Get Ready" }),
          duration: 10,
          color: INTERVAL_COLORS.blue,
        },
        {
          id: "work",
          name: exercise.name,
          duration: 40,
          color: exercise.category === "corrective" ? INTERVAL_COLORS.emerald : INTERVAL_COLORS.blue,
          exerciseId: exercise.id,
        },
        {
          id: "rest",
          name: t("timer.rest", { defaultValue: "Rest" }),
          duration: 15,
          color: INTERVAL_COLORS.blue,
        },
      ],
      createdAt: Date.now(),
    };
    navigation.navigate("Timer", { timer: quickTimer });
  }

  function handleCreateCustomTimer(exercise: Exercise) {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    const customTimer: Timer = {
      id: `custom_${Date.now()}`,
      name: t("exercises.customTimerName", { name: exercise.name }),
      rounds: 3,
      intervals: [
        {
          id: "work_1",
          name: exercise.name,
          duration: 30,
          color: exercise.category === "corrective" ? INTERVAL_COLORS.emerald : INTERVAL_COLORS.blue,
          exerciseId: exercise.id,
        },
        {
          id: "rest_1",
          name: t("timer.rest", { defaultValue: "Rest" }),
          duration: 15,
          color: INTERVAL_COLORS.blue,
        },
      ],
      createdAt: Date.now(),
    };
    navigation.navigate("CreateTimer", { timer: customTimer });
  }

  function handleCreateCustomLiftingWorkout(exercise: Exercise) {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    const customWorkout: LiftingWorkout = {
      id: generateLiftingId("custom_lift"),
      name: t("exercises.customWorkoutName", { name: exercise.name }),
      createdAt: 0,
      updatedAt: 0,
      exercises: [
        {
          id: generateLiftingId("lex"),
          exerciseId: exercise.id,
          name: exercise.name,
          sets: Array.from({ length: 3 }, () => ({
            id: generateLiftingId("lset"),
            reps: 10,
            weightLbs: 0,
            resistanceType: "weight" as const,
          })),
        },
      ],
    };
    navigation.navigate("CreateLiftingWorkout", { workout: customWorkout });
  }

  function handleLongPressWorkout(key: string) {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    if (!selectedWorkoutKeys.includes(key)) {
      setSelectedWorkoutKeys((prev) => [...prev, key]);
    }
  }

  function toggleSelectWorkout(key: string) {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setSelectedWorkoutKeys((prev) =>
      prev.includes(key) ? prev.filter((item) => item !== key) : [...prev, key]
    );
  }

  function handleLongPressRoutine(routineId: string) {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    if (!selectedRoutineIds.includes(routineId)) {
      setSelectedRoutineIds((prev) => [...prev, routineId]);
    }
  }

  function toggleSelectRoutine(routineId: string) {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setSelectedRoutineIds((prev) =>
      prev.includes(routineId)
        ? prev.filter((item) => item !== routineId)
        : [...prev, routineId]
    );
  }

  function exitSelectionMode() {
    setSelectedWorkoutKeys([]);
    setSelectedRoutineIds([]);
    setIsReorderMode(false);
  }

  function handleShareSelected() {
    if (isRoutineSelectionActive && selectedSingleRoutine) {
      void handleShareRoutine(selectedSingleRoutine);
      return;
    }
    if (selectedSingleTimer) {
      void handleShareTimer(selectedSingleTimer);
    } else if (selectedSingleWorkout?.kind === "lifting") {
      void handleShareLiftingWorkout(selectedSingleWorkout.workout);
    }
  }

  async function handleDuplicateSelected() {
    if (isRoutineSelectionActive && selectedSingleRoutine) {
      const copyName = resolveSaveAsNewName(
        selectedSingleRoutine.name,
        selectedSingleRoutine.name,
        routines.map((item) => item.name),
        t("createTimer.copySuffix")
      );
      const duplicated = cloneRoutineAsNew(selectedSingleRoutine, {
        name: copyName,
      });
      try {
        const updatedRoutines = await upsertRoutine(duplicated);
        setRoutines(updatedRoutines);
        void logEvent("routine_duplicated", {
          slot_count: duplicated.slots.length,
        });
      } catch (e) {
        recordNonFatalError(e, "storage.duplicateRoutine");
      }
      exitSelectionMode();
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      return;
    }

    if (isSelectionActive && selectedSingleWorkout) {
      const sourceIndex = unifiedWorkouts.findIndex(
        (item) => item.key === selectedSingleWorkout.key
      );
      const insertAt = sourceIndex >= 0 ? sourceIndex + 1 : unifiedWorkouts.length;

      if (selectedSingleWorkout.kind === "timer") {
        const source = selectedSingleWorkout.timer;
        const copyName = resolveSaveAsNewName(
          source.name,
          source.name,
          timers.map((item) => item.name),
          t("createTimer.copySuffix")
        );
        const duplicated = cloneTimerAsNew(source, { name: copyName });
        const updatedTimers = [...timers, duplicated];
        const duplicatedItem: UnifiedWorkoutItem = {
          kind: "timer",
          id: duplicated.id,
          key: `timer:${duplicated.id}`,
          timer: duplicated,
        };
        const updatedUnified = [
          ...unifiedWorkouts.slice(0, insertAt),
          duplicatedItem,
          ...unifiedWorkouts.slice(insertAt),
        ];

        setTimers(updatedTimers);
        setUnifiedWorkouts(updatedUnified);

        try {
          await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(updatedTimers));
          await saveUnifiedWorkoutOrder(
            updatedUnified.map((item) => ({ type: item.kind, id: item.id }))
          );
          void logEvent("timer_duplicated", {
            interval_count: duplicated.intervals.length,
          });
        } catch (e) {
          recordNonFatalError(e, "storage.duplicateTimer");
        }
      } else {
        const source = selectedSingleWorkout.workout;
        const copyName = resolveSaveAsNewName(
          source.name,
          source.name,
          liftingWorkouts.map((item) => item.name),
          t("createTimer.copySuffix")
        );
        const duplicated = cloneLiftingWorkoutAsNew(source, { name: copyName });
        const updatedLifting = [...liftingWorkouts, duplicated];
        const duplicatedItem: UnifiedWorkoutItem = {
          kind: "lifting",
          id: duplicated.id,
          key: `lifting:${duplicated.id}`,
          workout: duplicated,
        };
        const updatedUnified = [
          ...unifiedWorkouts.slice(0, insertAt),
          duplicatedItem,
          ...unifiedWorkouts.slice(insertAt),
        ];

        setLiftingWorkouts(updatedLifting);
        setUnifiedWorkouts(updatedUnified);

        try {
          await saveLiftingWorkouts(updatedLifting);
          await saveUnifiedWorkoutOrder(
            updatedUnified.map((item) => ({ type: item.kind, id: item.id }))
          );
          void logEvent("lifting_workout_duplicated", {
            exercise_count: duplicated.exercises.length,
          });
        } catch (e) {
          recordNonFatalError(e, "storage.duplicateLiftingWorkout");
        }
      }

      exitSelectionMode();
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    }
  }

  function handleDeleteSelectedRoutines() {
    showAlert({
      title: t("routines.deleteSelectedConfirmTitle"),
      message: t("routines.deleteSelectedConfirmMessage"),
      icon: "trash",
      buttons: [
        {
          text: t("common.cancel"),
          style: "cancel",
        },
        {
          text: t("common.delete"),
          style: "destructive",
          onPress: async () => {
            const idsToDelete = [...selectedRoutineIds];
            const deletedRoutines = routines.filter((r) =>
              idsToDelete.includes(r.id)
            );
            try {
              const remaining = await deleteRoutines(idsToDelete);
              setRoutines(remaining);
              for (const deleted of deletedRoutines) {
                void logEvent("routine_deleted", {
                  slot_count: deleted.slots.length,
                });
              }
            } catch (e) {
              recordNonFatalError(e, "storage.deleteRoutines");
            }
            exitSelectionMode();
            Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
          },
        },
      ],
    });
  }

  function handleDeleteSelected() {
    showAlert({
      title: t("selectTimer.deleteConfirmTitle"),
      message: t("selectTimer.deleteConfirmMessage"),
      icon: "trash",
      buttons: [
        {
          text: t("common.cancel"),
          style: "cancel",
        },
        {
          text: t("common.delete"),
          style: "destructive",
          onPress: async () => {
            const selectedSet = new Set(selectedWorkoutKeys);
            const deletedTimerIds = timers
              .filter((item) => selectedSet.has(`timer:${item.id}`))
              .map((item) => item.id);
            const deletedLiftingIds = liftingWorkouts
              .filter((item) => selectedSet.has(`lifting:${item.id}`))
              .map((item) => item.id);

            const remainingTimers = timers.filter(
              (item) => !selectedSet.has(`timer:${item.id}`)
            );
            const remainingLifting = liftingWorkouts.filter(
              (item) => !selectedSet.has(`lifting:${item.id}`)
            );
            const remainingUnified = unifiedWorkouts.filter(
              (item) => !selectedSet.has(item.key)
            );

            setTimers(remainingTimers);
            setLiftingWorkouts(remainingLifting);
            setUnifiedWorkouts(remainingUnified);

            try {
              if (deletedTimerIds.length > 0) {
                await AsyncStorage.setItem(
                  STORAGE_KEY,
                  JSON.stringify(remainingTimers)
                );
                void logEvent("timer_deleted", { count: deletedTimerIds.length });
              }
              if (deletedLiftingIds.length > 0) {
                await deleteLiftingWorkouts(deletedLiftingIds);
                void logEvent("lifting_workout_deleted", {
                  count: deletedLiftingIds.length,
                });
              }
              if (deletedTimerIds.length > 0 || deletedLiftingIds.length > 0) {
                const cleanedRoutines = await cleanupDeletedWorkoutsFromRoutines(
                  deletedTimerIds,
                  deletedLiftingIds
                );
                setRoutines(cleanedRoutines);
              }
              await saveUnifiedWorkoutOrder(
                remainingUnified.map((item) => ({
                  type: item.kind,
                  id: item.id,
                }))
              );
            } catch (e) {
              recordNonFatalError(e, "storage.deleteTimers");
            }
            exitSelectionMode();
            Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
          },
        },
      ],
    });
  }

  const renderWorkoutCard = React.useCallback(
    ({ item, drag, isActive }: ReorderableListRenderItemParams<UnifiedWorkoutItem>) => {
      const isSelected =
        isSelectionActive && selectedWorkoutKeys.includes(item.key);
      const isHighlighted =
        highlightedItem?.targetTab === "workouts" &&
        highlightedItem.itemId === item.id;

      if (item.kind === "lifting") {
        const workout = item.workout;
        const exerciseCount = workout.exercises.length;
        const totalSets = workout.exercises.reduce(
          (sum, ex) => sum + ex.sets.length,
          0
        );

        return (
          <TouchableOpacity
            testID={`lifting-card-${workout.id}`}
            accessibilityRole="button"
            accessibilityLabel={workout.name}
            accessibilityState={
              isSelectionActive ? { selected: isSelected } : undefined
            }
            accessibilityHint={
              isReorderMode
                ? t("accessibility.dragToReorderHint")
                : !isSelectionActive
                  ? t("accessibility.longPressToSelectHint")
                  : undefined
            }
            style={[
              styles.card,
              { marginBottom: Spacing.cardGap },
            ]}
            activeOpacity={0.8}
            onPress={() => {
              if (isSelectionActive) {
                toggleSelectWorkout(item.key);
              } else if (!isReorderMode) {
                navigation.navigate("CreateLiftingWorkout", { workout });
              }
            }}
            onLongPress={() => {
              if (isReorderMode) {
                drag();
              } else if (!isSelectionActive) {
                handleLongPressWorkout(item.key);
              }
            }}
            delayLongPress={250}
          >
            <View
              testID={`lifting-card-surface-${workout.id}`}
              style={[
                styles.cardSurface,
                getWorkoutColorAccentStyle(workout.color),
              ]}
            >
              <View style={styles.cardContent}>
                <View style={styles.cardHeader}>
              {isSelectionActive && (
                <View style={styles.selectIndicator}>
                  <Ionicons
                    name={isSelected ? "checkmark-circle" : "ellipse-outline"}
                    size={24}
                    color={isSelected ? Colors.primary : Colors.textScale.muted}
                  />
                </View>
              )}

              {isReorderMode && (
                <TouchableOpacity
                  testID={`drag-handle-lifting-${workout.id}`}
                  accessibilityRole="button"
                  accessibilityLabel={t("accessibility.reorderItemLabel", {
                    name: workout.name,
                  })}
                  accessibilityHint={t("accessibility.dragToReorderHint")}
                  onPressIn={drag}
                  style={styles.dragHandle}
                  hitSlop={{ top: 14, bottom: 14, left: 14, right: 14 }}
                >
                  <MaterialIcons
                    name="drag-indicator"
                    size={24}
                    color={isActive ? Colors.primary : Colors.textScale.muted}
                  />
                </TouchableOpacity>
              )}

              <View style={styles.cardMetaContainer}>
                <Text style={styles.cardTitle}>{workout.name}</Text>
                <View style={styles.badgeRow}>
                  {workout.isAiGenerated && (
                    <View
                      testID={`ai-badge-lifting-${workout.id}`}
                      style={[styles.badge, styles.aiBadge]}
                    >
                      <Ionicons
                        name="sparkles"
                        size={12}
                        color={Colors.accentDark}
                        style={styles.aiBadgeIcon}
                      />
                    </View>
                  )}
                  <View
                    testID={`lifting-type-badge-${workout.id}`}
                    style={[styles.badge, styles.liftingTypeBadge]}
                  >
                    <Ionicons
                      name="barbell"
                      size={12}
                      color={Colors.primary}
                    />
                    <Text
                      style={[styles.badgeText, styles.liftingTypeBadgeText]}
                    >
                      {t("selectTimer.liftingTypeBadge")}
                    </Text>
                  </View>
                  <View style={styles.badge}>
                    <Text style={styles.badgeText}>
                      {exerciseCount === 1
                        ? t("selectTimer.exerciseCountSingular")
                        : t("selectTimer.exerciseCount", {
                            count: exerciseCount,
                          })}
                    </Text>
                  </View>
                  <View style={styles.badge}>
                    <Text style={styles.badgeText}>
                      {totalSets === 1
                        ? t("selectTimer.setCountSingular")
                        : t("selectTimer.setCount", { count: totalSets })}
                    </Text>
                  </View>
                </View>
              </View>

              {!isSelectionActive && !isReorderMode && (
                <TouchableOpacity
                  testID={`btn-play-lifting-${workout.id}`}
                  accessibilityRole="button"
                  accessibilityLabel={t("common.play")}
                  style={styles.cardPlayButton}
                  activeOpacity={0.7}
                  hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                  onPress={() =>
                    navigation.navigate("LiftingWorkout", { workout })
                  }
                >
                  <Ionicons name="play" size={20} color={Colors.white} />
                </TouchableOpacity>
              )}
                </View>
              </View>
            </View>

            {isSelected && (
              <View
                testID="card-selected-border"
                style={styles.cardSelectedBorder}
                pointerEvents="none"
              />
            )}
            {isHighlighted && (
              <CardHighlightOverlay
                testID={`workout-card-highlight-${workout.id}`}
                token={highlightedItem?.token}
              />
            )}
          </TouchableOpacity>
        );
      }

      const timer = item.timer;

      return (
        <TouchableOpacity
          testID={`timer-card-${timer.id}`}
          accessibilityRole="button"
          accessibilityLabel={timer.name}
          accessibilityState={
            isSelectionActive ? { selected: isSelected } : undefined
          }
          accessibilityHint={
            isReorderMode
              ? t("accessibility.dragToReorderHint")
              : !isSelectionActive
                ? t("accessibility.longPressToSelectHint")
                : undefined
          }
          style={[
            styles.card,
            { marginBottom: Spacing.cardGap },
          ]}
          activeOpacity={0.8}
          onPress={() => {
            if (isSelectionActive) {
              toggleSelectWorkout(item.key);
            } else if (!isReorderMode) {
              navigation.navigate("CreateTimer", { timer });
            }
          }}
          onLongPress={() => {
            if (isReorderMode) {
              drag();
            } else if (!isSelectionActive) {
              handleLongPressWorkout(item.key);
            }
          }}
          delayLongPress={250}
        >
          <View
            testID={`timer-card-surface-${timer.id}`}
            style={[
              styles.cardSurface,
              getWorkoutColorAccentStyle(timer.color),
            ]}
          >
            <View style={styles.cardContent}>
              <View style={styles.cardHeader}>
            {isSelectionActive && (
              <View style={styles.selectIndicator}>
                <Ionicons
                  name={isSelected ? "checkmark-circle" : "ellipse-outline"}
                  size={24}
                  color={isSelected ? Colors.primary : Colors.textScale.muted}
                />
              </View>
            )}

            {isReorderMode && (
              <TouchableOpacity
                testID={`drag-handle-${timer.id}`}
                accessibilityRole="button"
                accessibilityLabel={t("accessibility.reorderItemLabel", {
                  name: timer.name,
                })}
                accessibilityHint={t("accessibility.dragToReorderHint")}
                onPressIn={drag}
                style={styles.dragHandle}
                hitSlop={{ top: 14, bottom: 14, left: 14, right: 14 }}
              >
                <MaterialIcons
                  name="drag-indicator"
                  size={24}
                  color={isActive ? Colors.primary : Colors.textScale.muted}
                />
              </TouchableOpacity>
            )}

            <View style={styles.cardMetaContainer}>
              <Text style={styles.cardTitle}>{timer.name}</Text>
              <View style={styles.badgeRow}>
                {timer.isAiGenerated && (
                  <View
                    testID={`ai-badge-${timer.id}`}
                    accessible
                    accessibilityLabel={t("selectTimer.aiGeneratedBadge", {
                      defaultValue: "Generated Timer",
                    })}
                    style={[styles.badge, styles.aiBadge]}
                  >
                    <Ionicons
                      name="sparkles"
                      size={12}
                      color={Colors.accentDark}
                      style={styles.aiBadgeIcon}
                    />
                  </View>
                )}
                <View style={styles.badge}>
                  <Ionicons name="repeat" size={12} color="#4B5563" />
                  <Text style={styles.badgeText}>{timer.rounds} {t("common.rounds")}</Text>
                </View>
                <View
                  testID={`timer-duration-badge-${timer.id}`}
                  style={[styles.badge, styles.durationBadge]}
                >
                  <Ionicons name="time-outline" size={12} color={Colors.primary} />
                  <Text style={[styles.badgeText, styles.durationBadgeText]}>
                    {formatTime(calculateTotalDuration(timer))}
                  </Text>
                </View>
              </View>
            </View>

            {!isSelectionActive && !isReorderMode && (
              <TouchableOpacity
                testID={`btn-play-timer-${timer.id}`}
                accessibilityRole="button"
                accessibilityLabel={t("common.play")}
                style={styles.cardPlayButton}
                activeOpacity={0.7}
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                onPress={() => navigation.navigate("Timer", { timer })}
              >
                <Ionicons name="play" size={20} color="#FFFFFF" />
              </TouchableOpacity>
            )}
              </View>
            </View>
          </View>

          {isSelected && (
            <View
              testID="card-selected-border"
              style={styles.cardSelectedBorder}
              pointerEvents="none"
            />
          )}
          {isHighlighted && (
            <CardHighlightOverlay
              testID={`workout-card-highlight-${timer.id}`}
              token={highlightedItem?.token}
            />
          )}
        </TouchableOpacity>
      );
    },
    [
      isSelectionActive,
      selectedWorkoutKeys,
      isReorderMode,
      highlightedItem,
      navigation,
    ]
  );

  const bottomDockOffset = Math.max(insets.bottom, 12) + 64;

  return (
    <View style={styles.container}>
      <StatusBar style="dark" />

      {activeTab === "routines" ? (
        <RoutinesTabView
          routines={routines}
          timers={timers}
          liftingWorkouts={liftingWorkouts}
          headerHeight={headerHeight}
          bottomDockOffset={bottomDockOffset}
          onPressRoutine={(routine) =>
            navigation.navigate("RoutineDetail", { routineId: routine.id })
          }
          onStartNextSlot={handleStartNextRoutineSlot}
          onScrollChange={scrollShadow.setTopShadowVisible}
          isSelectionActive={isRoutineSelectionActive}
          selectedRoutineIds={selectedRoutineIds}
          onLongPressRoutine={handleLongPressRoutine}
          onToggleSelectRoutine={toggleSelectRoutine}
          highlightedRoutineId={
            highlightedItem?.targetTab === "routines"
              ? highlightedItem.itemId
              : null
          }
          highlightToken={highlightedItem?.token ?? 0}
          scrollToRoutineId={routineScrollRequest?.routineId ?? null}
          scrollToRoutineToken={routineScrollRequest?.token ?? 0}
        />
      ) : activeTab === "workouts" ? (
        loading ? (
          <View style={styles.loadingContainer}>
            <ActivityIndicator size="large" color={Colors.primary} />
          </View>
        ) : unifiedWorkouts.length === 0 ? (
          <EmptyState
            testID="empty-timers-state"
            icon="timer-outline"
            title={t("selectTimer.emptyTitle")}
            subtitle={t("selectTimer.emptySubtitle")}
            style={{ paddingTop: headerHeight, paddingBottom: bottomDockOffset }}
          />
        ) : (
          <ReorderableList
            ref={workoutListRef}
            testID="timer-reorderable-list"
            data={unifiedWorkouts}
            keyExtractor={(item) => item.key}
            animationConfig={REORDER_SPRING_CONFIG}
            activeScale={1.03}
            onDragEnd={({ data }) => {
              setUnifiedWorkouts(data);
              const reorderedTimers = data
                .filter((item): item is Extract<UnifiedWorkoutItem, { kind: "timer" }> => item.kind === "timer")
                .map((item) => item.timer);
              const reorderedLifting = data
                .filter((item): item is Extract<UnifiedWorkoutItem, { kind: "lifting" }> => item.kind === "lifting")
                .map((item) => item.workout);
              setTimers(reorderedTimers);
              setLiftingWorkouts(reorderedLifting);
              AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(reorderedTimers)).catch(
                (e) => recordNonFatalError(e, "storage.reorderTimers")
              );
              saveLiftingWorkouts(reorderedLifting).catch(
                (e) => recordNonFatalError(e, "storage.reorderLiftingWorkouts")
              );
              saveUnifiedWorkoutOrder(
                data.map((item) => ({ type: item.kind, id: item.id }))
              ).catch((e) => recordNonFatalError(e, "storage.reorderUnifiedWorkouts"));
            }}
            renderItem={renderWorkoutCard}
            contentContainerStyle={[
              styles.listContent,
              {
                paddingTop: headerHeight + Spacing.sm,
                paddingBottom: bottomDockOffset + 80,
              },
            ]}
            onScrollStateChange={scrollShadow.onScrollStateChange}
            scrollEventThrottle={16}
          />
        )
      ) : activeTab === "analytics" ? (
        <AnalyticsTabView
          headerHeight={headerHeight}
          bottomPadding={bottomDockOffset}
          onScrollOffsetChange={scrollShadow.updateFromOffset}
          onStartLiftingWorkout={() => {
            if (liftingWorkouts.length > 0) {
              handleSelectTab("workouts");
            } else {
              navigation.navigate("AddWorkoutChooser");
            }
          }}
        />
      ) : (
        <View style={{ flex: 1, paddingTop: headerHeight + Spacing.xs }}>
          <ExerciseLibraryView
            onStartQuickRoutine={handleStartQuickRoutine}
            onCreateCustomTimer={handleCreateCustomTimer}
            onCreateCustomLiftingWorkout={handleCreateCustomLiftingWorkout}
            bottomPadding={bottomDockOffset + 20}
          />
        </View>
      )}

      {/* Header with Greeting & Contextual Selection Bar */}
      <View
        testID="select-timer-header"
        onLayout={(e) => setHeaderHeight(e.nativeEvent.layout.height)}
        style={[
          styles.header,
          scrollShadow.showTopShadow &&
          (activeTab === "workouts" ||
            activeTab === "routines" ||
            activeTab === "analytics")
            ? styles.headerScrolled
            : styles.headerUnscrolled,
          { paddingTop: Math.max(insets.top, 20) + Spacing.sm },
        ]}
      >
        {isContextualHeaderActive ? (
          <View style={styles.headerSelectionRow}>
            <TouchableOpacity
              testID="btn-close-selection"
              accessibilityRole="button"
              accessibilityLabel={t("common.cancel")}
              style={styles.headerIconButton}
              activeOpacity={0.6}
              onPress={exitSelectionMode}
              hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
            >
              <Ionicons name="close" size={26} color={Colors.textScale.primary} />
            </TouchableOpacity>

            <Text
              accessibilityRole="header"
              style={styles.selectionTitle}
              numberOfLines={1}
            >
              {isReorderMode
                ? t("selectTimer.reorderTitle")
                : t("selectTimer.selectedCount", {
                    count: isRoutineSelectionActive
                      ? selectedRoutineIds.length
                      : selectedWorkoutKeys.length,
                  })}
            </Text>

            <View style={styles.selectionActionsRow}>
              {canShareSelected && (
                <TouchableOpacity
                  testID="btn-header-share"
                  accessibilityRole="button"
                  accessibilityLabel={t("common.share")}
                  style={styles.headerIconButton}
                  activeOpacity={0.6}
                  onPress={handleShareSelected}
                  hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                >
                  <Ionicons name="share-social" size={22} color={Colors.textScale.primary} />
                </TouchableOpacity>
              )}

              {canDuplicateSelected && (
                <TouchableOpacity
                  testID="btn-header-duplicate"
                  accessibilityRole="button"
                  accessibilityLabel={t("common.duplicate")}
                  style={styles.headerIconButton}
                  activeOpacity={0.6}
                  onPress={() => {
                    void handleDuplicateSelected();
                  }}
                >
                  <Ionicons name="copy-outline" size={22} color={Colors.textScale.primary} />
                </TouchableOpacity>
              )}

              {isSelectionActive && (
                <TouchableOpacity
                  testID="btn-header-reorder"
                  accessibilityRole="button"
                  accessibilityLabel={t("selectTimer.reorderTitle")}
                  style={styles.headerIconButton}
                  activeOpacity={0.6}
                  onPress={() => {
                    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                    setSelectedWorkoutKeys([]);
                    setIsReorderMode(true);
                  }}
                  hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                >
                  <Ionicons name="swap-vertical" size={22} color={Colors.textScale.primary} />
                </TouchableOpacity>
              )}

              {(isSelectionActive || isRoutineSelectionActive) && (
                <TouchableOpacity
                  testID="btn-header-delete"
                  accessibilityRole="button"
                  accessibilityLabel={t("common.delete")}
                  style={styles.headerIconButton}
                  activeOpacity={0.6}
                  onPress={
                    isRoutineSelectionActive
                      ? handleDeleteSelectedRoutines
                      : handleDeleteSelected
                  }
                  hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                >
                  <Ionicons name="trash" size={22} color={Colors.textScale.primary} />
                </TouchableOpacity>
              )}

              {isReorderMode && (
                <TouchableOpacity
                  testID="btn-header-done-reorder"
                  accessibilityRole="button"
                  accessibilityLabel={t("selectTimer.doneReorder")}
                  style={styles.doneReorderButton}
                  activeOpacity={0.7}
                  onPress={() => {
                    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                    exitSelectionMode();
                  }}
                >
                  <Text style={styles.doneReorderText}>{t("selectTimer.doneReorder")}</Text>
                </TouchableOpacity>
              )}
            </View>
          </View>
        ) : (
          <View style={styles.headerTopRow}>
            <View style={styles.headerTitles}>
              <Text accessibilityRole="header" style={styles.greeting}>
                {activeTab === "routines"
                  ? t("selectTimer.routinesTitle")
                  : activeTab === "workouts"
                    ? t("selectTimer.greeting")
                    : activeTab === "analytics"
                      ? t("selectTimer.analyticsTitle")
                      : t("exercises.libraryTitle")}
              </Text>
              <Text style={styles.subGreeting}>
                {activeTab === "routines"
                  ? t("selectTimer.routinesSubtitle")
                  : activeTab === "workouts"
                    ? t("selectTimer.subGreeting")
                    : activeTab === "analytics"
                      ? t("selectTimer.analyticsSubtitle")
                      : t("exercises.librarySubtitle")}
              </Text>
            </View>
            <View style={styles.headerActionsRow}>
              <TouchableOpacity
                testID="settings-header-btn"
                accessibilityRole="button"
                accessibilityLabel={t("settings.openSettings")}
                style={styles.infoButton}
                activeOpacity={0.8}
                onPress={() => {
                  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                  setShowSettings(true);
                }}
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              >
                <Ionicons name="settings-outline" size={22} color={Colors.textScale.secondary} />
              </TouchableOpacity>

              <TouchableOpacity
                testID="btn-achievements"
                accessibilityRole="button"
                accessibilityLabel={t("awards.title")}
                style={styles.trophyButton}
                activeOpacity={0.8}
                onPress={() => navigation.navigate("Awards")}
              >
                {userStats && userStats.currentStreak > 0 ? (
                  <View style={styles.streakBadge}>
                    <Text style={styles.streakBadgeEmoji}>🔥</Text>
                    <Text style={styles.streakBadgeCount}>{userStats.currentStreak}</Text>
                  </View>
                ) : (
                  <View style={styles.trophyIconWrap}>
                    <Ionicons name="trophy" size={22} color="#F59E0B" />
                  </View>
                )}
              </TouchableOpacity>
            </View>
          </View>
        )}
      </View>

      <ScrollShadow
        edge="top"
        visible={
          scrollShadow.showTopShadow &&
          (activeTab === "workouts" ||
            activeTab === "routines" ||
            activeTab === "analytics")
        }
        offset={headerHeight}
        testID="root-header-scroll-shadow"
      />

      {/* Floating Action Button (Workouts & Routines Tabs) */}
      {(activeTab === "workouts" || activeTab === "routines") && (
        <View
          style={[
            styles.fabContainer,
            {
              bottom: Math.max(insets.bottom, 12) + 60,
            },
          ]}
        >
          {activeTab === "workouts" ? (
            <TouchableOpacity
              testID="btn-add-workout"
              accessibilityRole="button"
              accessibilityLabel={t("selectTimer.addWorkout")}
              style={styles.primaryFab}
              activeOpacity={0.85}
              onPress={() => {
                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                navigation.navigate("AddWorkoutChooser");
              }}
            >
              <Ionicons name="add" size={28} color={Colors.white} />
            </TouchableOpacity>
          ) : (
            <TouchableOpacity
              testID="btn-add-routine"
              accessibilityRole="button"
              accessibilityLabel={t("selectTimer.addRoutine")}
              style={styles.primaryFab}
              activeOpacity={0.85}
              onPress={handleCreateRoutine}
            >
              <Ionicons name="add" size={28} color={Colors.white} />
            </TouchableOpacity>
          )}
        </View>
      )}

      {/* Floating Translucent 4-Tab Navigation Bar */}
      <View
        testID="floating-tab-bar-wrapper"
        pointerEvents="box-none"
        style={[
          styles.floatingTabBarWrapper,
          {
            bottom: Math.max(insets.bottom, 12),
          },
        ]}
      >
        <View testID="floating-tab-bar" style={styles.floatingTabBar}>
          <View testID="floating-tab-bar-surface" style={styles.floatingTabBarSurface}>
            <View
              testID="floating-tab-bar-track"
              accessibilityRole="tablist"
              style={styles.floatingTabBarTrack}
              onLayout={(e) => {
                const nextSlotWidth = e.nativeEvent.layout.width / TAB_COUNT;
                if (nextSlotWidth > 0 && nextSlotWidth !== tabSlotWidth) {
                  tabSlotWidthShared.value = nextSlotWidth;
                  setTabSlotWidth(nextSlotWidth);
                }
              }}
            >
              <Animated.View
                testID="floating-tab-indicator"
                pointerEvents="none"
                style={[
                  styles.floatingTabIndicator,
                  tabSlotWidth > 0
                    ? { width: tabSlotWidth }
                    : styles.floatingTabIndicatorFallbackWidth,
                  indicatorAnimatedStyle,
                ]}
              />

              <TouchableOpacity
                testID="tab-routines"
                accessibilityRole="tab"
                accessibilityLabel={t("selectTimer.routinesTab")}
                accessibilityState={{ selected: activeTab === "routines" }}
                style={styles.floatingTab}
                activeOpacity={0.8}
                onPress={() => handleSelectTab("routines")}
              >
                <Ionicons
                  name={activeTab === "routines" ? "time" : "time-outline"}
                  size={24}
                  color={
                    activeTab === "routines"
                      ? Colors.primary
                      : Colors.textScale.secondary
                  }
                />
              </TouchableOpacity>

              <TouchableOpacity
                testID="tab-workouts"
                accessibilityRole="tab"
                accessibilityLabel={t("selectTimer.workoutsTab")}
                accessibilityState={{ selected: activeTab === "workouts" }}
                style={styles.floatingTab}
                activeOpacity={0.8}
                onPress={() => handleSelectTab("workouts")}
              >
                <WorkoutsTabIcon
                  active={activeTab === "workouts"}
                  size={24}
                  color={
                    activeTab === "workouts"
                      ? Colors.primary
                      : Colors.textScale.secondary
                  }
                />
              </TouchableOpacity>

              <TouchableOpacity
                testID="tab-analytics"
                accessibilityRole="tab"
                accessibilityLabel={t("selectTimer.analyticsTab")}
                accessibilityState={{ selected: activeTab === "analytics" }}
                style={styles.floatingTab}
                activeOpacity={0.8}
                onPress={() => handleSelectTab("analytics")}
              >
                <Ionicons
                  name={
                    activeTab === "analytics"
                      ? "stats-chart"
                      : "stats-chart-outline"
                  }
                  size={24}
                  color={
                    activeTab === "analytics"
                      ? Colors.primary
                      : Colors.textScale.secondary
                  }
                />
              </TouchableOpacity>

              <TouchableOpacity
                testID="tab-library"
                accessibilityRole="tab"
                accessibilityLabel={t("selectTimer.libraryTab")}
                accessibilityState={{ selected: activeTab === "library" }}
                style={styles.floatingTab}
                activeOpacity={0.8}
                onPress={() => handleSelectTab("library")}
              >
                <Ionicons
                  name={activeTab === "library" ? "book" : "book-outline"}
                  size={24}
                  color={
                    activeTab === "library"
                      ? Colors.primary
                      : Colors.textScale.secondary
                  }
                />
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </View>

      {/* First-Launch Blocking Legal Gate Modal */}
      <LegalDisclaimerModal
        visible={showLegalGate}
        mode="gate"
        onAccept={handleAcceptLegal}
      />

      {/* Settings Bottom Sheet */}
      <SettingsBottomSheet
        visible={showSettings}
        weightUnit={weightUnit}
        bodyFatSex={bodyFatSex}
        heightCm={heightCm}
        acceptedDate={legalAcceptedDate}
        onChangeWeightUnit={(unit) => {
          void setWeightUnit(unit);
        }}
        onChangeBodyFatSex={(sex) => {
          void setBodyFatSex(sex);
        }}
        onChangeHeightCm={(nextHeightCm) => {
          void setHeightCm(nextHeightCm);
        }}
        onOpenLegalReview={() => {
          setShowSettings(false);
          setShowLegalReview(true);
        }}
        onClose={() => setShowSettings(false)}
      />

      {/* Reviewable Legal & Medical Info Modal */}
      <LegalDisclaimerModal
        visible={showLegalReview}
        mode="review"
        acceptedDate={legalAcceptedDate}
        onClose={() => setShowLegalReview(false)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.surface.screen,
  },
  header: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    zIndex: 10,
    paddingHorizontal: Spacing.screen,
    paddingBottom: Spacing.md,
    backgroundColor: Colors.surface.screen,
  },
  headerUnscrolled: {
    backgroundColor: Colors.surface.screen,
  },
  headerScrolled: {
    backgroundColor: Colors.surface.screen,
  },
  headerTopRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  headerSelectionRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    minHeight: TOUCH_TARGET.icon,
  },
  headerCloseButton: {
    width: TOUCH_TARGET.icon,
    height: TOUCH_TARGET.icon,
    alignItems: "center",
    justifyContent: "center",
  },
  selectionTitle: {
    fontSize: FontSize.lg,
    fontFamily: "Poppins-Bold",
    color: Colors.textScale.primary,
    flex: 1,
    marginHorizontal: Spacing.sm,
  },
  selectionActionsRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.xs,
  },
  headerIconButton: {
    width: TOUCH_TARGET.icon,
    height: TOUCH_TARGET.icon,
    alignItems: "center",
    justifyContent: "center",
  },
  doneReorderButton: {
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.xs,
    borderRadius: RADIUS.md,
    backgroundColor: Colors.primary,
    justifyContent: "center",
    alignItems: "center",
    minHeight: TOUCH_TARGET.icon,
    marginTop: 1,
  },
  doneReorderText: {
    fontSize: FontSize.sm,
    lineHeight: FontSize.lineHeight.sm,
    fontFamily: "Poppins-Bold",
    color: Colors.white,
    includeFontPadding: false,
  },
  headerTitles: {
    flex: 1,
    marginRight: Spacing.sm,
  },
  greeting: {
    fontSize: FontSize["3xl"],
    fontWeight: "800",
    color: Colors.textScale.primary,
    letterSpacing: -0.5,
  },
  subGreeting: {
    fontSize: FontSize.sm,
    color: Colors.textScale.secondary,
    marginTop: 2,
  },
  headerActionsRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  infoButton: {
    width: TOUCH_TARGET.icon,
    height: TOUCH_TARGET.icon,
    backgroundColor: Colors.transparent,
    alignItems: "center",
    justifyContent: "center",
  },
  trophyButton: {
    padding: Spacing.xs,
    borderRadius: RADIUS.full,
  },
  trophyIconWrap: {
    width: TOUCH_TARGET.icon,
    height: TOUCH_TARGET.icon,
    borderRadius: RADIUS.full,
    backgroundColor: "#FEF3C7",
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: "#FDE68A",
  },
  streakBadge: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#FFFBEB",
    borderWidth: 1.5,
    borderColor: "#F59E0B",
    borderRadius: RADIUS.full,
    paddingHorizontal: 10,
    paddingVertical: 6,
    gap: 4,
  },
  streakBadgeEmoji: {
    fontSize: 16,
  },
  streakBadgeCount: {
    fontSize: FontSize.sm,
    fontWeight: "800",
    color: "#B45309",
  },
  listContent: {
    paddingHorizontal: Spacing.screen,
  },
  card: {
    backgroundColor: Colors.surface.card,
    borderRadius: RADIUS.md,
    ...SHADOWS.card,
  },
  cardSurface: {
    flexDirection: "row",
    borderRadius: RADIUS.md,
    overflow: "hidden",
  },
  cardContent: {
    flex: 1,
    padding: Spacing.md,
  },
  cardSelectedBorder: {
    ...StyleSheet.absoluteFill,
    borderRadius: RADIUS.md,
    borderWidth: 2,
    borderColor: Colors.primary,
    zIndex: 1,
  },
  selectIndicator: {
    marginRight: Spacing.sm,
    justifyContent: "center",
    alignItems: "center",
  },
  cardHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  dragHandle: {
    paddingRight: Spacing.sm,
    paddingVertical: Spacing.xs,
    justifyContent: "center",
  },
  cardMetaContainer: {
    flex: 1,
    paddingRight: Spacing.xs,
  },
  cardTitle: {
    fontSize: FontSize.base,
    fontWeight: "700",
    color: Colors.textScale.primary,
    marginBottom: 4,
  },
  badgeRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  badge: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: Colors.neutralAction.surface,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: RADIUS.sm,
    gap: 4,
  },
  aiBadge: {
    backgroundColor: "#ECFDF5",
    borderWidth: 1,
    borderColor: "#A7F3D0",
    alignSelf: "stretch",
    justifyContent: "center",
  },
  aiBadgeIcon: {
    transform: [{ translateY: 1 }],
  },
  badgeText: {
    fontSize: 11,
    fontWeight: "600",
    color: Colors.textScale.secondary,
  },
  durationBadge: {
    backgroundColor: Colors.surface.tintActive,
  },
  durationBadgeText: {
    color: Colors.primary,
    fontWeight: "600",
  },
  liftingTypeBadge: {
    backgroundColor: Colors.surface.tintActive,
  },
  liftingTypeBadgeText: {
    color: Colors.primary,
    fontWeight: "700",
  },
  cardPlayButton: {
    width: TOUCH_TARGET.icon,
    height: TOUCH_TARGET.icon,
    borderRadius: RADIUS.md,
    backgroundColor: Colors.primary,
    alignItems: "center",
    justifyContent: "center",
  },
  intervalPill: {
    height: "100%",
  },
  fabContainer: {
    position: "absolute",
    right: Spacing.screen,
    alignItems: "center",
    gap: Spacing.sm,
    zIndex: 20,
  },
  primaryFab: {
    width: PRIMARY_FAB_SIZE,
    height: PRIMARY_FAB_SIZE,
    borderRadius: RADIUS.md,
    backgroundColor: Colors.primary,
    alignItems: "center",
    justifyContent: "center",
    ...SHADOWS.fab,
  },
  floatingTabBarWrapper: {
    position: "absolute",
    left: 0,
    right: 0,
    alignItems: "center",
    zIndex: 15,
  },
  floatingTabBar: {
    width: "75%",
    minWidth: 240,
    maxWidth: 340,
    borderRadius: RADIUS.md,
    backgroundColor: Colors.surface.card,
    ...SHADOWS.floating,
  },
  floatingTabBarSurface: {
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: Colors.borderDefault,
    backgroundColor: Colors.surface.floatingNav,
    padding: 4,
    overflow: "hidden",
  },
  floatingTabBarTrack: {
    flexDirection: "row",
    position: "relative",
    width: "100%",
  },
  floatingTabIndicator: {
    position: "absolute",
    top: 0,
    bottom: 0,
    left: 0,
    borderRadius: 12,
    backgroundColor: Colors.surface.tintActive,
  },
  floatingTabIndicatorFallbackWidth: {
    width: "25%",
  },
  floatingTab: {
    flex: 1,
    height: TOUCH_TARGET.icon,
    borderRadius: 12,
    backgroundColor: "transparent",
    alignItems: "center",
    justifyContent: "center",
    zIndex: 1,
  },
  loadingContainer: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },
});
