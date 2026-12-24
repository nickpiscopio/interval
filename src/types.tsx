/**
 * Learn more about using TypeScript with React Navigation:
 * https://reactnavigation.org/docs/typescript/
 */

import { StackScreenProps } from "@react-navigation/stack";
import { Timer } from "./model/Timer";
import { LiftingSessionLog, LiftingWorkout } from "./model/LiftingWorkout";
import { Routine } from "./model/Routine";
import { Badge, UserStats } from "./model/Badge";
import type { DecodedSharedRoutine } from "./utils/timerSharing";

export type CompletionRouteParams =
  | {
      mode?: "timer";
      timer: Timer;
      performedSeconds?: number;
      completedIntervals?: number;
      qualifiesForCredit?: boolean;
      startedAt?: number;
      completedAt?: number;
      routineId?: string;
      routineSlotId?: string;
    }
  | {
      mode: "lifting";
      liftingSession: LiftingSessionLog;
      liftingWorkout: LiftingWorkout;
      unlockedBadges?: Badge[];
      userStats?: UserStats;
      routineId?: string;
      routineSlotId?: string;
    };

declare global {
  namespace ReactNavigation {
    interface RootParamList extends RootStackParamList {}
  }
}

export type RootReturnFocusTab = "routines" | "workouts";

export interface RootReturnFocusParams {
  targetTab?: RootReturnFocusTab;
  highlightItemId?: string;
  highlightToken?: number;
}

export type RootStackParamList = {
  Root: RootReturnFocusParams | undefined;
  AddWorkoutChooser: undefined;
  CreateTimer: { timer?: Timer; doneMode?: boolean } | undefined;
  CreateLiftingWorkout:
    | { workout?: LiftingWorkout; isImportPreview?: boolean; doneMode?: boolean }
    | undefined;
  LiftingWorkout: {
    workout: LiftingWorkout;
    routineId?: string;
    routineSlotId?: string;
    onComplete?: (session: LiftingSessionLog) => void;
  };
  CreateRoutine:
    | {
        routine?: Routine;
        importedRoutine?: DecodedSharedRoutine;
        returnTo?: "RoutineDetail" | "Home";
        doneMode?: boolean;
      }
    | undefined;
  RoutineDetail: { routineId: string };
  Timer: {
    timer: Timer;
    routineId?: string;
    routineSlotId?: string;
  };
  GenerateTimer: undefined;
  GenerateLiftingWorkout: undefined;
  Completion: CompletionRouteParams;
  Awards: undefined;
  Modal: undefined;
};

export type RootStackScreenProps<Screen extends keyof RootStackParamList> =
  StackScreenProps<RootStackParamList, Screen>;
