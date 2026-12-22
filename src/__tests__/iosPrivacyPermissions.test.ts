import fs from "fs";
import path from "path";

const PROJECT_ROOT = path.resolve(__dirname, "..", "..");

const EXPECTED_PHOTO_LIBRARY_USAGE_DESCRIPTION =
  "$(PRODUCT_NAME) does not access your photo library. This permission description is included only to satisfy iOS framework requirements for bundled media playback and file handling libraries.";

type ExpoIosInfoPlist = Record<string, unknown>;

type ExpoAppConfig = {
  expo?: {
    ios?: {
      infoPlist?: ExpoIosInfoPlist;
    };
    plugins?: unknown[];
  };
};

function readAppConfig(): ExpoAppConfig {
  const appJsonPath = path.join(PROJECT_ROOT, "app.json");
  return JSON.parse(fs.readFileSync(appJsonPath, "utf8")) as ExpoAppConfig;
}

function readExpoIosInfoPlist(): ExpoIosInfoPlist {
  const appConfig = readAppConfig();
  return appConfig.expo?.ios?.infoPlist ?? {};
}

function readNativeInfoPlistString(key: string): string | null {
  const infoPlistPath = path.join(PROJECT_ROOT, "ios", "Interval", "Info.plist");
  const infoPlist = fs.readFileSync(infoPlistPath, "utf8");
  const escapedKey = key.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const match = infoPlist.match(
    new RegExp(`<key>${escapedKey}</key>\\s*<string>([\\s\\S]*?)</string>`)
  );
  return match ? match[1] : null;
}

describe("iOS privacy permission usage descriptions", () => {
  it("declares NSPhotoLibraryUsageDescription in Expo iOS infoPlist with the agreed purpose string", () => {
    const infoPlist = readExpoIosInfoPlist();
    const description = infoPlist["NSPhotoLibraryUsageDescription"];

    expect(typeof description).toBe("string");
    expect((description as string).trim().length).toBeGreaterThan(0);
    expect(description).toBe(EXPECTED_PHOTO_LIBRARY_USAGE_DESCRIPTION);
    expect(infoPlist["NSPhotoLibraryAddUsageDescription"]).toBeUndefined();
  });

  it("declares NSPhotoLibraryUsageDescription in native iOS Info.plist matching Expo config verbatim", () => {
    const expoInfoPlist = readExpoIosInfoPlist();
    const expoDescription = expoInfoPlist["NSPhotoLibraryUsageDescription"];
    const nativeDescription = readNativeInfoPlistString(
      "NSPhotoLibraryUsageDescription"
    );

    expect(nativeDescription).not.toBeNull();
    expect((nativeDescription ?? "").trim().length).toBeGreaterThan(0);
    expect(nativeDescription).toBe(expoDescription);
    expect(
      readNativeInfoPlistString("NSPhotoLibraryAddUsageDescription")
    ).toBeNull();
  });

  it("preserves existing Voice Control microphone and speech recognition usage descriptions in native iOS Info.plist", () => {
    const appConfig = readAppConfig();
    const plugins = appConfig.expo?.plugins ?? [];
    const speechPlugin = plugins.find(
      (
        plugin
      ): plugin is [
        string,
        {
          microphonePermission?: string;
          speechRecognitionPermission?: string;
        },
      ] => Array.isArray(plugin) && plugin[0] === "expo-speech-recognition"
    );

    expect(speechPlugin).toBeDefined();

    const micDescription = readNativeInfoPlistString(
      "NSMicrophoneUsageDescription"
    );
    const speechDescription = readNativeInfoPlistString(
      "NSSpeechRecognitionUsageDescription"
    );

    expect(micDescription).not.toBeNull();
    expect((micDescription ?? "").trim().length).toBeGreaterThan(0);
    expect(micDescription).toBe(speechPlugin?.[1]?.microphonePermission);

    expect(speechDescription).not.toBeNull();
    expect((speechDescription ?? "").trim().length).toBeGreaterThan(0);
    expect(speechDescription).toBe(
      speechPlugin?.[1]?.speechRecognitionPermission
    );
  });
});
