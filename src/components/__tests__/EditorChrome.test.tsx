import React from "react";
import { StyleSheet } from "react-native";
import { fireEvent, render, within } from "@testing-library/react-native";

import { EditorKebabMenu } from "../EditorKebabMenu";
import { EditorFabRow } from "../EditorFabRow";
import {
  FAB_ROW_GAP,
  PRIMARY_FAB_SIZE,
  UNDO_FAB_SIZE,
} from "../../hooks/useCollapsibleEditorHeader";
import Colors from "../../constants/Colors";
import { RADIUS, SHADOWS } from "../../constants/Spacing";

describe("EditorKebabMenu", () => {
  it("opens an anchored menu on kebab tap, dismisses on backdrop tap, and triggers onDelete when Delete is tapped", () => {
    const onDelete = jest.fn();
    const { getByTestId, queryByTestId, getByText } = render(
      <EditorKebabMenu
        onDelete={onDelete}
        deleteLabel="Delete Routine"
        triggerTestID="btn-routine-menu"
        menuTestID="routine-kebab-menu"
        deleteItemTestID="btn-delete-routine"
      />
    );

    const trigger = getByTestId("btn-routine-menu");
    expect(trigger.props.accessibilityRole).toBe("button");
    expect(trigger.props.accessibilityLabel).toBe("More options");
    expect(within(trigger).getByTestId("icon-ellipsis-vertical")).toBeTruthy();

    // Closed initially
    expect(queryByTestId("routine-kebab-menu")).toBeNull();
    expect(queryByTestId("btn-delete-routine")).toBeNull();

    // Tap trigger -> menu opens
    fireEvent.press(trigger);
    expect(getByTestId("routine-kebab-menu")).toBeTruthy();
    const deleteItem = getByTestId("btn-delete-routine");
    expect(deleteItem.props.accessibilityRole).toBe("button");
    expect(getByText("Delete Routine")).toBeTruthy();

    // Tap backdrop -> menu closes without calling onDelete
    fireEvent.press(getByTestId("editor-kebab-menu-backdrop"));
    expect(queryByTestId("routine-kebab-menu")).toBeNull();
    expect(onDelete).not.toHaveBeenCalled();

    // Reopen and tap Delete -> menu closes and calls onDelete
    fireEvent.press(trigger);
    fireEvent.press(getByTestId("btn-delete-routine"));
    expect(queryByTestId("routine-kebab-menu")).toBeNull();
    expect(onDelete).toHaveBeenCalledTimes(1);
  });
});

describe("EditorFabRow", () => {
  it("hides Undo when canUndo is false and shows a 44x44 Undo button 12px left of the 56x56 + FAB when canUndo is true", () => {
    const onAdd = jest.fn();
    const onUndo = jest.fn();

    const { getByTestId, queryByTestId, rerender } = render(
      <EditorFabRow
        bottomOffset={42}
        canUndo={false}
        onUndo={onUndo}
        onAdd={onAdd}
        addAccessibilityLabel="Add Workout"
        addTestID="btn-add-routine-slot"
        containerTestID="routine-add-workout-fab-container"
        undoTestID="btn-undo-routine"
      />
    );

    expect(queryByTestId("btn-undo-routine")).toBeNull();
    const addFab = getByTestId("btn-add-routine-slot");
    expect(StyleSheet.flatten(addFab.props.style)).toMatchObject({
      width: PRIMARY_FAB_SIZE,
      height: PRIMARY_FAB_SIZE,
      borderRadius: RADIUS.md,
      backgroundColor: Colors.primary,
      shadowColor: "#000000",
      shadowOpacity: 0.15,
      shadowRadius: 8,
      elevation: 6,
    });

    rerender(
      <EditorFabRow
        bottomOffset={42}
        canUndo={true}
        onUndo={onUndo}
        onAdd={onAdd}
        addAccessibilityLabel="Add Workout"
        addTestID="btn-add-routine-slot"
        containerTestID="routine-add-workout-fab-container"
        undoTestID="btn-undo-routine"
      />
    );

    const containerStyle = StyleSheet.flatten(
      getByTestId("routine-add-workout-fab-container").props.style
    );
    expect(containerStyle).toMatchObject({
      flexDirection: "row",
      alignItems: "center",
      gap: FAB_ROW_GAP,
      bottom: 42,
    });

    const undoBtn = getByTestId("btn-undo-routine");
    expect(undoBtn.props.accessibilityRole).toBe("button");
    expect(undoBtn.props.accessibilityLabel).toBe("Undo");
    expect(within(undoBtn).getByTestId("icon-arrow-undo-outline")).toBeTruthy();
    expect(StyleSheet.flatten(undoBtn.props.style)).toMatchObject({
      width: UNDO_FAB_SIZE,
      height: UNDO_FAB_SIZE,
      borderRadius: RADIUS.md,
      backgroundColor: Colors.surface.card,
      borderWidth: 1,
      borderColor: Colors.borderDefault,
      shadowColor: "#000000",
      shadowOpacity: 0.15,
      shadowRadius: 8,
      elevation: SHADOWS.fab.elevation,
    });

    fireEvent.press(undoBtn);
    expect(onUndo).toHaveBeenCalledTimes(1);

    fireEvent.press(addFab);
    expect(onAdd).toHaveBeenCalledTimes(1);
  });
});
