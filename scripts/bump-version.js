const fs = require("fs");
const path = require("path");

const TARGET_FILES = [
  "app.json",
  "android/app/build.gradle",
  "ios/Interval/Info.plist",
  "src/components/__tests__/LegalDisclaimerModal.test.tsx",
  "src/services/__tests__/analyticsService.test.ts",
];

function formatLocalReleaseVersion(date) {
  const year = String(date.getFullYear());
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}.${month}.${day}`;
}

function escapeRegExp(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function readTargetFile(rootDir, relativePath) {
  const fullPath = path.join(rootDir, relativePath);
  if (!fs.existsSync(fullPath)) {
    throw new Error(`Missing required target file: ${relativePath}`);
  }
  return {
    relativePath,
    fullPath,
    content: fs.readFileSync(fullPath, "utf8"),
  };
}

function replaceRequiredPattern(content, pattern, replacement, errorMessage) {
  if (!pattern.test(content)) {
    throw new Error(errorMessage);
  }
  return content.replace(pattern, replacement);
}

function replaceRequiredVersionLiteral(
  content,
  previousReleaseVersion,
  nextReleaseVersion,
  relativePath
) {
  if (!content.includes(previousReleaseVersion)) {
    throw new Error(
      `Expected Release Version "${previousReleaseVersion}" not found in ${relativePath}`
    );
  }
  return content.split(previousReleaseVersion).join(nextReleaseVersion);
}

function parseAndValidateAppConfig(rawAppJson) {
  let appConfig;
  try {
    appConfig = JSON.parse(rawAppJson);
  } catch (error) {
    throw new Error(`Invalid JSON in app.json: ${error.message}`);
  }

  const expo = appConfig && appConfig.expo;
  const previousReleaseVersion = expo && expo.version;
  const previousAndroidVersionCode = expo && expo.android && expo.android.versionCode;
  const previousIosBuildNumber = expo && expo.ios && expo.ios.buildNumber;

  if (typeof previousReleaseVersion !== "string" || previousReleaseVersion.trim() === "") {
    throw new Error("Expected non-empty string expo.version in app.json");
  }
  if (!Number.isInteger(previousAndroidVersionCode) || previousAndroidVersionCode < 0) {
    throw new Error("Expected non-negative integer expo.android.versionCode in app.json");
  }
  if (typeof previousIosBuildNumber !== "string" || !/^\d+$/.test(previousIosBuildNumber)) {
    throw new Error("Expected numeric string expo.ios.buildNumber in app.json");
  }

  return {
    appConfig,
    previousReleaseVersion,
    previousAndroidVersionCode,
    previousIosBuildNumber,
  };
}

function bumpVersion({
  rootDir = path.resolve(__dirname, ".."),
  now = new Date(),
  dryRun = false,
} = {}) {
  const appJsonFile = readTargetFile(rootDir, "app.json");
  const gradleFile = readTargetFile(rootDir, "android/app/build.gradle");
  const plistFile = readTargetFile(rootDir, "ios/Interval/Info.plist");
  const legalTestFile = readTargetFile(
    rootDir,
    "src/components/__tests__/LegalDisclaimerModal.test.tsx"
  );
  const analyticsTestFile = readTargetFile(
    rootDir,
    "src/services/__tests__/analyticsService.test.ts"
  );

  const {
    appConfig,
    previousReleaseVersion,
    previousAndroidVersionCode,
    previousIosBuildNumber,
  } = parseAndValidateAppConfig(appJsonFile.content);

  // Apple App Store Connect enforces a maximum of three dot-separated integer
  // segments for CFBundleShortVersionString (ITMS-90060). Re-running on the same
  // calendar date therefore retains YYYY.MM.DD while still incrementing build numbers.
  const nextReleaseVersion = formatLocalReleaseVersion(now);
  const nextAndroidVersionCode = previousAndroidVersionCode + 1;
  const nextIosBuildNumber = String(Number.parseInt(previousIosBuildNumber, 10) + 1);

  const appJsonTrailingNewline = appJsonFile.content.endsWith("\n") ? "\n" : "";
  appConfig.expo.version = nextReleaseVersion;
  appConfig.expo.android.versionCode = nextAndroidVersionCode;
  appConfig.expo.ios.buildNumber = nextIosBuildNumber;
  const updatedAppJson = JSON.stringify(appConfig, null, 2) + appJsonTrailingNewline;

  const updatedGradleWithCode = replaceRequiredPattern(
    gradleFile.content,
    /^([ \t]*versionCode[ \t]+)\d+([ \t]*)$/m,
    `$1${nextAndroidVersionCode}$2`,
    "android/app/build.gradle: expected versionCode field not found"
  );
  const updatedGradle = replaceRequiredPattern(
    updatedGradleWithCode,
    new RegExp(
      `^([ \\t]*versionName[ \\t]+")${escapeRegExp(previousReleaseVersion)}("[ \\t]*)$`,
      "m"
    ),
    `$1${nextReleaseVersion}$2`,
    `android/app/build.gradle: expected versionName "${previousReleaseVersion}" not found`
  );

  const updatedPlistWithShortVersion = replaceRequiredPattern(
    plistFile.content,
    new RegExp(
      `(<key>CFBundleShortVersionString<\\/key>\\s*<string>)${escapeRegExp(
        previousReleaseVersion
      )}(<\\/string>)`
    ),
    `$1${nextReleaseVersion}$2`,
    `ios/Interval/Info.plist: expected CFBundleShortVersionString "${previousReleaseVersion}" not found`
  );
  const updatedPlist = replaceRequiredPattern(
    updatedPlistWithShortVersion,
    /(<key>CFBundleVersion<\/key>\s*<string>)\d+(<\/string>)/,
    `$1${nextIosBuildNumber}$2`,
    "ios/Interval/Info.plist: expected numeric CFBundleVersion not found"
  );

  const updatedLegalTest = replaceRequiredVersionLiteral(
    legalTestFile.content,
    previousReleaseVersion,
    nextReleaseVersion,
    legalTestFile.relativePath
  );
  const updatedAnalyticsTest = replaceRequiredVersionLiteral(
    analyticsTestFile.content,
    previousReleaseVersion,
    nextReleaseVersion,
    analyticsTestFile.relativePath
  );

  const plannedWrites = [
    { path: appJsonFile.fullPath, content: updatedAppJson },
    { path: gradleFile.fullPath, content: updatedGradle },
    { path: plistFile.fullPath, content: updatedPlist },
    { path: legalTestFile.fullPath, content: updatedLegalTest },
    { path: analyticsTestFile.fullPath, content: updatedAnalyticsTest },
  ];

  if (!dryRun) {
    for (const write of plannedWrites) {
      fs.writeFileSync(write.path, write.content, "utf8");
    }
  }

  return {
    dryRun: Boolean(dryRun),
    previousReleaseVersion,
    nextReleaseVersion,
    previousAndroidVersionCode,
    nextAndroidVersionCode,
    previousIosBuildNumber,
    nextIosBuildNumber,
    updatedFiles: [...TARGET_FILES],
  };
}

function formatSummary(summary) {
  const header = summary.dryRun
    ? "Version bump (dry run - no files modified):"
    : "Version bump complete:";
  const filesHeading = summary.dryRun ? "Target files:" : "Updated files:";
  const fileLines = summary.updatedFiles.map((file) => `  - ${file}`);

  return [
    header,
    `  Release Version:     ${summary.previousReleaseVersion} -> ${summary.nextReleaseVersion}`,
    `  Android versionCode: ${summary.previousAndroidVersionCode} -> ${summary.nextAndroidVersionCode}`,
    `  iOS buildNumber:     ${summary.previousIosBuildNumber} -> ${summary.nextIosBuildNumber}`,
    filesHeading,
    ...fileLines,
  ].join("\n");
}

function runCli(argv = process.argv.slice(2)) {
  let dryRun = false;

  for (const arg of argv) {
    if (arg === "--dry-run") {
      dryRun = true;
    } else {
      console.error(`Unknown option: ${arg}`);
      console.error("Usage: node scripts/bump-version.js [--dry-run]");
      process.exitCode = 1;
      return;
    }
  }

  try {
    const summary = bumpVersion({
      rootDir: path.resolve(__dirname, ".."),
      now: new Date(),
      dryRun,
    });
    console.log(formatSummary(summary));
  } catch (error) {
    console.error(`Version bump failed: ${error.message}`);
    process.exitCode = 1;
  }
}

if (require.main === module) {
  runCli();
}

module.exports = {
  bumpVersion,
};
