import { Share } from "react-native";
import type { AlertOptions } from "../components/CustomAlertModal";
import { t } from "../i18n";
import type { LiftingWorkout } from "../model/LiftingWorkout";
import type { Routine } from "../model/Routine";
import type { Timer } from "../model/Timer";
import {
  buildLiftingWorkoutShareMessage,
  buildPreWorkoutShareMessage,
  buildRoutineShareMessage,
} from "../utils/timerSharing";
import { logEvent } from "./analyticsService";
import { recordShare } from "./badgeService";
import { recordNonFatalError } from "./crashlyticsService";

export interface ShareWorkoutLinkOptions {
  title: string;
  message: string;
}

export async function shareWorkoutLink({
  title,
  message,
}: ShareWorkoutLinkOptions): ReturnType<typeof Share.share> {
  return Share.share(
    {
      title,
      message,
    },
    {
      dialogTitle: title,
      subject: title,
    }
  );
}

export function handleShareError(
  error: unknown,
  context: string,
  showAlert: (options: AlertOptions) => void
): void {
  recordNonFatalError(error, context);
  showAlert({
    title: t("common.shareErrorTitle"),
    message: t("common.shareErrorMessage"),
    buttons: [{ text: t("common.ok"), style: "default" }],
  });
}

export async function shareTimerLink(
  timer: Timer,
  showAlert: (options: AlertOptions) => void
): Promise<void> {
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

export async function shareLiftingWorkoutLink(
  workout: LiftingWorkout,
  showAlert: (options: AlertOptions) => void
): Promise<void> {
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

export async function shareRoutineLink(
  routine: Routine,
  timers: Timer[],
  liftingWorkouts: LiftingWorkout[],
  showAlert: (options: AlertOptions) => void
): Promise<void> {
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
