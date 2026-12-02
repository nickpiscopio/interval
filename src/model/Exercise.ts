export type BodyPart =
  | "ankle_feet"
  | "knees"
  | "pelvic_floor"
  | "lower_back"
  | "upper_back_shoulders"
  | "neck"
  | "wrists_hands"
  | "elbows_forearms"
  | "hips_glutes"
  | "chest"
  | "arms"
  | "abs_core";

export type EquipmentType =
  | "bodyweight"
  | "dumbbells"
  | "barbell"
  | "squat_rack"
  | "bench"
  | "cable_machine"
  | "machines"
  | "kettlebells"
  | "pull_up_bar"
  | "resistance_bands";

export type ExerciseType = "bodyweight" | "corrective" | "strength";

export interface Exercise {
  id: string;
  name: string;
  videoUrl?: string;
  category: "total" | "abs" | "upper" | "lower" | "cardio" | "corrective";
  difficulty: "beginner" | "intermediate" | "advanced";
  instructions: string[];
  description?: string;
  bodyParts?: BodyPart[];
  targetMuscles?: string[];
  equipment?: EquipmentType[];
  exerciseType?: ExerciseType;
}
