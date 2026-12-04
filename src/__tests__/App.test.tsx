import React from "react";
import { AppState, AppStateStatus } from "react-native";
import { render, waitFor, act, fireEvent } from "@testing-library/react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import * as SplashScreen from "expo-splash-screen";
import App, { SPLASH_SAFETY_TIMEOUT_MS } from "../../App";
import useCachedResources from "../hooks/useCachedResources";
import { warmupTimerNameModel } from "../services/timerNameService";
import { recordExerciseSearch } from "../services/badgeService";
import { resetAchievementAlertState } from "../services/achievementAlertBus";

jest.mock("../hooks/useCachedResources", () => jest.fn(() => true));

jest.mock("../navigation", () => {
  const ReactLib = require("react");
  const { Text: RNText } = require("react-native");
  return function MockNavigation() {
    return ReactLib.createElement(RNText, null, "AppNavigationReady");
  };
});

jest.mock("../services/analyticsService", () => ({
  initAnalytics: jest.fn(async () => {}),
  logEvent: jest.fn(async () => {}),
}));

jest.mock("../services/crashlyticsService", () => ({
  initCrashlytics: jest.fn(async () => {}),
  setTelemetryAttribute: jest.fn(async () => {}),
}));

jest.mock("../services/timerNameService", () => ({
  warmupTimerNameModel: jest.fn(() => new Promise(() => {})),
}));

const mockUseCachedResources = useCachedResources as jest.Mock;
const mockWarmupTimerNameModel = warmupTimerNameModel as jest.Mock;
const mockPreventAutoHideAsync = SplashScreen.preventAutoHideAsync as jest.Mock;
const mockHideAsync = SplashScreen.hideAsync as jest.Mock;
const preventAutoHideCallsAtImport = mockPreventAutoHideAsync.mock.calls.length;

describe("App startup", () => {
  beforeEach(async () => {
    await AsyncStorage.clear();
    jest.clearAllMocks();
    mockUseCachedResources.mockReturnValue(true);
    mockHideAsync.mockResolvedValue(true);
    resetAchievementAlertState();
  });

  afterEach(() => {
    jest.useRealTimers();
    resetAchievementAlertState();
  });

  it("invokes SplashScreen.preventAutoHideAsync at module top level", () => {
    expect(preventAutoHideCallsAtImport).toBeGreaterThanOrEqual(1);
  });

  it("triggers singleton background timer name model warmup once on mount without blocking UI rendering", () => {
    const { getByText, rerender } = render(<App />);

    expect(getByText("AppNavigationReady")).toBeTruthy();
    expect(mockWarmupTimerNameModel).toHaveBeenCalledTimes(1);

    rerender(<App />);
    expect(mockWarmupTimerNameModel).toHaveBeenCalledTimes(1);
  });

  it("hosts the root Instant Achievement Alert overlay for out-of-session badge unlocks", async () => {
    const { getByTestId, getByText } = render(<App />);

    await act(async () => {
      await recordExerciseSearch("knees");
    });

    await waitFor(() => {
      expect(getByTestId("instant-achievement-overlay")).toBeTruthy();
      expect(getByText("Curious Explorer")).toBeTruthy();
    });
  });

  it("hides the splash screen directly via effect once resources finish loading without waiting for onLayout", async () => {
    mockUseCachedResources.mockReturnValue(false);
    const { queryByTestId, getByTestId, rerender } = render(<App />);

    expect(queryByTestId("app-root-view")).toBeNull();
    expect(mockHideAsync).not.toHaveBeenCalled();

    mockUseCachedResources.mockReturnValue(true);
    rerender(<App />);

    expect(mockHideAsync).toHaveBeenCalledTimes(1);

    const rootView = getByTestId("app-root-view");
    await act(async () => {
      fireEvent(rootView, "layout", {
        nativeEvent: { layout: { x: 0, y: 0, width: 375, height: 812 } },
      });
    });

    expect(mockHideAsync).toHaveBeenCalledTimes(2);
  });

  it("retries SplashScreen.hideAsync when returning to active AppState after backgrounding during load", async () => {
    let appStateListener: ((state: AppStateStatus) => void) | null = null;
    const addEventListenerSpy = jest
      .spyOn(AppState, "addEventListener")
      .mockImplementation((type, listener) => {
        if (type === "change") {
          appStateListener = listener as (state: AppStateStatus) => void;
        }
        return { remove: jest.fn() };
      });

    try {
      mockUseCachedResources.mockReturnValue(false);
      const { rerender } = render(<App />);

      // User backgrounds app while resources are still loading
      act(() => {
        appStateListener?.("background");
      });
      expect(mockHideAsync).not.toHaveBeenCalled();

      // Returning active while still loading should not hide prematurely
      act(() => {
        appStateListener?.("active");
      });
      expect(mockHideAsync).not.toHaveBeenCalled();

      // Resources finish loading while app is backgrounded -> effect attempts hide immediately
      act(() => {
        appStateListener?.("background");
      });
      mockUseCachedResources.mockReturnValue(true);
      rerender(<App />);
      expect(mockHideAsync).toHaveBeenCalledTimes(1);

      // User returns to foreground -> AppState becomes "active" and retries safely
      // even though the earlier hideAsync call resolved (e.g., silent native no-op).
      await act(async () => {
        appStateListener?.("active");
      });

      expect(mockHideAsync).toHaveBeenCalledTimes(2);
    } finally {
      addEventListenerSpy.mockRestore();
    }
  });

  it("does not latch a hidden flag on silent native no-ops and retries on subsequent active transitions", async () => {
    let appStateListener: ((state: AppStateStatus) => void) | null = null;
    const addEventListenerSpy = jest
      .spyOn(AppState, "addEventListener")
      .mockImplementation((type, listener) => {
        if (type === "change") {
          appStateListener = listener as (state: AppStateStatus) => void;
        }
        return { remove: jest.fn() };
      });

    try {
      // Simulate iOS early-hide silent no-op: hideAsync resolves without error
      mockHideAsync.mockResolvedValue(undefined);
      const { getByTestId } = render(<App />);
      expect(mockHideAsync).toHaveBeenCalledTimes(1);

      await act(async () => {
        fireEvent(getByTestId("app-root-view"), "layout", {
          nativeEvent: { layout: { x: 0, y: 0, width: 375, height: 812 } },
        });
      });
      expect(mockHideAsync).toHaveBeenCalledTimes(2);

      // Returning to active state (e.g. after backgrounding or Android activity recreation)
      // still calls hideAsync instead of being blocked by a latched ref.
      await act(async () => {
        appStateListener?.("active");
      });
      expect(mockHideAsync).toHaveBeenCalledTimes(3);
    } finally {
      addEventListenerSpy.mockRestore();
    }
  });

  it("recovers from both rejected and synchronous native hideAsync errors on subsequent lifecycle events", async () => {
    let appStateListener: ((state: AppStateStatus) => void) | null = null;
    const addEventListenerSpy = jest
      .spyOn(AppState, "addEventListener")
      .mockImplementation((type, listener) => {
        if (type === "change") {
          appStateListener = listener as (state: AppStateStatus) => void;
        }
        return { remove: jest.fn() };
      });

    try {
      mockHideAsync
        .mockRejectedValueOnce(new Error("native view not ready"))
        .mockImplementationOnce(() => {
          throw new Error("synchronous native module error");
        })
        .mockResolvedValueOnce(true);

      const { getByTestId } = render(<App />);
      expect(mockHideAsync).toHaveBeenCalledTimes(1);

      await act(async () => {
        fireEvent(getByTestId("app-root-view"), "layout", {
          nativeEvent: { layout: { x: 0, y: 0, width: 375, height: 812 } },
        });
      });
      expect(mockHideAsync).toHaveBeenCalledTimes(2);

      await act(async () => {
        appStateListener?.("active");
      });
      expect(mockHideAsync).toHaveBeenCalledTimes(3);
    } finally {
      addEventListenerSpy.mockRestore();
    }
  });

  it("hides the splash screen via safety timeout fallback if resource loading stalls", async () => {
    jest.useFakeTimers();
    mockUseCachedResources.mockReturnValue(false);

    const { unmount } = render(<App />);
    expect(mockHideAsync).not.toHaveBeenCalled();

    await act(async () => {
      jest.advanceTimersByTime(SPLASH_SAFETY_TIMEOUT_MS);
    });

    expect(mockHideAsync).toHaveBeenCalledTimes(1);
    unmount();
  });

  it("cleans up the safety timeout on unmount without triggering hideAsync", async () => {
    jest.useFakeTimers();
    mockUseCachedResources.mockReturnValue(false);

    const { unmount } = render(<App />);
    unmount();

    await act(async () => {
      jest.advanceTimersByTime(SPLASH_SAFETY_TIMEOUT_MS);
    });

    expect(mockHideAsync).not.toHaveBeenCalled();
  });
});
