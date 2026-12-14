const { execSync } = require("child_process");
const fs = require("fs");
const path = require("path");

const DEFAULT_OUTPUT_DIR = "./dist/builds";
const APP_JSON_FILENAME = "app.json";

function formatLocalDate(date) {
  if (!(date instanceof Date) || Number.isNaN(date.getTime())) {
    throw new Error("Invalid date provided for local Android build filename");
  }
  const year = String(date.getFullYear());
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function resolveBuildNumber(appConfig) {
  const expo = appConfig && appConfig.expo;
  const androidVersionCode = expo && expo.android && expo.android.versionCode;
  const iosBuildNumber = expo && expo.ios && expo.ios.buildNumber;

  if (androidVersionCode !== undefined && androidVersionCode !== null) {
    if (!Number.isInteger(androidVersionCode) || androidVersionCode <= 0) {
      throw new Error(
        `Invalid expo.android.versionCode in ${APP_JSON_FILENAME}: expected a positive integer`
      );
    }
    return String(androidVersionCode);
  }

  if (iosBuildNumber !== undefined && iosBuildNumber !== null) {
    const isValidString =
      typeof iosBuildNumber === "string" &&
      /^\d+$/.test(iosBuildNumber) &&
      Number.parseInt(iosBuildNumber, 10) > 0;
    const isValidNumber =
      Number.isInteger(iosBuildNumber) && iosBuildNumber > 0;

    if (!isValidString && !isValidNumber) {
      throw new Error(
        `Invalid expo.ios.buildNumber in ${APP_JSON_FILENAME}: expected a positive integer string`
      );
    }
    return String(iosBuildNumber);
  }

  throw new Error(
    `Missing build number in ${APP_JSON_FILENAME}: expected expo.android.versionCode or expo.ios.buildNumber`
  );
}

function readAppConfig(rootDir) {
  const appJsonPath = path.join(rootDir, APP_JSON_FILENAME);
  if (!fs.existsSync(appJsonPath)) {
    throw new Error(`Missing required Expo config file: ${APP_JSON_FILENAME}`);
  }

  const rawAppJson = fs.readFileSync(appJsonPath, "utf8");
  try {
    return JSON.parse(rawAppJson);
  } catch (error) {
    throw new Error(`Invalid JSON in ${APP_JSON_FILENAME}: ${error.message}`);
  }
}

function createLocalAndroidBuildCommand({
  rootDir = path.resolve(__dirname, ".."),
  now = new Date(),
  outputDir = DEFAULT_OUTPUT_DIR,
} = {}) {
  const appConfig = readAppConfig(rootDir);
  const buildNumber = resolveBuildNumber(appConfig);
  const date = formatLocalDate(now);
  const filename = `build_${date}_${buildNumber}.aab`;
  const outputPath = `${outputDir}/${filename}`;
  const command = `eas build --platform android --local --output=${outputPath}`;

  return {
    buildNumber,
    date,
    filename,
    outputPath,
    command,
  };
}

function runLocalAndroidBuild({
  rootDir = path.resolve(__dirname, ".."),
  now = new Date(),
  outputDir = DEFAULT_OUTPUT_DIR,
} = {}) {
  const { command } = createLocalAndroidBuildCommand({
    rootDir,
    now,
    outputDir,
  });

  if (!fs.existsSync(outputDir)) {
    fs.mkdirSync(outputDir, { recursive: true });
  }

  console.log(`Starting local build: ${command}`);
  execSync(command, { stdio: "inherit" });
}

if (require.main === module) {
  runLocalAndroidBuild();
}

module.exports = {
  createLocalAndroidBuildCommand,
  formatLocalDate,
  resolveBuildNumber,
  runLocalAndroidBuild,
};
