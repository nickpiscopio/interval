import React from "react";
import { Modal, StyleSheet, View } from "react-native";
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

  it("renders the kebab menu modal with statusBarTranslucent enabled so window coordinates match across Android and iOS", () => {
    const { UNSAFE_getByType } = render(
      <EditorKebabMenu
        onDelete={jest.fn()}
        deleteLabel="Delete Routine"
      />
    );

    const modal = UNSAFE_getByType(Modal);
    expect(modal.props.transparent).toBe(true);
    expect(modal.props.statusBarTranslucent).toBe(true);
  });

  it("anchors the menu directly below the measured trigger button in both expanded and collapsed header positions", () => {
    const measureSpy = jest
      .spyOn(View.prototype, "measureInWindow")
      .mockImplementation((callback) => {
        callback(315, 60, 44, 44);
      });

    try {
      const { getByTestId } = render(
        <EditorKebabMenu
          onDelete={jest.fn()}
          deleteLabel="Delete Timer"
          triggerTestID="btn-timer-menu"
          menuTestID="timer-kebab-menu"
        />
      );

      // Expanded header: trigger at y=60, height=44 -> menu top = 60 + 44 + 4 = 108
      fireEvent.press(getByTestId("btn-timer-menu"));
      expect(
        StyleSheet.flatten(getByTestId("timer-kebab-menu").props.style)
      ).toMatchObject({
        top: 108,
        right: 16,
      });

      // Dismiss and simulate collapsed header: trigger at y=48, height=44 -> menu top = 48 + 44 + 4 = 96
      fireEvent.press(getByTestId("editor-kebab-menu-backdrop"));
      measureSpy.mockImplementation((callback) => {
        callback(315, 48, 44, 44);
      });

      fireEvent.press(getByTestId("btn-timer-menu"));
      expect(
        StyleSheet.flatten(getByTestId("timer-kebab-menu").props.style)
      ).toMatchObject({
        top: 96,
        right: 16,
      });
    } finally {
      measureSpy.mockRestore();
    }
  });

  it("falls back to a safe top offset when trigger measurement is unavailable or invalid", () => {
    // 1. Measurement callback never fires (default Jest host View behavior)
    const { getByTestId } = render(
      <EditorKebabMenu
        onDelete={jest.fn()}
        deleteLabel="Delete Workout"
        triggerTestID="btn-lifting-menu"
        menuTestID="lifting-kebab-menu"
      />
    );

    fireEvent.press(getByTestId("btn-lifting-menu"));
    // Mocked insets.top (44) + Spacing.sm (8) + TOUCH_TARGET.min (48) = 100
    expect(
      StyleSheet.flatten(getByTestId("lifting-kebab-menu").props.style)
    ).toMatchObject({
      top: 100,
      right: 16,
    });

    fireEvent.press(getByTestId("editor-kebab-menu-backdrop"));

    // 2. Measurement returns invalid (zero-height) bounds -> uses fallback instead of 0 + 0 + 4
    const measureSpy = jest
      .spyOn(View.prototype, "measureInWindow")
      .mockImplementation((callback) => {
        callback(0, 0, 0, 0);
      });

    try {
      fireEvent.press(getByTestId("btn-lifting-menu"));
      expect(
        StyleSheet.flatten(getByTestId("lifting-kebab-menu").props.style)
      ).toMatchObject({
        top: 100,
        right: 16,
      });
    } finally {
      measureSpy.mockRestore();
    }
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
