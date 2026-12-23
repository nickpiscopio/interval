import React from "react";
import { act, fireEvent, render, waitFor } from "@testing-library/react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Linking from "expo-linking";
import ReactNativeBlobUtil from "react-native-blob-util";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { logEvent as firebaseLogEvent } from "@react-native-firebase/analytics";
import {
  recordError as firebaseRecordError,
  setAttribute as firebaseSetAttribute,
} from "@react-native-firebase/crashlytics";
import Navigation from "../index";
import LinkingConfiguration from "../LinkingConfiguration";
import { AlertProvider } from "../../context/AlertContext";
import { ToastProvider } from "../../context/ToastContext";
import {
  encodeLiftingIntervalFile,
  encodeRoutineIntervalFile,
  encodeTimerIntervalFile,
} from "../../utils/timerSharing";
import { getLiftingWorkouts } from "../../services/liftingService";
import { getRoutines } from "../../services/routineService";
import { INTERVAL_COLORS } from "../../model/Interval";
import { LiftingWorkout } from "../../model/LiftingWorkout";
import { Routine } from "../../model/Routine";
import { Timer } from "../../model/Timer";

describe("Navigation Root Stack", () => {
  const originalDev = (global as any).__DEV__;

  beforeEach(async () => {
    await AsyncStorage.clear();
    await AsyncStorage.setItem("@legal_disclaimer_accepted", "true");
    jest.clearAllMocks();
    (ReactNativeBlobUtil.fs as any).__reset?.();
    (Linking.getInitialURL as jest.Mock).mockResolvedValue(null);
    (global as any).__DEV__ = false;
  });

  afterEach(() => {
    (global as any).__DEV__ = originalDev;
  });

  it("renders NavigationContainer, logs initial screen view, and tracks navigation transitions", async () => {
    const { getByText, getByTestId } = render(
      <GestureHandlerRootView style={{ flex: 1 }}>
        <AlertProvider>
          <Navigation />
        </AlertProvider>
      </GestureHandlerRootView>
    );

    await waitFor(() => {
      expect(getByText("Let's Workout! ⚡️")).toBeTruthy();
    }, { timeout: 3500 });

    expect(firebaseLogEvent).toHaveBeenCalledWith(
      expect.anything(),
      "screen_view",
      { screen_name: "Workouts", screen_class: "Workouts" }
    );
    expect(firebaseSetAttribute).toHaveBeenCalledWith(
      expect.anything(),
      "current_screen",
      "Workouts"
    );

    // Switch tab to Routines
    fireEvent.press(getByTestId("tab-routines"));
    expect(firebaseLogEvent).toHaveBeenCalledWith(
      expect.anything(),
      "screen_view",
      { screen_name: "Routines", screen_class: "Routines" }
    );
    expect(firebaseSetAttribute).toHaveBeenCalledWith(
      expect.anything(),
      "current_screen",
      "Routines"
    );

    // Switch tab to Analytics
    fireEvent.press(getByTestId("tab-analytics"));
    expect(firebaseLogEvent).toHaveBeenCalledWith(
      expect.anything(),
      "screen_view",
      { screen_name: "Analytics", screen_class: "Analytics" }
    );
    expect(firebaseSetAttribute).toHaveBeenCalledWith(
      expect.anything(),
      "current_screen",
      "Analytics"
    );

    // Switch tab to ExerciseLibrary
    fireEvent.press(getByTestId("tab-library"));
    expect(firebaseLogEvent).toHaveBeenCalledWith(
      expect.anything(),
      "screen_view",
      { screen_name: "ExerciseLibrary", screen_class: "ExerciseLibrary" }
    );
    expect(firebaseSetAttribute).toHaveBeenCalledWith(
      expect.anything(),
      "current_screen",
      "ExerciseLibrary"
    );

    // Switch back to Workouts and navigate to AddWorkoutChooser via '+' FAB
    fireEvent.press(getByTestId("tab-workouts"));
    fireEvent.press(getByTestId("btn-add-workout"));
    await waitFor(() => {
      expect(firebaseLogEvent).toHaveBeenCalledWith(
        expect.anything(),
        "screen_view",
        { screen_name: "AddWorkoutChooser", screen_class: "AddWorkoutChooser" }
      );
      expect(firebaseSetAttribute).toHaveBeenCalledWith(
        expect.anything(),
        "current_screen",
        "AddWorkoutChooser"
      );
    });
    fireEvent.press(getByTestId("header-back-button"));
    await waitFor(() => {
      expect(getByTestId("btn-achievements")).toBeTruthy();
    });

    // Navigate to Awards screen
    fireEvent.press(getByTestId("btn-achievements"));
    await waitFor(() => {
      expect(firebaseLogEvent).toHaveBeenCalledWith(
        expect.anything(),
        "screen_view",
        { screen_name: "Awards", screen_class: "Awards" }
      );
      expect(firebaseSetAttribute).toHaveBeenCalledWith(
        expect.anything(),
        "current_screen",
        "Awards"
      );
    });
  });

  it("delegates all import URIs to importService by filtering them out of LinkingConfiguration without a duplicate getStateFromPath parser", async () => {
    expect(LinkingConfiguration.getStateFromPath).toBeUndefined();

    // getInitialURL filters out file://, content://, and interval://import URLs
    (Linking.getInitialURL as jest.Mock).mockResolvedValueOnce(
      "file:///mock/cache/Workout.interval"
    );
    expect(await LinkingConfiguration.getInitialURL!()).toBeNull();

    (Linking.getInitialURL as jest.Mock).mockResolvedValueOnce(
      "content://com.whatsapp.provider.media/item/42"
    );
    expect(await LinkingConfiguration.getInitialURL!()).toBeNull();

    (Linking.getInitialURL as jest.Mock).mockResolvedValueOnce(
      "interval://import?timer=abc"
    );
    expect(await LinkingConfiguration.getInitialURL!()).toBeNull();

    // Non-import deep links are forwarded to React Navigation
    (Linking.getInitialURL as jest.Mock).mockResolvedValueOnce(
      "interval://selecttimer"
    );
    expect(await LinkingConfiguration.getInitialURL!()).toBe(
      "interval://selecttimer"
    );

    // subscribe filters out import URIs and forwards non-import URIs
    let capturedCallback: ((event: { url: string }) => void) | null = null;
    (Linking.addEventListener as jest.Mock).mockImplementationOnce(
      (_eventName, cb) => {
        capturedCallback = cb;
        return { remove: jest.fn() };
      }
    );
    const navListener = jest.fn();
    const unsubscribe = LinkingConfiguration.subscribe!(navListener);

    capturedCallback!({ url: "file:///mock/cache/Workout.interval" });
    capturedCallback!({ url: "interval://import?lifting=xyz" });
    capturedCallback!({ url: "interval://import?routine=xyz" });
    expect(navListener).not.toHaveBeenCalled();

    capturedCallback!({ url: "interval://selecttimer" });
    expect(navListener).toHaveBeenCalledWith("interval://selecttimer");

    unsubscribe?.();
  });

  it("auto-saves a cold-start .interval HIIT Timer file into Done mode above Root with toast and returns cleanly to Root on Done", async () => {
    const incomingTimer: Timer = {
      id: "ext_timer_1",
      name: "Sprint HIIT",
      rounds: 3,
      createdAt: 1700000000000,
      color: INTERVAL_COLORS.green,
      intervals: [
        { id: "i1", name: "Sprint", duration: 30, color: INTERVAL_COLORS.green },
        { id: "i2", name: "Rest", duration: 15, color: INTERVAL_COLORS.blue },
      ],
    };
    await ReactNativeBlobUtil.fs.writeFile(
      "/mock/cache/Sprint HIIT.interval",
      encodeTimerIntervalFile(incomingTimer),
      "utf8"
    );

    // Simulate a slow initial URL (>150ms) to prove React Navigation's 150ms timeout does not drop it
    (Linking.getInitialURL as jest.Mock).mockImplementation(
      () =>
        new Promise((resolve) =>
          setTimeout(() => resolve("file:///mock/cache/Sprint%20HIIT.interval"), 200)
        )
    );

    const { getByTestId, getByText, queryByTestId } = render(
      <GestureHandlerRootView style={{ flex: 1 }}>
        <AlertProvider>
          <ToastProvider>
            <Navigation />
          </ToastProvider>
        </AlertProvider>
      </GestureHandlerRootView>
    );

    await waitFor(
      () => {
        expect(getByTestId("btn-done-create-timer")).toBeTruthy();
      },
      { timeout: 4000 }
    );

    expect(queryByTestId("header-back-button")).toBeNull();
    expect(getByTestId("btn-timer-menu")).toBeTruthy();
    expect(getByText("Sprint HIIT saved.")).toBeTruthy();

    const savedTimers = JSON.parse((await AsyncStorage.getItem("@hiit_timers")) || "[]");
    expect(savedTimers.some((t: Timer) => t.name === "Sprint HIIT")).toBe(true);

    // Pressing Done returns cleanly to Root
    fireEvent.press(getByTestId("btn-done-create-timer"));
    await waitFor(
      () => {
        expect(getByText("Let's Workout! ⚡️")).toBeTruthy();
      },
      { timeout: 3500 }
    );
  });

  it("handles warm-start .interval Weight Lifting Workout re-import even when CreateLiftingWorkout is already open", async () => {
    let urlListener: ((event: { url: string }) => void) | null = null;
    (Linking.addEventListener as jest.Mock).mockImplementation((eventName, cb) => {
      if (eventName === "url") {
        urlListener = cb;
      }
      return { remove: jest.fn() };
    });

    const pushWorkout: LiftingWorkout = {
      id: "ext_lift_1",
      name: "Push Day",
      createdAt: 1700000000000,
      updatedAt: 1700000000000,
      exercises: [
        {
          id: "e1",
          name: "Bench Press",
          sets: [{ id: "s1", reps: 5, weightLbs: 185, resistanceType: "weight" }],
        },
      ],
    };
    const pullWorkout: LiftingWorkout = {
      id: "ext_lift_2",
      name: "Pull Day",
      createdAt: 1700000000000,
      updatedAt: 1700000000000,
      exercises: [
        {
          id: "e2",
          name: "Barbell Row",
          sets: [{ id: "s2", reps: 8, weightLbs: 155, resistanceType: "weight" }],
        },
      ],
    };

    await ReactNativeBlobUtil.fs.writeFile(
      "/mock/cache/Push Day.interval",
      encodeLiftingIntervalFile(pushWorkout),
      "utf8"
    );
    await ReactNativeBlobUtil.fs.writeFile(
      "content://com.whatsapp.provider.media/item/pull",
      encodeLiftingIntervalFile(pullWorkout),
      "utf8"
    );

    (Linking.getInitialURL as jest.Mock).mockResolvedValue(
      "file:///mock/cache/Push%20Day.interval"
    );

    const { getByTestId, getByText, queryByTestId } = render(
      <GestureHandlerRootView style={{ flex: 1 }}>
        <AlertProvider>
          <ToastProvider>
            <Navigation />
          </ToastProvider>
        </AlertProvider>
      </GestureHandlerRootView>
    );

    await waitFor(
      () => {
        expect(getByTestId("btn-done-create-lifting")).toBeTruthy();
        expect(getByText("Bench Press")).toBeTruthy();
      },
      { timeout: 3500 }
    );
    expect(queryByTestId("header-back-button")).toBeNull();
    expect(getByTestId("btn-lifting-menu")).toBeTruthy();

    // Warm-start re-import while CreateLiftingWorkout is already mounted
    expect(urlListener).not.toBeNull();
    await act(async () => {
      urlListener!({ url: "content://com.whatsapp.provider.media/item/pull" });
    });

    await waitFor(
      () => {
        expect(getByText("Barbell Row")).toBeTruthy();
        expect(getByText("Pull Day saved.")).toBeTruthy();
      },
      { timeout: 3500 }
    );

    const saved = await getLiftingWorkouts();
    expect(saved.map((w) => w.name)).toEqual(
      expect.arrayContaining(["Push Day", "Pull Day"])
    );
  });

  it("auto-saves a warm-start .interval Routine into CreateRoutine Done mode and shows a localized error alert on malformed payloads", async () => {
    let urlListener: ((event: { url: string }) => void) | null = null;
    (Linking.addEventListener as jest.Mock).mockImplementation((eventName, cb) => {
      if (eventName === "url") {
        urlListener = cb;
      }
      return { remove: jest.fn() };
    });

    const bundledTimer: Timer = {
      id: "bt_1",
      name: "Finisher HIIT",
      rounds: 2,
      createdAt: 1700000000000,
      intervals: [{ id: "i1", name: "Work", duration: 20, color: INTERVAL_COLORS.green }],
    };
    const bundledRoutine: Routine = {
      id: "br_1",
      name: "Weekend Split",
      createdAt: 1700000000000,
      headIndex: 0,
      slots: [{ slotId: "sl_1", workoutType: "timer", workoutId: "bt_1" }],
    };
    await ReactNativeBlobUtil.fs.writeFile(
      "/mock/cache/Weekend Split.interval",
      encodeRoutineIntervalFile(bundledRoutine, [bundledTimer], []),
      "utf8"
    );
    await ReactNativeBlobUtil.fs.writeFile(
      "/mock/cache/corrupt.interval",
      "{not-valid-json",
      "utf8"
    );

    const { getByTestId, getByText, queryByTestId } = render(
      <GestureHandlerRootView style={{ flex: 1 }}>
        <AlertProvider>
          <ToastProvider>
            <Navigation />
          </ToastProvider>
        </AlertProvider>
      </GestureHandlerRootView>
    );

    await waitFor(
      () => {
        expect(getByText("Let's Workout! ⚡️")).toBeTruthy();
      },
      { timeout: 3500 }
    );

    // 1. Malformed .interval file shows standardized error alert and stays on Root
    await act(async () => {
      urlListener!({ url: "file:///mock/cache/corrupt.interval" });
    });

    await waitFor(() => {
      expect(getByText("Unable to Import")).toBeTruthy();
      expect(
        getByText("This workout file or link is invalid, corrupted, or unsupported.")
      ).toBeTruthy();
    });
    expect(queryByTestId("btn-done-create-routine")).toBeNull();
    expect(firebaseRecordError).toHaveBeenCalled();
    fireEvent.press(getByText("OK"));

    // 2. Valid .interval Routine file auto-saves and opens CreateRoutine in Done mode
    await act(async () => {
      urlListener!({ url: "file:///mock/cache/Weekend%20Split.interval" });
    });

    await waitFor(
      () => {
        expect(getByTestId("btn-done-create-routine")).toBeTruthy();
        expect(getByText("Weekend Split saved.")).toBeTruthy();
      },
      { timeout: 3500 }
    );
    expect(queryByTestId("header-back-button")).toBeNull();
    expect(getByTestId("btn-routine-menu")).toBeTruthy();

    const savedRoutines = await getRoutines();
    expect(savedRoutines.some((r) => r.name === "Weekend Split")).toBe(true);
  });
});
