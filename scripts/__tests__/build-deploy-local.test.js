const { EventEmitter } = require("events");
const fs = require("fs");
const os = require("os");
const path = require("path");
const { PassThrough } = require("stream");

const {
  createLocalBuildCommand,
  createLocalDeployCommand,
  formatReleaseNotes,
  parseCliArgs,
  readReleaseNotes,
  resolveLatestArtifact,
  runBuildAndDeploy,
  runBuildAndDeployAll,
  runCli,
  runLocalBuild,
  runLocalBuildAll,
  runLocalDeploy,
  validateReleaseNotes,
} = require("../build-deploy-local");

const DEFAULT_RELEASE_NOTES = {
  en: ["Improved bottom sheet keyboard handling", "Added Share action to editor menus"],
  es: [
    "Se mejoró el teclado en los paneles inferiores",
    "Se agregó la opción Compartir en los menús del editor",
  ],
};

function createFakeChildProcess() {
  const child = new EventEmitter();
  child.stdout = new PassThrough();
  child.stderr = new PassThrough();
  return child;
}

function captureStream() {
  const chunks = [];
  const stream = new PassThrough();
  stream.on("data", (chunk) => chunks.push(chunk.toString("utf8")));
  return {
    stream,
    read: () => chunks.join(""),
  };
}

function createFixtureRepo(appJson, releaseNotes = DEFAULT_RELEASE_NOTES) {
  const rootDir = fs.mkdtempSync(
    path.join(os.tmpdir(), "interval-build-deploy-test-")
  );

  if (appJson !== null) {
    fs.writeFileSync(
      path.join(rootDir, "app.json"),
      typeof appJson === "string" ? appJson : JSON.stringify(appJson, null, 2),
      "utf8"
    );
  }

  if (releaseNotes !== null) {
    fs.writeFileSync(
      path.join(rootDir, "release-notes.json"),
      typeof releaseNotes === "string"
        ? releaseNotes
        : JSON.stringify(releaseNotes, null, 2),
      "utf8"
    );
  }

  return rootDir;
}

describe("build-deploy-local", () => {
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

  describe("createLocalBuildCommand", () => {
    it("formats the Android .aab path in ./dist/builds/android with --profile production", () => {
      const rootDir = trackTempDir(
        createFixtureRepo({
          expo: {
            name: "Interval",
            android: { versionCode: 60 },
            ios: { buildNumber: "58" },
          },
        })
      );
      const localDate = new Date(2026, 11, 23, 23, 45, 0);

      const result = createLocalBuildCommand({
        platform: "android",
        rootDir,
        now: localDate,
      });

      expect(result).toEqual({
        platform: "android",
        buildNumber: "60",
        date: "2026-12-23",
        filename: "build_2026-12-23_60.aab",
        outputDir: "./dist/builds/android",
        outputPath: "./dist/builds/android/build_2026-12-23_60.aab",
        args: [
          "build",
          "--platform",
          "android",
          "--profile",
          "production",
          "--local",
          "--output=./dist/builds/android/build_2026-12-23_60.aab",
        ],
        command:
          "eas build --platform android --profile production --local --output=./dist/builds/android/build_2026-12-23_60.aab",
      });
    });

    it("formats the iOS .ipa path in ./dist/builds/ios with --profile production using ios.buildNumber", () => {
      const rootDir = trackTempDir(
        createFixtureRepo({
          expo: {
            name: "Interval",
            android: { versionCode: 60 },
            ios: { buildNumber: "61" },
          },
        })
      );
      const localDate = new Date(2026, 0, 5, 9, 15, 0);

      const result = createLocalBuildCommand({
        platform: "ios",
        rootDir,
        now: localDate,
      });

      expect(result).toEqual({
        platform: "ios",
        buildNumber: "61",
        date: "2026-01-05",
        filename: "build_2026-01-05_61.ipa",
        outputDir: "./dist/builds/ios",
        outputPath: "./dist/builds/ios/build_2026-01-05_61.ipa",
        args: [
          "build",
          "--platform",
          "ios",
          "--profile",
          "production",
          "--local",
          "--output=./dist/builds/ios/build_2026-01-05_61.ipa",
        ],
        command:
          "eas build --platform ios --profile production --local --output=./dist/builds/ios/build_2026-01-05_61.ipa",
      });
    });

    it("falls back to the sibling platform build number when the primary platform build number is omitted", () => {
      const iosOnlyDir = trackTempDir(
        createFixtureRepo({
          expo: { ios: { buildNumber: "52" } },
        })
      );
      const androidOnlyDir = trackTempDir(
        createFixtureRepo({
          expo: { android: { versionCode: 53 } },
        })
      );
      const now = new Date(2026, 5, 10, 12, 0, 0);

      expect(
        createLocalBuildCommand({ platform: "android", rootDir: iosOnlyDir, now })
          .filename
      ).toBe("build_2026-06-10_52.aab");
      expect(
        createLocalBuildCommand({ platform: "ios", rootDir: androidOnlyDir, now })
          .filename
      ).toBe("build_2026-06-10_53.ipa");
    });

    it("rejects unsupported platforms", () => {
      const rootDir = trackTempDir(
        createFixtureRepo({
          expo: { android: { versionCode: 60 }, ios: { buildNumber: "60" } },
        })
      );

      expect(() =>
        createLocalBuildCommand({ platform: "web", rootDir })
      ).toThrow(/Unsupported platform.*web/);
    });
  });

  describe("runLocalBuild", () => {
    it("creates the platform output folder recursively and spawns eas build", async () => {
      const rootDir = trackTempDir(
        createFixtureRepo({
          expo: { android: { versionCode: 60 }, ios: { buildNumber: "60" } },
        })
      );
      const outputDir = path.join(rootDir, "dist", "builds", "ios");
      const spawned = [];
      const spawnProcess = (cmd, args, options) => {
        spawned.push({ cmd, args, options });
        const child = createFakeChildProcess();
        process.nextTick(() => child.emit("close", 0));
        return child;
      };

      const result = await runLocalBuild({
        platform: "ios",
        rootDir,
        now: new Date(2026, 11, 23, 10, 0, 0),
        outputDir,
        spawnProcess,
        stdout: new PassThrough(),
        stderr: new PassThrough(),
      });

      expect(fs.existsSync(outputDir)).toBe(true);
      expect(spawned).toHaveLength(1);
      expect(spawned[0].cmd).toBe("eas");
      expect(spawned[0].args).toEqual([
        "build",
        "--platform",
        "ios",
        "--profile",
        "production",
        "--local",
        `--output=${outputDir}/build_2026-12-23_60.ipa`,
      ]);
      expect(result.outputPath).toBe(`${outputDir}/build_2026-12-23_60.ipa`);
    });

    it("rejects when eas build exits with a non-zero code", async () => {
      const rootDir = trackTempDir(
        createFixtureRepo({
          expo: { android: { versionCode: 60 } },
        })
      );
      const outputDir = path.join(rootDir, "dist", "builds", "android");
      const spawnProcess = () => {
        const child = createFakeChildProcess();
        process.nextTick(() => child.emit("close", 2));
        return child;
      };

      await expect(
        runLocalBuild({
          platform: "android",
          rootDir,
          now: new Date(2026, 11, 23, 10, 0, 0),
          outputDir,
          spawnProcess,
          stdout: new PassThrough(),
          stderr: new PassThrough(),
        })
      ).rejects.toThrow(/android build failed.*exit code 2/i);
    });
  });

  describe("runLocalBuildAll", () => {
    it("runs Android and iOS builds concurrently in parallel and streams prefixed logs", async () => {
      const rootDir = trackTempDir(
        createFixtureRepo({
          expo: { android: { versionCode: 60 }, ios: { buildNumber: "61" } },
        })
      );
      const buildsRootDir = path.join(rootDir, "dist", "builds");
      const children = {};
      const spawnOrder = [];

      const spawnProcess = (cmd, args) => {
        const platform = args[args.indexOf("--platform") + 1];
        spawnOrder.push({ cmd, platform, args });
        const child = createFakeChildProcess();
        children[platform] = child;
        return child;
      };

      const stdoutChunks = [];
      const stderrChunks = [];
      const stdout = new PassThrough();
      const stderr = new PassThrough();
      stdout.on("data", (chunk) => stdoutChunks.push(chunk.toString("utf8")));
      stderr.on("data", (chunk) => stderrChunks.push(chunk.toString("utf8")));

      const buildPromise = runLocalBuildAll({
        rootDir,
        now: new Date(2026, 11, 23, 10, 0, 0),
        buildsRootDir,
        spawnProcess,
        stdout,
        stderr,
      });

      // Both platforms must already be spawned concurrently before either closes
      expect(spawnOrder.map((entry) => entry.platform)).toEqual([
        "android",
        "ios",
      ]);
      expect(fs.existsSync(path.join(buildsRootDir, "android"))).toBe(true);
      expect(fs.existsSync(path.join(buildsRootDir, "ios"))).toBe(true);

      children.android.stdout.write("Building Gradle\n");
      children.ios.stdout.write("Archiving Xcode\n");
      children.ios.stderr.write("iOS warning\n");
      children.android.stdout.end();
      children.android.stderr.end();
      children.ios.stdout.end();
      children.ios.stderr.end();
      children.android.emit("close", 0);
      children.ios.emit("close", 0);

      const results = await buildPromise;
      expect(results.android.outputPath).toBe(
        `${buildsRootDir}/android/build_2026-12-23_60.aab`
      );
      expect(results.ios.outputPath).toBe(
        `${buildsRootDir}/ios/build_2026-12-23_61.ipa`
      );

      const combinedStdout = stdoutChunks.join("");
      const combinedStderr = stderrChunks.join("");
      expect(combinedStdout).toContain("[android] Building Gradle\n");
      expect(combinedStdout).toContain("[ios] Archiving Xcode\n");
      expect(combinedStderr).toContain("[ios] iOS warning\n");
    });

    it("rejects with a non-zero error if either parallel build fails", async () => {
      const rootDir = trackTempDir(
        createFixtureRepo({
          expo: { android: { versionCode: 60 }, ios: { buildNumber: "61" } },
        })
      );
      const buildsRootDir = path.join(rootDir, "dist", "builds");
      const spawnProcess = (_cmd, args) => {
        const platform = args[args.indexOf("--platform") + 1];
        const child = createFakeChildProcess();
        process.nextTick(() => {
          child.emit("close", platform === "ios" ? 1 : 0);
        });
        return child;
      };

      await expect(
        runLocalBuildAll({
          rootDir,
          now: new Date(2026, 11, 23, 10, 0, 0),
          buildsRootDir,
          spawnProcess,
          stdout: new PassThrough(),
          stderr: new PassThrough(),
        })
      ).rejects.toThrow(/ios/i);
    });
  });

  describe("resolveLatestArtifact & createLocalDeployCommand", () => {
    it("selects the newest matching artifact by mtime and ignores unrelated files", () => {
      const rootDir = trackTempDir(createFixtureRepo(null));
      const androidDir = path.join(rootDir, "dist", "builds", "android");
      fs.mkdirSync(androidDir, { recursive: true });

      const olderFile = path.join(androidDir, "build_2026-12-20_58.aab");
      const newerFile = path.join(androidDir, "build_2026-12-22_59.aab");
      const ignoredFile = path.join(androidDir, "build_2026-12-25_99.ipa");
      const dsStore = path.join(androidDir, ".DS_Store");

      fs.writeFileSync(olderFile, "old");
      fs.writeFileSync(newerFile, "new");
      fs.writeFileSync(ignoredFile, "wrong-ext");
      fs.writeFileSync(dsStore, "meta");

      const t1 = new Date(2026, 11, 20, 10, 0, 0);
      const t2 = new Date(2026, 11, 22, 10, 0, 0);
      const t3 = new Date(2026, 11, 25, 10, 0, 0);
      fs.utimesSync(olderFile, t1, t1);
      fs.utimesSync(newerFile, t2, t2);
      fs.utimesSync(ignoredFile, t3, t3);

      expect(
        resolveLatestArtifact({ platform: "android", outputDir: androidDir })
      ).toBe(`${androidDir}/build_2026-12-22_59.aab`);
    });

    it("breaks mtime ties by date and build number descending", () => {
      const rootDir = trackTempDir(createFixtureRepo(null));
      const iosDir = path.join(rootDir, "dist", "builds", "ios");
      fs.mkdirSync(iosDir, { recursive: true });

      const build9 = path.join(iosDir, "build_2026-12-23_9.ipa");
      const build10 = path.join(iosDir, "build_2026-12-23_10.ipa");
      fs.writeFileSync(build9, "9");
      fs.writeFileSync(build10, "10");

      const sameTime = new Date(2026, 11, 23, 12, 0, 0);
      fs.utimesSync(build9, sameTime, sameTime);
      fs.utimesSync(build10, sameTime, sameTime);

      expect(
        resolveLatestArtifact({ platform: "ios", outputDir: iosDir })
      ).toBe(`${iosDir}/build_2026-12-23_10.ipa`);
    });

    it("builds a non-interactive eas submit command using the newest artifact by default", () => {
      const rootDir = trackTempDir(createFixtureRepo(null));
      const iosDir = path.join(rootDir, "dist", "builds", "ios");
      fs.mkdirSync(iosDir, { recursive: true });
      const ipaPath = path.join(iosDir, "build_2026-12-23_60.ipa");
      fs.writeFileSync(ipaPath, "ipa");

      const result = createLocalDeployCommand({
        platform: "ios",
        outputDir: iosDir,
      });

      expect(result).toEqual({
        platform: "ios",
        artifactPath: `${iosDir}/build_2026-12-23_60.ipa`,
        args: [
          "submit",
          "--platform",
          "ios",
          "--profile",
          "production",
          `--path=${iosDir}/build_2026-12-23_60.ipa`,
          "--non-interactive",
        ],
        command: `eas submit --platform ios --profile production --path=${iosDir}/build_2026-12-23_60.ipa --non-interactive`,
      });
    });

    it("supports an explicit artifactPath override and fails if that file does not exist", () => {
      const rootDir = trackTempDir(createFixtureRepo(null));
      const customArtifact = path.join(rootDir, "custom.aab");
      fs.writeFileSync(customArtifact, "aab");

      const result = createLocalDeployCommand({
        platform: "android",
        artifactPath: customArtifact,
      });

      expect(result.artifactPath).toBe(customArtifact);
      expect(result.command).toBe(
        `eas submit --platform android --profile production --path=${customArtifact} --non-interactive`
      );

      expect(() =>
        createLocalDeployCommand({
          platform: "android",
          artifactPath: path.join(rootDir, "missing.aab"),
        })
      ).toThrow(/not found/i);
    });

    it("throws a clear error when no matching build artifacts exist", () => {
      const rootDir = trackTempDir(createFixtureRepo(null));
      const missingDir = path.join(rootDir, "dist", "builds", "android");

      expect(() =>
        createLocalDeployCommand({ platform: "android", outputDir: missingDir })
      ).toThrow(/No android build artifacts/i);
    });
  });

  describe("runLocalDeploy", () => {
    it("spawns eas submit non-interactively and rejects on non-zero exit", async () => {
      const rootDir = trackTempDir(createFixtureRepo(null));
      const androidDir = path.join(rootDir, "dist", "builds", "android");
      fs.mkdirSync(androidDir, { recursive: true });
      const aabPath = path.join(androidDir, "build_2026-12-23_60.aab");
      fs.writeFileSync(aabPath, "aab");

      const spawned = [];
      const okSpawn = (cmd, args) => {
        spawned.push({ cmd, args });
        const child = createFakeChildProcess();
        process.nextTick(() => child.emit("close", 0));
        return child;
      };

      const deployResult = await runLocalDeploy({
        platform: "android",
        outputDir: androidDir,
        spawnProcess: okSpawn,
        stdout: new PassThrough(),
        stderr: new PassThrough(),
      });

      expect(deployResult.artifactPath).toBe(`${androidDir}/build_2026-12-23_60.aab`);
      expect(spawned).toEqual([
        {
          cmd: "eas",
          args: [
            "submit",
            "--platform",
            "android",
            "--profile",
            "production",
            `--path=${androidDir}/build_2026-12-23_60.aab`,
            "--non-interactive",
          ],
        },
      ]);

      const failSpawn = () => {
        const child = createFakeChildProcess();
        process.nextTick(() => child.emit("close", 1));
        return child;
      };

      await expect(
        runLocalDeploy({
          platform: "android",
          outputDir: androidDir,
          spawnProcess: failSpawn,
          stdout: new PassThrough(),
          stderr: new PassThrough(),
        })
      ).rejects.toThrow(/android deploy failed.*exit code 1/i);
    });
  });

  describe("runBuildAndDeploy & runBuildAndDeployAll", () => {
    it("builds a single platform and then submits the freshly built artifact", async () => {
      const rootDir = trackTempDir(
        createFixtureRepo({
          expo: { android: { versionCode: 60 }, ios: { buildNumber: "61" } },
        })
      );
      const outputDir = path.join(rootDir, "dist", "builds", "ios");
      const calls = [];
      const spawnProcess = (cmd, args) => {
        calls.push({ cmd, args });
        const child = createFakeChildProcess();
        process.nextTick(() => {
          if (args[0] === "build") {
            const outputArg = args.find((arg) => arg.startsWith("--output="));
            fs.writeFileSync(outputArg.slice("--output=".length), "ipa-bytes");
          }
          child.emit("close", 0);
        });
        return child;
      };

      const result = await runBuildAndDeploy({
        platform: "ios",
        rootDir,
        now: new Date(2026, 11, 23, 10, 0, 0),
        outputDir,
        spawnProcess,
        stdout: new PassThrough(),
        stderr: new PassThrough(),
      });

      const expectedPath = `${outputDir}/build_2026-12-23_61.ipa`;
      expect(result.build.outputPath).toBe(expectedPath);
      expect(result.deploy.artifactPath).toBe(expectedPath);
      expect(calls.map((c) => c.args[0])).toEqual(["build", "submit"]);
      expect(calls[1].args).toContain(`--path=${expectedPath}`);
      expect(calls[1].args).toContain("--non-interactive");
    });

    it("does not deploy if the single-platform build fails", async () => {
      const rootDir = trackTempDir(
        createFixtureRepo({
          expo: { android: { versionCode: 60 } },
        })
      );
      const outputDir = path.join(rootDir, "dist", "builds", "android");
      const calls = [];
      const spawnProcess = (cmd, args) => {
        calls.push({ cmd, args });
        const child = createFakeChildProcess();
        process.nextTick(() => child.emit("close", 1));
        return child;
      };

      await expect(
        runBuildAndDeploy({
          platform: "android",
          rootDir,
          now: new Date(2026, 11, 23, 10, 0, 0),
          outputDir,
          spawnProcess,
          stdout: new PassThrough(),
          stderr: new PassThrough(),
        })
      ).rejects.toThrow(/android build failed/i);

      expect(calls).toHaveLength(1);
      expect(calls[0].args[0]).toBe("build");
    });

    it("builds Android and iOS in parallel and then deploys both freshly built artifacts", async () => {
      const rootDir = trackTempDir(
        createFixtureRepo({
          expo: { android: { versionCode: 60 }, ios: { buildNumber: "61" } },
        })
      );
      const buildsRootDir = path.join(rootDir, "dist", "builds");
      const calls = [];
      const spawnProcess = (cmd, args) => {
        const subcommand = args[0];
        const platform = args[args.indexOf("--platform") + 1];
        calls.push({ cmd, subcommand, platform, args });
        const child = createFakeChildProcess();
        process.nextTick(() => {
          if (subcommand === "build") {
            const outputArg = args.find((arg) => arg.startsWith("--output="));
            fs.writeFileSync(outputArg.slice("--output=".length), "binary");
          }
          child.emit("close", 0);
        });
        return child;
      };

      const result = await runBuildAndDeployAll({
        rootDir,
        now: new Date(2026, 11, 23, 10, 0, 0),
        buildsRootDir,
        spawnProcess,
        stdout: new PassThrough(),
        stderr: new PassThrough(),
      });

      expect(calls.slice(0, 2).map((c) => `${c.subcommand}:${c.platform}`)).toEqual([
        "build:android",
        "build:ios",
      ]);
      expect(calls.slice(2).map((c) => `${c.subcommand}:${c.platform}`)).toEqual([
        "submit:android",
        "submit:ios",
      ]);
      expect(result.deploy.android.artifactPath).toBe(
        `${buildsRootDir}/android/build_2026-12-23_60.aab`
      );
      expect(result.deploy.ios.artifactPath).toBe(
        `${buildsRootDir}/ios/build_2026-12-23_61.ipa`
      );
    });

    it("aborts deploying in build-and-deploy:all when either parallel build fails", async () => {
      const rootDir = trackTempDir(
        createFixtureRepo({
          expo: { android: { versionCode: 60 }, ios: { buildNumber: "61" } },
        })
      );
      const buildsRootDir = path.join(rootDir, "dist", "builds");
      const calls = [];
      const spawnProcess = (cmd, args) => {
        const subcommand = args[0];
        const platform = args[args.indexOf("--platform") + 1];
        calls.push({ cmd, subcommand, platform });
        const child = createFakeChildProcess();
        process.nextTick(() => {
          child.emit("close", platform === "android" ? 1 : 0);
        });
        return child;
      };

      await expect(
        runBuildAndDeployAll({
          rootDir,
          now: new Date(2026, 11, 23, 10, 0, 0),
          buildsRootDir,
          spawnProcess,
          stdout: new PassThrough(),
          stderr: new PassThrough(),
        })
      ).rejects.toThrow(/android/i);

      expect(calls.every((c) => c.subcommand === "build")).toBe(true);
    });
  });

  describe("parseCliArgs & runCli", () => {
    it("parses action, --platform, and --path in both = and space-separated forms", () => {
      expect(parseCliArgs(["build", "--platform", "android"])).toEqual({
        action: "build",
        platform: "android",
        artifactPath: undefined,
      });
      expect(
        parseCliArgs(["deploy", "--platform=ios", "--path=./dist/builds/ios/a.ipa"])
      ).toEqual({
        action: "deploy",
        platform: "ios",
        artifactPath: "./dist/builds/ios/a.ipa",
      });
      expect(
        parseCliArgs(["deploy", "--platform", "android", "--path", "./foo.aab"])
      ).toEqual({
        action: "deploy",
        platform: "android",
        artifactPath: "./foo.aab",
      });
      expect(parseCliArgs(["build-and-deploy", "--platform", "all"])).toEqual({
        action: "build-and-deploy",
        platform: "all",
        artifactPath: undefined,
      });
    });

    it("rejects invalid CLI actions or missing platform", () => {
      expect(() => parseCliArgs(["unknown", "--platform", "android"])).toThrow(
        /Unknown action/i
      );
      expect(() => parseCliArgs(["build"])).toThrow(/Missing required --platform/i);
      expect(() => parseCliArgs(["deploy", "--platform", "all"])).toThrow(
        /Unsupported platform/i
      );
    });

    it("dispatches deploy with --path override through runCli", async () => {
      const rootDir = trackTempDir(createFixtureRepo(null));
      const customArtifact = path.join(rootDir, "override.ipa");
      fs.writeFileSync(customArtifact, "ipa");

      const calls = [];
      const spawnProcess = (cmd, args) => {
        calls.push({ cmd, args });
        const child = createFakeChildProcess();
        process.nextTick(() => child.emit("close", 0));
        return child;
      };

      await runCli(
        ["deploy", "--platform", "ios", `--path=${customArtifact}`],
        {
          rootDir,
          spawnProcess,
          stdout: new PassThrough(),
          stderr: new PassThrough(),
        }
      );

      expect(calls).toEqual([
        {
          cmd: "eas",
          args: [
            "submit",
            "--platform",
            "ios",
            "--profile",
            "production",
            `--path=${customArtifact}`,
            "--non-interactive",
          ],
        },
      ]);
    });
  });

  describe("package.json script wiring", () => {
    it("exposes the new unified build and deploy scripts and removes legacy scripts", () => {
      const packageJsonPath = path.resolve(__dirname, "..", "..", "package.json");
      const packageJson = JSON.parse(fs.readFileSync(packageJsonPath, "utf8"));
      const { scripts } = packageJson;

      expect(scripts["build:android"]).toBe(
        "node scripts/build-deploy-local.js build --platform android"
      );
      expect(scripts["build:ios"]).toBe(
        "node scripts/build-deploy-local.js build --platform ios"
      );
      expect(scripts["build:all"]).toBe(
        "node scripts/build-deploy-local.js build --platform all"
      );
      expect(scripts["deploy:android"]).toBe(
        "node scripts/build-deploy-local.js deploy --platform android"
      );
      expect(scripts["deploy:ios"]).toBe(
        "node scripts/build-deploy-local.js deploy --platform ios"
      );
      expect(scripts["build-and-deploy:android"]).toBe(
        "node scripts/build-deploy-local.js build-and-deploy --platform android"
      );
      expect(scripts["build-and-deploy:ios"]).toBe(
        "node scripts/build-deploy-local.js build-and-deploy --platform ios"
      );
      expect(scripts["build-and-deploy:all"]).toBe(
        "node scripts/build-deploy-local.js build-and-deploy --platform all"
      );

      expect(scripts["deploy-android"]).toBeUndefined();
      expect(scripts["deploy-ios"]).toBeUndefined();
      expect(scripts["deploy-android-local"]).toBeUndefined();
      expect(scripts["deploy-ios-local"]).toBeUndefined();
    });
  });

  describe("eas.json submit configuration", () => {
    it("configures submit.production.ios.ascAppId for non-interactive iOS submission", () => {
      const easJsonPath = path.resolve(__dirname, "..", "..", "eas.json");
      const easJson = JSON.parse(fs.readFileSync(easJsonPath, "utf8"));

      expect(easJson.submit?.production?.ios?.ascAppId).toBe("6478241901");
    });
  });

  describe("readReleaseNotes", () => {
    it("reads and validates en and es bullet arrays from release-notes.json", () => {
      const rootDir = trackTempDir(
        createFixtureRepo(null, {
          en: ["  First English bullet  ", "Second English bullet"],
          es: ["Primer punto en español", "  Segundo punto en español  "],
        })
      );

      expect(readReleaseNotes(rootDir)).toEqual({
        en: ["First English bullet", "Second English bullet"],
        es: ["Primer punto en español", "Segundo punto en español"],
      });
    });

    it("reads the repository root release-notes.json successfully", () => {
      const repoRoot = path.resolve(__dirname, "..", "..");
      const notes = readReleaseNotes(repoRoot);

      expect(notes.en.length).toBeGreaterThanOrEqual(1);
      expect(notes.en.length).toBeLessThanOrEqual(5);
      expect(notes.es.length).toBeGreaterThanOrEqual(1);
      expect(notes.es.length).toBeLessThanOrEqual(5);

      for (const locale of ["en", "es"]) {
        const formatted = notes[locale].map((entry) => `- ${entry}`).join("\n");
        expect([...formatted].length).toBeLessThanOrEqual(500);
      }
    });

    it("throws a descriptive error when release-notes.json is missing", () => {
      const rootDir = trackTempDir(createFixtureRepo(null, null));

      expect(() => readReleaseNotes(rootDir)).toThrow(
        /Missing required release notes file.*release-notes\.json/i
      );
    });

    it("throws a descriptive error when release-notes.json contains invalid JSON", () => {
      const rootDir = trackTempDir(createFixtureRepo(null, "{ not valid json"));

      expect(() => readReleaseNotes(rootDir)).toThrow(
        /Invalid JSON in release-notes\.json/i
      );
    });

    it("throws a descriptive error when a locale array is missing or empty", () => {
      const missingEsDir = trackTempDir(
        createFixtureRepo(null, { en: ["One bullet"] })
      );
      const emptyEnDir = trackTempDir(
        createFixtureRepo(null, { en: [], es: ["Un punto"] })
      );

      expect(() => readReleaseNotes(missingEsDir)).toThrow(/es/i);
      expect(() => readReleaseNotes(emptyEnDir)).toThrow(/en/i);
    });

    it("throws a descriptive error when a locale contains empty or non-string entries", () => {
      const blankEntryDir = trackTempDir(
        createFixtureRepo(null, { en: ["Valid", "   "], es: ["Válido"] })
      );
      const nonStringDir = trackTempDir(
        createFixtureRepo(null, { en: ["Valid"], es: [123] })
      );

      expect(() => readReleaseNotes(blankEntryDir)).toThrow(/non-empty string/i);
      expect(() => readReleaseNotes(nonStringDir)).toThrow(/non-empty string/i);
    });

    it("throws a descriptive error when a locale exceeds 5 bullet entries", () => {
      const tooManyEnDir = trackTempDir(
        createFixtureRepo(null, {
          en: ["1", "2", "3", "4", "5", "6"],
          es: ["1"],
        })
      );
      const tooManyEsDir = trackTempDir(
        createFixtureRepo(null, {
          en: ["1"],
          es: ["1", "2", "3", "4", "5", "6"],
        })
      );

      expect(() => readReleaseNotes(tooManyEnDir)).toThrow(/en.*5/i);
      expect(() => readReleaseNotes(tooManyEsDir)).toThrow(/es.*5/i);
    });

    it("accepts formatted per-locale bullet lists of exactly 500 Unicode code points including multi-byte and emoji characters", () => {
      // Single bullet: "- " (2) + 250 "🔥" (250 code points, 500 UTF-16 code units) + 248 "a" (248) = 500 code points
      const enEntry = "🔥".repeat(250) + "a".repeat(248);
      // Two bullets: "- " (2) + 248 "é" + "\n" (1) + "- " (2) + 247 "ñ" = 500 code points
      const esEntries = ["é".repeat(248), "ñ".repeat(247)];

      expect([...`- ${enEntry}`]).toHaveLength(500);
      expect(`- ${enEntry}`.length).toBe(750);
      expect([...`- ${esEntries[0]}\n- ${esEntries[1]}`]).toHaveLength(500);

      expect(
        validateReleaseNotes({
          en: [enEntry],
          es: esEntries,
        })
      ).toEqual({
        en: [enEntry],
        es: esEntries,
      });
    });

    it("throws a locale-specific error when a formatted bullet list exceeds 500 Unicode code points", () => {
      // 501 Unicode code points for en (with astral-plane emoji)
      const enOverLimit = "🔥".repeat(250) + "a".repeat(249);
      // 501 Unicode code points across two bullets for es (accounting for "- " prefixes and "\n")
      const esOverLimit = ["é".repeat(248), "ñ".repeat(248)];

      expect([...`- ${enOverLimit}`]).toHaveLength(501);
      expect([...`- ${esOverLimit[0]}\n- ${esOverLimit[1]}`]).toHaveLength(501);

      expect(() =>
        validateReleaseNotes({
          en: [enOverLimit],
          es: ["Corto"],
        })
      ).toThrow(/en.*501.*500/i);

      expect(() =>
        validateReleaseNotes({
          en: ["Short"],
          es: esOverLimit,
        })
      ).toThrow(/es.*501.*500/i);
    });
  });

  describe("formatReleaseNotes", () => {
    it("formats Android release notes with <en-US> and <es-ES> XML blocks", () => {
      const formatted = formatReleaseNotes(
        {
          en: ["First change", "Second change"],
          es: ["Primer cambio", "Segundo cambio"],
        },
        "android"
      );

      expect(formatted).toBe(
        [
          "<en-US>",
          "- First change",
          "- Second change",
          "</en-US>",
          "<es-ES>",
          "- Primer cambio",
          "- Segundo cambio",
          "</es-ES>",
        ].join("\n")
      );
    });

    it("formats iOS release notes with English bullets only and no XML tags", () => {
      const formatted = formatReleaseNotes(
        {
          en: ["First change", "Second change"],
          es: ["Primer cambio", "Segundo cambio"],
        },
        "ios"
      );

      expect(formatted).toBe("- First change\n- Second change");
      expect(formatted).not.toContain("<en-US>");
      expect(formatted).not.toContain("<es-ES>");
    });

    it("formats all-platform release notes with clearly labeled Android and iOS blocks", () => {
      const formatted = formatReleaseNotes(
        {
          en: ["First change"],
          es: ["Primer cambio"],
        },
        "all"
      );

      expect(formatted).toBe(
        [
          "Release Notes (Android):",
          "<en-US>",
          "- First change",
          "</en-US>",
          "<es-ES>",
          "- Primer cambio",
          "</es-ES>",
          "",
          "Release Notes (iOS):",
          "- First change",
        ].join("\n")
      );
    });

    it("rejects invalid release notes or unsupported platform", () => {
      expect(() =>
        formatReleaseNotes(
          { en: ["1", "2", "3", "4", "5", "6"], es: ["1"] },
          "ios"
        )
      ).toThrow(/en.*5/i);

      expect(() =>
        formatReleaseNotes({ en: ["One"], es: ["Uno"] }, "web")
      ).toThrow(/Unsupported platform/i);
    });
  });

  describe("end-of-run release notes output", () => {
    it("prints Android XML release notes at the very end of runLocalBuild", async () => {
      const rootDir = trackTempDir(
        createFixtureRepo(
          { expo: { android: { versionCode: 60 } } },
          { en: ["Added Share"], es: ["Se agregó Compartir"] }
        )
      );
      const outputDir = path.join(rootDir, "dist", "builds", "android");
      const stdout = captureStream();
      const spawnProcess = () => {
        const child = createFakeChildProcess();
        process.nextTick(() => {
          stdout.stream.write("Build finished log\n");
          child.emit("close", 0);
        });
        return child;
      };

      await runLocalBuild({
        platform: "android",
        rootDir,
        now: new Date(2026, 11, 23, 10, 0, 0),
        outputDir,
        spawnProcess,
        stdout: stdout.stream,
        stderr: new PassThrough(),
      });

      const output = stdout.read();
      const expectedBlock = [
        "Release Notes (Android):",
        "<en-US>",
        "- Added Share",
        "</en-US>",
        "<es-ES>",
        "- Se agregó Compartir",
        "</es-ES>",
      ].join("\n");

      expect(output.trimEnd().endsWith(expectedBlock)).toBe(true);
      expect(output.indexOf("Build finished log")).toBeLessThan(
        output.indexOf(expectedBlock)
      );
    });

    it("prints English-only bullets at the very end of iOS runLocalBuild", async () => {
      const rootDir = trackTempDir(
        createFixtureRepo(
          { expo: { ios: { buildNumber: "61" } } },
          { en: ["Added Share"], es: ["Se agregó Compartir"] }
        )
      );
      const outputDir = path.join(rootDir, "dist", "builds", "ios");
      const stdout = captureStream();
      const spawnProcess = () => {
        const child = createFakeChildProcess();
        process.nextTick(() => child.emit("close", 0));
        return child;
      };

      await runLocalBuild({
        platform: "ios",
        rootDir,
        now: new Date(2026, 11, 23, 10, 0, 0),
        outputDir,
        spawnProcess,
        stdout: stdout.stream,
        stderr: new PassThrough(),
      });

      const output = stdout.read();
      expect(output.trimEnd().endsWith("Release Notes (iOS):\n- Added Share")).toBe(
        true
      );
      expect(output).not.toContain("<en-US>");
      expect(output).not.toContain("<es-ES>");
    });

    it("fails fast without spawning eas when release notes are invalid in runLocalBuild", async () => {
      const rootDir = trackTempDir(
        createFixtureRepo(
          { expo: { android: { versionCode: 60 } } },
          { en: ["1", "2", "3", "4", "5", "6"], es: ["1"] }
        )
      );
      const outputDir = path.join(rootDir, "dist", "builds", "android");
      const spawnProcess = jest.fn();

      await expect(
        runLocalBuild({
          platform: "android",
          rootDir,
          now: new Date(2026, 11, 23, 10, 0, 0),
          outputDir,
          spawnProcess,
          stdout: new PassThrough(),
          stderr: new PassThrough(),
        })
      ).rejects.toThrow(/en.*5/i);

      expect(spawnProcess).not.toHaveBeenCalled();
    });

    it("prints platform release notes at the very end of runLocalDeploy for Android and iOS", async () => {
      const rootDir = trackTempDir(
        createFixtureRepo(null, {
          en: ["Fixed keyboard"],
          es: ["Se corrigió el teclado"],
        })
      );
      const androidDir = path.join(rootDir, "dist", "builds", "android");
      const iosDir = path.join(rootDir, "dist", "builds", "ios");
      fs.mkdirSync(androidDir, { recursive: true });
      fs.mkdirSync(iosDir, { recursive: true });
      fs.writeFileSync(path.join(androidDir, "build_2026-12-23_60.aab"), "aab");
      fs.writeFileSync(path.join(iosDir, "build_2026-12-23_60.ipa"), "ipa");

      const okSpawn = () => {
        const child = createFakeChildProcess();
        process.nextTick(() => child.emit("close", 0));
        return child;
      };

      const androidStdout = captureStream();
      await runLocalDeploy({
        platform: "android",
        rootDir,
        outputDir: androidDir,
        spawnProcess: okSpawn,
        stdout: androidStdout.stream,
        stderr: new PassThrough(),
      });

      const androidOutput = androidStdout.read();
      expect(
        androidOutput.trimEnd().endsWith(
          [
            "Release Notes (Android):",
            "<en-US>",
            "- Fixed keyboard",
            "</en-US>",
            "<es-ES>",
            "- Se corrigió el teclado",
            "</es-ES>",
          ].join("\n")
        )
      ).toBe(true);

      const iosStdout = captureStream();
      await runLocalDeploy({
        platform: "ios",
        rootDir,
        outputDir: iosDir,
        spawnProcess: okSpawn,
        stdout: iosStdout.stream,
        stderr: new PassThrough(),
      });

      const iosOutput = iosStdout.read();
      expect(
        iosOutput.trimEnd().endsWith("Release Notes (iOS):\n- Fixed keyboard")
      ).toBe(true);
      expect(iosOutput).not.toContain("<en-US>");
    });

    it("fails fast without spawning eas when release notes are missing in runLocalDeploy", async () => {
      const rootDir = trackTempDir(createFixtureRepo(null, null));
      const iosDir = path.join(rootDir, "dist", "builds", "ios");
      fs.mkdirSync(iosDir, { recursive: true });
      fs.writeFileSync(path.join(iosDir, "build_2026-12-23_60.ipa"), "ipa");
      const spawnProcess = jest.fn();

      await expect(
        runLocalDeploy({
          platform: "ios",
          rootDir,
          outputDir: iosDir,
          spawnProcess,
          stdout: new PassThrough(),
          stderr: new PassThrough(),
        })
      ).rejects.toThrow(/Missing required release notes file/i);

      expect(spawnProcess).not.toHaveBeenCalled();
    });

    it("fails fast without spawning eas when release notes exceed 500 Unicode characters in runLocalDeploy", async () => {
      const rootDir = trackTempDir(
        createFixtureRepo(null, {
          en: ["Short English note"],
          es: ["ñ".repeat(499)],
        })
      );
      const androidDir = path.join(rootDir, "dist", "builds", "android");
      fs.mkdirSync(androidDir, { recursive: true });
      fs.writeFileSync(path.join(androidDir, "build_2026-12-23_60.aab"), "aab");
      const spawnProcess = jest.fn();

      await expect(
        runLocalDeploy({
          platform: "android",
          rootDir,
          outputDir: androidDir,
          spawnProcess,
          stdout: new PassThrough(),
          stderr: new PassThrough(),
        })
      ).rejects.toThrow(/es.*501.*500/i);

      expect(spawnProcess).not.toHaveBeenCalled();
    });

    it("prints both Android and iOS release notes once at the very end of runLocalBuildAll", async () => {
      const rootDir = trackTempDir(
        createFixtureRepo(
          { expo: { android: { versionCode: 60 }, ios: { buildNumber: "61" } } },
          { en: ["Unified update"], es: ["Actualización unificada"] }
        )
      );
      const buildsRootDir = path.join(rootDir, "dist", "builds");
      const stdout = captureStream();
      const spawnProcess = (_cmd, args) => {
        const platform = args[args.indexOf("--platform") + 1];
        const child = createFakeChildProcess();
        process.nextTick(() => {
          child.stdout.write(`Finished ${platform} build\n`);
          child.stdout.end();
          child.stderr.end();
          child.emit("close", 0);
        });
        return child;
      };

      await runLocalBuildAll({
        rootDir,
        now: new Date(2026, 11, 23, 10, 0, 0),
        buildsRootDir,
        spawnProcess,
        stdout: stdout.stream,
        stderr: new PassThrough(),
      });

      const output = stdout.read();
      const expectedCombined = [
        "Release Notes (Android):",
        "<en-US>",
        "- Unified update",
        "</en-US>",
        "<es-ES>",
        "- Actualización unificada",
        "</es-ES>",
        "",
        "Release Notes (iOS):",
        "- Unified update",
      ].join("\n");

      expect(output.trimEnd().endsWith(expectedCombined)).toBe(true);
      expect(output.match(/Release Notes \(Android\):/g)).toHaveLength(1);
      expect(output.match(/Release Notes \(iOS\):/g)).toHaveLength(1);
      expect(output.indexOf("[ios] Finished ios build")).toBeLessThan(
        output.indexOf(expectedCombined)
      );
    });

    it("prints release notes once at the very end of runBuildAndDeploy (not between build and deploy)", async () => {
      const rootDir = trackTempDir(
        createFixtureRepo(
          { expo: { android: { versionCode: 60 }, ios: { buildNumber: "61" } } },
          { en: ["Single run note"], es: ["Nota única"] }
        )
      );
      const androidOutDir = path.join(rootDir, "dist", "builds", "android");
      const iosOutDir = path.join(rootDir, "dist", "builds", "ios");

      const makeSpawn = () => (_cmd, args) => {
        const child = createFakeChildProcess();
        process.nextTick(() => {
          if (args[0] === "build") {
            const outputArg = args.find((arg) => arg.startsWith("--output="));
            fs.writeFileSync(outputArg.slice("--output=".length), "binary");
          }
          child.emit("close", 0);
        });
        return child;
      };

      const androidStdout = captureStream();
      await runBuildAndDeploy({
        platform: "android",
        rootDir,
        now: new Date(2026, 11, 23, 10, 0, 0),
        outputDir: androidOutDir,
        spawnProcess: makeSpawn(),
        stdout: androidStdout.stream,
        stderr: new PassThrough(),
      });

      const androidOutput = androidStdout.read();
      expect(androidOutput.match(/Release Notes \(Android\):/g)).toHaveLength(1);
      expect(androidOutput.indexOf("Starting android deploy:")).toBeLessThan(
        androidOutput.indexOf("Release Notes (Android):")
      );
      expect(
        androidOutput.trimEnd().endsWith(
          [
            "Release Notes (Android):",
            "<en-US>",
            "- Single run note",
            "</en-US>",
            "<es-ES>",
            "- Nota única",
            "</es-ES>",
          ].join("\n")
        )
      ).toBe(true);

      const iosStdout = captureStream();
      await runBuildAndDeploy({
        platform: "ios",
        rootDir,
        now: new Date(2026, 11, 23, 10, 0, 0),
        outputDir: iosOutDir,
        spawnProcess: makeSpawn(),
        stdout: iosStdout.stream,
        stderr: new PassThrough(),
      });

      const iosOutput = iosStdout.read();
      expect(iosOutput.match(/Release Notes \(iOS\):/g)).toHaveLength(1);
      expect(iosOutput.indexOf("Starting ios deploy:")).toBeLessThan(
        iosOutput.indexOf("Release Notes (iOS):")
      );
      expect(
        iosOutput.trimEnd().endsWith("Release Notes (iOS):\n- Single run note")
      ).toBe(true);
      expect(iosOutput).not.toContain("<en-US>");
    });

    it("prints both Android and iOS release notes once at the very end of runBuildAndDeployAll", async () => {
      const rootDir = trackTempDir(
        createFixtureRepo(
          { expo: { android: { versionCode: 60 }, ios: { buildNumber: "61" } } },
          { en: ["All platforms note"], es: ["Nota para todas las plataformas"] }
        )
      );
      const buildsRootDir = path.join(rootDir, "dist", "builds");
      const stdout = captureStream();

      const spawnProcess = (_cmd, args) => {
        const subcommand = args[0];
        const platform = args[args.indexOf("--platform") + 1];
        const child = createFakeChildProcess();
        process.nextTick(() => {
          if (subcommand === "build") {
            const outputArg = args.find((arg) => arg.startsWith("--output="));
            fs.writeFileSync(outputArg.slice("--output=".length), "binary");
          }
          child.stdout.write(`Done ${subcommand} ${platform}\n`);
          child.stdout.end();
          child.stderr.end();
          child.emit("close", 0);
        });
        return child;
      };

      await runBuildAndDeployAll({
        rootDir,
        now: new Date(2026, 11, 23, 10, 0, 0),
        buildsRootDir,
        spawnProcess,
        stdout: stdout.stream,
        stderr: new PassThrough(),
      });

      const output = stdout.read();
      const expectedCombined = [
        "Release Notes (Android):",
        "<en-US>",
        "- All platforms note",
        "</en-US>",
        "<es-ES>",
        "- Nota para todas las plataformas",
        "</es-ES>",
        "",
        "Release Notes (iOS):",
        "- All platforms note",
      ].join("\n");

      expect(output.match(/Release Notes \(Android\):/g)).toHaveLength(1);
      expect(output.match(/Release Notes \(iOS\):/g)).toHaveLength(1);
      expect(output.indexOf("[ios] Done submit ios")).toBeLessThan(
        output.indexOf(expectedCombined)
      );
      expect(output.trimEnd().endsWith(expectedCombined)).toBe(true);
    });

    it("does not print release notes when deploy fails in runBuildAndDeployAll", async () => {
      const rootDir = trackTempDir(
        createFixtureRepo(
          { expo: { android: { versionCode: 60 }, ios: { buildNumber: "61" } } },
          { en: ["Should not print"], es: ["No debe imprimirse"] }
        )
      );
      const buildsRootDir = path.join(rootDir, "dist", "builds");
      const stdout = captureStream();

      const spawnProcess = (_cmd, args) => {
        const subcommand = args[0];
        const platform = args[args.indexOf("--platform") + 1];
        const child = createFakeChildProcess();
        process.nextTick(() => {
          if (subcommand === "build") {
            const outputArg = args.find((arg) => arg.startsWith("--output="));
            fs.writeFileSync(outputArg.slice("--output=".length), "binary");
          }
          child.emit("close", subcommand === "submit" && platform === "ios" ? 1 : 0);
        });
        return child;
      };

      await expect(
        runBuildAndDeployAll({
          rootDir,
          now: new Date(2026, 11, 23, 10, 0, 0),
          buildsRootDir,
          spawnProcess,
          stdout: stdout.stream,
          stderr: new PassThrough(),
        })
      ).rejects.toThrow(/Parallel deploy failed/i);

      expect(stdout.read()).not.toContain("Release Notes");
    });

    it("outputs formatted release notes at the end when invoked through runCli", async () => {
      const rootDir = trackTempDir(
        createFixtureRepo(
          { expo: { android: { versionCode: 60 } } },
          { en: ["CLI note"], es: ["Nota CLI"] }
        )
      );
      const outputDir = path.join(rootDir, "dist", "builds", "android");
      const stdout = captureStream();
      const spawnProcess = (_cmd, args) => {
        const child = createFakeChildProcess();
        process.nextTick(() => {
          if (args[0] === "build") {
            const outputArg = args.find((arg) => arg.startsWith("--output="));
            fs.writeFileSync(outputArg.slice("--output=".length), "binary");
          }
          child.emit("close", 0);
        });
        return child;
      };

      await runCli(["build-and-deploy", "--platform", "android"], {
        rootDir,
        now: new Date(2026, 11, 23, 10, 0, 0),
        outputDir,
        spawnProcess,
        stdout: stdout.stream,
        stderr: new PassThrough(),
      });

      const output = stdout.read();
      expect(output.match(/Release Notes \(Android\):/g)).toHaveLength(1);
      expect(
        output.trimEnd().endsWith(
          [
            "Release Notes (Android):",
            "<en-US>",
            "- CLI note",
            "</en-US>",
            "<es-ES>",
            "- Nota CLI",
            "</es-ES>",
          ].join("\n")
        )
      ).toBe(true);
    });
  });
});
