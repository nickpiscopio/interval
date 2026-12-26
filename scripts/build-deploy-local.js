const { spawn } = require("child_process");
const fs = require("fs");
const path = require("path");

const DEFAULT_BUILDS_ROOT_DIR = "./dist/builds";
const APP_JSON_FILENAME = "app.json";
const RELEASE_NOTES_FILENAME = "release-notes.json";
const MAX_RELEASE_NOTES_BULLETS = 5;
const MAX_RELEASE_NOTES_CHARS_PER_LOCALE = 500;
const REQUIRED_RELEASE_NOTE_LOCALES = ["en", "es"];

const PLATFORM_CONFIG = {
  android: {
    extension: ".aab",
    defaultOutputDir: `${DEFAULT_BUILDS_ROOT_DIR}/android`,
  },
  ios: {
    extension: ".ipa",
    defaultOutputDir: `${DEFAULT_BUILDS_ROOT_DIR}/ios`,
  },
};

function assertSupportedPlatform(platform) {
  if (!Object.prototype.hasOwnProperty.call(PLATFORM_CONFIG, platform)) {
    throw new Error(
      `Unsupported platform "${platform}": expected "android" or "ios"`
    );
  }
  return PLATFORM_CONFIG[platform];
}

function formatLocalDate(date) {
  if (!(date instanceof Date) || Number.isNaN(date.getTime())) {
    throw new Error("Invalid date provided for local build filename");
  }
  const year = String(date.getFullYear());
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function validateAndroidVersionCode(value) {
  if (!Number.isInteger(value) || value <= 0) {
    throw new Error(
      `Invalid expo.android.versionCode in ${APP_JSON_FILENAME}: expected a positive integer`
    );
  }
  return String(value);
}

function validateIosBuildNumber(value) {
  const isValidString =
    typeof value === "string" &&
    /^\d+$/.test(value) &&
    Number.parseInt(value, 10) > 0;
  const isValidNumber = Number.isInteger(value) && value > 0;

  if (!isValidString && !isValidNumber) {
    throw new Error(
      `Invalid expo.ios.buildNumber in ${APP_JSON_FILENAME}: expected a positive integer string`
    );
  }
  return String(value);
}

function resolveBuildNumber(appConfig, platform = "android") {
  assertSupportedPlatform(platform);
  const expo = appConfig && appConfig.expo;
  const androidVersionCode = expo && expo.android && expo.android.versionCode;
  const iosBuildNumber = expo && expo.ios && expo.ios.buildNumber;

  if (platform === "ios") {
    if (iosBuildNumber !== undefined && iosBuildNumber !== null) {
      return validateIosBuildNumber(iosBuildNumber);
    }
    if (androidVersionCode !== undefined && androidVersionCode !== null) {
      return validateAndroidVersionCode(androidVersionCode);
    }
  } else {
    if (androidVersionCode !== undefined && androidVersionCode !== null) {
      return validateAndroidVersionCode(androidVersionCode);
    }
    if (iosBuildNumber !== undefined && iosBuildNumber !== null) {
      return validateIosBuildNumber(iosBuildNumber);
    }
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

function validateReleaseNotes(rawNotes) {
  if (!rawNotes || typeof rawNotes !== "object" || Array.isArray(rawNotes)) {
    throw new Error(
      `Invalid ${RELEASE_NOTES_FILENAME}: expected a JSON object with "en" and "es" arrays`
    );
  }

  const normalized = {};

  for (const locale of REQUIRED_RELEASE_NOTE_LOCALES) {
    const entries = rawNotes[locale];
    if (!Array.isArray(entries)) {
      throw new Error(
        `Invalid ${RELEASE_NOTES_FILENAME}: "${locale}" must be an array of 1 to ${MAX_RELEASE_NOTES_BULLETS} bullet strings`
      );
    }
    if (entries.length === 0) {
      throw new Error(
        `Invalid ${RELEASE_NOTES_FILENAME}: "${locale}" must contain at least 1 bullet entry`
      );
    }
    if (entries.length > MAX_RELEASE_NOTES_BULLETS) {
      throw new Error(
        `Invalid ${RELEASE_NOTES_FILENAME}: "${locale}" has ${entries.length} bullets, maximum allowed is ${MAX_RELEASE_NOTES_BULLETS}`
      );
    }

    normalized[locale] = entries.map((entry) => {
      if (typeof entry !== "string" || entry.trim().length === 0) {
        throw new Error(
          `Invalid ${RELEASE_NOTES_FILENAME}: "${locale}" entries must be non-empty strings`
        );
      }
      return entry.trim();
    });

    const formattedLength = [...formatBulletList(normalized[locale])].length;
    if (formattedLength > MAX_RELEASE_NOTES_CHARS_PER_LOCALE) {
      throw new Error(
        `Invalid ${RELEASE_NOTES_FILENAME}: "${locale}" formatted release notes are ${formattedLength} Unicode characters, maximum allowed is ${MAX_RELEASE_NOTES_CHARS_PER_LOCALE}`
      );
    }
  }

  return normalized;
}

function readReleaseNotes(rootDir = path.resolve(__dirname, "..")) {
  const releaseNotesPath = path.join(rootDir, RELEASE_NOTES_FILENAME);
  if (!fs.existsSync(releaseNotesPath)) {
    throw new Error(
      `Missing required release notes file: ${RELEASE_NOTES_FILENAME}`
    );
  }

  const rawReleaseNotes = fs.readFileSync(releaseNotesPath, "utf8");
  let parsed;
  try {
    parsed = JSON.parse(rawReleaseNotes);
  } catch (error) {
    throw new Error(
      `Invalid JSON in ${RELEASE_NOTES_FILENAME}: ${error.message}`
    );
  }

  return validateReleaseNotes(parsed);
}

function formatBulletList(entries) {
  return entries.map((entry) => `- ${entry}`).join("\n");
}

function formatReleaseNotes(releaseNotes, platform) {
  const validated = validateReleaseNotes(releaseNotes);

  if (platform === "android") {
    return [
      "<en-US>",
      formatBulletList(validated.en),
      "</en-US>",
      "<es-ES>",
      formatBulletList(validated.es),
      "</es-ES>",
    ].join("\n");
  }

  if (platform === "ios") {
    return formatBulletList(validated.en);
  }

  if (platform === "all") {
    return [
      "Release Notes (Android):",
      formatReleaseNotes(validated, "android"),
      "",
      "Release Notes (iOS):",
      formatReleaseNotes(validated, "ios"),
    ].join("\n");
  }

  throw new Error(
    `Unsupported platform "${platform}": expected "android", "ios", or "all"`
  );
}

function writeReleaseNotes(stdout, releaseNotes, platform) {
  if (platform === "all") {
    stdout.write(`\n${formatReleaseNotes(releaseNotes, "all")}\n`);
    return;
  }

  const label = platform === "android" ? "Android" : "iOS";
  stdout.write(
    `\nRelease Notes (${label}):\n${formatReleaseNotes(releaseNotes, platform)}\n`
  );
}

async function withReleaseNotes(
  { printReleaseNotes = true, rootDir, stdout, platform },
  action
) {
  const releaseNotes = printReleaseNotes ? readReleaseNotes(rootDir) : null;
  const result = await action();
  if (releaseNotes) {
    writeReleaseNotes(stdout, releaseNotes, platform);
  }
  return result;
}

function createLocalBuildCommand({
  platform,
  rootDir = path.resolve(__dirname, ".."),
  now = new Date(),
  outputDir,
} = {}) {
  const config = assertSupportedPlatform(platform);
  const resolvedOutputDir = outputDir || config.defaultOutputDir;
  const appConfig = readAppConfig(rootDir);
  const buildNumber = resolveBuildNumber(appConfig, platform);
  const date = formatLocalDate(now);
  const filename = `build_${date}_${buildNumber}${config.extension}`;
  const outputPath = `${resolvedOutputDir}/${filename}`;
  const args = [
    "build",
    "--platform",
    platform,
    "--profile",
    "production",
    "--local",
    `--output=${outputPath}`,
  ];
  const command = `eas ${args.join(" ")}`;

  return {
    platform,
    buildNumber,
    date,
    filename,
    outputDir: resolvedOutputDir,
    outputPath,
    args,
    command,
  };
}

function pipeWithPrefix(source, target, prefix) {
  if (!source) {
    return;
  }
  let buffer = "";
  source.on("data", (chunk) => {
    buffer += chunk.toString("utf8");
    const lines = buffer.split("\n");
    buffer = lines.pop();
    for (const line of lines) {
      target.write(`${prefix} ${line}\n`);
    }
  });
  source.on("end", () => {
    if (buffer.length > 0) {
      target.write(`${prefix} ${buffer}\n`);
      buffer = "";
    }
  });
}

function spawnEasCommand({
  args,
  label,
  prefix,
  spawnProcess = spawn,
  stdout = process.stdout,
  stderr = process.stderr,
}) {
  return new Promise((resolve, reject) => {
    const usePipedStdio = Boolean(prefix);
    const child = spawnProcess("eas", args, {
      stdio: usePipedStdio ? ["ignore", "pipe", "pipe"] : "inherit",
    });

    if (usePipedStdio) {
      pipeWithPrefix(child.stdout, stdout, prefix);
      pipeWithPrefix(child.stderr, stderr, prefix);
    }

    child.on("error", (error) => {
      reject(new Error(`${label} failed to start: ${error.message}`));
    });

    child.on("close", (code, signal) => {
      if (code === 0) {
        resolve();
        return;
      }
      if (signal) {
        reject(new Error(`${label} terminated by signal ${signal}`));
        return;
      }
      reject(new Error(`${label} failed with exit code ${code}`));
    });
  });
}

async function runLocalBuild({
  platform,
  rootDir = path.resolve(__dirname, ".."),
  now = new Date(),
  outputDir,
  prefix,
  printReleaseNotes = true,
  spawnProcess = spawn,
  stdout = process.stdout,
  stderr = process.stderr,
} = {}) {
  const buildSpec = createLocalBuildCommand({
    platform,
    rootDir,
    now,
    outputDir,
  });

  return withReleaseNotes(
    { printReleaseNotes, rootDir, stdout, platform },
    async () => {
      if (!fs.existsSync(buildSpec.outputDir)) {
        fs.mkdirSync(buildSpec.outputDir, { recursive: true });
      }

      const startMessage = `Starting local ${platform} build: ${buildSpec.command}\n`;
      stdout.write(prefix ? `${prefix} ${startMessage}` : startMessage);

      await spawnEasCommand({
        args: buildSpec.args,
        label: `${platform} build`,
        prefix,
        spawnProcess,
        stdout,
        stderr,
      });

      return buildSpec;
    }
  );
}

async function runLocalBuildAll({
  rootDir = path.resolve(__dirname, ".."),
  now = new Date(),
  buildsRootDir = DEFAULT_BUILDS_ROOT_DIR,
  printReleaseNotes = true,
  spawnProcess = spawn,
  stdout = process.stdout,
  stderr = process.stderr,
} = {}) {
  return withReleaseNotes(
    { printReleaseNotes, rootDir, stdout, platform: "all" },
    async () => {
      const platforms = ["android", "ios"];
      const settled = await Promise.allSettled(
        platforms.map((platform) =>
          runLocalBuild({
            platform,
            rootDir,
            now,
            outputDir: `${buildsRootDir}/${platform}`,
            prefix: `[${platform}]`,
            printReleaseNotes: false,
            spawnProcess,
            stdout,
            stderr,
          })
        )
      );

      const failures = [];
      const results = {};

      settled.forEach((outcome, index) => {
        const platform = platforms[index];
        if (outcome.status === "fulfilled") {
          results[platform] = outcome.value;
        } else {
          failures.push(`${platform}: ${outcome.reason.message}`);
        }
      });

      if (failures.length > 0) {
        throw new Error(`Parallel local build failed (${failures.join("; ")})`);
      }

      return results;
    }
  );
}

const ARTIFACT_NAME_PATTERN = /^build_(\d{4}-\d{2}-\d{2})_(\d+)\.[^.]+$/;

function parseArtifactMetadata(filename) {
  const match = ARTIFACT_NAME_PATTERN.exec(filename);
  if (!match) {
    return { date: "", buildNumber: -1 };
  }
  return {
    date: match[1],
    buildNumber: Number.parseInt(match[2], 10),
  };
}

function resolveLatestArtifact({ platform, outputDir } = {}) {
  const config = assertSupportedPlatform(platform);
  const resolvedOutputDir = outputDir || config.defaultOutputDir;

  if (!fs.existsSync(resolvedOutputDir)) {
    throw new Error(
      `No ${platform} build artifacts (${config.extension}) found in ${resolvedOutputDir}. Run "npm run build:${platform}" first or pass --path=<file>.`
    );
  }

  const entries = fs
    .readdirSync(resolvedOutputDir, { withFileTypes: true })
    .filter((entry) => entry.isFile() && entry.name.endsWith(config.extension))
    .map((entry) => {
      const fullPath = `${resolvedOutputDir}/${entry.name}`;
      const stats = fs.statSync(fullPath);
      const meta = parseArtifactMetadata(entry.name);
      return {
        name: entry.name,
        fullPath,
        mtimeMs: stats.mtimeMs,
        date: meta.date,
        buildNumber: meta.buildNumber,
      };
    });

  if (entries.length === 0) {
    throw new Error(
      `No ${platform} build artifacts (${config.extension}) found in ${resolvedOutputDir}. Run "npm run build:${platform}" first or pass --path=<file>.`
    );
  }

  entries.sort((a, b) => {
    if (b.mtimeMs !== a.mtimeMs) {
      return b.mtimeMs - a.mtimeMs;
    }
    if (b.date !== a.date) {
      return b.date.localeCompare(a.date);
    }
    if (b.buildNumber !== a.buildNumber) {
      return b.buildNumber - a.buildNumber;
    }
    return b.name.localeCompare(a.name);
  });

  return entries[0].fullPath;
}

function createLocalDeployCommand({ platform, outputDir, artifactPath } = {}) {
  assertSupportedPlatform(platform);
  let resolvedArtifactPath;

  if (artifactPath) {
    if (!fs.existsSync(artifactPath)) {
      throw new Error(
        `Artifact file not found for ${platform} deploy: ${artifactPath}`
      );
    }
    resolvedArtifactPath = artifactPath;
  } else {
    resolvedArtifactPath = resolveLatestArtifact({ platform, outputDir });
  }

  const args = [
    "submit",
    "--platform",
    platform,
    "--profile",
    "production",
    `--path=${resolvedArtifactPath}`,
    "--non-interactive",
  ];
  const command = `eas ${args.join(" ")}`;

  return {
    platform,
    artifactPath: resolvedArtifactPath,
    args,
    command,
  };
}

async function runLocalDeploy({
  platform,
  rootDir = path.resolve(__dirname, ".."),
  outputDir,
  artifactPath,
  prefix,
  printReleaseNotes = true,
  spawnProcess = spawn,
  stdout = process.stdout,
  stderr = process.stderr,
} = {}) {
  const deploySpec = createLocalDeployCommand({
    platform,
    outputDir,
    artifactPath,
  });

  return withReleaseNotes(
    { printReleaseNotes, rootDir, stdout, platform },
    async () => {
      const startMessage = `Starting ${platform} deploy: ${deploySpec.command}\n`;
      stdout.write(prefix ? `${prefix} ${startMessage}` : startMessage);

      await spawnEasCommand({
        args: deploySpec.args,
        label: `${platform} deploy`,
        prefix,
        spawnProcess,
        stdout,
        stderr,
      });

      return deploySpec;
    }
  );
}

async function runBuildAndDeploy({
  platform,
  rootDir = path.resolve(__dirname, ".."),
  now = new Date(),
  outputDir,
  prefix,
  printReleaseNotes = true,
  spawnProcess = spawn,
  stdout = process.stdout,
  stderr = process.stderr,
} = {}) {
  return withReleaseNotes(
    { printReleaseNotes, rootDir, stdout, platform },
    async () => {
      const build = await runLocalBuild({
        platform,
        rootDir,
        now,
        outputDir,
        prefix,
        printReleaseNotes: false,
        spawnProcess,
        stdout,
        stderr,
      });

      const deploy = await runLocalDeploy({
        platform,
        rootDir,
        artifactPath: build.outputPath,
        prefix,
        printReleaseNotes: false,
        spawnProcess,
        stdout,
        stderr,
      });

      return { build, deploy };
    }
  );
}

async function runBuildAndDeployAll({
  rootDir = path.resolve(__dirname, ".."),
  now = new Date(),
  buildsRootDir = DEFAULT_BUILDS_ROOT_DIR,
  printReleaseNotes = true,
  spawnProcess = spawn,
  stdout = process.stdout,
  stderr = process.stderr,
} = {}) {
  return withReleaseNotes(
    { printReleaseNotes, rootDir, stdout, platform: "all" },
    async () => {
      const build = await runLocalBuildAll({
        rootDir,
        now,
        buildsRootDir,
        printReleaseNotes: false,
        spawnProcess,
        stdout,
        stderr,
      });

      const platforms = ["android", "ios"];
      const settled = await Promise.allSettled(
        platforms.map((platform) =>
          runLocalDeploy({
            platform,
            rootDir,
            artifactPath: build[platform].outputPath,
            prefix: `[${platform}]`,
            printReleaseNotes: false,
            spawnProcess,
            stdout,
            stderr,
          })
        )
      );

      const failures = [];
      const deploy = {};

      settled.forEach((outcome, index) => {
        const platform = platforms[index];
        if (outcome.status === "fulfilled") {
          deploy[platform] = outcome.value;
        } else {
          failures.push(`${platform}: ${outcome.reason.message}`);
        }
      });

      if (failures.length > 0) {
        throw new Error(`Parallel deploy failed (${failures.join("; ")})`);
      }

      return { build, deploy };
    }
  );
}

const VALID_ACTIONS = new Set(["build", "deploy", "build-and-deploy"]);

function parseCliArgs(argv) {
  const [action, ...rest] = argv;
  if (!action || !VALID_ACTIONS.has(action)) {
    throw new Error(
      `Unknown action "${action || ""}": expected one of build, deploy, build-and-deploy`
    );
  }

  let platform;
  let artifactPath;

  for (let i = 0; i < rest.length; i += 1) {
    const token = rest[i];
    if (token === "--platform") {
      platform = rest[i + 1];
      i += 1;
    } else if (token.startsWith("--platform=")) {
      platform = token.slice("--platform=".length);
    } else if (token === "--path") {
      artifactPath = rest[i + 1];
      i += 1;
    } else if (token.startsWith("--path=")) {
      artifactPath = token.slice("--path=".length);
    } else {
      throw new Error(`Unknown argument "${token}"`);
    }
  }

  if (!platform) {
    throw new Error(
      `Missing required --platform flag for "${action}" (expected android, ios${action === "deploy" ? "" : ", or all"})`
    );
  }

  if (action === "deploy") {
    assertSupportedPlatform(platform);
  } else if (platform !== "all") {
    assertSupportedPlatform(platform);
  }

  return { action, platform, artifactPath };
}

async function runCli(argv, options = {}) {
  const { action, platform, artifactPath } = parseCliArgs(argv);

  if (action === "build") {
    if (platform === "all") {
      return runLocalBuildAll(options);
    }
    return runLocalBuild({ ...options, platform });
  }

  if (action === "deploy") {
    return runLocalDeploy({ ...options, platform, artifactPath });
  }

  if (platform === "all") {
    return runBuildAndDeployAll(options);
  }
  return runBuildAndDeploy({ ...options, platform });
}

if (require.main === module) {
  runCli(process.argv.slice(2)).catch((error) => {
    console.error(error.message);
    process.exit(1);
  });
}

module.exports = {
  DEFAULT_BUILDS_ROOT_DIR,
  MAX_RELEASE_NOTES_BULLETS,
  MAX_RELEASE_NOTES_CHARS_PER_LOCALE,
  PLATFORM_CONFIG,
  RELEASE_NOTES_FILENAME,
  createLocalBuildCommand,
  createLocalDeployCommand,
  formatLocalDate,
  formatReleaseNotes,
  parseCliArgs,
  readAppConfig,
  readReleaseNotes,
  resolveBuildNumber,
  resolveLatestArtifact,
  runBuildAndDeploy,
  runBuildAndDeployAll,
  runCli,
  runLocalBuild,
  runLocalBuildAll,
  runLocalDeploy,
  validateReleaseNotes,
};
