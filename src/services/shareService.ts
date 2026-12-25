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
import { type AnalyticsEventMap, logEvent } from "./analyticsService";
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

async function shareAndRecord<E extends keyof AnalyticsEventMap>(options: {
  title: string;
  buildMessage: () => string;
  eventName: E;
  eventParams: AnalyticsEventMap[E];
  errorContext: string;
  showAlert: (options: AlertOptions) => void;
}): Promise<void> {
  try {
    const message = options.buildMessage();
    const result = await shareWorkoutLink({
      title: options.title,
      message,
    });

    if (result.action === Share.sharedAction) {
      await recordShare(result.activityType);
      void logEvent(options.eventName, options.eventParams);
    }
  } catch (e) {
    handleShareError(e, options.errorContext, options.showAlert);
  }
}

export async function shareTimerLink(
  timer: Timer,
  showAlert: (options: AlertOptions) => void
): Promise<void> {
  await shareAndRecord({
    title: t("selectTimer.shareTimerTitle", { name: timer.name }),
    buildMessage: () => buildPreWorkoutShareMessage(timer),
    eventName: "timer_shared",
    eventParams: { method: "link", count: 1 },
    errorContext: "share.timer",
    showAlert,
  });
}

export async function shareLiftingWorkoutLink(
  workout: LiftingWorkout,
  showAlert: (options: AlertOptions) => void
): Promise<void> {
  await shareAndRecord({
    title: t("selectTimer.shareLiftingTitle", { name: workout.name }),
    buildMessage: () => buildLiftingWorkoutShareMessage(workout),
    eventName: "lifting_workout_shared",
    eventParams: {
      method: "link",
      exercise_count: workout.exercises.length,
    },
    errorContext: "share.liftingWorkout",
    showAlert,
  });
}

export async function shareRoutineLink(
  routine: Routine,
  timers: Timer[],
  liftingWorkouts: LiftingWorkout[],
  showAlert: (options: AlertOptions) => void
): Promise<void> {
  await shareAndRecord({
    title: t("selectTimer.shareRoutineTitle", { name: routine.name }),
    buildMessage: () =>
      buildRoutineShareMessage(routine, timers, liftingWorkouts),
    eventName: "routine_shared",
    eventParams: {
      method: "link",
      slot_count: routine.slots.length,
    },
    errorContext: "share.routine",
    showAlert,
  });
}
