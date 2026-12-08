import React from "react";
import { fireEvent, render, waitFor } from "@testing-library/react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { logEvent as firebaseLogEvent } from "@react-native-firebase/analytics";
import {
  recordError as firebaseRecordError,
  setAttribute as firebaseSetAttribute,
} from "@react-native-firebase/crashlytics";
import Navigation from "../index";
import LinkingConfiguration from "../LinkingConfiguration";
import { AlertProvider } from "../../context/AlertContext";
import { encodeBase64 } from "../../utils/base64";
import {
  buildLiftingWorkoutShareDeepLink,
  buildRoutineShareDeepLink,
  buildTimerShareDeepLink,
  DecodedSharedRoutine,
} from "../../utils/timerSharing";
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
});
