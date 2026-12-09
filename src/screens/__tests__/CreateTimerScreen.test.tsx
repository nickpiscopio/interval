import React from "react";
import { FlatList, Keyboard, Platform, StyleSheet } from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { render, fireEvent, waitFor, act, within } from "@testing-library/react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Haptics from "expo-haptics";
import { logEvent as firebaseLogEvent } from "@react-native-firebase/analytics";
import { recordError as firebaseRecordError } from "@react-native-firebase/crashlytics";
import CreateTimerScreen from "../CreateTimerScreen";
import { AlertProvider } from "../../context/AlertContext";
import { INTERVAL_COLORS } from "../../model/Interval";
import { Timer } from "../../model/Timer";
import LinkingConfiguration from "../../navigation/LinkingConfiguration";
import { buildTimerShareDeepLink } from "../../utils/timerSharing";

import Colors from "../../constants/Colors";
import FontSize from "../../constants/FontSize";
import { RADIUS } from "../../constants/Spacing";

function renderCreateTimerScreen(routeParams?: { timer?: Timer }) {
  const beforeRemoveListeners = new Set<(e: any) => void>();
  const mockNavigation: any = {
    setOptions: jest.fn(),
    navigate: jest.fn(),
    goBack: jest.fn(),
    popToTop: jest.fn(),
    dispatch: jest.fn(),
    addListener: jest.fn((event: string, cb: (e: any) => void) => {
      if (event === "beforeRemove") {
        beforeRemoveListeners.add(cb);
      }
      return () => {
        beforeRemoveListeners.delete(cb);
      };
    }),
  };

  function emitBeforeRemove(action: any = { type: "GO_BACK" }) {
    const preventDefault = jest.fn();
    act(() => {
      beforeRemoveListeners.forEach((cb) => {
        cb({
          preventDefault,
          data: { action },
        });
      });
    });
    return { preventDefault, action };
  }

  const utils = render(
    <GestureHandlerRootView style={{ flex: 1 }}>
      <AlertProvider>
        <CreateTimerScreen
          navigation={mockNavigation}
          route={(routeParams ? { params: routeParams } : {}) as any}
        />
      </AlertProvider>
    </GestureHandlerRootView>
  );

  return { ...utils, mockNavigation, emitBeforeRemove };
}

describe("CreateTimerScreen", () => {
  beforeEach(async () => {
    await AsyncStorage.clear();
    jest.clearAllMocks();
  });

  it("renders with default intervals in create mode", () => {
    const { getByText, getByPlaceholderText, getByTestId } =
      renderCreateTimerScreen();

    expect(getByPlaceholderText("Morning Blast")).toBeTruthy();
    const nameLabel = getByText("Name");
    expect(nameLabel).toBeTruthy();
    const labelStyle = StyleSheet.flatten(nameLabel.props.style);
    expect(labelStyle.fontFamily).toBe("Poppins-Bold");
    expect(labelStyle.marginBottom).toBe(4);
    expect(getByText("Timer Details")).toBeTruthy();
    expect(getByText("High Interval")).toBeTruthy();
    expect(getByText("Low Interval")).toBeTruthy();

    const addIntervalText = getByText("Add Interval");
    expect(addIntervalText).toBeTruthy();
    const addIntervalStyle = StyleSheet.flatten(addIntervalText.props.style);
    expect(addIntervalStyle.fontSize).toBe(FontSize.sm);
    expect(addIntervalStyle.fontFamily).toBe("Poppins-Bold");

    const bottomContainer = getByTestId("bottom-docked-container");
    const bottomContainerStyle = StyleSheet.flatten(bottomContainer.props.style);
    expect(bottomContainerStyle.paddingTop).toBe(0);

    const totalTimeBadge = getByTestId("timer-total-time-badge");
    expect(totalTimeBadge.props.accessibilityLabel).toBe("Total Time: 2m 15s");
    expect(getByText("2m 15s")).toBeTruthy();
  });

  it("renders Interval cards without a full-perimeter border so the 6px left color accent tapers smoothly into rounded corners", () => {
    const timerWithIntervals: Timer = {
      id: "timer-accent-1",
      name: "Accent Check",
      rounds: 2,
      createdAt: 123456789,
      intervals: [
        { id: "int_high", name: "High Interval", duration: 30, color: "#1ACC6C" },
        { id: "int_low", name: "Low Interval", duration: 15, color: "#3B82F6" },
      ],
    };

    const { getByTestId } = renderCreateTimerScreen({ timer: timerWithIntervals });

    for (const interval of timerWithIntervals.intervals) {
      const row = getByTestId(`interval-row-${interval.id}`);
      const rowStyle = StyleSheet.flatten(row.props.style);
      expect(rowStyle.borderWidth).toBeUndefined();
      expect(rowStyle.borderColor).toBeUndefined();
      expect(rowStyle.borderLeftWidth).toBe(6);
      expect(rowStyle.borderLeftColor).toBe(interval.color);
      expect(rowStyle.borderRadius).toBe(RADIUS.md);
    }
  });

  it("validates empty timer name on save and on start", () => {
    const { getByText, getByTestId } = renderCreateTimerScreen();

    const saveBtn = getByTestId("icon-save-outline");
    fireEvent.press(saveBtn);
    expect(getByText("Please enter a name for your timer.")).toBeTruthy();

    const playBtn = getByTestId("icon-play");
    fireEvent.press(playBtn);
    expect(getByText("Please enter a name for your timer.")).toBeTruthy();
  });

  it("saves valid timer to AsyncStorage and navigates back", async () => {
    const { getByPlaceholderText, getByTestId, mockNavigation } =
      renderCreateTimerScreen();

    const nameInput = getByPlaceholderText("Morning Blast");
    fireEvent.changeText(nameInput, "Core Crusher");

    // Adjust rounds
    const addRoundBtn = getByTestId("icon-add");
    fireEvent.press(addRoundBtn);

    const minusRoundBtn = getByTestId("icon-remove");
    fireEvent.press(minusRoundBtn);

    const saveBtn = getByTestId("icon-save-outline");
    fireEvent.press(saveBtn);

    await waitFor(() => {
      expect(mockNavigation.popToTop).toHaveBeenCalled();
    });

    const stored = await AsyncStorage.getItem("@hiit_timers");
    expect(stored).toContain("Core Crusher");
  });

  it("starts workout directly when play button is pressed", () => {
    const { getByTestId, getByPlaceholderText, mockNavigation } =
      renderCreateTimerScreen();

    const nameInput = getByPlaceholderText("Morning Blast");
    fireEvent.changeText(nameInput, "Instant Workout");

    const playBtn = getByTestId("icon-play");
    fireEvent.press(playBtn);

    expect(mockNavigation.navigate).toHaveBeenCalledWith(
      "Timer",
      expect.objectContaining({
        timer: expect.objectContaining({
          name: "Instant Workout",
        }),
      })
    );
  });

  it("opens Edit Interval bottom sheet modal when tapping an interval and dismisses with Done", async () => {
    const { getByText, getByTestId, queryByText } = renderCreateTimerScreen();

    // Tap Low Interval to open bottom sheet
    const lowInterval = getByText("Low Interval");
    fireEvent.press(lowInterval);

    expect(getByText("Edit Interval")).toBeTruthy();
    // Tap Done checkmark button to close modal
    const doneBtn = getByTestId("edit-interval-done-btn");
    fireEvent.press(doneBtn);

    await waitFor(() => {
      expect(queryByText("Edit Interval")).toBeNull();
    });
  });

  it("duplicates interval, deletes interval, and warns when trying to delete last interval", async () => {
    const {
      getByText,
      getByPlaceholderText,
      getByTestId,
      queryAllByTestId,
      queryByTestId,
      queryByText,
    } = renderCreateTimerScreen();

    // Add new interval -> opens modal in draft mode
    const addIntervalBtn = getByText("Add Interval");
    fireEvent.press(addIntervalBtn);

    expect(getByText("Edit Interval")).toBeTruthy();
    // Verify interval is NOT added to the list until saved
    expect(queryByText("Interval 3")).toBeNull();

    // If duration is 0, duplicate warns and prevents duplication
    const durationInput = getByPlaceholderText("00:00:30");
    fireEvent.changeText(durationInput, "0");
    fireEvent(durationInput, "blur");

    const duplicateBtn = getByTestId("icon-copy-outline");
    fireEvent.press(duplicateBtn);
    expect(getByText("All intervals must have a duration greater than 0.")).toBeTruthy();
    // Dismiss alert
    fireEvent.press(getByText("OK"));

    // Reset duration to valid and duplicate
    fireEvent.changeText(durationInput, "30");
    fireEvent(durationInput, "blur");
    fireEvent.press(duplicateBtn);

    // Close modal
    fireEvent.press(getByTestId("edit-interval-done-btn"));
    await waitFor(() => {
      expect(getByText("Interval 3 (Copy)")).toBeTruthy();
      expect(getByText("Interval 3")).toBeTruthy();
    });

    // Reopen modal on duplicated item and delete it
    fireEvent.press(getByText("Interval 3 (Copy)"));
    const trashBtn = getByTestId("icon-trash-outline");
    fireEvent.press(trashBtn);
    await waitFor(() => {
      expect(queryByText("Interval 3 (Copy)")).toBeNull();
    });

    // Open and delete Low Interval
    fireEvent.press(getByText("Low Interval"));
    fireEvent.press(getByTestId("icon-trash-outline"));

    // Open and delete High Interval
    await waitFor(() => {
      expect(getByText("High Interval")).toBeTruthy();
    });
    fireEvent.press(getByText("High Interval"));
    fireEvent.press(getByTestId("icon-trash-outline"));

    // Open remaining Interval 3 and try deleting last one -> triggers warning
    await waitFor(() => {
      expect(getByText("Interval 3")).toBeTruthy();
    });
    fireEvent.press(getByText("Interval 3"));
    fireEvent.press(getByTestId("icon-trash-outline"));
    expect(getByText("Please add at least one interval.")).toBeTruthy();

    // No permanent drag handles or reorder button when only 1 interval remains
    expect(queryAllByTestId("icon-drag-indicator")).toHaveLength(0);
    expect(queryByTestId("btn-reorder-intervals")).toBeNull();
  });

  it("opens exercise library picker modal and selects exercise", async () => {
    const { getByText, getByDisplayValue, getByTestId } =
      renderCreateTimerScreen();

    // Open bottom sheet
    fireEvent.press(getByText("High Interval"));

    const libraryBtn = getByText("Library");
    fireEvent.press(libraryBtn);

    expect(getByText("Tibialis Raises")).toBeTruthy();
    const item = getByText("Tibialis Raises");
    fireEvent.press(item);

    expect(getByText("Add to Timer")).toBeTruthy();
    const addBtn = getByText("Add to Timer");
    fireEvent.press(addBtn);

    await waitFor(() => {
      expect(getByDisplayValue("Tibialis Raises")).toBeTruthy();
    });

    // Change interval name manually
    const intervalNameInput = getByDisplayValue("Tibialis Raises");
    fireEvent.changeText(intervalNameInput, "Burpees Warmup");

    // Change duration
    const durationInput = getByDisplayValue("00:00:30");
    fireEvent.changeText(durationInput, "000045");
    fireEvent(durationInput, "blur");

    // Select color
    const checkmark = getByTestId("icon-checkmark");
    fireEvent.press(checkmark);

    // Tap Done checkmark button
    fireEvent.press(getByTestId("edit-interval-done-btn"));
    await waitFor(() => {
      expect(getByText("Burpees Warmup")).toBeTruthy();
    });
  });

  it("handles edit mode with existing timer and allows full deletion", async () => {
    const mockTimer: Timer = {
      id: "timer-edit-1",
      name: "Existing Workout",
      rounds: 4,
      createdAt: 123456789,
      intervals: [
        { id: "i1", name: "Push-Ups", duration: 40, color: "#3B82F6" },
      ],
    };
    await AsyncStorage.setItem("@hiit_timers", JSON.stringify([mockTimer]));

    const { getByDisplayValue, getByText, getByTestId, mockNavigation } =
      renderCreateTimerScreen({ timer: mockTimer });

    expect(getByDisplayValue("Existing Workout")).toBeTruthy();
    expect(getByTestId("timer-total-time-badge").props.accessibilityLabel).toBe(
      "Total Time: 2m 40s"
    );
    expect(getByText("2m 40s")).toBeTruthy();

    // Delete existing timer via trash icon in timer actions
    const trashIcon = getByTestId("icon-trash-outline");
    fireEvent.press(trashIcon);

    expect(getByText("Delete Timer")).toBeTruthy();
    const confirmDeleteBtn = getByText("Delete");
    fireEvent.press(confirmDeleteBtn);

    await waitFor(() => {
      expect(mockNavigation.popToTop).toHaveBeenCalled();
    });
  });

  it("handles import mode from shared AI timer and saves", async () => {
    const importedTimer: Timer = {
      id: "ai_imported_999",
      name: "Shared AI HIIT",
      rounds: 3,
      intervals: [
        { id: "int1", name: "Squats", duration: 20, color: "#10B981" },
      ],
    };

    const { getByText, getByDisplayValue, getByTestId, mockNavigation } =
      renderCreateTimerScreen({ timer: importedTimer });

    expect(getByDisplayValue("Shared AI HIIT")).toBeTruthy();
    expect(getByText("Review & Import Shared Timer")).toBeTruthy();
    expect(getByTestId("timer-total-time-badge").props.accessibilityLabel).toBe(
      "Total Time: 1m"
    );
    expect(getByText("1m")).toBeTruthy();

    const saveBtn = getByTestId("icon-save-outline");
    fireEvent.press(saveBtn);

    await waitFor(() => {
      expect(mockNavigation.popToTop).toHaveBeenCalled();
    });
  });

  it("handles right-to-left 6-digit shift register for duration input in bottom sheet", async () => {
    const { getByDisplayValue, getByText, getByTestId } =
      renderCreateTimerScreen();

    // Open Low Interval modal (15s) -> "00:00:15"
    fireEvent.press(getByText("Low Interval"));
    const lowDurationInput = getByDisplayValue("00:00:15");

    // Type 055832 -> "05:58:32"
    fireEvent.changeText(lowDurationInput, "055832");
    expect(getByDisplayValue("05:58:32")).toBeTruthy();

    // Tap Done checkmark button
    fireEvent.press(getByTestId("edit-interval-done-btn"));
    await waitFor(() => {
      expect(getByText("5h 58m 32s")).toBeTruthy();
    });
  });

  it("saves newly generated AI preview timer to AsyncStorage and navigates", async () => {
    const generatedTimer: Timer = {
      id: "ai_generated_12345",
      name: "AI Fat Burn",
      rounds: 4,
      createdAt: Date.now(),
      isAiGenerated: true,
      intervals: [
        { id: "ai_int_1", name: "Jumping Jacks", duration: 30, color: "#1ACC6C" },
      ],
    };

    const { getByTestId, mockNavigation } = renderCreateTimerScreen({
      timer: generatedTimer,
    });

    const saveBtn = getByTestId("icon-save-outline");
    fireEvent.press(saveBtn);

    await waitFor(async () => {
      expect(mockNavigation.popToTop).toHaveBeenCalled();
      const data = await AsyncStorage.getItem("@hiit_timers");
      expect(data).toBeTruthy();
      const timers: Timer[] = JSON.parse(data!);
      expect(timers.some((t) => t.id === "ai_generated_12345")).toBe(true);
    });
  });

  it("navigates back when header back button is pressed", () => {
    const { getByTestId, mockNavigation } = renderCreateTimerScreen();

    const backBtn = getByTestId("header-back-button");
    const style = StyleSheet.flatten(backBtn.props.style);
    expect(style.marginLeft).toBe(-10);
    fireEvent.press(backBtn);

    expect(mockNavigation.goBack).toHaveBeenCalled();
  });

  it("handles deferred new interval lifecycle: discard on delete, discard on 0 duration, and save with default placeholders", async () => {
    const { getByText, getByPlaceholderText, getByTestId, queryByText } =
      renderCreateTimerScreen();

    // 1. Add interval and discard using delete button
    expect(getByTestId("timer-total-time-badge").props.accessibilityLabel).toBe(
      "Total Time: 2m 15s"
    );
    fireEvent.press(getByText("Add Interval"));
    expect(getByText("Edit Interval")).toBeTruthy();
    expect(getByPlaceholderText("Interval 3")).toBeTruthy();
    // Draft interval does not change Total Time while uncommitted
    expect(getByTestId("timer-total-time-badge").props.accessibilityLabel).toBe(
      "Total Time: 2m 15s"
    );
    fireEvent.press(getByTestId("icon-trash-outline"));
    await waitFor(() => {
      expect(queryByText("Edit Interval")).toBeNull();
      expect(queryByText("Interval 3")).toBeNull();
      expect(getByTestId("timer-total-time-badge").props.accessibilityLabel).toBe(
        "Total Time: 2m 15s"
      );
    });

    // 2. Add interval, set duration to 0 and tap Done checkmark -> discarded
    fireEvent.press(getByText("Add Interval"));
    const durationInput = getByPlaceholderText("00:00:30");
    fireEvent.changeText(durationInput, "0");
    fireEvent(durationInput, "blur");
    fireEvent.press(getByTestId("edit-interval-done-btn"));
    await waitFor(() => {
      expect(queryByText("Edit Interval")).toBeNull();
      expect(queryByText("Interval 3")).toBeNull();
      expect(getByTestId("timer-total-time-badge").props.accessibilityLabel).toBe(
        "Total Time: 2m 15s"
      );
    });

    // 3. Add interval, tap Done checkmark with untouched defaults -> added as Interval 3 (30s)
    fireEvent.press(getByText("Add Interval"));
    expect(getByTestId("timer-total-time-badge").props.accessibilityLabel).toBe(
      "Total Time: 2m 15s"
    );
    fireEvent.press(getByTestId("edit-interval-done-btn"));
    await waitFor(() => {
      expect(getByText("Interval 3")).toBeTruthy();
      expect(getByTestId("timer-total-time-badge").props.accessibilityLabel).toBe(
        "Total Time: 3m 45s"
      );
      expect(getByText("3m 45s")).toBeTruthy();
    });

    // 4. Edit existing Interval 3, clear name, and tap Done checkmark -> falls back to Interval 3
    fireEvent.press(getByText("Interval 3"));
    const nameInput = getByPlaceholderText("Interval 3");
    fireEvent.changeText(nameInput, "");
    fireEvent.press(getByTestId("edit-interval-done-btn"));
    await waitFor(() => {
      expect(getByText("Interval 3")).toBeTruthy();
    });
  });

  it("updates Total Time badge and accessibilityLabel when incrementing and decrementing rounds", () => {
    const { getByTestId, getByText } = renderCreateTimerScreen();

    const badge = getByTestId("timer-total-time-badge");
    expect(badge.props.accessibilityLabel).toBe("Total Time: 2m 15s");
    expect(getByText("2m 15s")).toBeTruthy();

    // Increment rounds: 3 -> 4 (4 * 45s = 180s = 3m)
    fireEvent.press(getByTestId("icon-add"));
    expect(getByTestId("timer-total-time-badge").props.accessibilityLabel).toBe(
      "Total Time: 3m"
    );
    expect(getByText("3m")).toBeTruthy();

    // Decrement rounds: 4 -> 3 -> 2 -> 1 (1 * 45s = 45s)
    const minusRoundBtn = getByTestId("icon-remove");
    fireEvent.press(minusRoundBtn);
    expect(getByTestId("timer-total-time-badge").props.accessibilityLabel).toBe(
      "Total Time: 2m 15s"
    );
    fireEvent.press(minusRoundBtn);
    expect(getByTestId("timer-total-time-badge").props.accessibilityLabel).toBe(
      "Total Time: 1m 30s"
    );
    fireEvent.press(minusRoundBtn);
    expect(getByTestId("timer-total-time-badge").props.accessibilityLabel).toBe(
      "Total Time: 45s"
    );
    // Clamped at minimum 1 round
    fireEvent.press(minusRoundBtn);
    expect(getByTestId("timer-total-time-badge").props.accessibilityLabel).toBe(
      "Total Time: 45s"
    );
  });

  it("updates Total Time badge when editing, duplicating, and deleting an interval", async () => {
    const { getByTestId, getByText, getByDisplayValue } =
      renderCreateTimerScreen();

    // Default: 3 rounds * (30s + 15s) = 2m 15s
    expect(getByTestId("timer-total-time-badge").props.accessibilityLabel).toBe(
      "Total Time: 2m 15s"
    );

    // Edit Low Interval duration from 15s to 30s -> 3 * (30s + 30s) = 3m
    fireEvent.press(getByText("Low Interval"));
    const lowDurationInput = getByDisplayValue("00:00:15");
    fireEvent.changeText(lowDurationInput, "000030");
    expect(getByTestId("timer-total-time-badge").props.accessibilityLabel).toBe(
      "Total Time: 3m"
    );

    // Duplicate Low Interval (30s) -> 3 * (30s + 30s + 30s) = 4m 30s
    fireEvent.press(getByTestId("icon-copy-outline"));
    expect(getByTestId("timer-total-time-badge").props.accessibilityLabel).toBe(
      "Total Time: 4m 30s"
    );
    expect(getByText("4m 30s")).toBeTruthy();

    // Delete the duplicated interval -> 3 * (30s + 30s) = 3m
    fireEvent.press(getByTestId("icon-trash-outline"));
    await waitFor(() => {
      expect(getByTestId("timer-total-time-badge").props.accessibilityLabel).toBe(
        "Total Time: 3m"
      );
      expect(getByText("3m")).toBeTruthy();
    });
  });

  it("creates strictly one interval when dismissing keyboard with submitEditing on name input and then tapping upper-right checkmark (even if sheet onDismiss also fires)", async () => {
    const { getByText, getAllByText, getByTestId, queryByText } =
      renderCreateTimerScreen();

    // Open Add Interval sheet
    fireEvent.press(getByText("Add Interval"));
    const nameInput = getByTestId("edit-interval-name-input");

    // User types a name and taps the keyboard checkmark (submitEditing)
    fireEvent.changeText(nameInput, "Sprint");
    fireEvent(nameInput, "submitEditing");

    // Sheet should still be open after keyboard submit
    expect(getByTestId("edit-interval-header")).toBeTruthy();

    // User taps upper-right checkmark button AND bottom sheet fires onDismiss during close transition
    const onDismiss = getByTestId("bottom-sheet-modal").props.sheetProps.onDismiss;
    fireEvent.press(getByTestId("edit-interval-done-btn"));
    act(() => {
      onDismiss?.();
    });

    await waitFor(() => {
      expect(queryByText("Edit Interval")).toBeNull();
    });

    expect(getAllByText("Sprint")).toHaveLength(1);
  });

  it("supports mid-string backspace and character edits in the interval name input without duplicating characters", async () => {
    const { getByText, getByTestId, queryByText } = renderCreateTimerScreen();

    // Open High Interval ("High Interval")
    fireEvent.press(getByText("High Interval"));
    const nameInput = getByTestId("edit-interval-name-input");
    expect(nameInput.props.defaultValue).toBe("High Interval");
    expect(nameInput.props.value).toBeUndefined();

    // Simulate mid-string backspaces deleting "gh" from "High Interval" -> "Hi Interval" -> "H Interval"
    fireEvent(nameInput, "selectionChange", {
      nativeEvent: { selection: { start: 4, end: 4 } },
    });
    fireEvent.changeText(nameInput, "Hig Interval");
    expect(getByTestId("edit-interval-name-input").props.value).toBeUndefined();

    fireEvent(nameInput, "selectionChange", {
      nativeEvent: { selection: { start: 3, end: 3 } },
    });
    fireEvent.changeText(nameInput, "Hi Interval");
    expect(getByTestId("edit-interval-name-input").props.value).toBeUndefined();

    // Save and verify the list item updated cleanly to "Hi Interval"
    fireEvent.press(getByTestId("edit-interval-done-btn"));
    await waitFor(() => {
      expect(queryByText("Edit Interval")).toBeNull();
      expect(getByText("Hi Interval")).toBeTruthy();
      expect(queryByText("High Interval")).toBeNull();
    });
  });

  it("overlaps the docked Timer Details container transparently over the Interval list with box-none pointer events", () => {
    const { getByTestId } = renderCreateTimerScreen();

    const bottomContainer = getByTestId("bottom-docked-container");
    const bottomContainerStyle = StyleSheet.flatten(bottomContainer.props.style);

    expect(bottomContainer.props.pointerEvents).toBe("box-none");
    expect(bottomContainerStyle.backgroundColor).toBe("transparent");
    expect(bottomContainerStyle.marginTop).toBe(-16);
    expect(bottomContainerStyle.zIndex).toBeGreaterThan(0);
    expect(bottomContainerStyle.paddingTop).toBe(0);
  });

  it("adds compensating bottom padding to the Interval list so the last Interval clears the overlapped Timer Details card", () => {
    const { getByTestId } = renderCreateTimerScreen();

    const intervalList = getByTestId("interval-list");
    const contentContainerStyle = StyleSheet.flatten(
      intervalList.props.contentContainerStyle
    );

    expect(contentContainerStyle.paddingBottom).toBe(48);
  });

  it("hides permanent drag handles by default and renders the Intervals header stably outside ReorderableList", () => {
    const ReorderableListModule = require("../../components/ReorderableList");
    let capturedProps: any = null;
    const originalRender = ReorderableListModule.default.render;
    const renderSpy = jest
      .spyOn(ReorderableListModule.default, "render")
      .mockImplementation((props: any, ref: any) => {
        capturedProps = props;
        return originalRender(props, ref);
      });

    try {
      const { getByTestId, getByText, queryByTestId, queryAllByTestId } = renderCreateTimerScreen();

      // Permanent drag handles are absent by default
      expect(queryAllByTestId("icon-drag-indicator")).toHaveLength(0);

      expect(capturedProps.ListHeaderComponent).toBeUndefined();
      expect(capturedProps.onScrollStateChange).toEqual(expect.any(Function));
      expect(capturedProps.onScroll).toBeUndefined();

      const header = getByTestId("interval-list-header");
      expect(header).toBeTruthy();
      expect(getByText("Intervals")).toBeTruthy();
      expect(queryByTestId("btn-reorder-intervals")).toBeNull();
      expect(queryByTestId("icon-swap-vert")).toBeNull();
      expect(getByTestId("btn-add-interval")).toBeTruthy();

      // Scroll state change toggles scrolled state cleanly
      act(() => {
        capturedProps.onScrollStateChange({
          offsetY: 24,
          contentHeight: 900,
          viewportHeight: 400,
        });
      });
      act(() => {
        capturedProps.onScrollStateChange({
          offsetY: 0,
          contentHeight: 900,
          viewportHeight: 400,
        });
      });
    } finally {
      renderSpy.mockRestore();
    }
  });

  it("hides the reorder icon button and disables long-press reorder when a Timer has only 1 Interval", () => {
    const singleIntervalTimer: Timer = {
      id: "timer-single-1",
      name: "Single Interval Timer",
      rounds: 2,
      createdAt: 123456789,
      intervals: [
        { id: "only_1", name: "Plank Hold", duration: 60, color: "#1ACC6C" },
      ],
    };

    const { getByTestId, queryByTestId, queryByText, queryAllByTestId } =
      renderCreateTimerScreen({ timer: singleIntervalTimer });

    expect(queryByTestId("btn-reorder-intervals")).toBeNull();
    expect(queryAllByTestId("icon-drag-indicator")).toHaveLength(0);

    // Long-pressing the single row must NOT enter Interval Reorder Mode
    fireEvent(getByTestId("interval-row-only_1"), "longPress");
    expect(queryByText("Reorder Intervals")).toBeNull();
    expect(queryByTestId("btn-done-reorder")).toBeNull();
    expect(queryAllByTestId("icon-drag-indicator")).toHaveLength(0);
    expect(getByTestId("bottom-docked-container")).toBeTruthy();
  });

  it("enters Interval Reorder Mode via row long-press, hides controls, suppresses taps, aligns Done button, and exits via Done or X", () => {
    const {
      getByTestId,
      getByText,
      getAllByTestId,
      queryByTestId,
      queryByText,
      queryAllByTestId,
    } = renderCreateTimerScreen();

    // Redundant swap-vert button is not rendered
    expect(queryByTestId("btn-reorder-intervals")).toBeNull();
    expect(queryByTestId("icon-swap-vert")).toBeNull();

    // 1. Enter via long-press on any Interval row
    fireEvent(getByText("High Interval"), "longPress");
    expect(Haptics.impactAsync).toHaveBeenCalledWith(
      Haptics.ImpactFeedbackStyle.Medium
    );

    expect(getByText("Reorder Intervals")).toBeTruthy();
    expect(getByTestId("btn-close-reorder")).toBeTruthy();
    const doneBtn = getByTestId("btn-done-reorder");
    expect(doneBtn).toBeTruthy();
    const doneText = getByText("Done");
    expect(doneText).toBeTruthy();

    // Verify Done button optical alignment
    const doneBtnStyle = StyleSheet.flatten(doneBtn.props.style);
    expect(doneBtnStyle.marginTop).toBe(1);
    const doneTextStyle = StyleSheet.flatten(doneText.props.style);
    expect(doneTextStyle.lineHeight).toBe(FontSize.lineHeight.sm);
    expect(doneTextStyle.includeFontPadding).toBe(false);

    // Normal header back button, Intervals header actions, and bottom docked card are hidden
    expect(queryByTestId("header-back-button")).toBeNull();
    expect(queryByTestId("btn-add-interval")).toBeNull();
    expect(queryByTestId("btn-reorder-intervals")).toBeNull();
    expect(queryByTestId("bottom-docked-container")).toBeNull();

    // Drag handles appear on every Interval row
    expect(getAllByTestId("icon-drag-indicator")).toHaveLength(2);

    // Tapping an Interval row in Reorder Mode must NOT open Edit Interval modal
    fireEvent.press(getByText("High Interval"));
    expect(queryByText("Edit Interval")).toBeNull();

    // Exit via Done button
    fireEvent.press(doneBtn);
    expect(queryByText("Reorder Intervals")).toBeNull();
    expect(getByTestId("header-back-button")).toBeTruthy();
    expect(getByTestId("btn-add-interval")).toBeTruthy();
    expect(queryByTestId("btn-reorder-intervals")).toBeNull();
    expect(getByTestId("bottom-docked-container")).toBeTruthy();
    expect(queryAllByTestId("icon-drag-indicator")).toHaveLength(0);

    // 2. Re-enter via long-press on another Interval row and exit via X close button
    jest.clearAllMocks();
    fireEvent(getByText("Low Interval"), "longPress");
    expect(Haptics.impactAsync).toHaveBeenCalledWith(
      Haptics.ImpactFeedbackStyle.Medium
    );
    expect(getByText("Reorder Intervals")).toBeTruthy();
    expect(getAllByTestId("icon-drag-indicator")).toHaveLength(2);

    // Exit via X close button
    fireEvent.press(getByTestId("btn-close-reorder"));
    expect(queryByText("Reorder Intervals")).toBeNull();
    expect(getByTestId("bottom-docked-container")).toBeTruthy();
    expect(queryAllByTestId("icon-drag-indicator")).toHaveLength(0);
  });

  it("drags via handle press-in or row long-press without mutating row styles or disabled state, and persists reordered intervals on Save", async () => {
    const ReorderableListModule = require("../../components/ReorderableList");
    const mockDrag = jest.fn();
    let capturedProps: any = null;
    const renderSpy = jest
      .spyOn(ReorderableListModule.default, "render")
      .mockImplementation((props: any, ref: any) => {
        capturedProps = props;
        return React.createElement(FlatList, {
          ref,
          testID: props.testID,
          data: props.data,
          keyExtractor: props.keyExtractor,
          contentContainerStyle: props.contentContainerStyle,
          renderItem: ({ item, index }: any) =>
            props.renderItem({
              item,
              index,
              getIndex: () => index,
              drag: mockDrag,
              isActive: index === 0,
            }),
        });
      });

    try {
      const {
        getByTestId,
        getByText,
        getByPlaceholderText,
        getAllByTestId,
        mockNavigation,
      } = renderCreateTimerScreen();

      // Enter Reorder Mode via long-press on an Interval row
      fireEvent(getByText("High Interval"), "longPress");

      const initialData = capturedProps.data;
      expect(initialData.map((i: any) => i.name)).toEqual([
        "High Interval",
        "Low Interval",
      ]);

      // Active row does NOT toggle disabled={isActive} or mutate background/border styles
      const activeRow = getByTestId(`interval-row-${initialData[0].id}`);
      expect(activeRow.props.accessibilityState?.disabled).not.toBe(true);
      const activeStyle = StyleSheet.flatten(activeRow.props.style);
      expect(activeStyle.backgroundColor).toBe(Colors.surface.card);
      expect(activeStyle.borderWidth).toBeUndefined();
      expect(activeStyle.borderColor).toBeUndefined();
      expect(activeStyle.borderLeftWidth).toBe(6);
      expect(activeStyle.borderRadius).toBe(RADIUS.md);

      // Drag handle press-in invokes drag()
      const dragHandles = getAllByTestId("icon-drag-indicator");
      fireEvent(dragHandles[0], "pressIn");
      expect(mockDrag).toHaveBeenCalledTimes(1);

      // Row long-press in Reorder Mode also invokes drag()
      fireEvent(activeRow, "longPress");
      expect(mockDrag).toHaveBeenCalledTimes(2);

      // Dropping updates the Interval sequence cleanly
      const reordered = [initialData[1], initialData[0]];
      act(() => {
        capturedProps.onDragEnd({ data: reordered, from: 0, to: 1 });
      });
      expect(capturedProps.data.map((i: any) => i.name)).toEqual([
        "Low Interval",
        "High Interval",
      ]);

      // Exit Reorder Mode via [X] — committed order is preserved
      fireEvent.press(getByTestId("btn-close-reorder"));
      expect(capturedProps.data.map((i: any) => i.name)).toEqual([
        "Low Interval",
        "High Interval",
      ]);

      // Save Timer and verify reordered Intervals are persisted to AsyncStorage
      fireEvent.changeText(getByPlaceholderText("Morning Blast"), "Reordered HIIT");
      fireEvent.press(getByTestId("icon-save-outline"));

      await waitFor(() => {
        expect(mockNavigation.popToTop).toHaveBeenCalled();
      });

      const stored = await AsyncStorage.getItem("@hiit_timers");
      expect(stored).toBeTruthy();
      const savedTimers: Timer[] = JSON.parse(stored!);
      expect(savedTimers[0].intervals.map((i) => i.name)).toEqual([
        "Low Interval",
        "High Interval",
      ]);
    } finally {
      renderSpy.mockRestore();
    }
  });

  it("emits timer_saved for create and edit modes without PII and records non-fatal on storage failure", async () => {
    const originalDev = (global as any).__DEV__;
    (global as any).__DEV__ = false;

    try {
      // Create mode
      const { getByPlaceholderText, getByTestId, unmount } =
        renderCreateTimerScreen();

      fireEvent.changeText(getByPlaceholderText("Morning Blast"), "Secret Name");
      fireEvent.press(getByTestId("icon-save-outline"));

      await waitFor(() => {
        expect(firebaseLogEvent).toHaveBeenCalledWith(
          expect.anything(),
          "timer_saved",
          {
            mode: "create",
            is_ai_generated: false,
            interval_count: 2,
            rounds: 3,
            total_seconds: 135,
          }
        );
      });
      unmount();

      // Edit mode
      jest.clearAllMocks();
      const existing: Timer = {
        id: "timer_existing_1",
        name: "My Existing Timer",
        rounds: 2,
        isAiGenerated: true,
        createdAt: 1000,
        intervals: [
          { id: "i1", name: "Work", duration: 40, color: "#1ACC6C" },
        ],
      };
      await AsyncStorage.setItem("@hiit_timers", JSON.stringify([existing]));

      const editView = renderCreateTimerScreen({ timer: existing });
      fireEvent.press(editView.getByTestId("icon-save-outline"));
      await waitFor(() => {
        expect(editView.getByText("Overwrite")).toBeTruthy();
      });
      fireEvent.press(editView.getByText("Overwrite"));

      await waitFor(() => {
        expect(firebaseLogEvent).toHaveBeenCalledWith(
          expect.anything(),
          "timer_saved",
          {
            mode: "edit",
            is_ai_generated: true,
            interval_count: 1,
            rounds: 2,
            total_seconds: 80,
          }
        );
      });
      editView.unmount();

      // Storage failure
      const consoleErrorSpy = jest
        .spyOn(console, "error")
        .mockImplementation(() => {});
      const saveErr = new Error("storage full");
      (AsyncStorage.setItem as jest.Mock).mockRejectedValueOnce(saveErr);

      const errView = renderCreateTimerScreen({ timer: existing });
      fireEvent.press(errView.getByTestId("icon-save-outline"));
      await waitFor(() => {
        expect(errView.getByText("Overwrite")).toBeTruthy();
      });
      fireEvent.press(errView.getByText("Overwrite"));

      await waitFor(() => {
        expect(firebaseRecordError).toHaveBeenCalledWith(
          expect.anything(),
          saveErr,
          "storage.saveTimer"
        );
      });

      consoleErrorSpy.mockRestore();
    } finally {
      (global as any).__DEV__ = originalDev;
    }
  });

  it("opens a deep-link parsed shared Timer in import review mode, preserves metadata, and keeps import achievement eligibility on play", async () => {
    const sharedSource: Timer = {
      id: "timer_friend_1",
      name: "Shared Tabata +/=",
      rounds: 3,
      createdAt: 1700000000000,
      intervals: [
        {
          id: "orig_int_1",
          name: "Pushups",
          duration: 30,
          color: INTERVAL_COLORS.green,
          sound: "whistle",
          exerciseId: "pushups",
        },
        {
          id: "orig_int_2",
          name: "Rest",
          duration: 15,
          color: INTERVAL_COLORS.blue,
          sound: "none",
        },
      ],
    };

    const deepLink = buildTimerShareDeepLink(sharedSource);
    const path = deepLink.replace("interval://", "");
    const state = LinkingConfiguration.getStateFromPath!(
      path,
      LinkingConfiguration.config as any
    );
    const parsedTimer = (state?.routes?.[0]?.params as any)?.timer as Timer;
    expect(parsedTimer).toBeDefined();

    const { getByText, getByDisplayValue, getByTestId, mockNavigation } =
      renderCreateTimerScreen({ timer: parsedTimer });

    expect(getByDisplayValue("Shared Tabata +/=")).toBeTruthy();
    expect(getByText("Review & Import Shared Timer")).toBeTruthy();
    expect(getByText("Pushups")).toBeTruthy();
    expect(getByText("Rest")).toBeTruthy();
    expect(getByText("2m 15s")).toBeTruthy();

    // Pressing Play directly preserves ai_shared_ ID and createdAt=0 for import badge tracking
    fireEvent.press(getByTestId("icon-play"));
    expect(mockNavigation.navigate).toHaveBeenCalledWith(
      "Timer",
      expect.objectContaining({
        timer: expect.objectContaining({
          id: expect.stringMatching(/^ai_shared_/),
          createdAt: 0,
          name: "Shared Tabata +/=",
          rounds: 3,
          intervals: expect.arrayContaining([
            expect.objectContaining({
              name: "Pushups",
              duration: 30,
              color: INTERVAL_COLORS.green,
              sound: "whistle",
              exerciseId: "pushups",
            }),
          ]),
        }),
      })
    );

    // Saving persists the imported timer with preserved interval metadata
    fireEvent.press(getByTestId("icon-save-outline"));
    await waitFor(() => {
      expect(mockNavigation.popToTop).toHaveBeenCalled();
    });

    const storedRaw = await AsyncStorage.getItem("@hiit_timers");
    const storedTimers: Timer[] = storedRaw ? JSON.parse(storedRaw) : [];
    expect(storedTimers).toHaveLength(1);
    expect(storedTimers[0].id.startsWith("ai_shared_")).toBe(true);
    expect(storedTimers[0].intervals[0]).toMatchObject({
      name: "Pushups",
      duration: 30,
      color: INTERVAL_COLORS.green,
      sound: "whistle",
      exerciseId: "pushups",
    });
  });

  it("renders safely without crashing when given a legacy imported timer missing an id", () => {
    const legacyTimer = {
      id: undefined as unknown as string,
      name: "Legacy Shared Workout",
      rounds: 2,
      intervals: [
        { id: "", name: "Burpees", duration: 30, color: INTERVAL_COLORS.green },
      ],
    } as Timer;

    const { getByDisplayValue, getByText } = renderCreateTimerScreen({
      timer: legacyTimer,
    });

    expect(getByDisplayValue("Legacy Shared Workout")).toBeTruthy();
    expect(getByText("Burpees")).toBeTruthy();
    expect(getByText("1m")).toBeTruthy();
  });

  it("preserves isAiGenerated=false on non-AI shared Timers and isAiGenerated=true on AI shared Timers when starting or saving", async () => {
    // 1. Non-AI shared Timer (id starts with ai_shared_, isAiGenerated omitted/false)
    const nonAiSharedTimer: Timer = {
      id: "ai_shared_1700000000_abc",
      name: "Friend Custom Routine",
      rounds: 2,
      createdAt: 0,
      intervals: [
        { id: "s1", name: "Squats", duration: 30, color: INTERVAL_COLORS.green },
      ],
    };

    const nonAiView = renderCreateTimerScreen({ timer: nonAiSharedTimer });

    fireEvent.press(nonAiView.getByTestId("icon-play"));
    const startedNonAi = (nonAiView.mockNavigation.navigate as jest.Mock).mock
      .calls[0][1].timer as Timer;
    expect(startedNonAi.isAiGenerated).toBeFalsy();

    fireEvent.press(nonAiView.getByTestId("icon-save-outline"));
    await waitFor(() => {
      expect(nonAiView.mockNavigation.popToTop).toHaveBeenCalled();
    });

    const storedAfterNonAi: Timer[] = JSON.parse(
      (await AsyncStorage.getItem("@hiit_timers")) || "[]"
    );
    expect(storedAfterNonAi).toHaveLength(1);
    expect(storedAfterNonAi[0].isAiGenerated).toBeFalsy();
    nonAiView.unmount();

    // 2. AI-generated shared Timer (id starts with ai_shared_, isAiGenerated: true)
    await AsyncStorage.clear();
    const aiSharedTimer: Timer = {
      id: "ai_shared_1700000001_xyz",
      name: "Shared AI Routine",
      rounds: 3,
      createdAt: 0,
      isAiGenerated: true,
      intervals: [
        { id: "s2", name: "Burpees", duration: 40, color: INTERVAL_COLORS.green },
      ],
    };

    const aiView = renderCreateTimerScreen({ timer: aiSharedTimer });

    fireEvent.press(aiView.getByTestId("icon-play"));
    const startedAi = (aiView.mockNavigation.navigate as jest.Mock).mock
      .calls[0][1].timer as Timer;
    expect(startedAi.isAiGenerated).toBe(true);

    fireEvent.press(aiView.getByTestId("icon-save-outline"));
    await waitFor(() => {
      expect(aiView.mockNavigation.popToTop).toHaveBeenCalled();
    });

    const storedAfterAi: Timer[] = JSON.parse(
      (await AsyncStorage.getItem("@hiit_timers")) || "[]"
    );
    expect(storedAfterAi).toHaveLength(1);
    expect(storedAfterAi[0].isAiGenerated).toBe(true);
    aiView.unmount();
  });

  it("renders Timer Details Name input and Rounds stepper with 48px minHeight (no rigid height) without child button overflow", () => {
    const { getByPlaceholderText, getByTestId, getByText } =
      renderCreateTimerScreen();

    const nameInput = getByPlaceholderText("Morning Blast");
    const nameInputStyle = StyleSheet.flatten(nameInput.props.style);
    expect(nameInputStyle.minHeight).toBe(48);
    expect(nameInputStyle.height).toBeUndefined();
    expect(nameInputStyle.borderWidth).toBe(1);

    const roundsControl = getByTestId("timer-rounds-control");
    const roundsControlStyle = StyleSheet.flatten(roundsControl.props.style);
    expect(roundsControlStyle.minHeight).toBe(48);
    expect(roundsControlStyle.height).toBeUndefined();
    expect(roundsControlStyle.borderWidth).toBe(1);

    const decrementBtn = getByTestId("btn-rounds-decrement");
    const incrementBtn = getByTestId("btn-rounds-increment");
    const decrementStyle = StyleSheet.flatten(decrementBtn.props.style);
    const incrementStyle = StyleSheet.flatten(incrementBtn.props.style);
    expect(decrementStyle.alignSelf).toBe("stretch");
    expect(decrementStyle.minHeight).toBeUndefined();
    expect(incrementStyle.alignSelf).toBe("stretch");
    expect(incrementStyle.minHeight).toBeUndefined();

    const nameLabelStyle = StyleSheet.flatten(getByText("Name").props.style);
    const roundsLabelStyle = StyleSheet.flatten(getByText("Rounds").props.style);
    expect(nameLabelStyle.lineHeight).toBe(16);
    expect(nameLabelStyle.marginBottom).toBe(4);
    expect(roundsLabelStyle.lineHeight).toBe(16);
    expect(roundsLabelStyle.marginBottom).toBe(4);
  });

  it("uses 16px corners (RADIUS.md) for Timer Details inputs and action buttons while keeping non-button badges at 8px", () => {
    const existingTimer: Timer = {
      id: "timer-radius-1",
      name: "Radius Check",
      rounds: 3,
      createdAt: 1700000000000,
      intervals: [
        { id: "r1", name: "Work", duration: 30, color: "#1ACC6C" },
        { id: "r2", name: "Rest", duration: 15, color: "#3B82F6" },
      ],
    };

    const { getByPlaceholderText, getByTestId } = renderCreateTimerScreen({
      timer: existingTimer,
    });

    const nameInputStyle = StyleSheet.flatten(
      getByPlaceholderText("Morning Blast").props.style
    );
    const roundsControlStyle = StyleSheet.flatten(
      getByTestId("timer-rounds-control").props.style
    );
    const deleteBtnStyle = StyleSheet.flatten(
      getByTestId("btn-delete-timer").props.style
    );
    const saveBtnStyle = StyleSheet.flatten(
      getByTestId("btn-save-timer").props.style
    );
    const startBtnStyle = StyleSheet.flatten(
      getByTestId("btn-start-timer").props.style
    );
    const badgeStyle = StyleSheet.flatten(
      getByTestId("timer-total-time-badge").props.style
    );

    expect(nameInputStyle.borderRadius).toBe(16);
    expect(roundsControlStyle.borderRadius).toBe(16);
    expect(deleteBtnStyle.borderRadius).toBe(16);
    expect(saveBtnStyle.borderRadius).toBe(16);
    expect(startBtnStyle.borderRadius).toBe(16);
    expect(badgeStyle.borderRadius).toBe(8);
  });

  it("uses 8px horizontal gap between Name and Rounds columns while preserving flex proportions and Workout Color row gap", () => {
    const { getByTestId } = renderCreateTimerScreen();

    const editorInputRow = getByTestId("timer-details-input-row");
    const nameGroup = getByTestId("timer-name-group");
    const roundsGroup = getByTestId("timer-rounds-group");
    const timerNameRow = getByTestId("timer-name-row");

    expect(StyleSheet.flatten(editorInputRow.props.style).gap).toBe(8);
    expect(StyleSheet.flatten(nameGroup.props.style).flex).toBe(1);
    expect(StyleSheet.flatten(roundsGroup.props.style).flex).toBe(0.55);
    expect(StyleSheet.flatten(timerNameRow.props.style).gap).toBe(8);
  });

  it("renders unified left-aligned ScreenHeader and shifts the Add Interval + icon upward by 1px", () => {
    const { getByRole, getByTestId } = renderCreateTimerScreen();

    const headerTitle = getByRole("header");
    expect(headerTitle.props.children).toBe("Create Timer");
    expect(StyleSheet.flatten(headerTitle.props.style).textAlign).toBe("left");
    expect(getByTestId("icon-arrow-back")).toBeTruthy();

    const addIcon = getByTestId("icon-add-circle");
    expect(StyleSheet.flatten(addIcon.props.style).transform).toEqual([
      { translateY: -1 },
    ]);
  });

  it("declares accessible button roles, labels, and long-press/drag reorder hints", () => {
    const timerWithTwo: Timer = {
      id: "timer-a11y",
      name: "HIIT Circuit",
      rounds: 3,
      createdAt: 123,
      intervals: [
        { id: "i1", name: "Work", duration: 30, color: "#1ACC6C" },
        { id: "i2", name: "Rest", duration: 15, color: "#3B82F6" },
      ],
    };

    const { getByTestId, getByLabelText, getByRole } = renderCreateTimerScreen({
      timer: timerWithTwo,
    });

    const row = getByTestId("interval-row-i1");
    expect(row.props.accessibilityRole).toBe("button");
    expect(row.props.accessibilityHint).toBe("Long press to reorder intervals");

    expect(getByTestId("btn-add-interval").props.accessibilityRole).toBe("button");
    expect(getByLabelText("Decrease rounds").props.accessibilityRole).toBe("button");
    expect(getByLabelText("Increase rounds").props.accessibilityRole).toBe("button");
    expect(getByTestId("btn-delete-timer").props.accessibilityRole).toBe("button");
    expect(getByTestId("btn-save-timer").props.accessibilityRole).toBe("button");
    expect(getByTestId("btn-start-timer").props.accessibilityRole).toBe("button");

    // Enter reorder mode via long-press
    fireEvent(row, "longPress");
    expect(getByRole("header").props.children).toBe("Reorder Intervals");
    expect(getByTestId("btn-close-reorder").props.accessibilityRole).toBe("button");
    expect(getByTestId("btn-done-reorder").props.accessibilityRole).toBe("button");
    const dragHandle = getByTestId("interval-drag-handle-i1");
    expect(dragHandle.props.accessibilityRole).toBe("button");
    expect(dragHandle.props.accessibilityHint).toBe(
      "Press and drag to change order"
    );
  });

  it("prompts Overwrite vs. Save as New with upper-right X when editing an existing Timer, and dismisses without saving on X", async () => {
    const existing: Timer = {
      id: "timer_existing_prompt",
      name: "Tabata Classic",
      rounds: 4,
      createdAt: 1700000000000,
      intervals: [
        { id: "orig_i1", name: "Work", duration: 20, color: "#1ACC6C", sound: "beep" },
        { id: "orig_i2", name: "Rest", duration: 10, color: "#3B82F6", sound: "none" },
      ],
    };
    await AsyncStorage.setItem("@hiit_timers", JSON.stringify([existing]));

    const { getByTestId, getByText, getByLabelText, queryByText, mockNavigation } =
      renderCreateTimerScreen({ timer: existing });

    // Edit rounds
    fireEvent.press(getByTestId("btn-rounds-increment"));
    fireEvent.press(getByTestId("btn-save-timer"));

    await waitFor(() => {
      expect(getByText("Save Changes?")).toBeTruthy();
      expect(getByText("Overwrite")).toBeTruthy();
      expect(getByText("Save as New")).toBeTruthy();
      expect(getByTestId("custom-alert-close-button")).toBeTruthy();
    });

    const overwriteBtn = getByLabelText("Overwrite");
    expect(StyleSheet.flatten(overwriteBtn.props.style).backgroundColor).toBe(
      Colors.destructive
    );
    const saveAsNewBtn = getByLabelText("Save as New");
    expect(StyleSheet.flatten(saveAsNewBtn.props.style).backgroundColor).toBe(
      Colors.primary
    );

    // Dismiss via upper-right X -> returns to editing without saving
    fireEvent.press(getByTestId("custom-alert-close-button"));

    await waitFor(() => {
      expect(queryByText("Save Changes?")).toBeNull();
    });
    expect(mockNavigation.popToTop).not.toHaveBeenCalled();

    const stored: Timer[] = JSON.parse(
      (await AsyncStorage.getItem("@hiit_timers")) || "[]"
    );
    expect(stored).toHaveLength(1);
    expect(stored[0].rounds).toBe(4);
  });

  it("overwrites an existing Timer in place when choosing Overwrite", async () => {
    const existing: Timer = {
      id: "timer_overwrite_1",
      name: "HIIT Base",
      rounds: 3,
      createdAt: 1700000000000,
      intervals: [
        { id: "orig_i1", name: "Sprint", duration: 30, color: "#1ACC6C" },
      ],
    };
    await AsyncStorage.setItem("@hiit_timers", JSON.stringify([existing]));

    const { getByTestId, getByText, getByDisplayValue, mockNavigation } =
      renderCreateTimerScreen({ timer: existing });

    fireEvent.changeText(getByDisplayValue("HIIT Base"), "HIIT Base Updated");
    fireEvent.press(getByTestId("btn-save-timer"));

    await waitFor(() => {
      expect(getByText("Overwrite")).toBeTruthy();
    });
    fireEvent.press(getByText("Overwrite"));

    await waitFor(() => {
      expect(mockNavigation.popToTop).toHaveBeenCalledTimes(1);
    });

    const stored: Timer[] = JSON.parse(
      (await AsyncStorage.getItem("@hiit_timers")) || "[]"
    );
    expect(stored).toHaveLength(1);
    expect(stored[0].id).toBe("timer_overwrite_1");
    expect(stored[0].name).toBe("HIIT Base Updated");
  });

  it("clones an existing Timer with fresh IDs and incrementing (Copy) suffix when choosing Save as New with unchanged name", async () => {
    const existing: Timer = {
      id: "timer_clone_1",
      name: "Core Blast",
      rounds: 3,
      createdAt: 1700000000000,
      intervals: [
        { id: "orig_i1", name: "Plank", duration: 45, color: "#1ACC6C", sound: "whistle" },
        { id: "orig_i2", name: "Rest", duration: 15, color: "#3B82F6", sound: "none" },
      ],
    };
    const existingCopy: Timer = {
      ...existing,
      id: "timer_clone_existing_copy",
      name: "Core Blast (Copy)",
    };
    await AsyncStorage.setItem(
      "@hiit_timers",
      JSON.stringify([existing, existingCopy])
    );

    const { getByTestId, getByText, mockNavigation } = renderCreateTimerScreen({
      timer: existing,
    });

    fireEvent.press(getByTestId("btn-rounds-increment"));
    fireEvent.press(getByTestId("btn-save-timer"));

    await waitFor(() => {
      expect(getByText("Save as New")).toBeTruthy();
    });
    fireEvent.press(getByText("Save as New"));

    await waitFor(() => {
      expect(mockNavigation.popToTop).toHaveBeenCalledTimes(1);
    });

    const stored: Timer[] = JSON.parse(
      (await AsyncStorage.getItem("@hiit_timers")) || "[]"
    );
    expect(stored).toHaveLength(3);
    // Original preserved untouched
    expect(stored[0].id).toBe("timer_clone_1");
    expect(stored[0].rounds).toBe(3);

    // New copy has incremented suffix and fresh IDs
    const created = stored[2];
    expect(created.id).not.toBe("timer_clone_1");
    expect(created.name).toBe("Core Blast (Copy 2)");
    expect(created.rounds).toBe(4);
    expect(created.intervals).toHaveLength(2);
    expect(created.intervals[0].id).not.toBe("orig_i1");
    expect(created.intervals[1].id).not.toBe("orig_i2");
    expect(created.intervals[0]).toMatchObject({
      name: "Plank",
      duration: 45,
      color: "#1ACC6C",
      sound: "whistle",
    });
  });

  it("saves cloned Timer under edited name without (Copy) suffix when user renamed it before choosing Save as New", async () => {
    const existing: Timer = {
      id: "timer_rename_clone",
      name: "Morning HIIT",
      rounds: 3,
      createdAt: 1700000000000,
      intervals: [
        { id: "orig_i1", name: "Burpees", duration: 30, color: "#1ACC6C" },
      ],
    };
    await AsyncStorage.setItem("@hiit_timers", JSON.stringify([existing]));

    const { getByTestId, getByText, getByDisplayValue, mockNavigation } =
      renderCreateTimerScreen({ timer: existing });

    fireEvent.changeText(getByDisplayValue("Morning HIIT"), "Evening HIIT");
    fireEvent.press(getByTestId("btn-save-timer"));

    await waitFor(() => {
      expect(getByText("Save as New")).toBeTruthy();
    });
    fireEvent.press(getByText("Save as New"));

    await waitFor(() => {
      expect(mockNavigation.popToTop).toHaveBeenCalledTimes(1);
    });

    const stored: Timer[] = JSON.parse(
      (await AsyncStorage.getItem("@hiit_timers")) || "[]"
    );
    expect(stored).toHaveLength(2);
    expect(stored[0].name).toBe("Morning HIIT");
    expect(stored[1].id).not.toBe("timer_rename_clone");
    expect(stored[1].name).toBe("Evening HIIT");
    expect(stored[1].intervals[0].id).not.toBe("orig_i1");
  });

  it("applies keyboard clearance on both iOS and Android while keeping Timer Name above the keyboard", () => {
    const originalOS = Platform.OS;
    const listeners: Record<string, ((e: any) => void)[]> = {};
    const addListenerSpy = jest
      .spyOn(Keyboard, "addListener")
      .mockImplementation((eventName: string, cb: (e: any) => void) => {
        listeners[eventName] = listeners[eventName] ?? [];
        listeners[eventName].push(cb);
        return {
          remove: jest.fn(() => {
            listeners[eventName] = (listeners[eventName] ?? []).filter(
              (fn) => fn !== cb
            );
          }),
        } as unknown as ReturnType<typeof Keyboard.addListener>;
      });

    try {
      Object.defineProperty(Platform, "OS", { configurable: true, value: "ios" });
      const iosView = renderCreateTimerScreen();
      const iosViewport = iosView.getByTestId("create-timer-keyboard-viewport");
      expect(within(iosViewport).getByTestId("bottom-docked-container")).toBeTruthy();
      expect(within(iosViewport).getByLabelText("Name")).toBeTruthy();
      expect(iosView.getByTestId("interval-list").props.keyboardDismissMode).toBe("none");

      act(() => {
        (listeners.keyboardWillShow ?? []).forEach((cb) =>
          cb({ endCoordinates: { height: 300, screenY: 544 } })
        );
      });
      expect(
        StyleSheet.flatten(
          iosView.getByTestId("create-timer-keyboard-viewport").props.style
        )
      ).toMatchObject({ paddingBottom: 300 });
      act(() => {
        (listeners.keyboardWillHide ?? []).forEach((cb) =>
          cb({ endCoordinates: { height: 0, screenY: 844 } })
        );
      });
      expect(
        StyleSheet.flatten(
          iosView.getByTestId("create-timer-keyboard-viewport").props.style
        ).paddingBottom ?? 0
      ).toBe(0);
      iosView.unmount();

      Object.defineProperty(Platform, "OS", {
        configurable: true,
        value: "android",
      });
      const androidView = renderCreateTimerScreen();
      const androidViewport = androidView.getByTestId(
        "create-timer-keyboard-viewport"
      );
      expect(
        within(androidViewport).getByTestId("bottom-docked-container")
      ).toBeTruthy();
      expect(within(androidViewport).getByLabelText("Name")).toBeTruthy();

      act(() => {
        (listeners.keyboardDidShow ?? []).forEach((cb) =>
          cb({ endCoordinates: { height: 280, screenY: 564 } })
        );
      });
      expect(
        StyleSheet.flatten(
          androidView.getByTestId("create-timer-keyboard-viewport").props.style
        )
      ).toMatchObject({ paddingBottom: 246 });
      act(() => {
        (listeners.keyboardDidHide ?? []).forEach((cb) =>
          cb({ endCoordinates: { height: 0, screenY: 844 } })
        );
      });
      expect(
        StyleSheet.flatten(
          androidView.getByTestId("create-timer-keyboard-viewport").props.style
        ).paddingBottom ?? 0
      ).toBe(0);
      androidView.unmount();
    } finally {
      Object.defineProperty(Platform, "OS", {
        configurable: true,
        value: originalOS,
      });
      addListenerSpy.mockRestore();
    }
  });

  describe("unsaved-changes back guard", () => {
    it("allows navigating back immediately without prompting when clean in create and edit modes", async () => {
      const createView = renderCreateTimerScreen();
      const createEvt = createView.emitBeforeRemove({ type: "GO_BACK" });
      expect(createEvt.preventDefault).not.toHaveBeenCalled();
      expect(createView.queryByText("Unsaved Changes")).toBeNull();
      createView.unmount();

      const existing: Timer = {
        id: "timer_clean_edit",
        name: "Steady State",
        rounds: 2,
        createdAt: 1700000000000,
        intervals: [{ id: "c1", name: "Work", duration: 30, color: "#1ACC6C" }],
      };
      const editView = renderCreateTimerScreen({ timer: existing });
      const editEvt = editView.emitBeforeRemove({ type: "POP" });
      expect(editEvt.preventDefault).not.toHaveBeenCalled();
      expect(editView.queryByText("Unsaved Changes")).toBeNull();
    });

    it("prompts with X, destructive Discard, and Save when dirty; X and backdrop stay with edits intact; Discard leaves without saving", async () => {
      const {
        getByPlaceholderText,
        getByText,
        getByTestId,
        getByLabelText,
        queryByText,
        mockNavigation,
        emitBeforeRemove,
      } = renderCreateTimerScreen();

      fireEvent.changeText(getByPlaceholderText("Morning Blast"), "Unsaved HIIT");

      const action = { type: "GO_BACK" };
      const evt = emitBeforeRemove(action);
      expect(evt.preventDefault).toHaveBeenCalledTimes(1);

      expect(getByText("Unsaved Changes")).toBeTruthy();
      expect(getByTestId("custom-alert-close-button")).toBeTruthy();
      const alertButtons = within(getByTestId("custom-alert-buttons"));
      const discardBtn = alertButtons.getByLabelText("Discard");
      expect(StyleSheet.flatten(discardBtn.props.style).backgroundColor).toBe(
        Colors.destructive
      );
      const saveBtn = alertButtons.getByLabelText("Save");
      expect(StyleSheet.flatten(saveBtn.props.style).backgroundColor).toBe(
        Colors.primary
      );

      // Tapping X closes alert and keeps edits intact
      fireEvent.press(getByTestId("custom-alert-close-button"));
      await waitFor(() => {
        expect(queryByText("Unsaved Changes")).toBeNull();
      });
      expect(mockNavigation.dispatch).not.toHaveBeenCalled();
      expect(getByPlaceholderText("Morning Blast").props.value).toBe("Unsaved HIIT");

      // Tapping backdrop also closes alert and stays on screen
      const evt2 = emitBeforeRemove(action);
      expect(evt2.preventDefault).toHaveBeenCalledTimes(1);
      fireEvent.press(getByTestId("custom-alert-backdrop"));
      await waitFor(() => {
        expect(queryByText("Unsaved Changes")).toBeNull();
      });
      expect(mockNavigation.dispatch).not.toHaveBeenCalled();

      // Tapping Discard exits without saving
      const evt3 = emitBeforeRemove(action);
      expect(evt3.preventDefault).toHaveBeenCalledTimes(1);
      fireEvent.press(getByText("Discard"));
      expect(mockNavigation.dispatch).toHaveBeenCalledWith(action);
      expect(await AsyncStorage.getItem("@hiit_timers")).toBeNull();
    });

    it("directly overwrites an existing timer and exits when tapping Save from the unsaved-changes alert", async () => {
      const existing: Timer = {
        id: "timer_direct_save",
        name: "Original Tabata",
        rounds: 4,
        createdAt: 1700000000000,
        intervals: [{ id: "ds1", name: "Work", duration: 20, color: "#1ACC6C" }],
      };
      await AsyncStorage.setItem("@hiit_timers", JSON.stringify([existing]));

      const {
        getByDisplayValue,
        getByText,
        queryByText,
        mockNavigation,
        emitBeforeRemove,
      } = renderCreateTimerScreen({ timer: existing });

      fireEvent.changeText(getByDisplayValue("Original Tabata"), "Updated Tabata");

      const action = { type: "GO_BACK" };
      const evt = emitBeforeRemove(action);
      expect(evt.preventDefault).toHaveBeenCalledTimes(1);

      fireEvent.press(getByText("Save"));

      await waitFor(() => {
        expect(mockNavigation.dispatch).toHaveBeenCalledWith(action);
      });
      expect(queryByText("Save Changes?")).toBeNull();

      const stored: Timer[] = JSON.parse(
        (await AsyncStorage.getItem("@hiit_timers")) || "[]"
      );
      expect(stored).toHaveLength(1);
      expect(stored[0].id).toBe("timer_direct_save");
      expect(stored[0].name).toBe("Updated Tabata");
    });

    it("dismisses unsaved alert, shows validation alert, and stays on screen when Save fails validation", async () => {
      const {
        getByTestId,
        getByText,
        queryByText,
        mockNavigation,
        emitBeforeRemove,
      } = renderCreateTimerScreen();

      // Make dirty by changing rounds while name remains empty
      fireEvent.press(getByTestId("btn-rounds-increment"));

      const action = { type: "GO_BACK" };
      const evt = emitBeforeRemove(action);
      expect(evt.preventDefault).toHaveBeenCalledTimes(1);

      fireEvent.press(getByText("Save"));

      await waitFor(() => {
        expect(queryByText("Unsaved Changes")).toBeNull();
        expect(getByText("Please enter a name for your timer.")).toBeTruthy();
      });
      expect(mockNavigation.dispatch).not.toHaveBeenCalled();
      expect(mockNavigation.popToTop).not.toHaveBeenCalled();
    });
  });

  describe("scroll shadows", () => {
    it("renders only the dynamic top ScrollShadow and never renders a bottom ScrollShadow in create mode", () => {
      const { getByTestId, queryByTestId } = renderCreateTimerScreen();

      expect(queryByTestId("timer-editor-header-shadow")).toBeNull();
      expect(queryByTestId("timer-editor-footer-shadow")).toBeNull();

      const list = getByTestId("interval-list");

      // At top with overflow below -> top shadow hidden, no bottom shadow
      fireEvent.scroll(list, {
        nativeEvent: {
          contentOffset: { x: 0, y: 0 },
          contentSize: { width: 375, height: 900 },
          layoutMeasurement: { width: 375, height: 400 },
        },
      });
      expect(queryByTestId("timer-editor-header-shadow")).toBeNull();
      expect(queryByTestId("timer-editor-footer-shadow")).toBeNull();

      // Scrolled mid-way -> top shadow visible, no bottom shadow
      fireEvent.scroll(list, {
        nativeEvent: {
          contentOffset: { x: 0, y: 120 },
          contentSize: { width: 375, height: 900 },
          layoutMeasurement: { width: 375, height: 400 },
        },
      });
      expect(getByTestId("timer-editor-header-shadow")).toBeTruthy();
      expect(queryByTestId("timer-editor-footer-shadow")).toBeNull();

      // Scrolled to bottom -> top shadow visible, no bottom shadow
      fireEvent.scroll(list, {
        nativeEvent: {
          contentOffset: { x: 0, y: 500 },
          contentSize: { width: 375, height: 900 },
          layoutMeasurement: { width: 375, height: 400 },
        },
      });
      expect(getByTestId("timer-editor-header-shadow")).toBeTruthy();
      expect(queryByTestId("timer-editor-footer-shadow")).toBeNull();
    });

    it("renders no bottom ScrollShadow while keeping top ScrollShadow in edit, import, and reorder modes", () => {
      const baseIntervals = [
        { id: "i1", name: "High Interval", duration: 30, color: "#1ACC6C" },
        { id: "i2", name: "Low Interval", duration: 15, color: "#3B82F6" },
      ];

      const scrollAndAssertNoBottomShadow = (
        getByTestId: (id: string) => any,
        queryByTestId: (id: string) => any
      ) => {
        const list = getByTestId("interval-list");
        fireEvent.scroll(list, {
          nativeEvent: {
            contentOffset: { x: 0, y: 0 },
            contentSize: { width: 375, height: 900 },
            layoutMeasurement: { width: 375, height: 400 },
          },
        });
        expect(queryByTestId("timer-editor-header-shadow")).toBeNull();
        expect(queryByTestId("timer-editor-footer-shadow")).toBeNull();

        fireEvent.scroll(list, {
          nativeEvent: {
            contentOffset: { x: 0, y: 120 },
            contentSize: { width: 375, height: 900 },
            layoutMeasurement: { width: 375, height: 400 },
          },
        });
        expect(getByTestId("timer-editor-header-shadow")).toBeTruthy();
        expect(queryByTestId("timer-editor-footer-shadow")).toBeNull();
      };

      // Edit mode
      const editScreen = renderCreateTimerScreen({
        timer: {
          id: "timer_edit_1",
          name: "Edit HIIT",
          rounds: 3,
          createdAt: 1700000000000,
          intervals: baseIntervals,
        },
      });
      scrollAndAssertNoBottomShadow(
        editScreen.getByTestId,
        editScreen.queryByTestId
      );
      editScreen.unmount();

      // Import mode (id starts with "ai_" and no createdAt)
      const importScreen = renderCreateTimerScreen({
        timer: {
          id: "ai_import_1",
          name: "Imported HIIT",
          rounds: 3,
          createdAt: 0,
          intervals: baseIntervals,
        },
      });
      scrollAndAssertNoBottomShadow(
        importScreen.getByTestId,
        importScreen.queryByTestId
      );
      importScreen.unmount();

      // Reorder mode
      const reorderScreen = renderCreateTimerScreen();
      fireEvent(reorderScreen.getByText("High Interval"), "longPress");
      expect(reorderScreen.getByText("Reorder Intervals")).toBeTruthy();
      scrollAndAssertNoBottomShadow(
        reorderScreen.getByTestId,
        reorderScreen.queryByTestId
      );
      reorderScreen.unmount();
    });
  });

  describe("Workout Color dropdown", () => {
    it("toggles the inline swatch tray, selects a color, collapses the tray, and persists color on save", async () => {
      const { getByTestId, queryByTestId, getByPlaceholderText } =
        renderCreateTimerScreen();

      expect(getByTestId("workout-color-trigger-none")).toBeTruthy();
      expect(queryByTestId("workout-color-tray")).toBeNull();

      fireEvent.press(getByTestId("workout-color-trigger"));
      expect(getByTestId("workout-color-tray")).toBeTruthy();

      fireEvent.press(getByTestId("workout-color-option-#3B82F6"));
      expect(queryByTestId("workout-color-tray")).toBeNull();
      expect(
        StyleSheet.flatten(
          getByTestId("workout-color-trigger-swatch").props.style
        ).backgroundColor
      ).toBe("#3B82F6");

      fireEvent.changeText(getByPlaceholderText("Morning Blast"), "Blue HIIT");
      fireEvent.press(getByTestId("btn-save-timer"));

      await waitFor(() => {
        expect(AsyncStorage.setItem).toHaveBeenCalled();
      });

      const savedCall = (AsyncStorage.setItem as jest.Mock).mock.calls.find(
        ([key]) => key === "@hiit_timers"
      );
      const savedTimers = JSON.parse(savedCall[1]);
      expect(savedTimers[0].name).toBe("Blue HIIT");
      expect(savedTimers[0].color).toBe("#3B82F6");
    });

    it("loads existing normalized color in edit mode, detects unsaved color changes, and includes color when starting directly", () => {
      const existingTimer: Timer = {
        id: "timer_color_1",
        name: "Purple Sprint",
        rounds: 2,
        color: "#8338ec",
        createdAt: 1700000000000,
        intervals: [
          { id: "i1", name: "Work", duration: 30, color: "#1ACC6C" },
        ],
      };

      const {
        getByTestId,
        mockNavigation,
        emitBeforeRemove,
      } = renderCreateTimerScreen({ timer: existingTimer });

      expect(
        StyleSheet.flatten(
          getByTestId("workout-color-trigger-swatch").props.style
        ).backgroundColor
      ).toBe("#8338EC");

      // Starting directly passes color on unsavedTimer
      fireEvent.press(getByTestId("btn-start-timer"));
      expect(mockNavigation.navigate).toHaveBeenCalledWith(
        "Timer",
        expect.objectContaining({
          timer: expect.objectContaining({
            name: "Purple Sprint",
            color: "#8338EC",
          }),
        })
      );

      // Selecting None triggers unsaved-changes guard
      fireEvent.press(getByTestId("workout-color-trigger"));
      fireEvent.press(getByTestId("workout-color-option-none"));
      expect(getByTestId("workout-color-trigger-none")).toBeTruthy();

      const evt = emitBeforeRemove({ type: "GO_BACK" });
      expect(evt.preventDefault).toHaveBeenCalledTimes(1);
    });

    it("omits color on save when None is selected and normalizes off-palette colors to None", async () => {
      const offPaletteTimer: Timer = {
        id: "timer_off_palette",
        name: "Legacy Timer",
        rounds: 2,
        color: "#123456",
        createdAt: 1700000000000,
        intervals: [
          { id: "i1", name: "Work", duration: 20, color: "#1ACC6C" },
        ],
      };

      const { getByTestId } = renderCreateTimerScreen({
        timer: offPaletteTimer,
      });

      expect(getByTestId("workout-color-trigger-none")).toBeTruthy();

      fireEvent.press(getByTestId("btn-save-timer"));

      await waitFor(() => {
        expect(AsyncStorage.setItem).toHaveBeenCalled();
      });

      const savedCall = (AsyncStorage.setItem as jest.Mock).mock.calls.find(
        ([key]) => key === "@hiit_timers"
      );
      const savedTimers = JSON.parse(savedCall[1]);
      expect(savedTimers[0].color).toBeUndefined();
    });
  });
});
