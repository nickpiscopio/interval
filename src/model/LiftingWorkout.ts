export type BandColor =
  | "yellow"
  | "red"
  | "green"
  | "blue"
  | "black"
  | "purple";

export const BAND_COLORS: BandColor[] = [
  "yellow",
  "red",
  "green",
  "blue",
  "black",
  "purple",
];

export const BAND_COLOR_HEX: Record<BandColor, string> = {
  yellow: "#EAB308",
  red: "#EF4444",
  green: "#22C55E",
  blue: "#3B82F6",
  black: "#1F2937",
  purple: "#9333EA",
};

export interface LiftingSet {
  id: string;
  reps: number;
  weightLbs: number;
}

export interface LoggedLiftingSet extends LiftingSet {
  completed: boolean;
}

export interface LiftingExercise {
  id: string;
  exerciseId?: string;
  name: string;
  notes?: string;
  usedBand: boolean;
  bandColor?: BandColor;
  sets: LiftingSet[];
}

export interface LoggedLiftingExercise {
  id: string;
  exerciseId?: string;
  name: string;
  notes?: string;
  usedBand: boolean;
  bandColor?: BandColor;
  sets: LoggedLiftingSet[];
}

export interface DeloadState {
  deloadPercent: number;
  currentStepPercent: number;
  startedAt: number;
  baselineWeightsLbs: Record<string, number[]>;
}

export interface LiftingWorkout {
  id: string;
  name: string;
  createdAt: number;
  updatedAt: number;
  lastPerformedAt?: number;
  isAiGenerated?: boolean;
  deloadState?: DeloadState;
  exercises: LiftingExercise[];
}

export interface LiftingSessionLog {
  id: string;
  workoutId: string;
  workoutName: string;
  routineId?: string;
  routineSlotId?: string;
  completedAt: number;
  durationSeconds: number;
  exercises: LoggedLiftingExercise[];
  totalVolumeLbs: number;
}

let idCounter = 0;

export function generateLiftingId(prefix: string): string {
  idCounter += 1;
  return `${prefix}_${Date.now()}_${idCounter}_${Math.random().toString(36).slice(2, 6)}`;
}

export function isValidBandColor(color: unknown): color is BandColor {
  return typeof color === "string" && (BAND_COLORS as string[]).includes(color);
}

export function calculateExerciseVolumeLbs(
  sets: Array<{ reps: number; weightLbs: number; completed?: boolean }>
): number {
  const total = sets.reduce((sum, set) => {
    if (set.completed === false) {
      return sum;
    }
    const reps = Number.isFinite(set.reps) && set.reps > 0 ? set.reps : 0;
    const weight =
      Number.isFinite(set.weightLbs) && set.weightLbs > 0 ? set.weightLbs : 0;
    return sum + reps * weight;
  }, 0);
  return Math.round(total * 100) / 100;
}

export function calculateSessionVolumeLbs(
  exercises: LoggedLiftingExercise[]
): number {
  const total = exercises.reduce(
    (sum, exercise) => sum + calculateExerciseVolumeLbs(exercise.sets),
    0
  );
  return Math.round(total * 100) / 100;
}
