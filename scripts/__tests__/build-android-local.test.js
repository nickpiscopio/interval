const fs = require("fs");
const os = require("os");
const path = require("path");

const { createLocalAndroidBuildCommand } = require("../build-android-local");

function createFixtureRepo(appJson) {
  const rootDir = fs.mkdtempSync(
    path.join(os.tmpdir(), "interval-android-build-test-")
  );

  if (appJson !== null) {
    fs.writeFileSync(
      path.join(rootDir, "app.json"),
      typeof appJson === "string" ? appJson : JSON.stringify(appJson, null, 2),
      "utf8"
    );
  }

  return rootDir;
}

describe("createLocalAndroidBuildCommand", () => {
  const tempDirs = [];

  function trackTempDir(dir) {
    tempDirs.push(dir);
    return dir;
  }

  afterEach(() => {
    while (tempDirs.length > 0) {
      fs.rmSync(tempDirs.pop(), { recursive: true, force: true });
    }
  });

  it("formats the .aab filename and eas command using local calendar date and android.versionCode", () => {
    const rootDir = trackTempDir(
      createFixtureRepo({
        expo: {
          name: "Interval",
          android: { versionCode: 51 },
          ios: { buildNumber: "48" },
        },
      })
    );
    const localLateEvening = new Date(2026, 11, 14, 23, 45, 0); // 2026-12-14 23:45 local time

    const result = createLocalAndroidBuildCommand({
      rootDir,
      now: localLateEvening,
    });

    expect(result).toEqual({
      buildNumber: "51",
      date: "2026-12-14",
      filename: "build_2026-12-14_51.aab",
      outputPath: "./dist/builds/android/build_2026-12-14_51.aab",
      command:
        "eas build --platform android --profile production --local --output=./dist/builds/android/build_2026-12-14_51.aab",
    });
  });

  it("falls back to ios.buildNumber when android.versionCode is not configured", () => {
    const rootDir = trackTempDir(
      createFixtureRepo({
        expo: {
          name: "Interval",
          ios: { buildNumber: "52" },
        },
      })
    );
    const localDate = new Date(2026, 0, 5, 9, 15, 0); // 2026-01-05 local time

    const result = createLocalAndroidBuildCommand({
      rootDir,
      now: localDate,
      outputDir: "./custom-out",
    });

    expect(result).toEqual({
      buildNumber: "52",
      date: "2026-01-05",
      filename: "build_2026-01-05_52.aab",
      outputPath: "./custom-out/build_2026-01-05_52.aab",
      command:
        "eas build --platform android --profile production --local --output=./custom-out/build_2026-01-05_52.aab",
    });
  });

  it("fails fast with a clear error when both android.versionCode and ios.buildNumber are missing", () => {
    const rootDir = trackTempDir(
      createFixtureRepo({
        expo: {
          name: "Interval",
        },
      })
    );

    expect(() =>
      createLocalAndroidBuildCommand({
        rootDir,
        now: new Date(2026, 11, 14, 10, 0, 0),
      })
    ).toThrow(/expo\.android\.versionCode.*expo\.ios\.buildNumber/);
  });

  it.each([
    ["non-numeric string", "abc"],
    ["empty string", ""],
    ["zero", 0],
    ["negative integer", -1],
    ["float", 1.5],
  ])(
    "fails fast when android.versionCode is invalid (%s) without silently falling back",
    (_label, invalidVersionCode) => {
      const rootDir = trackTempDir(
        createFixtureRepo({
          expo: {
            android: { versionCode: invalidVersionCode },
            ios: { buildNumber: "51" },
          },
        })
      );

      expect(() =>
        createLocalAndroidBuildCommand({
          rootDir,
          now: new Date(2026, 11, 14, 10, 0, 0),
        })
      ).toThrow(/expo\.android\.versionCode/);
    }
  );

  it.each([
    ["non-numeric string", "not-a-number"],
    ["empty string", ""],
    ["zero string", "0"],
    ["negative string", "-5"],
  ])(
    "fails fast when fallback ios.buildNumber is invalid (%s)",
    (_label, invalidBuildNumber) => {
      const rootDir = trackTempDir(
        createFixtureRepo({
          expo: {
            ios: { buildNumber: invalidBuildNumber },
          },
        })
      );

      expect(() =>
        createLocalAndroidBuildCommand({
          rootDir,
          now: new Date(2026, 11, 14, 10, 0, 0),
        })
      ).toThrow(/expo\.ios\.buildNumber/);
    }
  );

  it("fails fast with a clear error when app.json is missing or invalid JSON", () => {
    const missingDir = trackTempDir(createFixtureRepo(null));
    expect(() =>
      createLocalAndroidBuildCommand({
        rootDir: missingDir,
        now: new Date(2026, 11, 14, 10, 0, 0),
      })
    ).toThrow(/app\.json/);

    const invalidJsonDir = trackTempDir(createFixtureRepo("{ invalid json"));
    expect(() =>
      createLocalAndroidBuildCommand({
        rootDir: invalidJsonDir,
        now: new Date(2026, 11, 14, 10, 0, 0),
      })
    ).toThrow(/Invalid JSON in app\.json/);
  });
});
