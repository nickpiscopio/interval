import { Share } from "react-native";
import ReactNativeBlobUtil from "react-native-blob-util";
import {
  readIntervalFileUri,
  shareIntervalFile,
  writeIntervalCacheFile,
} from "../intervalFileService";

describe("intervalFileService", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    (ReactNativeBlobUtil.fs as any).__reset?.();
  });

  it("writes a sanitized .interval file to the cache directory and returns a file:// URI", async () => {
    const content = JSON.stringify({ format: "interval", version: 1, type: "timer", payload: {} });
    const result = await writeIntervalCacheFile("Push / Pull: Day 1", content);

    expect(result.filePath).toBe("/mock/cache/Push Pull Day 1.interval");
    expect(result.fileUri).toBe("file:///mock/cache/Push Pull Day 1.interval");
    expect(ReactNativeBlobUtil.fs.writeFile).toHaveBeenCalledWith(
      "/mock/cache/Push Pull Day 1.interval",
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

  it("writes the .interval cache file and invokes Share.share with the file URI and companion message", async () => {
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
          url: "file:///mock/cache/Tabata Burn.interval",
        },
        {
          dialogTitle: "Share Timer: Tabata Burn",
          subject: "Share Timer: Tabata Burn",
        }
      );
    } finally {
      shareSpy.mockRestore();
    }
  });
});
