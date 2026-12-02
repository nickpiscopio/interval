import React from "react";
import { render, waitFor, act } from "@testing-library/react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import App from "../../App";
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

const mockWarmupTimerNameModel = warmupTimerNameModel as jest.Mock;

describe("App startup", () => {
  beforeEach(async () => {
    await AsyncStorage.clear();
    jest.clearAllMocks();
    resetAchievementAlertState();
  });

  afterEach(() => {
    resetAchievementAlertState();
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
});
