import React from "react";
import { render, fireEvent, waitFor, act, within } from "@testing-library/react-native";
import { ActivityIndicator, Share, StyleSheet } from "react-native";
import { useIsFocused } from "@react-navigation/native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { GestureHandlerRootView, State } from "react-native-gesture-handler";
import { fireGestureHandler, getByGestureTestId } from "react-native-gesture-handler/jest-utils";
import { logEvent as firebaseLogEvent } from "@react-native-firebase/analytics";
import { recordError as firebaseRecordError } from "@react-native-firebase/crashlytics";
import SelectTimerScreen from "../SelectTimerScreen";
import { AlertProvider } from "../../context/AlertContext";
import { DEFAULT_AI_TIMERS } from "../../constants/defaultTimers";
import { APP_STORE_LINK, PLAY_STORE_LINK } from "../../constants/storeLinks";
import Spacing, { RADIUS, SHADOWS, TOUCH_TARGET } from "../../constants/Spacing";
import Colors from "../../constants/Colors";
import FontSize from "../../constants/FontSize";
import { INTERVAL_COLOR_PALETTE } from "../../model/Interval";

function renderWithAlert(ui: React.ReactElement) {
  return render(
    <GestureHandlerRootView>
      <AlertProvider>{ui}</AlertProvider>
    </GestureHandlerRootView>
  );
}

describe("SelectTimerScreen", () => {
  beforeEach(async () => {
    await AsyncStorage.clear();
    await AsyncStorage.setItem("@hiit_has_agreed_legal_disclaimer", "true");
    jest.clearAllMocks();
  });

  it("seeds and displays default AI-generated timers without Day prefixes on initial launch", async () => {
    const mockNavigation: any = {
      navigate: jest.fn(),
    };

    const { getByText, queryByText } = renderWithAlert(
      <SelectTimerScreen navigation={mockNavigation} route={{} as any} />
    );

    await waitFor(() => {
      expect(getByText("Let's Workout! ⚡️")).toBeTruthy();
      expect(getByText("💥 Full Body Power Blast!")).toBeTruthy();
      expect(queryByText(/^Day\s+\d+:/i)).toBeNull();
    }, { timeout: 3500 });
  });

  it("navigates to AddWorkoutChooser when the consolidated '+' FAB on Workouts is pressed", async () => {
    const mockNavigation: any = {
      navigate: jest.fn(),
    };

    const { getByTestId, queryByTestId } = renderWithAlert(
      <SelectTimerScreen navigation={mockNavigation} route={{} as any} />
    );

    await waitFor(() => {
      expect(getByTestId("btn-add-workout")).toBeTruthy();
    }, { timeout: 3500 });

    expect(queryByTestId("btn-create-custom")).toBeNull();
    expect(queryByTestId("btn-generate-ai")).toBeNull();

    fireEvent.press(getByTestId("btn-add-workout"));
    expect(mockNavigation.navigate).toHaveBeenCalledWith("AddWorkoutChooser");
  });

  it("shows a direct '+' FAB on the Routines tab and hides FABs on Analytics and Exercise Library tabs", async () => {
    const mockNavigation: any = {
      navigate: jest.fn(),
    };

    const { getByTestId, getByText, queryByTestId } = renderWithAlert(
      <SelectTimerScreen navigation={mockNavigation} route={{} as any} />
    );

    await waitFor(() => {
      expect(getByTestId("btn-add-workout")).toBeTruthy();
    }, { timeout: 3500 });

    // Switch to Routines tab
    fireEvent.press(getByTestId("tab-routines"));
    expect(getByTestId("routines-empty-state")).toBeTruthy();
    expect(getByTestId("btn-add-routine")).toBeTruthy();
    expect(queryByTestId("btn-add-workout")).toBeNull();

    fireEvent.press(getByTestId("btn-add-routine"));
    expect(mockNavigation.navigate).toHaveBeenCalledWith("CreateRoutine");

    // Switch to Analytics tab: no FAB, and scroll clearance is 16px above Floating Navigation Bar
    fireEvent.press(getByTestId("tab-analytics"));
    await waitFor(() => {
      expect(getByTestId("analytics-tab-view")).toBeTruthy();
    });
    const analyticsScrollStyle = StyleSheet.flatten(
      getByTestId("analytics-tab-view").props.contentContainerStyle
    );
    // Mocked insets.bottom is 34 -> bottomDockOffset = Math.max(34, 12) + 64 = 98
    expect(analyticsScrollStyle.paddingBottom).toBe(98 + Spacing.md);
    expect(queryByTestId("btn-add-routine")).toBeNull();
    expect(queryByTestId("btn-add-workout")).toBeNull();

    // Switch to Exercise Library tab: no FAB
    fireEvent.press(getByTestId("tab-library"));
    expect(queryByTestId("btn-add-routine")).toBeNull();
    expect(queryByTestId("btn-add-workout")).toBeNull();
  });

  it("defaults initial launch tab to Routines when persisted routines exist and to Workouts otherwise", async () => {
    await AsyncStorage.setItem("@legal_disclaimer_accepted", "true");
    await AsyncStorage.setItem(
      "@interval_routines",
      JSON.stringify([{ id: "r1", name: "Push Pull Legs", slots: [] }])
    );

    const { getByText, getByTestId, unmount } = renderWithAlert(
      <SelectTimerScreen navigation={{ navigate: jest.fn() } as any} route={{} as any} />
    );

    await waitFor(() => {
      expect(getByText("Routines")).toBeTruthy();
      expect(getByTestId("routines-list")).toBeTruthy();
      expect(getByTestId("routine-card-r1")).toBeTruthy();
      expect(getByTestId("btn-add-routine")).toBeTruthy();
    }, { timeout: 3500 });

    unmount();

    // Malformed JSON falls back safely to Workouts
    await AsyncStorage.setItem("@interval_routines", "{not-valid-json");
    const { getByText: getByText2, getByTestId: getByTestId2 } = renderWithAlert(
      <SelectTimerScreen navigation={{ navigate: jest.fn() } as any} route={{} as any} />
    );

    await waitFor(() => {
      expect(getByText2("Let's Workout! ⚡️")).toBeTruthy();
      expect(getByText2("Choose or generate a workout to start")).toBeTruthy();
      expect(getByTestId2("btn-add-workout")).toBeTruthy();
    }, { timeout: 3500 });
  });

  it("navigates to Timer workout runner when play button is pressed on a card", async () => {
    const mockNavigation: any = {
      navigate: jest.fn(),
    };

    const { getAllByText, getByTestId } = renderWithAlert(
      <SelectTimerScreen navigation={mockNavigation} route={{} as any} />
    );

    await waitFor(() => {
      expect(getAllByText("play").length).toBeGreaterThan(0);
    }, { timeout: 3500 });

    const playBtn = getByTestId(`btn-play-timer-${DEFAULT_AI_TIMERS[0].id}`);
    expect(playBtn.props.style).toEqual(
      expect.objectContaining({
        width: TOUCH_TARGET.icon,
        height: TOUCH_TARGET.icon,
        borderRadius: RADIUS.md,
      })
    );

    const playButtons = getAllByText("play");
    expect(playButtons[0].props.size).toBe(20);
    fireEvent.press(playButtons[0]);

    expect(mockNavigation.navigate).toHaveBeenCalledWith(
      "Timer",
      expect.objectContaining({
        timer: expect.any(Object),
      })
    );
  });

  it("navigates to Awards screen when trophy icon is pressed", async () => {
    const mockNavigation: any = {
      navigate: jest.fn(),
    };

    const { getByText } = renderWithAlert(
      <SelectTimerScreen navigation={mockNavigation} route={{} as any} />
    );

    await waitFor(() => {
      expect(getByText("trophy")).toBeTruthy();
    }, { timeout: 3500 });

    const trophyBtn = getByText("trophy");
    fireEvent.press(trophyBtn);

    expect(mockNavigation.navigate).toHaveBeenCalledWith("Awards");
  });

  it("navigates to CreateTimer in edit mode when a timer card is tapped", async () => {
    const mockNavigation: any = {
      navigate: jest.fn(),
    };

    const { getByText } = renderWithAlert(
      <SelectTimerScreen navigation={mockNavigation} route={{} as any} />
    );

    await waitFor(() => {
      expect(getByText(DEFAULT_AI_TIMERS[0].name)).toBeTruthy();
    }, { timeout: 3500 });

    const card = getByText(DEFAULT_AI_TIMERS[0].name);
    fireEvent.press(card);

    expect(mockNavigation.navigate).toHaveBeenCalledWith(
      "CreateTimer",
      expect.objectContaining({
        timer: expect.objectContaining({
          name: DEFAULT_AI_TIMERS[0].name,
        }),
      })
    );
  });

  it("loads existing customized timers from AsyncStorage and handles drag handle press", async () => {
    const existingTimers = [
      {
        id: "timer-custom-1",
        name: "Quick Tabata",
        rounds: 1,
        createdAt: 12345678,
        intervals: [
          { id: "i1", name: "Sprint", duration: 20, color: "#10B981" },
        ],
      },
    ];
    await AsyncStorage.setItem("@hiit_initialized", "true");
    await AsyncStorage.setItem("@hiit_timers", JSON.stringify(existingTimers));

    const { getByText, getByTestId, getAllByTestId } = renderWithAlert(
      <SelectTimerScreen navigation={{} as any} route={{} as any} />
    );

    await waitFor(() => {
      expect(getByText("Quick Tabata")).toBeTruthy();
      expect(getByText("20s")).toBeTruthy();
    }, { timeout: 3500 });

    // Long press to enter selection and enter reorder mode
    const card = getByTestId("timer-card-timer-custom-1");
    fireEvent(card, "longPress");

    const reorderBtn = getByTestId("btn-header-reorder");
    fireEvent.press(reorderBtn);

    const dragHandles = getAllByTestId("icon-drag-indicator");
    fireEvent(dragHandles[0], "pressIn");

    // Exit reorder mode and auto-clear selection mode
    fireEvent.press(getByTestId("btn-header-done-reorder"));

    // Test list scroll event
    const list = getByText("Quick Tabata");
    fireEvent.scroll(list, {
      nativeEvent: {
        contentOffset: { y: 150 },
        contentSize: { height: 1000, width: 375 },
        layoutMeasurement: { height: 600, width: 375 },
      },
    });
  });

  it("switches to Exercise Library tab and starts quick routine or custom timer", async () => {
    const mockNavigation: any = {
      navigate: jest.fn(),
    };

    const { getByTestId, getByText, getAllByText } = renderWithAlert(
      <SelectTimerScreen navigation={mockNavigation} route={{} as any} />
    );

    // Switch to Exercise Library tab
    const libraryTab = getByTestId("tab-library");
    fireEvent.press(libraryTab);

    await waitFor(() => {
      expect(getByText("Exercise Library")).toBeTruthy();
      expect(getByText("Tibialis Raises")).toBeTruthy();
    }, { timeout: 3500 });

    // Press an exercise card to open details
    const tibialisCard = getByText("Tibialis Raises");
    fireEvent.press(tibialisCard);

    // Start Quick Timer
    expect(getByText("Start Quick Timer")).toBeTruthy();
    const quickRoutineBtn = getByText("Start Quick Timer");
    fireEvent.press(quickRoutineBtn);

    await waitFor(() => {
      expect(mockNavigation.navigate).toHaveBeenCalledWith(
        "Timer",
        expect.objectContaining({
          timer: expect.objectContaining({
            id: "quick_tibialis_raises",
            name: "Tibialis Raises",
            rounds: 3,
          }),
        })
      );
    }, { timeout: 3500 });

    // Repeat Quick Timer for the same exercise to verify deterministic ID
    fireEvent.press(tibialisCard);
    fireEvent.press(getByText("Start Quick Timer"));

    await waitFor(() => {
      const timerCalls = mockNavigation.navigate.mock.calls.filter(
        ([route]: [string]) => route === "Timer"
      );
      expect(timerCalls).toHaveLength(2);
      expect(timerCalls[0][1].timer.id).toBe("quick_tibialis_raises");
      expect(timerCalls[1][1].timer.id).toBe("quick_tibialis_raises");
      for (const interval of timerCalls[0][1].timer.intervals) {
        expect(INTERVAL_COLOR_PALETTE).toContain(interval.color);
      }
      expect(timerCalls[0][1].timer.intervals.map((i: any) => i.color)).toEqual([
        "#3B82F6",
        "#10B981",
        "#3B82F6",
      ]);
    }, { timeout: 3500 });

    // Open exercise and tap Custom Timer
    fireEvent.press(tibialisCard);
    const customTimerBtn = getByText("Custom Timer");
    fireEvent.press(customTimerBtn);

    await waitFor(() => {
      expect(mockNavigation.navigate).toHaveBeenCalledWith(
        "CreateTimer",
        expect.objectContaining({
          timer: expect.objectContaining({
            name: "Tibialis Raises Timer",
          }),
        })
      );
      const createCalls = mockNavigation.navigate.mock.calls.filter(
        ([route]: [string]) => route === "CreateTimer"
      );
      for (const interval of createCalls[0][1].timer.intervals) {
        expect(INTERVAL_COLOR_PALETTE).toContain(interval.color);
      }
      expect(createCalls[0][1].timer.intervals.map((i: any) => i.color)).toEqual([
        "#10B981",
        "#3B82F6",
      ]);
    }, { timeout: 3500 });

    // Open exercise and tap Custom Lifting Workout
    fireEvent.press(tibialisCard);
    const customLiftingBtn = getByText("Custom Lifting Workout");
    fireEvent.press(customLiftingBtn);

    await waitFor(() => {
      expect(mockNavigation.navigate).toHaveBeenCalledWith(
        "CreateLiftingWorkout",
        expect.objectContaining({
          workout: expect.objectContaining({
            name: "Tibialis Raises Workout",
            createdAt: 0,
            updatedAt: 0,
            exercises: [
              expect.objectContaining({
                exerciseId: "tibialis_raises",
                name: "Tibialis Raises",
                sets: [
                  expect.objectContaining({
                    reps: 10,
                    weightLbs: 0,
                    resistanceType: "weight",
                  }),
                  expect.objectContaining({
                    reps: 10,
                    weightLbs: 0,
                    resistanceType: "weight",
                  }),
                  expect.objectContaining({
                    reps: 10,
                    weightLbs: 0,
                    resistanceType: "weight",
                  }),
                ],
              }),
            ],
          }),
        })
      );
    }, { timeout: 3500 });

    // Switch back to Workouts tab
    const workoutsTab = getByTestId("tab-workouts");
    fireEvent.press(workoutsTab);

    expect(getByText("Let's Workout! ⚡️")).toBeTruthy();
  });

  it("displays legal agreement gate on first launch and saves acceptance with date", async () => {
    await AsyncStorage.removeItem("@legal_disclaimer_accepted");
    await AsyncStorage.removeItem("@legal_disclaimer_accepted_date");

    const { getByTestId, getByText } = renderWithAlert(
      <SelectTimerScreen navigation={{} as any} route={{} as any} />
    );

    await waitFor(() => {
      expect(getByText("Legal & Medical Disclaimer")).toBeTruthy();
    }, { timeout: 3500 });

    const agreeBtn = getByTestId("legal-agree-button");
    fireEvent.press(agreeBtn);

    await waitFor(async () => {
      const accepted = await AsyncStorage.getItem("@legal_disclaimer_accepted");
      const acceptedDate = await AsyncStorage.getItem("@legal_disclaimer_accepted_date");
      expect(accepted).toBe("true");
      expect(acceptedDate).toBeTruthy();
    }, { timeout: 3500 });
  });

  it("opens settings from root header, toggles lbs/kg preference, and opens legal disclaimer review with agreed date", async () => {
    await AsyncStorage.setItem("@legal_disclaimer_accepted", "true");
    await AsyncStorage.setItem("@legal_disclaimer_accepted_date", "Aug 27, 2026");

    const { getByTestId, getByText } = renderWithAlert(
      <SelectTimerScreen navigation={{} as any} route={{} as any} />
    );

    await waitFor(() => {
      expect(getByTestId("settings-header-btn")).toBeTruthy();
    }, { timeout: 3500 });

    fireEvent.press(getByTestId("settings-header-btn"));

    expect(getByText("Settings")).toBeTruthy();
    expect(getByTestId("settings-unit-lbs").props.accessibilityState).toEqual({
      selected: true,
    });
    expect(
      within(getByTestId("settings-legal-row")).getByText("Agreed on Aug 27, 2026")
    ).toBeTruthy();

    // Toggle unit to kg and verify persistence
    fireEvent.press(getByTestId("settings-unit-kg"));

    await waitFor(async () => {
      expect(getByTestId("settings-unit-kg").props.accessibilityState).toEqual({
        selected: true,
      });
      const savedPrefs = await AsyncStorage.getItem("@interval_user_preferences");
      expect(JSON.parse(savedPrefs!)).toMatchObject({ weightUnit: "kg" });
    });

    // Open Legal & Medical Disclaimer review from Settings
    fireEvent.press(getByTestId("settings-legal-row"));

    expect(getByText("Legal & Medical Disclaimer")).toBeTruthy();
    expect(getByText("Agreed on Aug 27, 2026")).toBeTruthy();
    expect(getByTestId("legal-modal-close-btn")).toBeTruthy();

    fireEvent.press(getByTestId("legal-modal-close-btn"));
  });

  it("enters selection mode on card long press and reveals contextual header actions", async () => {
    const { getByTestId, getByText, queryByTestId } = renderWithAlert(
      <SelectTimerScreen navigation={{} as any} route={{} as any} />
    );

    await waitFor(() => {
      expect(getByText(DEFAULT_AI_TIMERS[0].name)).toBeTruthy();
    }, { timeout: 3500 });

    const firstCard = getByTestId(`timer-card-${DEFAULT_AI_TIMERS[0].id}`);
    fireEvent(firstCard, "longPress");

    expect(getByText("1 Selected")).toBeTruthy();
    expect(getByTestId("btn-close-selection")).toBeTruthy();
    expect(getByTestId("btn-header-share")).toBeTruthy();
    expect(getByTestId("btn-header-reorder")).toBeTruthy();
    expect(getByTestId("btn-header-delete")).toBeTruthy();

    // Dismiss selection mode
    fireEvent.press(getByTestId("btn-close-selection"));
    expect(queryByTestId("btn-close-selection")).toBeNull();
    expect(getByText("Let's Workout! ⚡️")).toBeTruthy();
  });

  it("toggles reorder mode and exits via Done button", async () => {
    const { getByTestId, getByText, queryByTestId } = renderWithAlert(
      <SelectTimerScreen navigation={{} as any} route={{} as any} />
    );

    await waitFor(() => {
      expect(getByText(DEFAULT_AI_TIMERS[0].name)).toBeTruthy();
    }, { timeout: 3500 });

    const firstCard = getByTestId(`timer-card-${DEFAULT_AI_TIMERS[0].id}`);
    fireEvent(firstCard, "longPress");

    const reorderBtn = getByTestId("btn-header-reorder");
    fireEvent.press(reorderBtn);

    expect(getByText("Rearrange Workouts")).toBeTruthy();
    expect(getByTestId("btn-header-done-reorder")).toBeTruthy();

    fireEvent.press(getByTestId("btn-header-done-reorder"));
    expect(queryByTestId("btn-header-done-reorder")).toBeNull();
  });

  it("reorders timers via the shared ReorderableList and persists the updated order to storage", async () => {
    const customTimers = [
      {
        id: "timer-a",
        name: "Alpha HIIT",
        rounds: 2,
        createdAt: 1000,
        intervals: [{ id: "a1", name: "Work", duration: 30, color: "#3B82F6" }],
      },
      {
        id: "timer-b",
        name: "Beta Tabata",
        rounds: 3,
        createdAt: 2000,
        intervals: [{ id: "b1", name: "Sprint", duration: 20, color: "#10B981" }],
      },
      {
        id: "timer-c",
        name: "Gamma Core",
        rounds: 4,
        createdAt: 3000,
        intervals: [{ id: "c1", name: "Plank", duration: 45, color: "#F59E0B" }],
      },
    ];
    await AsyncStorage.setItem("@legal_disclaimer_accepted", "true");
    await AsyncStorage.setItem("@hiit_initialized", "true");
    await AsyncStorage.setItem("@hiit_timers", JSON.stringify(customTimers));

    const { getByTestId, getByText, getAllByTestId } = renderWithAlert(
      <SelectTimerScreen navigation={{} as any} route={{} as any} />
    );

    await waitFor(() => {
      expect(getByText("Alpha HIIT")).toBeTruthy();
      expect(getByText("Gamma Core")).toBeTruthy();
    }, { timeout: 3500 });

    // Enter selection mode then reorder mode
    fireEvent(getByTestId("timer-card-timer-a"), "longPress");
    fireEvent.press(getByTestId("btn-header-reorder"));

    // Measure row layouts in ReorderableList
    for (let i = 0; i < customTimers.length; i++) {
      fireEvent(getByTestId(`reorderable-item-${i}`), "layout", {
        nativeEvent: { layout: { x: 0, y: i * 90, width: 343, height: 80 } },
      });
    }

    // Drag first timer (Alpha HIIT) down past Beta and Gamma to the end
    const dragHandles = getAllByTestId("icon-drag-indicator");
    fireEvent(dragHandles[0], "pressIn");

    act(() => {
      fireGestureHandler(getByGestureTestId("timer-reorderable-list-pan"), [
        { state: State.BEGAN, translationY: 0 },
        { state: State.ACTIVE, translationY: 0 },
        { translationY: 200 },
        { state: State.END, translationY: 200 },
      ]);
    });

    await waitFor(async () => {
      const storedRaw = await AsyncStorage.getItem("@hiit_timers");
      const stored = JSON.parse(storedRaw || "[]");
      expect(stored.map((timer: { id: string }) => timer.id)).toEqual([
        "timer-b",
        "timer-c",
        "timer-a",
      ]);
    });

    // Exit reorder mode and verify updated order remains rendered
    fireEvent.press(getByTestId("btn-header-done-reorder"));
    expect(getByText("Let's Workout! ⚡️")).toBeTruthy();
    expect(getByText("Beta Tabata")).toBeTruthy();
  });

  it("aligns the contextual reorder header Done button and bold label optically", async () => {
    await AsyncStorage.setItem("@legal_disclaimer_accepted", "true");

    const { getByTestId, getByText } = renderWithAlert(
      <SelectTimerScreen navigation={{} as any} route={{} as any} />
    );

    await waitFor(() => {
      expect(getByText(DEFAULT_AI_TIMERS[0].name)).toBeTruthy();
    }, { timeout: 3500 });

    fireEvent(getByTestId(`timer-card-${DEFAULT_AI_TIMERS[0].id}`), "longPress");
    fireEvent.press(getByTestId("btn-header-reorder"));

    const doneButton = getByTestId("btn-header-done-reorder");
    expect(StyleSheet.flatten(doneButton.props.style)).toEqual(
      expect.objectContaining({
        marginTop: 1,
        justifyContent: "center",
        alignItems: "center",
      })
    );

    const doneLabel = getByText("Done");
    expect(StyleSheet.flatten(doneLabel.props.style)).toEqual(
      expect.objectContaining({
        fontSize: FontSize.sm,
        lineHeight: FontSize.lineHeight.sm,
        fontFamily: "Poppins-Bold",
        includeFontPadding: false,
      })
    );
  });

  it("shares selected timer from contextual header with localized title, placeholder-free message, no iOS placeholder URL, and no duplicate url prop", async () => {
    const customTimer = {
      id: "timer-share-1",
      name: "Morning Mobility",
      rounds: 1,
      createdAt: 1700000000000,
      isAiGenerated: false,
      intervals: [
        {
          id: "i1",
          name: "Tibialis Raises",
          duration: 45,
          color: "#10B981",
          sound: "beep_2",
          exerciseId: "tibialis_raises",
        },
        {
          id: "i2",
          name: "Rest",
          duration: 15,
          color: "#3B82F6",
          sound: "none",
        },
      ],
    };
    await AsyncStorage.setItem("@hiit_initialized", "true");
    await AsyncStorage.setItem("@hiit_timers", JSON.stringify([customTimer]));
    const shareSpy = jest.spyOn(Share, "share").mockResolvedValueOnce({
      action: Share.sharedAction,
      activityType: "com.apple.UIKit.activity.PostToTwitter",
    });

    const { getByTestId, getByText } = renderWithAlert(
      <SelectTimerScreen navigation={{} as any} route={{} as any} />
    );

    await waitFor(() => {
      expect(getByText("Morning Mobility")).toBeTruthy();
    }, { timeout: 3500 });

    const firstCard = getByTestId("timer-card-timer-share-1");
    fireEvent(firstCard, "longPress");

    const headerShareBtn = getByTestId("btn-header-share");
    fireEvent.press(headerShareBtn);

    await waitFor(() => {
      expect(shareSpy).toHaveBeenCalledTimes(1);
    });

    const sharePayload = shareSpy.mock.calls[0][0] as Record<string, unknown>;
    expect(sharePayload.title).toBe("Share Timer: Morning Mobility");
    expect(sharePayload.url).toBe("file:///mock/cache/Morning%20Mobility.interval");
    expect(typeof sharePayload.message).toBe("string");

    const message = sharePayload.message as string;
    expect(message).toContain("Morning Mobility");
    expect(message).toContain("1 round");
    expect(message).toContain("1m");
    expect(message).toContain(APP_STORE_LINK);
    expect(message).toContain(PLAY_STORE_LINK);
    expect(message.indexOf(APP_STORE_LINK)).toBeLessThan(
      message.indexOf(PLAY_STORE_LINK)
    );
    expect(message).not.toContain("interval://");
    expect(message).toContain(".interval");
    expect(message).not.toContain("[missing");
  });

  it("records a non-fatal Crashlytics error and displays a localized error alert when sharing a timer fails", async () => {
    const originalDev = (global as any).__DEV__;
    (global as any).__DEV__ = false;
    const shareError = new Error("Native share sheet failed");
    const shareSpy = jest.spyOn(Share, "share").mockRejectedValueOnce(shareError);

    try {
      const { getByTestId, getByText } = renderWithAlert(
        <SelectTimerScreen navigation={{} as any} route={{} as any} />
      );

      await waitFor(() => {
        expect(getByText(DEFAULT_AI_TIMERS[0].name)).toBeTruthy();
      }, { timeout: 3500 });

      fireEvent(getByTestId(`timer-card-${DEFAULT_AI_TIMERS[0].id}`), "longPress");
      fireEvent.press(getByTestId("btn-header-share"));

      await waitFor(() => {
        expect(getByText("Unable to Share")).toBeTruthy();
        expect(
          getByText("Something went wrong while preparing the workout file. Please try again.")
        ).toBeTruthy();
      });

      expect(firebaseRecordError).toHaveBeenCalledWith(
        expect.anything(),
        shareError,
        "share.timer"
      );
    } finally {
      (global as any).__DEV__ = originalDev;
      shareSpy.mockRestore();
    }
  });

  it("deletes selected timer via header delete action", async () => {
    const { getByTestId, getByText, queryByText } = renderWithAlert(
      <SelectTimerScreen navigation={{} as any} route={{} as any} />
    );

    await waitFor(() => {
      expect(getByText(DEFAULT_AI_TIMERS[0].name)).toBeTruthy();
    }, { timeout: 3500 });

    const firstTimerName = DEFAULT_AI_TIMERS[0].name;
    const firstCard = getByTestId(`timer-card-${DEFAULT_AI_TIMERS[0].id}`);
    fireEvent(firstCard, "longPress");

    const headerDeleteBtn = getByTestId("btn-header-delete");
    fireEvent.press(headerDeleteBtn);

    // CustomAlertModal confirm delete button
    await waitFor(() => {
      expect(getByText("Delete Workouts")).toBeTruthy();
      expect(
        getByText("Are you sure you want to delete the selected workout(s)?")
      ).toBeTruthy();
      expect(getByText("Delete")).toBeTruthy();
    });

    fireEvent.press(getByText("Delete"));

    await waitFor(() => {
      expect(queryByText(firstTimerName)).toBeNull();
    });
  });

  it("emits timer_shared only on completed share and timer_deleted on delete", async () => {
    const originalDev = (global as any).__DEV__;
    (global as any).__DEV__ = false;

    try {
      const shareSpy = jest
        .spyOn(Share, "share")
        .mockResolvedValueOnce({ action: Share.dismissedAction })
        .mockResolvedValueOnce({
          action: Share.sharedAction,
          activityType: "com.apple.UIKit.activity.CopyToPasteboard",
        });

      const { getByTestId, getByText } = renderWithAlert(
        <SelectTimerScreen navigation={{} as any} route={{} as any} />
      );

      await waitFor(() => {
        expect(getByText(DEFAULT_AI_TIMERS[0].name)).toBeTruthy();
      }, { timeout: 3500 });

      const firstCard = getByTestId(`timer-card-${DEFAULT_AI_TIMERS[0].id}`);
      fireEvent(firstCard, "longPress");

      // Dismissed share must not emit timer_shared
      fireEvent.press(getByTestId("btn-header-share"));
      await waitFor(() => {
        expect(shareSpy).toHaveBeenCalledTimes(1);
      });
      expect(firebaseLogEvent).not.toHaveBeenCalledWith(
        expect.anything(),
        "timer_shared",
        expect.anything()
      );

      // Completed share emits timer_shared
      fireEvent.press(getByTestId("btn-header-share"));
      await waitFor(() => {
        expect(firebaseLogEvent).toHaveBeenCalledWith(
          expect.anything(),
          "timer_shared",
          { method: "file", count: 1 }
        );
      });

      // Delete emits timer_deleted
      fireEvent.press(getByTestId("btn-header-delete"));
      await waitFor(() => {
        expect(getByText("Delete")).toBeTruthy();
      });
      fireEvent.press(getByText("Delete"));
      await waitFor(() => {
        expect(firebaseLogEvent).toHaveBeenCalledWith(
          expect.anything(),
          "timer_deleted",
          { count: 1 }
        );
      });

      shareSpy.mockRestore();
    } finally {
      (global as any).__DEV__ = originalDev;
    }
  });

  it("records Crashlytics non-fatal error when loading timers from storage fails", async () => {
    const originalDev = (global as any).__DEV__;
    (global as any).__DEV__ = false;
    const warnSpy = jest.spyOn(console, "warn").mockImplementation(() => {});
    const storageError = new Error("disk error");
    (AsyncStorage.getItem as jest.Mock).mockRejectedValueOnce(storageError);

    try {
      renderWithAlert(
        <SelectTimerScreen navigation={{} as any} route={{} as any} />
      );

      await waitFor(() => {
        expect(firebaseRecordError).toHaveBeenCalledWith(
          expect.anything(),
          storageError,
          "storage.loadTimers"
        );
      }, { timeout: 3500 });
    } finally {
      (global as any).__DEV__ = originalDev;
      warnSpy.mockRestore();
    }
  });

  it("centers the empty-timers state between the measured header height and Floating Navigation Bar", async () => {
    await AsyncStorage.setItem("@legal_disclaimer_accepted", "true");
    await AsyncStorage.setItem("@hiit_initialized", "true");
    await AsyncStorage.setItem("@hiit_timers", JSON.stringify([]));

    const { getByText, getByTestId } = renderWithAlert(
      <SelectTimerScreen navigation={{} as any} route={{} as any} />
    );

    await waitFor(() => {
      expect(getByText("No Workouts Yet")).toBeTruthy();
      expect(
        getByText("Create your first workout or browse the exercise library to start.")
      ).toBeTruthy();
    }, { timeout: 3500 });

    const emptyContainer = getByTestId("empty-timers-state");
    expect(StyleSheet.flatten(emptyContainer.props.style)).toEqual(
      expect.objectContaining({
        flex: 1,
        alignItems: "center",
        justifyContent: "center",
        paddingTop: 120,
        paddingBottom: 98,
      })
    );

    const header = getByTestId("select-timer-header");
    fireEvent(header, "layout", {
      nativeEvent: { layout: { height: 156 } },
    });

    expect(StyleSheet.flatten(getByTestId("empty-timers-state").props.style)).toEqual(
      expect.objectContaining({
        paddingTop: 156,
        paddingBottom: 98,
      })
    );
  });

  it("balances empty-timers bottom padding against the minimum Floating Navigation Bar offset when bottom inset is zero", async () => {
    const safeAreaContext = require("react-native-safe-area-context");
    const insetsSpy = jest.spyOn(safeAreaContext, "useSafeAreaInsets").mockReturnValue({
      top: 20,
      bottom: 0,
      left: 0,
      right: 0,
    });
    await AsyncStorage.setItem("@legal_disclaimer_accepted", "true");
    await AsyncStorage.setItem("@hiit_initialized", "true");
    await AsyncStorage.setItem("@hiit_timers", JSON.stringify([]));

    try {
      const { getByTestId } = renderWithAlert(
        <SelectTimerScreen navigation={{} as any} route={{} as any} />
      );

      await waitFor(() => {
        expect(getByTestId("empty-timers-state")).toBeTruthy();
      }, { timeout: 3500 });

      expect(StyleSheet.flatten(getByTestId("empty-timers-state").props.style)).toEqual(
        expect.objectContaining({
          paddingTop: 120,
          paddingBottom: 76,
        })
      );
    } finally {
      insetsSpy.mockRestore();
    }
  });

  it("renders an icon-only sparkles badge with accessibility label and no 'AI' text on generated timers", async () => {
    await AsyncStorage.setItem("@legal_disclaimer_accepted", "true");

    const { getByTestId, queryByText, getAllByLabelText } = renderWithAlert(
      <SelectTimerScreen navigation={{} as any} route={{} as any} />
    );

    const firstAiTimer = DEFAULT_AI_TIMERS.find((timer) => timer.isAiGenerated)!;
    expect(firstAiTimer).toBeTruthy();

    await waitFor(() => {
      expect(getByTestId(`ai-badge-${firstAiTimer.id}`)).toBeTruthy();
    }, { timeout: 3500 });

    const aiBadge = getByTestId(`ai-badge-${firstAiTimer.id}`);
    expect(aiBadge.props.accessibilityLabel).toBe("Generated Timer");
    expect(getAllByLabelText("Generated Timer").length).toBeGreaterThan(0);
    expect(queryByText("AI")).toBeNull();

    const badgeStyle = StyleSheet.flatten(aiBadge.props.style);
    expect(badgeStyle).toEqual(
      expect.objectContaining({
        backgroundColor: "#ECFDF5",
        borderColor: "#A7F3D0",
        borderRadius: RADIUS.sm,
        alignSelf: "stretch",
        justifyContent: "center",
      })
    );

    const sparklesIcon = within(aiBadge).getByTestId("icon-sparkles");
    expect(StyleSheet.flatten(sparklesIcon.props.style)).toEqual(
      expect.objectContaining({
        transform: [{ translateY: 1 }],
      })
    );
  });

  it("renders a centered four-tab Floating Navigation Bar with separated outer shadow, transparent inactive tabs, custom barbell+timer icon, and consolidated '+' FAB", async () => {
    await AsyncStorage.setItem("@legal_disclaimer_accepted", "true");

    const { getByTestId } = renderWithAlert(
      <SelectTimerScreen navigation={{} as any} route={{} as any} />
    );

    await waitFor(() => {
      expect(getByTestId("floating-tab-bar")).toBeTruthy();
      expect(getByTestId("btn-add-workout")).toBeTruthy();
    }, { timeout: 3500 });

    const wrapper = getByTestId("floating-tab-bar-wrapper");
    expect(wrapper.props.pointerEvents).toBe("box-none");
    expect(StyleSheet.flatten(wrapper.props.style)).toEqual(
      expect.objectContaining({
        position: "absolute",
        left: 0,
        right: 0,
        alignItems: "center",
      })
    );

    const floatingTabBarStyle = StyleSheet.flatten(
      getByTestId("floating-tab-bar").props.style
    );
    expect(floatingTabBarStyle).toEqual(
      expect.objectContaining({
        borderRadius: RADIUS.md,
        backgroundColor: Colors.surface.card,
        elevation: SHADOWS.floating.elevation,
        shadowOpacity: SHADOWS.floating.shadowOpacity,
      })
    );

    const surfaceStyle = StyleSheet.flatten(
      getByTestId("floating-tab-bar-surface").props.style
    );
    expect(surfaceStyle).toEqual(
      expect.objectContaining({
        borderRadius: RADIUS.md,
        padding: 4,
        overflow: "hidden",
        borderWidth: 1,
        borderColor: Colors.borderDefault,
      })
    );

    const tabIds = ["tab-routines", "tab-workouts", "tab-analytics", "tab-library"];
    for (const id of tabIds) {
      const tabStyle = StyleSheet.flatten(getByTestId(id).props.style);
      expect(tabStyle).toEqual(
        expect.objectContaining({
          borderRadius: 12,
          backgroundColor: "transparent",
        })
      );
      expect(tabStyle.elevation).toBeUndefined();
      expect(tabStyle.shadowOpacity).toBeUndefined();
    }

    // Active Workouts tab renders filled custom barbell+timer SVG icon; others render outline icons
    expect(within(getByTestId("tab-workouts")).getByTestId("workouts-tab-icon-filled")).toBeTruthy();
    expect(within(getByTestId("tab-routines")).getByTestId("icon-time-outline").props.color).toBe(
      Colors.textScale.secondary
    );
    expect(within(getByTestId("tab-analytics")).getByTestId("icon-stats-chart-outline").props.color).toBe(
      Colors.textScale.secondary
    );
    expect(within(getByTestId("tab-library")).getByTestId("icon-book-outline").props.color).toBe(
      Colors.textScale.secondary
    );

    const addFabStyle = StyleSheet.flatten(
      getByTestId("btn-add-workout").props.style
    );
    expect(addFabStyle).toEqual(
      expect.objectContaining({
        width: 56,
        height: 56,
        borderRadius: RADIUS.md,
        backgroundColor: Colors.primary,
        shadowColor: "#000000",
        shadowOpacity: 0.15,
        shadowRadius: 8,
        elevation: 6,
      })
    );
  });

  it("slides the 4-slot Reanimated active indicator pill horizontally across Routines, Workouts, Analytics, and Exercise Library", async () => {
    await AsyncStorage.setItem("@legal_disclaimer_accepted", "true");

    const { getByTestId } = renderWithAlert(
      <SelectTimerScreen navigation={{} as any} route={{} as any} />
    );

    const track = getByTestId("floating-tab-bar-track");
    fireEvent(track, "layout", {
      nativeEvent: { layout: { x: 0, y: 0, width: 280, height: 44 } },
    });

    // Default tab is Workouts (slot index 1 -> translateX: 70)
    const initialIndicatorStyle = StyleSheet.flatten(
      getByTestId("floating-tab-indicator").props.style
    );
    expect(initialIndicatorStyle).toEqual(
      expect.objectContaining({
        width: 70,
        borderRadius: 12,
        backgroundColor: Colors.surface.tintActive,
        transform: [{ translateX: 70 }],
      })
    );

    // Slot 0: Routines
    fireEvent.press(getByTestId("tab-routines"));
    expect(
      StyleSheet.flatten(getByTestId("floating-tab-indicator").props.style)
    ).toEqual(
      expect.objectContaining({
        width: 70,
        transform: [{ translateX: 0 }],
      })
    );
    expect(within(getByTestId("tab-routines")).getByTestId("icon-time").props.color).toBe(
      Colors.primary
    );
    expect(within(getByTestId("tab-workouts")).getByTestId("workouts-tab-icon-outline")).toBeTruthy();

    // Slot 2: Analytics
    fireEvent.press(getByTestId("tab-analytics"));
    expect(
      StyleSheet.flatten(getByTestId("floating-tab-indicator").props.style)
    ).toEqual(
      expect.objectContaining({
        width: 70,
        transform: [{ translateX: 140 }],
      })
    );
    expect(within(getByTestId("tab-analytics")).getByTestId("icon-stats-chart").props.color).toBe(
      Colors.primary
    );

    // Slot 3: Exercise Library
    fireEvent.press(getByTestId("tab-library"));
    expect(
      StyleSheet.flatten(getByTestId("floating-tab-indicator").props.style)
    ).toEqual(
      expect.objectContaining({
        width: 70,
        transform: [{ translateX: 210 }],
      })
    );
    expect(within(getByTestId("tab-library")).getByTestId("icon-book").props.color).toBe(
      Colors.primary
    );

    // Back to Slot 1: Workouts
    fireEvent.press(getByTestId("tab-workouts"));
    expect(
      StyleSheet.flatten(getByTestId("floating-tab-indicator").props.style)
    ).toEqual(
      expect.objectContaining({
        width: 70,
        transform: [{ translateX: 70 }],
      })
    );
  });

  it("exposes accessible root tabs, screen header, action button roles, and localized gesture hints", async () => {
    await AsyncStorage.setItem("@legal_disclaimer_accepted", "true");
    await AsyncStorage.setItem("@hiit_initialized", "true");
    await AsyncStorage.setItem(
      "@hiit_timers",
      JSON.stringify([
        {
          id: "t-a11y",
          name: "Morning HIIT",
          rounds: 2,
          intervals: [{ id: "i1", name: "Work", duration: 30, color: "#1ACC6C" }],
        },
      ])
    );

    const { getByRole, getAllByRole, getByTestId, findByTestId } = renderWithAlert(
      <SelectTimerScreen navigation={{ navigate: jest.fn() } as any} route={{} as any} />
    );

    const card = await findByTestId("timer-card-t-a11y", {}, { timeout: 3500 });
    expect(getByRole("header")).toBeTruthy();

    const tabs = getAllByRole("tab");
    expect(tabs).toHaveLength(4);
    expect(getByTestId("tab-workouts").props.accessibilityState).toEqual({
      selected: true,
    });
    expect(getByTestId("tab-routines").props.accessibilityState).toEqual({
      selected: false,
    });

    fireEvent.press(getByTestId("tab-routines"));
    expect(getByTestId("tab-routines").props.accessibilityState).toEqual({
      selected: true,
    });
    expect(getByTestId("tab-workouts").props.accessibilityState).toEqual({
      selected: false,
    });

    fireEvent.press(getByTestId("tab-workouts"));
    const remountedCard = getByTestId("timer-card-t-a11y");
    expect(getByTestId("settings-header-btn").props.accessibilityRole).toBe("button");
    expect(getByTestId("btn-achievements").props.accessibilityRole).toBe("button");
    expect(getByTestId("btn-add-workout").props.accessibilityRole).toBe("button");
    expect(getByTestId("btn-play-timer-t-a11y").props.accessibilityRole).toBe("button");

    expect(remountedCard.props.accessibilityRole).toBe("button");
    expect(remountedCard.props.accessibilityHint).toBe(
      "Long press to select multiple workouts"
    );

    // Enter selection -> reorder mode and verify drag handle hint
    fireEvent(remountedCard, "longPress");
    expect(getByTestId("btn-close-selection").props.accessibilityRole).toBe("button");
    expect(getByTestId("btn-header-reorder").props.accessibilityRole).toBe("button");
    expect(getByTestId("btn-header-delete").props.accessibilityRole).toBe("button");

    fireEvent.press(getByTestId("btn-header-reorder"));
    const dragHandle = getByTestId("drag-handle-t-a11y");
    expect(dragHandle.props.accessibilityRole).toBe("button");
    expect(dragHandle.props.accessibilityHint).toBe(
      "Press and drag to change order"
    );
    expect(getByTestId("btn-header-done-reorder").props.accessibilityRole).toBe(
      "button"
    );
  });

  it("stays on the Routines tab showing empty state without loading spinner when refocusing after the last routine is deleted", async () => {
    const mockUseIsFocused = useIsFocused as jest.Mock;
    mockUseIsFocused.mockReturnValue(true);

    try {
      await AsyncStorage.setItem("@legal_disclaimer_accepted", "true");
      await AsyncStorage.setItem("@hiit_initialized", "true");
      await AsyncStorage.setItem("@hiit_timers", JSON.stringify([]));
      await AsyncStorage.setItem(
        "@interval_routines",
        JSON.stringify([
          { id: "r_last", name: "Solo Split", createdAt: 1000, headIndex: 0, slots: [] },
        ])
      );

      const mockNavigation: any = { navigate: jest.fn() };
      const { getByTestId, rerender, UNSAFE_queryByType } = renderWithAlert(
        <SelectTimerScreen navigation={mockNavigation} route={{} as any} />
      );

      await waitFor(
        () => {
          expect(getByTestId("routine-card-r_last")).toBeTruthy();
        },
        { timeout: 3500 }
      );
      // Allow initial 1500ms load floor to finish so hasLoadedRef.current is true
      await act(async () => {
        await new Promise((resolve) => setTimeout(resolve, 1600));
      });
      expect(getByTestId("tab-routines").props.accessibilityState).toEqual({
        selected: true,
      });

      // Simulate navigating to CreateRoutine and deleting the last remaining routine
      mockUseIsFocused.mockReturnValue(false);
      rerender(
        <GestureHandlerRootView>
          <AlertProvider>
            <SelectTimerScreen navigation={mockNavigation} route={{} as any} />
          </AlertProvider>
        </GestureHandlerRootView>
      );

      await AsyncStorage.setItem("@interval_routines", JSON.stringify([]));

      // Simulate popToTop returning focus to the existing Root screen
      mockUseIsFocused.mockReturnValue(true);
      rerender(
        <GestureHandlerRootView>
          <AlertProvider>
            <SelectTimerScreen navigation={mockNavigation} route={{} as any} />
          </AlertProvider>
        </GestureHandlerRootView>
      );

      expect(UNSAFE_queryByType(ActivityIndicator)).toBeNull();
      await waitFor(() => {
        expect(getByTestId("routines-empty-state")).toBeTruthy();
      });
      expect(getByTestId("tab-routines").props.accessibilityState).toEqual({
        selected: true,
      });
      expect(getByTestId("tab-workouts").props.accessibilityState).toEqual({
        selected: false,
      });
    } finally {
      mockUseIsFocused.mockReturnValue(true);
    }
  });

  it("stays on the Workouts tab without loading spinner when refocusing after saving a newly generated lifting workout", async () => {
    const mockUseIsFocused = useIsFocused as jest.Mock;
    mockUseIsFocused.mockReturnValue(true);

    try {
      await AsyncStorage.setItem("@legal_disclaimer_accepted", "true");
      await AsyncStorage.setItem("@hiit_initialized", "true");
      await AsyncStorage.setItem("@hiit_timers", JSON.stringify([]));
      await AsyncStorage.setItem(
        "@interval_routines",
        JSON.stringify([
          { id: "r_existing", name: "Existing Split", createdAt: 1000, headIndex: 0, slots: [] },
        ])
      );

      const mockNavigation: any = { navigate: jest.fn() };
      const { getByTestId, getByText, rerender, UNSAFE_queryByType } = renderWithAlert(
        <SelectTimerScreen navigation={mockNavigation} route={{} as any} />
      );

      await waitFor(
        () => {
          expect(getByTestId("routine-card-r_existing")).toBeTruthy();
        },
        { timeout: 3500 }
      );

      // User switches to the Workouts tab before creating an AI lifting workout
      fireEvent.press(getByTestId("tab-workouts"));
      await waitFor(
        () => {
          expect(getByTestId("empty-timers-state")).toBeTruthy();
        },
        { timeout: 3500 }
      );
      expect(getByTestId("tab-workouts").props.accessibilityState).toEqual({
        selected: true,
      });

      // Simulate navigating away to AddWorkoutChooser -> GenerateLiftingWorkout
      mockUseIsFocused.mockReturnValue(false);
      rerender(
        <GestureHandlerRootView>
          <AlertProvider>
            <SelectTimerScreen navigation={mockNavigation} route={{} as any} />
          </AlertProvider>
        </GestureHandlerRootView>
      );

      await AsyncStorage.setItem(
        "@interval_lifting_workouts",
        JSON.stringify([
          {
            id: "lift_ai_1",
            name: "Bicep Bandit Banquet",
            isAiGenerated: true,
            createdAt: 2000,
            updatedAt: 2000,
            exercises: [
              {
                id: "ex1",
                name: "Bench Press",
                usedBand: false,
                sets: [{ id: "s1", reps: 8, weightLbs: 135 }],
              },
            ],
          },
        ])
      );

      // Simulate popToTop returning focus to the existing Root screen
      mockUseIsFocused.mockReturnValue(true);
      rerender(
        <GestureHandlerRootView>
          <AlertProvider>
            <SelectTimerScreen navigation={mockNavigation} route={{} as any} />
          </AlertProvider>
        </GestureHandlerRootView>
      );

      expect(UNSAFE_queryByType(ActivityIndicator)).toBeNull();
      await waitFor(() => {
        expect(getByText("Bicep Bandit Banquet")).toBeTruthy();
      });
      expect(getByTestId("tab-workouts").props.accessibilityState).toEqual({
        selected: true,
      });
      expect(getByTestId("tab-routines").props.accessibilityState).toEqual({
        selected: false,
      });
    } finally {
      mockUseIsFocused.mockReturnValue(true);
    }
  });

  it("uses 16px root header bottom padding, anchors the top scroll shadow to measured headerHeight, and keeps headerHeight + 8px list top padding on Routines and Workouts", async () => {
    await AsyncStorage.setItem("@legal_disclaimer_accepted", "true");
    await AsyncStorage.setItem("@hiit_initialized", "true");
    await AsyncStorage.setItem(
      "@hiit_timers",
      JSON.stringify([
        {
          id: "t-scroll",
          name: "Scroll Padding HIIT",
          rounds: 3,
          intervals: [{ id: "i1", name: "Work", duration: 30, color: "#1ACC6C" }],
        },
      ])
    );
    await AsyncStorage.setItem(
      "@interval_routines",
      JSON.stringify([
        {
          id: "r-scroll",
          name: "Scroll Padding Routine",
          createdAt: 1000,
          headIndex: 0,
          slots: [],
        },
      ])
    );

    const { getByTestId, queryByTestId } = renderWithAlert(
      <SelectTimerScreen navigation={{ navigate: jest.fn() } as any} route={{} as any} />
    );

    // Defaults to Routines tab when routines exist
    await waitFor(
      () => {
        expect(getByTestId("routines-list")).toBeTruthy();
      },
      { timeout: 3500 }
    );

    const header = getByTestId("select-timer-header");
    expect(StyleSheet.flatten(header.props.style)).toEqual(
      expect.objectContaining({
        paddingBottom: 16,
      })
    );

    // Simulate measured header height including 16px bottom padding
    fireEvent(header, "layout", {
      nativeEvent: { layout: { height: 144 } },
    });

    const routinesListStyle = StyleSheet.flatten(
      getByTestId("routines-list").props.contentContainerStyle
    );
    expect(routinesListStyle.paddingTop).toBe(152);
    expect(queryByTestId("root-header-scroll-shadow")).toBeNull();

    // Scroll Routines list -> shadow appears anchored at measured headerHeight (144)
    fireEvent.scroll(getByTestId("routines-list"), {
      nativeEvent: {
        contentOffset: { x: 0, y: 24 },
        contentSize: { width: 390, height: 1200 },
        layoutMeasurement: { width: 390, height: 600 },
      },
    });
    expect(
      StyleSheet.flatten(getByTestId("root-header-scroll-shadow").props.style)
    ).toEqual(
      expect.objectContaining({
        top: 144,
      })
    );

    // Scroll back to top -> shadow hides
    fireEvent.scroll(getByTestId("routines-list"), {
      nativeEvent: {
        contentOffset: { x: 0, y: 0 },
        contentSize: { width: 390, height: 1200 },
        layoutMeasurement: { width: 390, height: 600 },
      },
    });
    expect(queryByTestId("root-header-scroll-shadow")).toBeNull();

    // Switch to Workouts tab -> shared header padding, list top padding, and scroll shadow anchor remain consistent
    fireEvent.press(getByTestId("tab-workouts"));
    await waitFor(
      () => {
        expect(getByTestId("timer-reorderable-list")).toBeTruthy();
      },
      { timeout: 3500 }
    );

    expect(
      StyleSheet.flatten(getByTestId("select-timer-header").props.style)
    ).toEqual(
      expect.objectContaining({
        paddingBottom: 16,
      })
    );

    const workoutsListStyle = StyleSheet.flatten(
      getByTestId("timer-reorderable-list").props.contentContainerStyle
    );
    expect(workoutsListStyle.paddingTop).toBe(152);
    expect(queryByTestId("root-header-scroll-shadow")).toBeNull();

    fireEvent.scroll(getByTestId("timer-reorderable-list"), {
      nativeEvent: {
        contentOffset: { x: 0, y: 30 },
        contentSize: { width: 390, height: 1200 },
        layoutMeasurement: { width: 390, height: 600 },
      },
    });
    expect(
      StyleSheet.flatten(getByTestId("root-header-scroll-shadow").props.style)
    ).toEqual(
      expect.objectContaining({
        top: 144,
      })
    );
  });
});


