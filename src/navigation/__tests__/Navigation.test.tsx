import React from "react";
import { act, fireEvent, render, waitFor } from "@testing-library/react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Linking from "expo-linking";
import {
  GestureHandlerRootView,
  PanGestureHandler,
} from "react-native-gesture-handler";
import { logEvent as firebaseLogEvent } from "@react-native-firebase/analytics";
import {
  recordError as firebaseRecordError,
  setAttribute as firebaseSetAttribute,
} from "@react-native-firebase/crashlytics";
import Navigation from "../index";
import LinkingConfiguration, {
  classifyDeepLinkUrl,
} from "../LinkingConfiguration";
import { SHARE_BASE_URL } from "../../constants/shareLinks";
import { AlertProvider } from "../../context/AlertContext";
import { ToastProvider } from "../../context/ToastContext";
import {
  buildLiftingWorkoutShareLink,
  buildRoutineShareLink,
  buildTimerShareLink,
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

  it("removes NotFound catch-all from LinkingConfiguration and only forwards known in-app routes while filtering Share Links, bare root URLs, and unrecognized paths", async () => {
    expect(LinkingConfiguration.getStateFromPath).toBeUndefined();
    const screens = LinkingConfiguration.config?.screens as Record<string, unknown>;
    expect(screens.Timer).toBeUndefined();
    expect(screens.Modal).toBeUndefined();
    expect(screens.NotFound).toBeUndefined();
    expect(screens.Root).toBe("selecttimer");
    expect(screens.GenerateTimer).toBe("generatetimer");
    expect(screens.Completion).toBe("completion");

    const filteredUrls = [
      // Share Link candidates (valid, empty, extra leading slashes)
      `${SHARE_BASE_URL}/timer/?d=v2.abc`,
      `${SHARE_BASE_URL}/timer/`,
      "interval://workout?d=v2.abc",
      "interval:///timer?d=v2.abc",
      "interval://timer",
      // Bare root URLs
      "interval://",
      "interval:///",
      SHARE_BASE_URL,
      `${SHARE_BASE_URL}/`,
      // Unrecognized paths and removed legacy URLs
      "interval://unknown",
      `${SHARE_BASE_URL}/unknown`,
      "interval://import?timer=abc",
      "interval://workout%23v2.abc",
    ];

    for (const url of filteredUrls) {
      (Linking.getInitialURL as jest.Mock).mockResolvedValueOnce(url);
      expect(await LinkingConfiguration.getInitialURL!()).toBeNull();
    }

    // Known in-app deep-link routes are forwarded to React Navigation
    const knownRouteUrls = [
      "interval://selecttimer",
      "interval://generatetimer",
      "interval://completion",
      `${SHARE_BASE_URL}/selecttimer`,
    ];

    for (const url of knownRouteUrls) {
      (Linking.getInitialURL as jest.Mock).mockResolvedValueOnce(url);
      expect(await LinkingConfiguration.getInitialURL!()).toBe(url);
    }

    // subscribe filters out Share Links, bare root URLs, and unrecognized paths, forwarding only known routes
    let capturedCallback: ((event: { url: string }) => void) | null = null;
    (Linking.addEventListener as jest.Mock).mockImplementationOnce(
      (_eventName, cb) => {
        capturedCallback = cb;
        return { remove: jest.fn() };
      }
    );
    const navListener = jest.fn();
    const unsubscribe = LinkingConfiguration.subscribe!(navListener);

    for (const url of filteredUrls) {
      capturedCallback!({ url });
    }
    expect(navListener).not.toHaveBeenCalled();

    capturedCallback!({ url: "interval://selecttimer" });
    expect(navListener).toHaveBeenCalledWith("interval://selecttimer");

    unsubscribe?.();
  });

  it("auto-saves a cold-start HTTPS HIIT Timer Share Link into Done mode above Root with toast and returns cleanly to Root on Done", async () => {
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
    const shareLink = buildTimerShareLink(incomingTimer);

    // Simulate a slow initial URL (>150ms) to prove React Navigation's 150ms timeout does not drop it
    (Linking.getInitialURL as jest.Mock).mockImplementation(
      () =>
        new Promise((resolve) =>
          setTimeout(() => resolve(shareLink), 200)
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

  it("handles warm-start Weight Lifting Workout re-import (HTTPS & interval://workout?d=v2) even when CreateLiftingWorkout is already open", async () => {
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

    const pushLink = buildLiftingWorkoutShareLink(pushWorkout);
    const pullHttpsLink = buildLiftingWorkoutShareLink(pullWorkout);
    const pullPayload = pullHttpsLink.split("?d=")[1];
    const pullSchemeLink = `interval://workout?d=${pullPayload}`;

    (Linking.getInitialURL as jest.Mock).mockResolvedValue(pushLink);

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
      urlListener!({ url: pullSchemeLink });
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

  it("auto-saves a warm-start Routine Share Link into CreateRoutine Done mode and shows a localized error alert on truncated payloads", async () => {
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
    const routineShareLink = buildRoutineShareLink(bundledRoutine, [bundledTimer], []);
    const truncatedLink = routineShareLink.slice(0, Math.floor(routineShareLink.length * 0.6));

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

    // 1. Truncated Share Link shows standardized error alert and stays on Root
    await act(async () => {
      urlListener!({ url: truncatedLink });
    });

    await waitFor(() => {
      expect(getByText("Unable to Import")).toBeTruthy();
      expect(
        getByText("This workout link is invalid, truncated, or unsupported.")
      ).toBeTruthy();
    });
    expect(queryByTestId("btn-done-create-routine")).toBeNull();
    expect(firebaseRecordError).toHaveBeenCalled();
    fireEvent.press(getByText("OK"));

    // 2. Valid Routine Share Link auto-saves and opens CreateRoutine in Done mode
    await act(async () => {
      urlListener!({ url: routineShareLink });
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

  it("auto-saves cold-start and warm-start ?d=v2 Share Links (including extra leading slashes and tracking params) into Done mode", async () => {
    let urlListener: ((event: { url: string }) => void) | null = null;
    (Linking.addEventListener as jest.Mock).mockImplementation((eventName, cb) => {
      if (eventName === "url") {
        urlListener = cb;
      }
      return { remove: jest.fn() };
    });

    const incomingTimer: Timer = {
      id: "q_timer_1",
      name: "Query HIIT",
      rounds: 2,
      createdAt: 1700000000000,
      color: INTERVAL_COLORS.orange,
      intervals: [
        { id: "qi1", name: "Work", duration: 20, color: INTERVAL_COLORS.green },
      ],
    };
    const incomingWorkout: LiftingWorkout = {
      id: "q_lift_1",
      name: "Query Legs",
      createdAt: 1700000000000,
      updatedAt: 1700000000000,
      exercises: [
        {
          id: "qe1",
          name: "Back Squat",
          sets: [{ id: "qs1", reps: 5, weightLbs: 225, resistanceType: "weight" }],
        },
      ],
    };
    const incomingRoutine: Routine = {
      id: "q_rt_1",
      name: "No Slash Split",
      createdAt: 1700000000000,
      headIndex: 0,
      slots: [{ slotId: "qsl_1", workoutType: "timer", workoutId: "q_timer_1" }],
    };
    const queryRoutine: Routine = {
      id: "q_rt_2",
      name: "Query Split",
      createdAt: 1700000000000,
      headIndex: 0,
      slots: [{ slotId: "qsl_2", workoutType: "timer", workoutId: "q_timer_1" }],
    };

    const timerPayload = buildTimerShareLink(incomingTimer).split("?d=")[1];
    const workoutPayload = buildLiftingWorkoutShareLink(incomingWorkout).split("?d=")[1];
    const routinePayload = buildRoutineShareLink(
      incomingRoutine,
      [incomingTimer],
      []
    ).split("?d=")[1];
    const queryRoutinePayload = buildRoutineShareLink(
      queryRoutine,
      [incomingTimer],
      []
    ).split("?d=")[1];

    // 1. Cold-start custom-scheme with extra leading slash and tracking query param
    (Linking.getInitialURL as jest.Mock).mockResolvedValue(
      `interval:///timer?utm_source=chrome&d=${timerPayload}`
    );

    const { getByTestId, getByText, queryByText } = render(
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
        expect(getByText("Query HIIT saved.")).toBeTruthy();
      },
      { timeout: 3500 }
    );
    expect(queryByText("Page Not Found")).toBeNull();

    // 2. Warm-start interval://workout?d=v2.<payload>&fbclid=123
    expect(urlListener).not.toBeNull();
    await act(async () => {
      urlListener!({ url: `interval://workout?d=${workoutPayload}&fbclid=123` });
    });

    await waitFor(
      () => {
        expect(getByTestId("btn-done-create-lifting")).toBeTruthy();
        expect(getByText("Back Squat")).toBeTruthy();
        expect(getByText("Query Legs saved.")).toBeTruthy();
      },
      { timeout: 3500 }
    );
    expect(queryByText("Page Not Found")).toBeNull();

    // 3. Warm-start HTTPS without trailing slash and with tracking param
    await act(async () => {
      urlListener!({
        url: `${SHARE_BASE_URL}/routine?d=${routinePayload}&utm_medium=sms`,
      });
    });

    await waitFor(
      () => {
        expect(getByTestId("btn-done-create-routine")).toBeTruthy();
        expect(getByText("No Slash Split saved.")).toBeTruthy();
      },
      { timeout: 3500 }
    );
    expect(queryByText("Page Not Found")).toBeNull();

    // 4. Warm-start custom-scheme query handoff interval://routine?d=v2.<payload>
    await act(async () => {
      urlListener!({ url: `interval://routine?d=${queryRoutinePayload}` });
    });

    await waitFor(
      () => {
        expect(getByTestId("btn-done-create-routine")).toBeTruthy();
        expect(getByText("Query Split saved.")).toBeTruthy();
      },
      { timeout: 3500 }
    );
    expect(queryByText("Page Not Found")).toBeNull();
    const savedRoutines = await getRoutines();
    expect(savedRoutines.some((r) => r.name === "Query Split")).toBe(true);
  });

  it("keeps the user on Root with Unable to Import alert for empty and malformed Share Links on cold and warm start", async () => {
    let urlListener: ((event: { url: string }) => void) | null = null;
    (Linking.addEventListener as jest.Mock).mockImplementation((eventName, cb) => {
      if (eventName === "url") {
        urlListener = cb;
      }
      return { remove: jest.fn() };
    });

    // Cold start with empty HTTPS share link
    (Linking.getInitialURL as jest.Mock).mockResolvedValue(
      `${SHARE_BASE_URL}/timer/`
    );

    const { getByText, queryByText } = render(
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
        expect(getByText("Unable to Import")).toBeTruthy();
        expect(
          getByText("This workout link is invalid, truncated, or unsupported.")
        ).toBeTruthy();
      },
      { timeout: 3500 }
    );
    expect(queryByText("Page Not Found")).toBeNull();
    expect(firebaseRecordError).toHaveBeenCalled();
    fireEvent.press(getByText("OK"));

    const malformedShareLinks = [
      `${SHARE_BASE_URL}/timer/?d=corrupt`,
      "interval://timer",
      "interval://timer?d=corrupt",
    ];

    for (const url of malformedShareLinks) {
      jest.clearAllMocks();
      await act(async () => {
        urlListener!({ url });
      });

      await waitFor(() => {
        expect(getByText("Let's Workout! ⚡️")).toBeTruthy();
        expect(getByText("Unable to Import")).toBeTruthy();
      });
      expect(queryByText("Page Not Found")).toBeNull();
      expect(firebaseRecordError).toHaveBeenCalled();
      fireEvent.press(getByText("OK"));
    }
  });

  it("opens Root silently without showing any alert for bare root URLs on cold and warm start, and resets to Root when warm-started from another screen", async () => {
    let urlListener: ((event: { url: string }) => void) | null = null;
    (Linking.addEventListener as jest.Mock).mockImplementation((eventName, cb) => {
      if (eventName === "url") {
        urlListener = cb;
      }
      return { remove: jest.fn() };
    });

    (Linking.getInitialURL as jest.Mock).mockResolvedValue("interval:///");

    const { getByTestId, getByText, queryByText } = render(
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
    expect(queryByText("Page Not Found")).toBeNull();
    expect(queryByText("Unable to Import")).toBeNull();

    const bareRootUrls = [
      "interval://",
      SHARE_BASE_URL,
      `${SHARE_BASE_URL}/`,
    ];

    for (const url of bareRootUrls) {
      await act(async () => {
        urlListener!({ url });
      });
      expect(getByText("Let's Workout! ⚡️")).toBeTruthy();
      expect(queryByText("Page Not Found")).toBeNull();
      expect(queryByText("Unable to Import")).toBeNull();
    }

    // Navigate away from Root to Awards, then warm-start with interval://
    fireEvent.press(getByTestId("btn-achievements"));
    await waitFor(() => {
      expect(firebaseSetAttribute).toHaveBeenCalledWith(
        expect.anything(),
        "current_screen",
        "Awards"
      );
    });

    await act(async () => {
      urlListener!({ url: "interval://" });
    });

    await waitFor(() => {
      expect(firebaseSetAttribute).toHaveBeenLastCalledWith(
        expect.anything(),
        "current_screen",
        "Workouts"
      );
    });
    expect(getByText("Let's Workout! ⚡️")).toBeTruthy();
    expect(queryByText("Page Not Found")).toBeNull();
    expect(queryByText("Unable to Import")).toBeNull();

    // Navigate away from Root to AddWorkoutChooser, then warm-start with HTTPS bare root URL
    fireEvent.press(getByTestId("btn-add-workout"));
    await waitFor(() => {
      expect(firebaseSetAttribute).toHaveBeenLastCalledWith(
        expect.anything(),
        "current_screen",
        "AddWorkoutChooser"
      );
    });

    await act(async () => {
      urlListener!({ url: `${SHARE_BASE_URL}/` });
    });

    await waitFor(() => {
      expect(firebaseSetAttribute).toHaveBeenLastCalledWith(
        expect.anything(),
        "current_screen",
        "Workouts"
      );
    });
    expect(getByText("Let's Workout! ⚡️")).toBeTruthy();
    expect(queryByText("Page Not Found")).toBeNull();
    expect(queryByText("Unable to Import")).toBeNull();
  });

  it("classifies non-app URLs as none and never shows Page Not Found alert on cold or warm start", async () => {
    const nonAppUrls = [
      "https://example.com/foo",
      "otherapp://foo",
      "exp://127.0.0.1:8081",
    ];

    for (const url of nonAppUrls) {
      expect(classifyDeepLinkUrl(url)).toBe("none");
    }

    let urlListener: ((event: { url: string }) => void) | null = null;
    (Linking.addEventListener as jest.Mock).mockImplementation((eventName, cb) => {
      if (eventName === "url") {
        urlListener = cb;
      }
      return { remove: jest.fn() };
    });

    (Linking.getInitialURL as jest.Mock).mockResolvedValue("https://example.com/foo");

    const { getByText, queryByText } = render(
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
    expect(queryByText("Page Not Found")).toBeNull();
    expect(queryByText("Unable to Import")).toBeNull();

    for (const url of nonAppUrls) {
      await act(async () => {
        urlListener!({ url });
      });
      expect(getByText("Let's Workout! ⚡️")).toBeTruthy();
      expect(queryByText("Page Not Found")).toBeNull();
      expect(queryByText("Unable to Import")).toBeNull();
    }
  });

  it("stays on Root and presents the localized Page Not Found alert with OK button for unrecognized deep-link paths on cold and warm start", async () => {
    let urlListener: ((event: { url: string }) => void) | null = null;
    (Linking.addEventListener as jest.Mock).mockImplementation((eventName, cb) => {
      if (eventName === "url") {
        urlListener = cb;
      }
      return { remove: jest.fn() };
    });

    // Cold start with unrecognized custom-scheme path
    (Linking.getInitialURL as jest.Mock).mockResolvedValue("interval://unknown");

    const { getByText, queryByText } = render(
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
        expect(getByText("Page Not Found")).toBeTruthy();
        expect(
          getByText("The link you opened doesn't match any screen in Interval.")
        ).toBeTruthy();
      },
      { timeout: 3500 }
    );
    expect(queryByText("Unable to Import")).toBeNull();
    fireEvent.press(getByText("OK"));

    const unrecognizedUrls = [
      `${SHARE_BASE_URL}/unknown`,
      "interval://import?timer=abc",
    ];

    for (const url of unrecognizedUrls) {
      await act(async () => {
        urlListener!({ url });
      });

      await waitFor(() => {
        expect(getByText("Let's Workout! ⚡️")).toBeTruthy();
        expect(getByText("Page Not Found")).toBeTruthy();
        expect(
          getByText("The link you opened doesn't match any screen in Interval.")
        ).toBeTruthy();
      });
      expect(queryByText("Unable to Import")).toBeNull();
      fireEvent.press(getByText("OK"));
    }
  });

  it("disables horizontal swipe-to-go-back gestures on stack screens while preserving in-screen header back navigation", async () => {
    const { getByText, getByTestId, UNSAFE_getAllByType } = render(
      <GestureHandlerRootView style={{ flex: 1 }}>
        <AlertProvider>
          <Navigation />
        </AlertProvider>
      </GestureHandlerRootView>
    );

    await waitFor(
      () => {
        expect(getByText("Let's Workout! ⚡️")).toBeTruthy();
      },
      { timeout: 3500 }
    );

    fireEvent.press(getByTestId("btn-add-workout"));
    await waitFor(() => {
      expect(getByTestId("header-back-button")).toBeTruthy();
    });

    const panHandlers = UNSAFE_getAllByType(PanGestureHandler);
    expect(panHandlers.length).toBeGreaterThan(0);
    panHandlers.forEach((handler) => {
      expect(handler.props.enabled).toBe(false);
    });

    fireEvent.press(getByTestId("header-back-button"));
    await waitFor(() => {
      expect(getByTestId("btn-achievements")).toBeTruthy();
    });
  });
});
