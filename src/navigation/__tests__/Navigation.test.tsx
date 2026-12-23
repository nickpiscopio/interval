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
import { encodeBase64 } from "../../utils/base64";
import {
  buildLiftingWorkoutShareDeepLink,
  buildRoutineShareDeepLink,
  buildTimerShareDeepLink,
  DecodedSharedRoutine,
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

  it("emits timer_imported when decoding a valid shared timer link and records non-fatal on malformed payload", () => {
    const warnSpy = jest.spyOn(console, "warn").mockImplementation(() => {});
    const parseTimer = (LinkingConfiguration.config as any).screens.CreateTimer.parse.timer;

    const encoded = encodeBase64(
      JSON.stringify({
        name: "Private Custom Name",
        rounds: 3,
        intervals: [
          { id: "1", name: "Work", duration: 30, color: "#10B981" },
          { id: "2", name: "Rest", duration: 15, color: "#3B82F6" },
        ],
      })
    );

    const parsed = parseTimer(encoded);
    expect(parsed).toBeDefined();
    expect(firebaseLogEvent).toHaveBeenCalledWith(
      expect.anything(),
      "timer_imported",
      {
        interval_count: 2,
        rounds: 3,
        total_seconds: 135,
      }
    );

    const malformed = parseTimer("not-valid-json-base64!!!");
    expect(malformed).toBeUndefined();
    expect(firebaseRecordError).toHaveBeenCalledWith(
      expect.anything(),
      expect.any(Error),
      "deepLink.parseSharedTimer"
    );

    warnSpy.mockRestore();
  });

  it("parses canonical ?timer= and legacy ?data= and ?t= deep links with URL-encoded Base64, ai_shared_ IDs, and full interval metadata", () => {
    const sourceTimer: Timer = {
      id: "timer_orig_1",
      name: "HIIT >>>???~~~+++///",
      rounds: 4,
      createdAt: 1700000000000,
      isAiGenerated: true,
      intervals: [
        {
          id: "int_a",
          name: "Pushups",
          duration: 45,
          color: INTERVAL_COLORS.green,
          sound: "whistle",
          exerciseId: "pushups",
        },
        {
          id: "int_b",
          name: "Rest",
          duration: 15,
          color: INTERVAL_COLORS.blue,
          sound: "none",
        },
      ],
    };

    const deepLink = buildTimerShareDeepLink(sourceTimer);
    const encodedParam = deepLink.slice("interval://import?timer=".length);
    const rawBase64 = decodeURIComponent(encodedParam);
    expect(rawBase64).toMatch(/\+/);
    expect(rawBase64).toMatch(/\//);
    expect(rawBase64).toMatch(/=/);

    const getStateFromPath = LinkingConfiguration.getStateFromPath;
    expect(getStateFromPath).toBeDefined();

    // 1. Canonical ?timer= with URL-encoded Base64
    const timerState = getStateFromPath!(
      `import?timer=${encodedParam}`,
      LinkingConfiguration.config as any
    );
    const timerRoute = timerState?.routes?.[0];
    expect(timerRoute?.name).toBe("CreateTimer");
    const parsedFromTimer = (timerRoute?.params as any)?.timer as Timer | undefined;
    expect(parsedFromTimer).toBeDefined();
    expect(parsedFromTimer?.id.startsWith("ai_shared_")).toBe(true);
    expect(parsedFromTimer?.createdAt).toBe(0);
    expect(parsedFromTimer?.name).toBe(sourceTimer.name);
    expect(parsedFromTimer?.rounds).toBe(4);
    expect(parsedFromTimer?.isAiGenerated).toBe(true);
    expect(parsedFromTimer?.intervals).toHaveLength(2);
    expect(parsedFromTimer?.intervals[0]).toMatchObject({
      name: "Pushups",
      duration: 45,
      color: INTERVAL_COLORS.green,
      sound: "whistle",
      exerciseId: "pushups",
    });
    expect(parsedFromTimer?.intervals[0].id).toBeTruthy();
    expect(parsedFromTimer?.intervals[1]).toMatchObject({
      name: "Rest",
      duration: 15,
      color: INTERVAL_COLORS.blue,
      sound: "none",
    });
    expect(parsedFromTimer?.intervals[1].id).toBeTruthy();

    // 2. Legacy ?data= with raw unencoded Base64 containing +, /, =
    const dataState = getStateFromPath!(
      `import?data=${rawBase64}`,
      LinkingConfiguration.config as any
    );
    const parsedFromData = (dataState?.routes?.[0]?.params as any)?.timer as Timer | undefined;
    expect(parsedFromData?.name).toBe(sourceTimer.name);
    expect(parsedFromData?.id.startsWith("ai_shared_")).toBe(true);
    expect(parsedFromData?.intervals[0].exerciseId).toBe("pushups");

    // 3. Legacy ?t= with URL-encoded Base64
    const tState = getStateFromPath!(
      `import?t=${encodedParam}`,
      LinkingConfiguration.config as any
    );
    const parsedFromT = (tState?.routes?.[0]?.params as any)?.timer as Timer | undefined;
    expect(parsedFromT?.name).toBe(sourceTimer.name);
    expect(parsedFromT?.id.startsWith("ai_shared_")).toBe(true);
    expect(parsedFromT?.intervals[0].sound).toBe("whistle");

    // 4. Direct parse config supports timer, data, and t
    const parseConfig = (LinkingConfiguration.config as any).screens.CreateTimer.parse;
    expect(parseConfig.timer(encodedParam)?.id.startsWith("ai_shared_")).toBe(true);
    expect(parseConfig.data(encodedParam)?.id.startsWith("ai_shared_")).toBe(true);
    expect(parseConfig.t(encodedParam)?.id.startsWith("ai_shared_")).toBe(true);
  });

  it("routes import?lifting=... to CreateLiftingWorkout in import preview mode and records non-fatal on malformed payload", () => {
    const warnSpy = jest.spyOn(console, "warn").mockImplementation(() => {});
    const sourceLifting: LiftingWorkout = {
      id: "lift_orig_99",
      name: "Leg Day Power",
      createdAt: 1700000000000,
      updatedAt: 1700000000000,
      exercises: [
        {
          id: "lex_1",
          name: "Back Squat",
          sets: [
            { id: "set_1", reps: 5, weightLbs: 225, resistanceType: "weight" },
            { id: "set_2", reps: 5, weightLbs: 245, resistanceType: "weight" },
          ],
        },
      ],
    };

    const deepLink = buildLiftingWorkoutShareDeepLink(sourceLifting);
    const encodedParam = deepLink.slice("interval://import?lifting=".length);

    const state = LinkingConfiguration.getStateFromPath!(
      `import?lifting=${encodedParam}`,
      LinkingConfiguration.config as any
    );
    const route = state?.routes?.[0];
    expect(route?.name).toBe("CreateLiftingWorkout");
    const params = route?.params as { workout?: LiftingWorkout; isImportPreview?: boolean };
    expect(params.isImportPreview).toBe(true);
    expect(params.workout).toBeDefined();
    expect(params.workout?.name).toBe("Leg Day Power");
    expect(params.workout?.id).not.toBe(sourceLifting.id);
    expect(params.workout?.exercises).toHaveLength(1);
    expect(firebaseLogEvent).toHaveBeenCalledWith(
      expect.anything(),
      "lifting_workout_imported",
      { exercise_count: 1, total_sets: 2 }
    );

    // Malformed lifting payload
    const badState = LinkingConfiguration.getStateFromPath!(
      "import?lifting=!!!not-valid!!!",
      LinkingConfiguration.config as any
    );
    expect((badState?.routes?.[0]?.params as any)?.workout).toBeUndefined();
    expect(firebaseRecordError).toHaveBeenCalledWith(
      expect.anything(),
      expect.any(Error),
      "deepLink.parseSharedLiftingWorkout"
    );
    warnSpy.mockRestore();
  });

  it("routes import?routine=... to CreateRoutine with decoded bundled workouts and records non-fatal on malformed payload", () => {
    const warnSpy = jest.spyOn(console, "warn").mockImplementation(() => {});
    const sourceTimer: Timer = {
      id: "timer_r_1",
      name: "Finisher HIIT",
      rounds: 3,
      createdAt: 1700000000000,
      intervals: [
        { id: "i1", name: "Work", duration: 30, color: INTERVAL_COLORS.green },
      ],
    };
    const sourceLifting: LiftingWorkout = {
      id: "lift_r_1",
      name: "Pull Day",
      createdAt: 1700000000000,
      updatedAt: 1700000000000,
      exercises: [
        {
          id: "e1",
          name: "Barbell Row",
          sets: [{ id: "s1", reps: 8, weightLbs: 155, resistanceType: "weight" }],
        },
      ],
    };
    const sourceRoutine: Routine = {
      id: "rt_orig_1",
      name: "Push Pull HIIT",
      createdAt: 1700000000000,
      headIndex: 1,
      slots: [
        { slotId: "sl_1", workoutType: "lifting", workoutId: "lift_r_1" },
        { slotId: "sl_2", workoutType: "timer", workoutId: "timer_r_1" },
      ],
    };

    const deepLink = buildRoutineShareDeepLink(
      sourceRoutine,
      [sourceTimer],
      [sourceLifting]
    );
    const encodedParam = deepLink.slice("interval://import?routine=".length);

    const state = LinkingConfiguration.getStateFromPath!(
      `import?routine=${encodedParam}`,
      LinkingConfiguration.config as any
    );
    const route = state?.routes?.[0];
    expect(route?.name).toBe("CreateRoutine");
    const params = route?.params as { importedRoutine?: DecodedSharedRoutine };
    expect(params.importedRoutine).toBeDefined();
    expect(params.importedRoutine?.name).toBe("Push Pull HIIT");
    expect(params.importedRoutine?.slots).toHaveLength(2);
    expect(params.importedRoutine?.bundledTimers).toHaveLength(1);
    expect(params.importedRoutine?.bundledLiftingWorkouts).toHaveLength(1);
    expect(firebaseLogEvent).toHaveBeenCalledWith(
      expect.anything(),
      "routine_imported",
      { slot_count: 2, timer_count: 1, lifting_count: 1 }
    );

    // Malformed routine payload
    const badState = LinkingConfiguration.getStateFromPath!(
      "import?routine=!!!not-valid!!!",
      LinkingConfiguration.config as any
    );
    expect((badState?.routes?.[0]?.params as any)?.importedRoutine).toBeUndefined();
    expect(firebaseRecordError).toHaveBeenCalledWith(
      expect.anything(),
      expect.any(Error),
      "deepLink.parseSharedRoutine"
    );
    warnSpy.mockRestore();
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
