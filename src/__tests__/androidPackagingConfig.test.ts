import fs from "fs";
import path from "path";

const PROJECT_ROOT = path.resolve(__dirname, "..", "..");

type ExpoBuildPropertiesAndroidConfig = {
  useLegacyPackaging?: boolean;
  buildArchs?: string[];
  minSdkVersion?: number;
};

type ExpoBuildPropertiesConfig = {
  android?: ExpoBuildPropertiesAndroidConfig;
  ios?: Record<string, unknown>;
};

function readExpoBuildPropertiesAndroid(): ExpoBuildPropertiesAndroidConfig {
  const appJsonPath = path.join(PROJECT_ROOT, "app.json");
  const appConfig = JSON.parse(fs.readFileSync(appJsonPath, "utf8"));
  const plugins: unknown[] = appConfig?.expo?.plugins ?? [];

  const buildPropertiesPlugin = plugins.find(
    (plugin): plugin is [string, ExpoBuildPropertiesConfig] =>
      Array.isArray(plugin) && plugin[0] === "expo-build-properties"
  );

  expect(buildPropertiesPlugin).toBeDefined();
  return buildPropertiesPlugin?.[1]?.android ?? {};
}

function readAndroidGradleProperties(): Record<string, string> {
  const gradlePropertiesPath = path.join(
    PROJECT_ROOT,
    "android",
    "gradle.properties"
  );
  const content = fs.readFileSync(gradlePropertiesPath, "utf8");
  const properties: Record<string, string> = {};

  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) {
      continue;
    }
    const separatorIndex = line.indexOf("=");
    if (separatorIndex === -1) {
      continue;
    }
    const key = line.slice(0, separatorIndex).trim();
    const value = line.slice(separatorIndex + 1).trim();
    properties[key] = value;
  }

  return properties;
}

describe("Android 64-bit alignment and legacy JNI packaging config", () => {
  it("enables legacy JNI packaging in both Expo build-properties and Android gradle.properties", () => {
    const androidConfig = readExpoBuildPropertiesAndroid();
    const gradleProperties = readAndroidGradleProperties();

    expect(androidConfig.useLegacyPackaging).toBe(true);
    expect(gradleProperties["expo.useLegacyPackaging"]).toBe("true");
  });

  it("restricts Android native architectures strictly to 64-bit ABIs in both Expo config and gradle.properties", () => {
    const androidConfig = readExpoBuildPropertiesAndroid();
    const gradleProperties = readAndroidGradleProperties();

    const expectedArchs = ["arm64-v8a", "x86_64"];
    const excluded32BitArchs = ["armeabi-v7a", "x86"];

    const expoArchs = androidConfig.buildArchs ?? [];
    const gradleArchs = (gradleProperties["reactNativeArchitectures"] ?? "")
      .split(",")
      .map((arch) => arch.trim())
      .filter(Boolean);

    expect(expoArchs).toEqual(expectedArchs);
    expect(gradleArchs).toEqual(expectedArchs);

    for (const arch32 of excluded32BitArchs) {
      expect(expoArchs).not.toContain(arch32);
      expect(gradleArchs).not.toContain(arch32);
    }
  });

  it("sets Android minSdkVersion to 26 in both Expo build-properties and Android gradle.properties", () => {
    const androidConfig = readExpoBuildPropertiesAndroid();
    const gradleProperties = readAndroidGradleProperties();

    expect(androidConfig.minSdkVersion).toBe(26);
    expect(gradleProperties["android.minSdkVersion"]).toBe("26");
  });
});
