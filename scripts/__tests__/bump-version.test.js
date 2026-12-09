const fs = require("fs");
const os = require("os");
const path = require("path");

const { bumpVersion } = require("../bump-version");

const TARGET_FILES = [
  "app.json",
  "android/app/build.gradle",
  "ios/Interval/Info.plist",
  "src/components/__tests__/LegalDisclaimerModal.test.tsx",
  "src/services/__tests__/analyticsService.test.ts",
];

function readFileSnapshots(rootDir, relativePaths = TARGET_FILES) {
  return Object.fromEntries(
    relativePaths.map((relPath) => [
      relPath,
      fs.readFileSync(path.join(rootDir, relPath), "utf8"),
    ])
  );
}

function expectFilesUnchanged(rootDir, snapshots) {
  for (const [relPath, expectedContent] of Object.entries(snapshots)) {
    expect(fs.readFileSync(path.join(rootDir, relPath), "utf8")).toBe(
      expectedContent
    );
  }
}

function createFixtureRepo(overrides = {}) {
  const rootDir = fs.mkdtempSync(path.join(os.tmpdir(), "interval-bump-test-"));

  const files = {
    "app.json":
      "appJson" in overrides
        ? overrides.appJson
        : JSON.stringify(
            {
              expo: {
                name: "Interval",
                version: "2026.12.08",
                ios: {
                  bundleIdentifier: "com.plyonest.interval",
                  buildNumber: "48",
                },
                android: {
                  package: "com.plyonest.interval",
                  versionCode: 48,
                },
              },
            },
            null,
            2
          ),
    "android/app/build.gradle":
      "buildGradle" in overrides
        ? overrides.buildGradle
        : [
            "android {",
            "    defaultConfig {",
            "        applicationId 'com.plyonest.interval'",
            "        versionCode 48",
            '        versionName "2026.12.08"',
            "    }",
            "}",
            "",
          ].join("\n"),
    "ios/Interval/Info.plist":
      "infoPlist" in overrides
        ? overrides.infoPlist
        : [
            '<?xml version="1.0" encoding="UTF-8"?>',
            '<plist version="1.0">',
            "  <dict>",
            "    <key>CFBundleShortVersionString</key>",
            "    <string>2026.12.08</string>",
            "    <key>CFBundleVersion</key>",
            "    <string>42</string>",
            "  </dict>",
            "</plist>",
          ].join("\n"),
    "src/components/__tests__/LegalDisclaimerModal.test.tsx":
      "legalTest" in overrides
        ? overrides.legalTest
        : [
            'const fixture = "2.4.0";',
            'render(<LegalDisclaimerModal appVersion="2026.12.08" />);',
            'expect(logEvent).toHaveBeenCalledWith({ app_version: "2026.12.08" });',
            "",
          ].join("\n"),
    "src/services/__tests__/analyticsService.test.ts":
      "analyticsTest" in overrides
        ? overrides.analyticsTest
        : [
            'await logEvent("legal_disclaimer_accepted", { app_version: "2026.12.08" });',
            "",
          ].join("\n"),
  };

  for (const [relativePath, content] of Object.entries(files)) {
    if (content === null) {
      continue;
    }
    const fullPath = path.join(rootDir, relativePath);
    fs.mkdirSync(path.dirname(fullPath), { recursive: true });
    fs.writeFileSync(fullPath, content, "utf8");
  }

  return rootDir;
}

describe("bumpVersion", () => {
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

  it("bumps Release Version to local YYYY.MM.DD and increments Android and iOS build numbers across all five target files", () => {
    const rootDir = trackTempDir(createFixtureRepo());
    const localNextDay = new Date(2026, 11, 9, 23, 30, 0); // 2026-12-09 23:30 local time

    const result = bumpVersion({ rootDir, now: localNextDay, dryRun: false });

    expect(result).toEqual({
      dryRun: false,
      previousReleaseVersion: "2026.12.08",
      nextReleaseVersion: "2026.12.09",
      previousAndroidVersionCode: 48,
      nextAndroidVersionCode: 49,
      previousIosBuildNumber: "48",
      nextIosBuildNumber: "49",
      targetFiles: TARGET_FILES,
    });

    const updatedAppJsonRaw = fs.readFileSync(path.join(rootDir, "app.json"), "utf8");
    const updatedAppJson = JSON.parse(updatedAppJsonRaw);
    expect(updatedAppJson.expo.version).toBe("2026.12.09");
    expect(updatedAppJson.expo.android.versionCode).toBe(49);
    expect(typeof updatedAppJson.expo.android.versionCode).toBe("number");
    expect(updatedAppJson.expo.ios.buildNumber).toBe("49");
    expect(typeof updatedAppJson.expo.ios.buildNumber).toBe("string");
    // Preserves no-trailing-newline formatting of original app.json
    expect(updatedAppJsonRaw.endsWith("\n")).toBe(false);

    const updatedGradle = fs.readFileSync(
      path.join(rootDir, "android/app/build.gradle"),
      "utf8"
    );
    expect(updatedGradle).toContain("        versionCode 49\n");
    expect(updatedGradle).toContain('        versionName "2026.12.09"\n');

    const updatedPlist = fs.readFileSync(
      path.join(rootDir, "ios/Interval/Info.plist"),
      "utf8"
    );
    expect(updatedPlist).toContain(
      "<key>CFBundleShortVersionString</key>\n    <string>2026.12.09</string>"
    );
    // Syncs drifted CFBundleVersion (42 -> 49) from Expo iOS buildNumber
    expect(updatedPlist).toContain(
      "<key>CFBundleVersion</key>\n    <string>49</string>"
    );

    const updatedLegalTest = fs.readFileSync(
      path.join(rootDir, "src/components/__tests__/LegalDisclaimerModal.test.tsx"),
      "utf8"
    );
    expect(updatedLegalTest).toContain('const fixture = "2.4.0";');
    expect(updatedLegalTest).toContain('appVersion="2026.12.09"');
    expect(updatedLegalTest).toContain('{ app_version: "2026.12.09" }');
    expect(updatedLegalTest).not.toContain("2026.12.08");

    const updatedAnalyticsTest = fs.readFileSync(
      path.join(rootDir, "src/services/__tests__/analyticsService.test.ts"),
      "utf8"
    );
    expect(updatedAnalyticsTest).toContain('{ app_version: "2026.12.09" }');
    expect(updatedAnalyticsTest).not.toContain("2026.12.08");
  });

  it("keeps the 3-segment YYYY.MM.DD Release Version unchanged on same-day re-runs while still incrementing build numbers", () => {
    const rootDir = trackTempDir(createFixtureRepo());
    const sameDay = new Date(2026, 11, 8, 15, 0, 0); // 2026-12-08 local time

    const result = bumpVersion({ rootDir, now: sameDay, dryRun: false });

    expect(result.previousReleaseVersion).toBe("2026.12.08");
    expect(result.nextReleaseVersion).toBe("2026.12.08");
    expect(result.previousAndroidVersionCode).toBe(48);
    expect(result.nextAndroidVersionCode).toBe(49);
    expect(result.previousIosBuildNumber).toBe("48");
    expect(result.nextIosBuildNumber).toBe("49");

    const updatedAppJson = JSON.parse(
      fs.readFileSync(path.join(rootDir, "app.json"), "utf8")
    );
    expect(updatedAppJson.expo.version).toBe("2026.12.08");
    expect(updatedAppJson.expo.android.versionCode).toBe(49);
    expect(updatedAppJson.expo.ios.buildNumber).toBe("49");

    const updatedGradle = fs.readFileSync(
      path.join(rootDir, "android/app/build.gradle"),
      "utf8"
    );
    expect(updatedGradle).toContain("versionCode 49");
    expect(updatedGradle).toContain('versionName "2026.12.08"');

    const updatedPlist = fs.readFileSync(
      path.join(rootDir, "ios/Interval/Info.plist"),
      "utf8"
    );
    expect(updatedPlist).toContain(
      "<key>CFBundleShortVersionString</key>\n    <string>2026.12.08</string>"
    );
    expect(updatedPlist).toContain(
      "<key>CFBundleVersion</key>\n    <string>49</string>"
    );
  });

  it("returns the planned summary without modifying any files when dryRun is true", () => {
    const rootDir = trackTempDir(createFixtureRepo());
    const beforeContents = readFileSnapshots(rootDir);

    const result = bumpVersion({
      rootDir,
      now: new Date(2026, 11, 9, 10, 0, 0),
      dryRun: true,
    });

    expect(result).toEqual({
      dryRun: true,
      previousReleaseVersion: "2026.12.08",
      nextReleaseVersion: "2026.12.09",
      previousAndroidVersionCode: 48,
      nextAndroidVersionCode: 49,
      previousIosBuildNumber: "48",
      nextIosBuildNumber: "49",
      targetFiles: TARGET_FILES,
    });

    expectFilesUnchanged(rootDir, beforeContents);
  });

  it("aborts atomically without modifying any file when a target file is missing", () => {
    const rootDir = trackTempDir(createFixtureRepo({ infoPlist: null }));
    const existingFiles = TARGET_FILES.filter(
      (relPath) => relPath !== "ios/Interval/Info.plist"
    );
    const beforeContents = readFileSnapshots(rootDir, existingFiles);

    expect(() =>
      bumpVersion({ rootDir, now: new Date(2026, 11, 9, 10, 0, 0) })
    ).toThrow(/ios\/Interval\/Info\.plist/);

    expectFilesUnchanged(rootDir, beforeContents);
  });

  it("aborts atomically when app.json is missing required version or build number fields", () => {
    const rootDir = trackTempDir(
      createFixtureRepo({
        appJson: JSON.stringify({
          expo: {
            version: "2026.12.08",
            ios: { buildNumber: "not-a-number" },
            android: { versionCode: 48 },
          },
        }),
      })
    );
    const beforeContents = readFileSnapshots(rootDir);

    expect(() =>
      bumpVersion({ rootDir, now: new Date(2026, 11, 9, 10, 0, 0) })
    ).toThrow(/ios\.buildNumber/);

    expectFilesUnchanged(rootDir, beforeContents);
  });

  it("aborts atomically when android/app/build.gradle lacks the expected versionName", () => {
    const rootDir = trackTempDir(
      createFixtureRepo({
        buildGradle: [
          "android {",
          "    defaultConfig {",
          "        versionCode 48",
          '        versionName "2026.01.01"',
          "    }",
          "}",
          "",
        ].join("\n"),
      })
    );
    const beforeContents = readFileSnapshots(rootDir);

    expect(() =>
      bumpVersion({ rootDir, now: new Date(2026, 11, 9, 10, 0, 0) })
    ).toThrow(/build\.gradle.*versionName/i);

    expectFilesUnchanged(rootDir, beforeContents);
  });

  it("aborts atomically when Info.plist lacks CFBundleVersion or expected CFBundleShortVersionString", () => {
    const rootDir = trackTempDir(
      createFixtureRepo({
        infoPlist: [
          '<?xml version="1.0" encoding="UTF-8"?>',
          '<plist version="1.0">',
          "  <dict>",
          "    <key>CFBundleShortVersionString</key>",
          "    <string>2026.12.08</string>",
          "  </dict>",
          "</plist>",
        ].join("\n"),
      })
    );
    const beforeContents = readFileSnapshots(rootDir);

    expect(() =>
      bumpVersion({ rootDir, now: new Date(2026, 11, 9, 10, 0, 0) })
    ).toThrow(/Info\.plist.*CFBundleVersion/i);

    expectFilesUnchanged(rootDir, beforeContents);
  });

  it("aborts atomically when a version-asserting test file lacks the previous Release Version", () => {
    const rootDir = trackTempDir(
      createFixtureRepo({
        analyticsTest: 'await logEvent("other_event", { app_version: "1.0.0" });\n',
      })
    );
    const beforeContents = readFileSnapshots(rootDir);

    expect(() =>
      bumpVersion({ rootDir, now: new Date(2026, 11, 9, 10, 0, 0) })
    ).toThrow(/analyticsService\.test\.ts/);

    expectFilesUnchanged(rootDir, beforeContents);
  });

  it("leaves unrelated files mentioning the previous Release Version untouched", () => {
    const rootDir = trackTempDir(createFixtureRepo());
    const unrelatedFiles = {
      "docs/adr/001-release-notes.md": "# ADR\n\nReleased on 2026.12.08.\n",
      "ios/Interval.xcodeproj/project.pbxproj":
        "MARKETING_VERSION = 2026.12.08;\nCURRENT_PROJECT_VERSION = 42;\n",
    };

    for (const [relPath, content] of Object.entries(unrelatedFiles)) {
      const fullPath = path.join(rootDir, relPath);
      fs.mkdirSync(path.dirname(fullPath), { recursive: true });
      fs.writeFileSync(fullPath, content, "utf8");
    }

    bumpVersion({ rootDir, now: new Date(2026, 11, 9, 10, 0, 0) });

    expectFilesUnchanged(rootDir, unrelatedFiles);
  });
});
