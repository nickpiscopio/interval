import React from "react";
import { Modal, StyleSheet, View } from "react-native";
import { act, fireEvent, render, within } from "@testing-library/react-native";

import {
  EditorKebabMenu,
  MEASURE_FALLBACK_TIMEOUT_MS,
} from "../EditorKebabMenu";
import { EditorFabRow } from "../EditorFabRow";
import { executeEditorDonePress, navigateToEditorRoot } from "../EditorDoneFooter";
import { CommonActions } from "@react-navigation/native";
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
    expect(trigger.props.accessibilityState).toEqual({ expanded: false });
    expect(within(trigger).getByTestId("icon-ellipsis-vertical")).toBeTruthy();

    // Closed initially
    expect(queryByTestId("routine-kebab-menu")).toBeNull();
    expect(queryByTestId("btn-delete-routine")).toBeNull();

    // Tap trigger -> menu opens
    fireEvent.press(trigger);
    expect(getByTestId("btn-routine-menu").props.accessibilityState).toEqual({
      expanded: true,
    });
    expect(getByTestId("routine-kebab-menu")).toBeTruthy();
    const deleteItem = getByTestId("btn-delete-routine");
    expect(deleteItem.props.accessibilityRole).toBe("button");
    expect(getByText("Delete Routine")).toBeTruthy();

    // Tap backdrop -> menu closes without calling onDelete
    fireEvent.press(getByTestId("editor-kebab-menu-backdrop"));
    expect(queryByTestId("routine-kebab-menu")).toBeNull();
    expect(getByTestId("btn-routine-menu").props.accessibilityState).toEqual({
      expanded: false,
    });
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

  it("waits for an async measureInWindow callback before opening so the menu does not flash at the fallback offset", () => {
    let pendingCallback:
      | ((x: number, y: number, width: number, height: number) => void)
      | null = null;
    const measureSpy = jest
      .spyOn(View.prototype, "measureInWindow")
      .mockImplementation((callback) => {
        pendingCallback = callback;
      });

    jest.useFakeTimers();
    try {
      const { getByTestId, queryByTestId } = render(
        <EditorKebabMenu
          onDelete={jest.fn()}
          deleteLabel="Delete Timer"
          triggerTestID="btn-timer-menu"
          menuTestID="timer-kebab-menu"
        />
      );

      // Tap trigger: measureInWindow has not responded yet, so modal stays closed
      fireEvent.press(getByTestId("btn-timer-menu"));
      expect(pendingCallback).not.toBeNull();
      expect(queryByTestId("timer-kebab-menu")).toBeNull();
      expect(getByTestId("btn-timer-menu").props.accessibilityState).toEqual({
        expanded: false,
      });

      // Async native response arrives -> modal opens directly at the measured offset
      act(() => {
        pendingCallback?.(315, 60, 44, 44);
      });

      expect(getByTestId("btn-timer-menu").props.accessibilityState).toEqual({
        expanded: true,
      });
      expect(
        StyleSheet.flatten(getByTestId("timer-kebab-menu").props.style)
      ).toMatchObject({
        top: 108,
        right: 16,
      });
    } finally {
      jest.useRealTimers();
      measureSpy.mockRestore();
    }
  });

  it("falls back to a safe top offset when trigger measurement is unavailable, times out, or returns invalid bounds", () => {
    // 1. Measurement returns invalid (zero-height) bounds -> uses fallback instead of 0 + 0 + 4
    const { getByTestId, queryByTestId } = render(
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

    // 2. Measurement callback never fires -> opens at fallback after safety timeout
    const silentMeasureSpy = jest
      .spyOn(View.prototype, "measureInWindow")
      .mockImplementation(() => {
        // intentionally never invokes callback
      });

    jest.useFakeTimers();
    try {
      fireEvent.press(getByTestId("btn-lifting-menu"));
      expect(queryByTestId("lifting-kebab-menu")).toBeNull();

      act(() => {
        jest.advanceTimersByTime(MEASURE_FALLBACK_TIMEOUT_MS);
      });

      expect(
        StyleSheet.flatten(getByTestId("lifting-kebab-menu").props.style)
      ).toMatchObject({
        top: 100,
        right: 16,
      });
    } finally {
      jest.useRealTimers();
      silentMeasureSpy.mockRestore();
    }
  });

  it("vertically centers the Delete label with its icon and hugs menu content with symmetric horizontal padding", () => {
    const { getByTestId, getByText } = render(
      <EditorKebabMenu
        onDelete={jest.fn()}
        deleteLabel="Delete"
        triggerTestID="btn-menu-align"
        menuTestID="kebab-menu-card-align"
        deleteItemTestID="btn-menu-delete-align"
      />
    );

    fireEvent.press(getByTestId("btn-menu-align"));

    const menuCardStyle = StyleSheet.flatten(
      getByTestId("kebab-menu-card-align").props.style
    );
    expect(menuCardStyle.minWidth).toBeUndefined();

    const menuItemStyle = StyleSheet.flatten(
      getByTestId("btn-menu-delete-align").props.style
    );
    expect(menuItemStyle.alignItems).toBe("center");
    expect(menuItemStyle.paddingHorizontal).toBe(16);

    const deleteLabelStyle = StyleSheet.flatten(getByText("Delete").props.style);
    expect(deleteLabelStyle.textAlignVertical).toBe("center");
    expect(deleteLabelStyle.includeFontPadding).toBe(false);
  });

  it("omits the Duplicate action when onDuplicate is not provided", () => {
    const { getByTestId, queryByTestId, queryByText } = render(
      <EditorKebabMenu
        onDelete={jest.fn()}
        deleteLabel="Delete Timer"
        triggerTestID="btn-timer-menu"
        menuTestID="timer-kebab-menu"
        deleteItemTestID="btn-delete-timer"
      />
    );

    fireEvent.press(getByTestId("btn-timer-menu"));

    expect(queryByTestId("btn-menu-duplicate")).toBeNull();
    expect(queryByText("Duplicate")).toBeNull();
    expect(getByTestId("btn-delete-timer")).toBeTruthy();
  });

  it("renders Duplicate above Delete with copy-outline icon and vertically centered primary bold text, closes on tap, and invokes onDuplicate", () => {
    const onDuplicate = jest.fn();
    const onDelete = jest.fn();
    const { getByTestId, queryByTestId, getByText } = render(
      <EditorKebabMenu
        onDuplicate={onDuplicate}
        onDelete={onDelete}
        deleteLabel="Delete Timer"
        triggerTestID="btn-timer-menu"
        menuTestID="timer-kebab-menu"
        duplicateItemTestID="btn-duplicate-timer"
        deleteItemTestID="btn-delete-timer"
      />
    );

    fireEvent.press(getByTestId("btn-timer-menu"));

    const menuCard = getByTestId("timer-kebab-menu");
    const menuItems = within(menuCard).getAllByRole("button");
    expect(menuItems).toHaveLength(2);
    expect(menuItems[0].props.testID).toBe("btn-duplicate-timer");
    expect(menuItems[1].props.testID).toBe("btn-delete-timer");

    const duplicateItem = getByTestId("btn-duplicate-timer");
    expect(duplicateItem.props.accessibilityLabel).toBe("Duplicate");
    expect(within(duplicateItem).getByTestId("icon-copy-outline")).toBeTruthy();

    const duplicateLabelStyle = StyleSheet.flatten(
      getByText("Duplicate").props.style
    );
    expect(duplicateLabelStyle.color).toBe(Colors.textScale.primary);
    expect(duplicateLabelStyle.textAlignVertical).toBe("center");
    expect(duplicateLabelStyle.includeFontPadding).toBe(false);

    fireEvent.press(duplicateItem);

    expect(queryByTestId("timer-kebab-menu")).toBeNull();
    expect(onDuplicate).toHaveBeenCalledTimes(1);
    expect(onDelete).not.toHaveBeenCalled();
  });

  it("omits the Share action when onShare is not provided", () => {
    const { getByTestId, queryByTestId, queryByText } = render(
      <EditorKebabMenu
        onDelete={jest.fn()}
        deleteLabel="Delete Timer"
        triggerTestID="btn-timer-menu"
        menuTestID="timer-kebab-menu"
        deleteItemTestID="btn-delete-timer"
      />
    );

    fireEvent.press(getByTestId("btn-timer-menu"));

    expect(queryByTestId("btn-menu-share")).toBeNull();
    expect(queryByText("Share")).toBeNull();
    expect(getByTestId("btn-delete-timer")).toBeTruthy();
  });

  it("renders Share above Duplicate and Delete with share-outline icon and vertically centered primary bold text, closes on tap, and invokes onShare", () => {
    const onShare = jest.fn();
    const onDuplicate = jest.fn();
    const onDelete = jest.fn();
    const { getByTestId, queryByTestId, getByText } = render(
      <EditorKebabMenu
        onShare={onShare}
        onDuplicate={onDuplicate}
        onDelete={onDelete}
        deleteLabel="Delete Timer"
        triggerTestID="btn-timer-menu"
        menuTestID="timer-kebab-menu"
        shareItemTestID="btn-share-timer"
        duplicateItemTestID="btn-duplicate-timer"
        deleteItemTestID="btn-delete-timer"
      />
    );

    fireEvent.press(getByTestId("btn-timer-menu"));

    const menuCard = getByTestId("timer-kebab-menu");
    const menuItems = within(menuCard).getAllByRole("button");
    expect(menuItems).toHaveLength(3);
    expect(menuItems[0].props.testID).toBe("btn-share-timer");
    expect(menuItems[1].props.testID).toBe("btn-duplicate-timer");
    expect(menuItems[2].props.testID).toBe("btn-delete-timer");

    const shareItem = getByTestId("btn-share-timer");
    expect(shareItem.props.accessibilityLabel).toBe("Share");
    expect(within(shareItem).getByTestId("icon-share-outline")).toBeTruthy();

    const shareLabelStyle = StyleSheet.flatten(
      getByText("Share").props.style
    );
    expect(shareLabelStyle.color).toBe(Colors.textScale.primary);
    expect(shareLabelStyle.fontFamily).toBe("Poppins-Bold");
    expect(shareLabelStyle.textAlignVertical).toBe("center");
    expect(shareLabelStyle.includeFontPadding).toBe(false);

    fireEvent.press(shareItem);

    expect(queryByTestId("timer-kebab-menu")).toBeNull();
    expect(onShare).toHaveBeenCalledTimes(1);
    expect(onDuplicate).not.toHaveBeenCalled();
    expect(onDelete).not.toHaveBeenCalled();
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

describe("EditorDoneFooter return focus navigation", () => {
  it("navigates to Root with return focus params when stack can go back, and resets to Root with params when stack cannot go back", () => {
    const returnParams = {
      targetTab: "workouts" as const,
      highlightItemId: "timer_42",
      highlightToken: 12345,
    };

    const navWithBack = {
      canGoBack: jest.fn(() => true),
      navigate: jest.fn(),
      popToTop: jest.fn(),
      goBack: jest.fn(),
      dispatch: jest.fn(),
    };

    navigateToEditorRoot(navWithBack, returnParams);
    expect(navWithBack.navigate).toHaveBeenCalledWith("Root", returnParams);
    expect(navWithBack.popToTop).not.toHaveBeenCalled();

    const navColdStart = {
      canGoBack: jest.fn(() => false),
      navigate: jest.fn(),
      popToTop: jest.fn(),
      goBack: jest.fn(),
      dispatch: jest.fn(),
    };

    navigateToEditorRoot(navColdStart, returnParams);
    expect(navColdStart.dispatch).toHaveBeenCalledWith(
      CommonActions.reset({
        index: 0,
        routes: [{ name: "Root", params: returnParams }],
      })
    );
    expect(navColdStart.navigate).not.toHaveBeenCalled();
  });

  it("flushes pending edits before resolving return focus item ID and generates distinct highlightToken values on repeated calls", async () => {
    let persistedId: string | undefined;
    const persistDraft = jest.fn(async () => {
      persistedId = "routine_saved_99";
      return true;
    });
    const allowNextExit = jest.fn();
    const navigation = {
      canGoBack: jest.fn(() => true),
      navigate: jest.fn(),
      popToTop: jest.fn(),
      goBack: jest.fn(),
    };

    await executeEditorDonePress({
      hasUnsavedChanges: true,
      persistDraft,
      allowNextExit,
      navigation,
      getReturnFocus: () => ({
        targetTab: "routines",
        highlightItemId: persistedId,
      }),
    });

    expect(persistDraft).toHaveBeenCalledTimes(1);
    expect(allowNextExit).toHaveBeenCalledTimes(1);
    expect(navigation.navigate).toHaveBeenCalledWith(
      "Root",
      expect.objectContaining({
        targetTab: "routines",
        highlightItemId: "routine_saved_99",
        highlightToken: expect.any(Number),
      })
    );

    const firstToken = navigation.navigate.mock.calls[0][1].highlightToken;

    await executeEditorDonePress({
      hasUnsavedChanges: false,
      persistDraft,
      allowNextExit,
      navigation,
      getReturnFocus: () => ({
        targetTab: "routines",
        highlightItemId: persistedId,
      }),
    });

    const secondToken = navigation.navigate.mock.calls[1][1].highlightToken;
    expect(secondToken).toBeGreaterThan(firstToken);
  });
});
