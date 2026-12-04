import React from "react";
import { AppState, AppStateStatus } from "react-native";
import { render, waitFor, act, fireEvent } from "@testing-library/react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import * as SplashScreen from "expo-splash-screen";
import App from "../../App";
import useCachedResources from "../hooks/useCachedResources";
import { warmupTimerNameModel } from "../services/timerNameService";
import { recordExerciseSearch } from "../services/badgeService";
import { resetAchievementAlertState } from "../services/achievementAlertBus";
import {
  logBreadcrumb,
  recordNonFatalError,
} from "../services/crashlyticsService";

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
  logBreadcrumb: jest.fn(),
  recordNonFatalError: jest.fn(),
}));

jest.mock("../services/timerNameService", () => ({
  warmupTimerNameModel: jest.fn(() => new Promise(() => {})),
}));

const mockUseCachedResources = useCachedResources as jest.Mock;
const mockWarmupTimerNameModel = warmupTimerNameModel as jest.Mock;
const mockLogBreadcrumb = logBreadcrumb as jest.Mock;
const mockRecordNonFatalError = recordNonFatalError as jest.Mock;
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

  it("never invokes SplashScreen.preventAutoHideAsync during startup", () => {
    expect(preventAutoHideCallsAtImport).toBe(0);

    render(<App />);

    expect(mockPreventAutoHideAsync).not.toHaveBeenCalled();
  });

  it("defers timer name model warmup until after idle callback plus a 1500ms delay", () => {
    jest.useFakeTimers();
    const globalWithIdle = globalThis as typeof globalThis & {
      requestIdleCallback?: (cb: () => void) => number;
      cancelIdleCallback?: (handle: number) => void;
    };
    const originalRequestIdle = globalWithIdle.requestIdleCallback;
    const originalCancelIdle = globalWithIdle.cancelIdleCallback;

    let idleCallback: (() => void) | null = null;
    const mockCancelIdle = jest.fn();
    globalWithIdle.requestIdleCallback = jest.fn((cb: () => void) => {
      idleCallback = cb;
      return 42;
    });
    globalWithIdle.cancelIdleCallback = mockCancelIdle;

    try {
      const { getByText, rerender, unmount } = render(<App />);

      expect(getByText("AppNavigationReady")).toBeTruthy();
      expect(mockWarmupTimerNameModel).not.toHaveBeenCalled();

      act(() => {
        jest.advanceTimersByTime(5000);
      });
      expect(mockWarmupTimerNameModel).not.toHaveBeenCalled();

      act(() => {
        idleCallback?.();
      });
      expect(mockWarmupTimerNameModel).not.toHaveBeenCalled();

      act(() => {
        jest.advanceTimersByTime(1499);
      });
      expect(mockWarmupTimerNameModel).not.toHaveBeenCalled();

      act(() => {
        jest.advanceTimersByTime(1);
      });
      expect(mockWarmupTimerNameModel).toHaveBeenCalledTimes(1);

      rerender(<App />);
      act(() => {
        jest.advanceTimersByTime(5000);
      });
      expect(mockWarmupTimerNameModel).toHaveBeenCalledTimes(1);

      unmount();
    } finally {
      globalWithIdle.requestIdleCallback = originalRequestIdle;
      globalWithIdle.cancelIdleCallback = originalCancelIdle;
    }
  });

  it("cancels pending idle warmup if unmounted before the idle callback fires", () => {
    jest.useFakeTimers();
    const globalWithIdle = globalThis as typeof globalThis & {
      requestIdleCallback?: (cb: () => void) => number;
      cancelIdleCallback?: (handle: number) => void;
    };
    const originalRequestIdle = globalWithIdle.requestIdleCallback;
    const originalCancelIdle = globalWithIdle.cancelIdleCallback;

    let idleCallback: (() => void) | null = null;
    const mockCancelIdle = jest.fn();
    globalWithIdle.requestIdleCallback = jest.fn((cb: () => void) => {
      idleCallback = cb;
      return 77;
    });
    globalWithIdle.cancelIdleCallback = mockCancelIdle;

    try {
      const { unmount } = render(<App />);
      unmount();

      expect(mockCancelIdle).toHaveBeenCalledWith(77);

      act(() => {
        idleCallback?.();
        jest.advanceTimersByTime(2000);
      });
      expect(mockWarmupTimerNameModel).not.toHaveBeenCalled();
    } finally {
      globalWithIdle.requestIdleCallback = originalRequestIdle;
      globalWithIdle.cancelIdleCallback = originalCancelIdle;
    }
  });

  it("cancels the deferred warmup delay timer if unmounted after the idle callback fires", () => {
    jest.useFakeTimers();
    const globalWithIdle = globalThis as typeof globalThis & {
      requestIdleCallback?: (cb: () => void) => number;
      cancelIdleCallback?: (handle: number) => void;
    };
    const originalRequestIdle = globalWithIdle.requestIdleCallback;
    const originalCancelIdle = globalWithIdle.cancelIdleCallback;

    let idleCallback: (() => void) | null = null;
    globalWithIdle.requestIdleCallback = jest.fn((cb: () => void) => {
      idleCallback = cb;
      return 99;
    });
    globalWithIdle.cancelIdleCallback = jest.fn();

    try {
      const { unmount } = render(<App />);

      act(() => {
        idleCallback?.();
        jest.advanceTimersByTime(1000);
      });
      expect(mockWarmupTimerNameModel).not.toHaveBeenCalled();

      unmount();

      act(() => {
        jest.advanceTimersByTime(2000);
      });
      expect(mockWarmupTimerNameModel).not.toHaveBeenCalled();
    } finally {
      globalWithIdle.requestIdleCallback = originalRequestIdle;
      globalWithIdle.cancelIdleCallback = originalCancelIdle;
    }
  });

  it("falls back to a 1500ms delay when requestIdleCallback is unavailable", () => {
    jest.useFakeTimers();
    const globalWithIdle = globalThis as typeof globalThis & {
      requestIdleCallback?: (cb: () => void) => number;
      cancelIdleCallback?: (handle: number) => void;
    };
    const originalRequestIdle = globalWithIdle.requestIdleCallback;
    const originalCancelIdle = globalWithIdle.cancelIdleCallback;
    globalWithIdle.requestIdleCallback = undefined;
    globalWithIdle.cancelIdleCallback = undefined;

    try {
      const { unmount } = render(<App />);
      expect(mockWarmupTimerNameModel).not.toHaveBeenCalled();

      act(() => {
        jest.advanceTimersByTime(1499);
      });
      expect(mockWarmupTimerNameModel).not.toHaveBeenCalled();

      act(() => {
        jest.advanceTimersByTime(1);
      });
      expect(mockWarmupTimerNameModel).toHaveBeenCalledTimes(1);
      unmount();
    } finally {
      globalWithIdle.requestIdleCallback = originalRequestIdle;
      globalWithIdle.cancelIdleCallback = originalCancelIdle;
    }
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

  it("renders the root navigation tree immediately and hides the splash screen even before cached resources resolve", async () => {
    mockUseCachedResources.mockReturnValue(false);
    const { getByTestId, getByText } = render(<App />);

    expect(getByTestId("app-root-view")).toBeTruthy();
    expect(getByText("AppNavigationReady")).toBeTruthy();
    expect(mockHideAsync).toHaveBeenCalledTimes(1);

    const rootView = getByTestId("app-root-view");
    await act(async () => {
      fireEvent(rootView, "layout", {
        nativeEvent: { layout: { x: 0, y: 0, width: 375, height: 812 } },
      });
    });

    expect(mockHideAsync).toHaveBeenCalledTimes(2);
  });

  it("retries SplashScreen.hideAsync when returning to active AppState even while cached resources are still loading", async () => {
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
      render(<App />);
      expect(mockHideAsync).toHaveBeenCalledTimes(1);

      // Backgrounding should not trigger hideAsync
      act(() => {
        appStateListener?.("background");
      });
      expect(mockHideAsync).toHaveBeenCalledTimes(1);

      // Returning active retries hideAsync immediately without gating on cached resources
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

  it("logs lightweight Crashlytics breadcrumbs at startup milestones without emitting non-fatal errors on a healthy launch", async () => {
    jest.useFakeTimers();
    const globalWithIdle = globalThis as typeof globalThis & {
      requestIdleCallback?: (cb: () => void) => number;
      cancelIdleCallback?: (handle: number) => void;
    };
    const originalRequestIdle = globalWithIdle.requestIdleCallback;
    const originalCancelIdle = globalWithIdle.cancelIdleCallback;

    let idleCallback: (() => void) | null = null;
    globalWithIdle.requestIdleCallback = jest.fn((cb: () => void) => {
      idleCallback = cb;
      return 12;
    });
    globalWithIdle.cancelIdleCallback = jest.fn();

    try {
      const { getByTestId, unmount } = render(<App />);
      expect(mockLogBreadcrumb).toHaveBeenCalledWith("startup.app_mounted");

      await act(async () => {
        fireEvent(getByTestId("app-root-view"), "layout", {
          nativeEvent: { layout: { x: 0, y: 0, width: 375, height: 812 } },
        });
      });
      expect(mockLogBreadcrumb).toHaveBeenCalledWith("startup.root_layout");

      act(() => {
        idleCallback?.();
        jest.advanceTimersByTime(1500);
      });
      expect(mockLogBreadcrumb).toHaveBeenCalledWith(
        "startup.warmup_timer_name_model"
      );
      expect(mockRecordNonFatalError).not.toHaveBeenCalled();

      unmount();
    } finally {
      globalWithIdle.requestIdleCallback = originalRequestIdle;
      globalWithIdle.cancelIdleCallback = originalCancelIdle;
    }
  });
});
