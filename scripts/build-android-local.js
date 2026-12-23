const path = require("path");
const {
  PLATFORM_CONFIG,
  createLocalBuildCommand,
  formatLocalDate,
  resolveBuildNumber,
  runLocalBuild,
} = require("./build-deploy-local");

const DEFAULT_OUTPUT_DIR = PLATFORM_CONFIG.android.defaultOutputDir;

function createLocalAndroidBuildCommand({
  rootDir = path.resolve(__dirname, ".."),
  now = new Date(),
  outputDir = DEFAULT_OUTPUT_DIR,
} = {}) {
  const { buildNumber, date, filename, outputPath, command } =
    createLocalBuildCommand({
      platform: "android",
      rootDir,
      now,
      outputDir,
    });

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
  spawnProcess,
  stdout,
  stderr,
} = {}) {
  return runLocalBuild({
    platform: "android",
    rootDir,
    now,
    outputDir,
    spawnProcess,
    stdout,
    stderr,
  });
}

if (require.main === module) {
  runLocalAndroidBuild().catch((error) => {
    console.error(error.message);
    process.exit(1);
  });
}

module.exports = {
  createLocalAndroidBuildCommand,
  formatLocalDate,
  resolveBuildNumber,
  runLocalAndroidBuild,
};
