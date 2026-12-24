import { Share } from "react-native";
import { recordError as firebaseRecordError } from "@react-native-firebase/crashlytics";
import { handleShareError, shareWorkoutLink } from "../shareService";

describe("shareService", () => {
  const originalDev = (global as any).__DEV__;

  beforeEach(() => {
    jest.clearAllMocks();
    (global as any).__DEV__ = false;
  });

  afterEach(() => {
    (global as any).__DEV__ = originalDev;
  });

  it("invokes native Share.share with title, message, dialogTitle, and subject", async () => {
    const shareSpy = jest.spyOn(Share, "share").mockResolvedValueOnce({
      action: Share.sharedAction,
      activityType: "com.apple.UIKit.activity.Message",
    });

    const result = await shareWorkoutLink({
      title: "Share Timer: Tabata",
      message: "Try my HIIT Timer!\n\nhttps://interval.plyonest.com/timer/?d=v2.abc",
    });

    expect(shareSpy).toHaveBeenCalledWith(
      {
        title: "Share Timer: Tabata",
        message: "Try my HIIT Timer!\n\nhttps://interval.plyonest.com/timer/?d=v2.abc",
      },
      {
        dialogTitle: "Share Timer: Tabata",
        subject: "Share Timer: Tabata",
      }
    );
    expect(result).toEqual({
      action: Share.sharedAction,
      activityType: "com.apple.UIKit.activity.Message",
    });
    shareSpy.mockRestore();
  });

  it("records a non-fatal error and shows a localized alert when sharing fails", () => {
    const showAlert = jest.fn();
    const err = new Error("Share sheet unavailable");

    handleShareError(err, "share.timer", showAlert);

    expect(firebaseRecordError).toHaveBeenCalledWith(
      expect.anything(),
      err,
      "share.timer"
    );
    expect(showAlert).toHaveBeenCalledWith({
      title: "Unable to Share",
      message: "Something went wrong while sharing. Please try again.",
      buttons: [{ text: "OK", style: "default" }],
    });
  });
});
