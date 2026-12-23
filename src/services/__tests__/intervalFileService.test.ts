import { Platform, Share } from "react-native";
import * as Sharing from "expo-sharing";
import ReactNativeBlobUtil from "react-native-blob-util";
import { INTERVAL_FILE_MIME_TYPE } from "../../utils/timerSharing";
import {
  readIntervalFileUri,
  shareIntervalFile,
  writeIntervalCacheFile,
} from "../intervalFileService";

describe("intervalFileService", () => {
  const originalPlatformOS = Platform.OS;

  beforeEach(() => {
    jest.clearAllMocks();
    (ReactNativeBlobUtil.fs as any).__reset?.();
    Object.defineProperty(Platform, "OS", {
      value: originalPlatformOS,
      configurable: true,
    });
  });

  afterEach(() => {
    Object.defineProperty(Platform, "OS", {
      value: originalPlatformOS,
      configurable: true,
    });
  });

  it("writes a sanitized .interval file to the decoded cache path and returns a percent-encoded file:// URI", async () => {
    const content = JSON.stringify({ format: "interval", version: 1, type: "timer", payload: {} });
    const result = await writeIntervalCacheFile("Push / Pull: Day 1 #2 & 100%", content);

    expect(result.filePath).toBe("/mock/cache/Push Pull Day 1 #2 & 100%.interval");
    expect(result.fileUri).toBe(
      "file:///mock/cache/Push%20Pull%20Day%201%20%232%20%26%20100%25.interval"
    );
    expect(ReactNativeBlobUtil.fs.writeFile).toHaveBeenCalledWith(
      "/mock/cache/Push Pull Day 1 #2 & 100%.interval",
      content,
      "utf8"
    );
  });

  it("reads both percent-encoded file:// URIs and Android content:// URIs", async () => {
    await ReactNativeBlobUtil.fs.writeFile(
      "/mock/cache/Leg Day.interval",
      '{"format":"interval","version":1}',
      "utf8"
    );
    await ReactNativeBlobUtil.fs.writeFile(
      "content://com.whatsapp.provider.media/item/42",
      '{"format":"interval","version":1,"type":"lifting"}',
      "utf8"
    );

    const fromFileUri = await readIntervalFileUri("file:///mock/cache/Leg%20Day.interval");
    expect(fromFileUri).toBe('{"format":"interval","version":1}');

    const fromContentUri = await readIntervalFileUri(
      "content://com.whatsapp.provider.media/item/42"
    );
    expect(fromContentUri).toBe('{"format":"interval","version":1,"type":"lifting"}');
  });

  it("on iOS writes the .interval cache file and invokes Share.share with the file URI and companion message", async () => {
    Object.defineProperty(Platform, "OS", { value: "ios", configurable: true });
    const shareSpy = jest.spyOn(Share, "share").mockResolvedValue({
      action: Share.sharedAction,
      activityType: "com.apple.UIKit.activity.Message",
    });

    try {
      const payload = '{"format":"interval","version":1,"type":"timer","payload":{}}';
      const result = await shareIntervalFile({
        title: "Share Timer: Tabata Burn",
        message: "Try my workout! Download Interval...",
        fileName: "Tabata Burn",
        fileContent: payload,
      });

      expect(result).toEqual({
        action: Share.sharedAction,
        activityType: "com.apple.UIKit.activity.Message",
      });
      expect(ReactNativeBlobUtil.fs.writeFile).toHaveBeenCalledWith(
        "/mock/cache/Tabata Burn.interval",
        payload,
        "utf8"
      );
      expect(shareSpy).toHaveBeenCalledWith(
        {
          title: "Share Timer: Tabata Burn",
          message: "Try my workout! Download Interval...",
          url: "file:///mock/cache/Tabata%20Burn.interval",
        },
        {
          dialogTitle: "Share Timer: Tabata Burn",
          subject: "Share Timer: Tabata Burn",
        }
      );
      expect(Sharing.shareAsync).not.toHaveBeenCalled();
    } finally {
      shareSpy.mockRestore();
    }
  });

  it("on Android writes the .interval cache file and invokes expo-sharing shareAsync with the custom MIME type", async () => {
    Object.defineProperty(Platform, "OS", { value: "android", configurable: true });
    const shareSpy = jest.spyOn(Share, "share");

    try {
      const payload = '{"format":"interval","version":1,"type":"lifting","payload":{}}';
      const result = await shareIntervalFile({
        title: "Share Workout: Upper Body",
        message: "Try my workout! Download Interval...",
        fileName: "Upper Body",
        fileContent: payload,
      });

      expect(result).toEqual({
        action: Share.sharedAction,
        activityType: undefined,
      });
      expect(ReactNativeBlobUtil.fs.writeFile).toHaveBeenCalledWith(
        "/mock/cache/Upper Body.interval",
        payload,
        "utf8"
      );
      expect(Sharing.shareAsync).toHaveBeenCalledWith(
        "file:///mock/cache/Upper%20Body.interval",
        {
          mimeType: INTERVAL_FILE_MIME_TYPE,
          dialogTitle: "Share Workout: Upper Body",
        }
      );
      expect(shareSpy).not.toHaveBeenCalled();
    } finally {
      shareSpy.mockRestore();
    }
  });
});
