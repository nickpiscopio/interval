import React from "react";
import { BottomSheetFrame } from "./BottomSheetFrame";
import { ExercisePickerView } from "./ExercisePickerView";
import { ExercisePickerContext } from "./ExerciseDetailView";
import { Exercise } from "../model/Exercise";

export interface ExercisePickerModalProps {
  visible: boolean;
  onClose: () => void;
  onSelect: (exercise: Exercise) => void;
  pickerContext?: ExercisePickerContext;
}

export function ExercisePickerModal({
  visible,
  onClose,
  onSelect,
  pickerContext = "timer",
}: ExercisePickerModalProps) {
  if (!visible) {
    return null;
  }

  function handleSelect(item: Exercise) {
    onSelect(item);
    onClose();
  }

  return (
    <BottomSheetFrame visible={visible} onClose={onClose} noPadding={true}>
      <ExercisePickerView
        onClose={onClose}
        onSelect={handleSelect}
        pickerContext={pickerContext}
      />
    </BottomSheetFrame>
  );
}
