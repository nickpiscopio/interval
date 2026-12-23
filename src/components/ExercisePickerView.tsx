import React from "react";
import { ExerciseLibraryView } from "./ExerciseLibraryView";
import { ExercisePickerContext } from "./ExerciseDetailView";
import { Exercise } from "../model/Exercise";

export interface ExercisePickerViewProps {
  onBack?: () => void;
  onClose?: () => void;
  onSelect: (exercise: Exercise) => void;
  pickerContext?: ExercisePickerContext;
}

export function ExercisePickerView({
  onBack,
  onClose,
  onSelect,
  pickerContext = "timer",
}: ExercisePickerViewProps) {
  return (
    <ExerciseLibraryView
      onBack={onBack}
      onClose={onClose}
      onSelect={onSelect}
      pickerContext={pickerContext}
      bottomPadding={24}
    />
  );
}
