import React from "react";
import { BottomSheetFrame } from "./BottomSheetFrame";
import { ExerciseDetailView, ExercisePickerContext } from "./ExerciseDetailView";
import { Exercise } from "../model/Exercise";

export interface ExerciseDetailModalProps {
  visible: boolean;
  exercise: Exercise | null;
  mode?: "picker" | "library";
  pickerContext?: ExercisePickerContext;
  onClose: () => void;
  onSelectExercise?: (exercise: Exercise) => void;
  onStartQuickRoutine?: (exercise: Exercise) => void;
  onCreateCustomTimer?: (exercise: Exercise) => void;
  onCreateCustomLiftingWorkout?: (exercise: Exercise) => void;
}

export function ExerciseDetailModal({
  visible,
  exercise,
  mode = "picker",
  pickerContext = "timer",
  onClose,
  onSelectExercise,
  onStartQuickRoutine,
  onCreateCustomTimer,
  onCreateCustomLiftingWorkout,
}: ExerciseDetailModalProps) {
  if (!visible || !exercise) {
    return null;
  }

  return (
    <BottomSheetFrame visible={visible} onClose={onClose}>
      <ExerciseDetailView
        exercise={exercise}
        mode={mode}
        pickerContext={pickerContext}
        onBack={onClose}
        onSelectExercise={onSelectExercise}
        onStartQuickRoutine={onStartQuickRoutine}
        onCreateCustomTimer={onCreateCustomTimer}
        onCreateCustomLiftingWorkout={onCreateCustomLiftingWorkout}
      />
    </BottomSheetFrame>
  );
}
