const { spawnSync } = require("child_process");
const fs = require("fs");
const os = require("os");
const path = require("path");

const { bumpVersion } = require("../bump-version");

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
      updatedFiles: [
        "app.json",
        "android/app/build.gradle",
        "ios/Interval/Info.plist",
        "src/components/__tests__/LegalDisclaimerModal.test.tsx",
        "src/services/__tests__/analyticsService.test.ts",
      ],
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
    const targetPaths = [
      "app.json",
      "android/app/build.gradle",
      "ios/Interval/Info.plist",
      "src/components/__tests__/LegalDisclaimerModal.test.tsx",
      "src/services/__tests__/analyticsService.test.ts",
    ];
    const beforeContents = Object.fromEntries(
      targetPaths.map((relPath) => [
        relPath,
        fs.readFileSync(path.join(rootDir, relPath), "utf8"),
      ])
    );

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
      updatedFiles: targetPaths,
    });

    for (const relPath of targetPaths) {
      expect(fs.readFileSync(path.join(rootDir, relPath), "utf8")).toBe(
        beforeContents[relPath]
      );
    }
  });

  it("aborts atomically without modifying any file when a target file is missing", () => {
    const rootDir = trackTempDir(createFixtureRepo({ infoPlist: null }));
    const existingFiles = [
      "app.json",
      "android/app/build.gradle",
      "src/components/__tests__/LegalDisclaimerModal.test.tsx",
      "src/services/__tests__/analyticsService.test.ts",
    ];
    const beforeContents = Object.fromEntries(
      existingFiles.map((relPath) => [
        relPath,
        fs.readFileSync(path.join(rootDir, relPath), "utf8"),
      ])
    );

    expect(() =>
      bumpVersion({ rootDir, now: new Date(2026, 11, 9, 10, 0, 0) })
    ).toThrow(/ios\/Interval\/Info\.plist/);

    for (const relPath of existingFiles) {
      expect(fs.readFileSync(path.join(rootDir, relPath), "utf8")).toBe(
        beforeContents[relPath]
      );
    }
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
    const beforeGradle = fs.readFileSync(
      path.join(rootDir, "android/app/build.gradle"),
      "utf8"
    );

    expect(() =>
      bumpVersion({ rootDir, now: new Date(2026, 11, 9, 10, 0, 0) })
    ).toThrow(/ios\.buildNumber/);

    expect(
      fs.readFileSync(path.join(rootDir, "android/app/build.gradle"), "utf8")
    ).toBe(beforeGradle);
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
    const beforeAppJson = fs.readFileSync(path.join(rootDir, "app.json"), "utf8");

    expect(() =>
      bumpVersion({ rootDir, now: new Date(2026, 11, 9, 10, 0, 0) })
    ).toThrow(/build\.gradle.*versionName/i);

    expect(fs.readFileSync(path.join(rootDir, "app.json"), "utf8")).toBe(
      beforeAppJson
    );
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
    const beforeAppJson = fs.readFileSync(path.join(rootDir, "app.json"), "utf8");

    expect(() =>
      bumpVersion({ rootDir, now: new Date(2026, 11, 9, 10, 0, 0) })
    ).toThrow(/Info\.plist.*CFBundleVersion/i);

    expect(fs.readFileSync(path.join(rootDir, "app.json"), "utf8")).toBe(
      beforeAppJson
    );
  });

  it("aborts atomically when a version-asserting test file lacks the previous Release Version", () => {
    const rootDir = trackTempDir(
      createFixtureRepo({
        analyticsTest: 'await logEvent("other_event", { app_version: "1.0.0" });\n',
      })
    );
    const targetPaths = [
      "app.json",
      "android/app/build.gradle",
      "ios/Interval/Info.plist",
      "src/components/__tests__/LegalDisclaimerModal.test.tsx",
      "src/services/__tests__/analyticsService.test.ts",
    ];
    const beforeContents = Object.fromEntries(
      targetPaths.map((relPath) => [
        relPath,
        fs.readFileSync(path.join(rootDir, relPath), "utf8"),
      ])
    );

    expect(() =>
      bumpVersion({ rootDir, now: new Date(2026, 11, 9, 10, 0, 0) })
    ).toThrow(/analyticsService\.test\.ts/);

    for (const relPath of targetPaths) {
      expect(fs.readFileSync(path.join(rootDir, relPath), "utf8")).toBe(
        beforeContents[relPath]
      );
    }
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

    for (const [relPath, expectedContent] of Object.entries(unrelatedFiles)) {
      expect(fs.readFileSync(path.join(rootDir, relPath), "utf8")).toBe(
        expectedContent
      );
    }
  });

  it("prints a concise before/after summary in CLI --dry-run mode without modifying files", () => {
    const scriptPath = path.resolve(__dirname, "..", "bump-version.js");
    const appJsonPath = path.resolve(__dirname, "..", "..", "app.json");
    const appJsonBefore = fs.readFileSync(appJsonPath, "utf8");
    const currentAppConfig = JSON.parse(appJsonBefore);

    const run = spawnSync(process.execPath, [scriptPath, "--dry-run"], {
      encoding: "utf8",
    });

    expect(run.status).toBe(0);
    expect(run.stdout).toMatch(/dry run/i);
    expect(run.stdout).toContain(currentAppConfig.expo.version);
    expect(run.stdout).toContain(
      `${currentAppConfig.expo.android.versionCode} -> ${
        currentAppConfig.expo.android.versionCode + 1
      }`
    );
    expect(run.stdout).toContain(
      `${currentAppConfig.expo.ios.buildNumber} -> ${
        Number.parseInt(currentAppConfig.expo.ios.buildNumber, 10) + 1
      }`
    );
    expect(run.stdout).toContain("app.json");
    expect(run.stdout).toContain("android/app/build.gradle");
    expect(run.stdout).toContain("ios/Interval/Info.plist");
    expect(run.stdout).toContain(
      "src/components/__tests__/LegalDisclaimerModal.test.tsx"
    );
    expect(run.stdout).toContain(
      "src/services/__tests__/analyticsService.test.ts"
    );
    expect(fs.readFileSync(appJsonPath, "utf8")).toBe(appJsonBefore);
  });

  it("exits non-zero when an unsupported CLI flag is provided", () => {
    const scriptPath = path.resolve(__dirname, "..", "bump-version.js");
    const run = spawnSync(process.execPath, [scriptPath, "--unknown-flag"], {
      encoding: "utf8",
    });

    expect(run.status).not.toBe(0);
    expect(run.stderr).toMatch(/unknown option/i);
  });
});
