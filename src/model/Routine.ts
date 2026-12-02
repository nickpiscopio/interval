import { Timer } from "./Timer";
import { LiftingWorkout } from "./LiftingWorkout";

export type RoutineWorkoutType = "timer" | "lifting";

export interface RoutineSlot {
  slotId: string;
  workoutType: RoutineWorkoutType;
  workoutId: string;
}

export interface Routine {
  id: string;
  name: string;
  createdAt: number;
  lastPerformedAt?: number;
  headIndex: number;
  slots: RoutineSlot[];
}

export interface ResolvedRoutineSlot {
  slot: RoutineSlot;
  originalIndex: number;
  workoutType: RoutineWorkoutType;
  timer?: Timer;
  liftingWorkout?: LiftingWorkout;
}

let routineIdCounter = 0;

export function generateRoutineId(prefix: string = "rt"): string {
  routineIdCounter += 1;
  return `${prefix}_${Date.now()}_${routineIdCounter}`;
}

export function generateSlotId(): string {
  return generateRoutineId("slot");
}
