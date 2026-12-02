import { logEvent as firebaseLogEvent } from "@react-native-firebase/analytics";
import { setAttribute as firebaseSetAttribute } from "@react-native-firebase/crashlytics";
import {
  resetActiveRootTab,
  resolveRouteScreenName,
  trackRootTabScreen,
  trackScreenIfChanged,
  RootTabScreen,
} from "../screenTracking";

describe("screenTracking", () => {
  const originalDev = (global as any).__DEV__;

  beforeEach(() => {
    jest.clearAllMocks();
    (global as any).__DEV__ = false;
    resetActiveRootTab();
  });

  afterEach(() => {
    (global as any).__DEV__ = originalDev;
  });

  it("tracks all four root tabs (Routines, Workouts, Analytics, ExerciseLibrary) and resolves Root to the active tab", () => {
    const tabs: RootTabScreen[] = [
      "Routines",
      "Workouts",
      "Analytics",
      "ExerciseLibrary",
    ];

    for (const tab of tabs) {
      trackRootTabScreen(tab);
      expect(resolveRouteScreenName("Root")).toBe(tab);
      expect(firebaseLogEvent).toHaveBeenCalledWith(
        expect.anything(),
        "screen_view",
        { screen_name: tab, screen_class: tab }
      );
      expect(firebaseSetAttribute).toHaveBeenCalledWith(
        expect.anything(),
        "current_screen",
        tab
      );
    }

    expect(firebaseLogEvent).toHaveBeenCalledTimes(4);
  });

  it("deduplicates consecutive identical screen views and resolves non-Root routes directly", () => {
    trackRootTabScreen("Routines");
    trackRootTabScreen("Routines");
    expect(firebaseLogEvent).toHaveBeenCalledTimes(1);

    expect(resolveRouteScreenName("AddWorkoutChooser")).toBe("AddWorkoutChooser");
    trackScreenIfChanged("AddWorkoutChooser");
    expect(firebaseLogEvent).toHaveBeenCalledTimes(2);
    expect(resolveRouteScreenName(undefined)).toBeUndefined();
  });
});
