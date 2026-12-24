import { Platform, TurboModuleRegistry } from "react-native";
import type * as FirebaseAnalyticsModule from "@react-native-firebase/analytics";

function isNativeFirebaseAnalyticsRegistered(): boolean {
  try {
    return (
      TurboModuleRegistry.get("NativeRNFBTurboApp") != null &&
      TurboModuleRegistry.get("NativeRNFBTurboAnalytics") != null
    );
  } catch {
    return false;
  }
}

function getFirebaseAnalyticsModule(): typeof FirebaseAnalyticsModule | null {
  // Check TurboModule registration before calling require(). In Metro/Expo Go,
  // calling require() on an uninitialized module that throws at evaluation time
  // triggers guardedLoadModule -> ErrorUtils.reportFatalError() before try/catch.
  if (!isNativeFirebaseAnalyticsRegistered()) {
    return null;
  }
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    return require("@react-native-firebase/analytics") as typeof FirebaseAnalyticsModule;
  } catch {
    return null;
  }
}

export type ScreenName =
  | "Routines"
  | "Workouts"
  | "Analytics"
  | "ExerciseLibrary"
  | "AddWorkoutChooser"
  | "CreateTimer"
  | "CreateLiftingWorkout"
  | "LiftingWorkout"
  | "CreateRoutine"
  | "RoutineDetail"
  | "Timer"
  | "GenerateTimer"
  | "GenerateLiftingWorkout"
  | "Completion"
  | "Awards";

export interface AnalyticsEventMap {
  timer_started: {
    is_ai_generated: boolean;
    interval_count: number;
    rounds: number;
    total_seconds: number;
  };
  timer_completed: {
    is_ai_generated: boolean;
    total_seconds: number;
    performed_seconds: number;
    qualifies_for_credit: boolean;
  };
  timer_abandoned: {
    is_ai_generated: boolean;
    total_seconds: number;
    performed_seconds: number;
    completion_pct: number;
  };
  timer_saved: {
    mode: "create" | "edit";
    is_ai_generated: boolean;
    interval_count: number;
    rounds: number;
    total_seconds: number;
  };
  timer_deleted: {
    count: number;
  };
  timer_shared: {
    method: "file" | "link" | "completion_card";
    count: number;
  };
  timer_imported: {
    interval_count: number;
    rounds: number;
    total_seconds: number;
  };
  lifting_workout_shared: {
    method: "file" | "link" | "completion_card";
    exercise_count: number;
  };
  lifting_workout_imported: {
    exercise_count: number;
    total_sets: number;
  };
  routine_shared: {
    method: "file" | "link";
    slot_count: number;
  };
  routine_imported: {
    slot_count: number;
    timer_count: number;
    lifting_count: number;
  };
  timer_generated: {
    goal: string;
    area: string;
    experience: string;
    interval_count: number;
    rounds: number;
  };
  voice_control_toggled: {
    enabled: boolean;
  };
  voice_command_triggered: {
    command: "play" | "pause";
  };
  exercise_viewed: {
    exercise_id: string;
    category: string;
    has_video: boolean;
  };
  exercise_filtered: {
    filter_type: "category" | "body_part" | "equipment";
    value: string;
  };
  badge_unlocked: {
    badge_id: string;
    category: string;
  };
  legal_disclaimer_accepted: {
    app_version: string;
  };
  completion_restart_tapped: {
    is_ai_generated: boolean;
    total_seconds: number;
  };
  completion_rate_app_tapped: {
    platform: string;
  };
  completion_awards_tapped: {
    newly_unlocked_count: number;
  };
  badge_shared: {
    badge_id: string;
    category: string;
  };
  completion_badge_inspected: {
    badge_id: string;
    category: string;
  };
  lifting_workout_created: {
    mode: "create" | "edit";
    is_ai_generated: boolean;
    exercise_count: number;
    total_sets: number;
  };
  lifting_workout_generated: {
    focus: string;
    experience: string;
    workout_length: string;
    equipment_count: number;
    exercise_count: number;
  };
  lifting_session_completed: {
    workout_id: string;
    exercise_count: number;
    completed_sets: number;
    total_volume_lbs: number;
    duration_seconds: number;
    from_routine: boolean;
  };
  body_weight_logged: {
    mode: "create" | "edit";
    unit: "lbs" | "kg";
  };
  body_fat_logged: {
    mode: "create" | "edit";
    sex: "male" | "female";
    unit: "lbs" | "kg";
  };
  body_fat_deleted: {
    unit: "lbs" | "kg";
  };
  deload_applied: {
    source: "inactivity_prompt" | "staleness_prompt" | "manual";
    deload_percent: number;
    workout_count: number;
    unit: "lbs" | "kg";
  };
  deload_recovered: {
    workout_id: string;
    deload_percent: number;
    days_to_recover: number;
  };
  routine_created: {
    mode: "create" | "edit";
    slot_count: number;
    timer_count: number;
    lifting_count: number;
  };
  workout_chooser_selected: {
    workout_type: "timer" | "lifting";
    creation_mode: "ai" | "manual";
  };
  weight_unit_changed: {
    unit: "lbs" | "kg";
  };
  routine_started: {
    workout_type: "timer" | "lifting";
    slot_count: number;
    source: "routines_tab" | "routine_detail";
  };
  routine_slot_completed: {
    workout_type: "timer" | "lifting";
    slot_count: number;
    next_head_index: number;
  };
  routine_deleted: {
    slot_count: number;
  };
  routine_duplicated: {
    slot_count: number;
  };
  timer_duplicated: {
    interval_count: number;
  };
  lifting_workout_duplicated: {
    exercise_count: number;
  };
  lifting_session_started: {
    is_ai_generated: boolean;
    exercise_count: number;
    total_sets: number;
    from_routine: boolean;
  };
  lifting_workout_deleted: {
    count: number;
  };
  analytics_range_changed: {
    range: "1M" | "3M" | "6M" | "1Y" | "ALL";
  };
  body_weight_deleted: {
    unit: "lbs" | "kg";
  };
  deload_prompt_dismissed: {
    source: "inactivity_prompt" | "staleness_prompt" | "manual";
  };
  deload_step_up: {
    from_percent: number;
    to_percent: number;
    unit: "lbs" | "kg";
  };
  deload_restored: {
    from_percent: number;
    deload_percent: number;
  };
  deload_kept_current: {
    at_percent: number;
    deload_percent: number;
  };
}

export type AnalyticsEventName = keyof AnalyticsEventMap;

function isDevMode(): boolean {
  return typeof __DEV__ !== "undefined" && __DEV__;
}

function isWebPlatform(): boolean {
  return Platform.OS === "web";
}

export async function initAnalytics(): Promise<void> {
  if (isWebPlatform()) {
    return;
  }

  try {
    const mod = getFirebaseAnalyticsModule();
    if (!mod) {
      return;
    }
    const analytics = mod.getAnalytics();
    if (isDevMode()) {
      await mod.setAnalyticsCollectionEnabled(analytics, false);
      console.debug("[Analytics][DEV] collection disabled");
      return;
    }

    await mod.setAnalyticsCollectionEnabled(analytics, true);
  } catch {
    // Fail-safe: analytics must never disrupt app execution.
  }
}

export async function logScreenView(screenName: ScreenName | string): Promise<void> {
  if (isWebPlatform()) {
    return;
  }

  const params = {
    screen_name: screenName,
    screen_class: screenName,
  };

  if (isDevMode()) {
    console.debug("[Analytics][DEV] screen_view", params);
    return;
  }

  try {
    const mod = getFirebaseAnalyticsModule();
    if (!mod) {
      return;
    }
    const analytics = mod.getAnalytics();
    await mod.logEvent(analytics, "screen_view", params);
  } catch {
    // Fail-safe: analytics must never disrupt app execution.
  }
}

export async function logEvent<K extends AnalyticsEventName>(
  name: K,
  params: AnalyticsEventMap[K]
): Promise<void> {
  if (isWebPlatform()) {
    return;
  }

  if (isDevMode()) {
    console.debug(`[Analytics][DEV] ${name}`, params);
    return;
  }

  try {
    const mod = getFirebaseAnalyticsModule();
    if (!mod) {
      return;
    }
    const analytics = mod.getAnalytics();
    await mod.logEvent(analytics, name, params as Record<string, unknown>);
  } catch {
    // Fail-safe: analytics must never disrupt app execution.
  }
}
