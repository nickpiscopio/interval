import fs from "fs";
import path from "path";
import {
  download,
  createLLMChatSession,
  models,
} from "react-native-executorch";
import { setLocale } from "../../i18n";
import {
  LLM_NAME_TIMEOUT_MS,
  buildWhimsicalLiftingNamePrompt,
  buildWhimsicalNamePrompt,
  generateWhimsicalLiftingName,
  generateWhimsicalTimerName,
  getFallbackWhimsicalLiftingName,
  getFallbackWhimsicalName,
  resetTimerNameServiceForTests,
  resolveSupportedLocale,
  sanitizeGeneratedName,
  warmupTimerNameModel,
} from "../timerNameService";
import type { GeneratorParams } from "../timerGenerator";
import type { LiftingGeneratorParams } from "../liftingGenerator";

const mockDownload = download as jest.Mock;
const mockCreateLLMChatSession = createLLMChatSession as jest.Mock;

const defaultParams: GeneratorParams = {
  goal: "weight_loss",
  area: "lower",
  experience: "intermediate",
};

function createSessionMock(sendMessageImpl?: jest.Mock) {
  return {
    sendMessage:
      sendMessageImpl ??
      jest.fn(async () => ({
        messages: [{ role: "assistant", content: "Glute Apocalypse Now" }],
        stats: [],
        finishReason: "stop",
      })),
    stop: jest.fn(),
    dispose: jest.fn(),
    getHistory: jest.fn(() => []),
    getKVCacheState: jest.fn(() => ({
      pos: 0,
      maxContextLen: 2048,
      remainingTokens: 2048,
      usageRatio: 0,
    })),
  };
}

describe("timerNameService", () => {
  beforeEach(() => {
    resetTimerNameServiceForTests();
    jest.clearAllMocks();
    setLocale("en");
    mockDownload.mockResolvedValue({
      modelPath: "/mock/cache/smollm2_135m.pte",
      tokenizerPath: "/mock/cache/tokenizer.json",
      tokenizerConfigPath: "/mock/cache/tokenizer_config.json",
    });
    mockCreateLLMChatSession.mockResolvedValue(createSessionMock());
  });

  afterEach(() => {
    resetTimerNameServiceForTests();
    jest.useRealTimers();
    setLocale("en");
  });

  it("exposes a 2000ms inference budget constant aligned to the loading floor", () => {
    expect(LLM_NAME_TIMEOUT_MS).toBe(2000);
  });

  it("normalizes locale tags into supported locales (en, es, fr)", () => {
    expect(resolveSupportedLocale("en-US")).toBe("en");
    expect(resolveSupportedLocale("es-MX")).toBe("es");
    expect(resolveSupportedLocale("fr_CA")).toBe("fr");
    expect(resolveSupportedLocale("de-DE")).toBe("en");
    expect(resolveSupportedLocale(undefined)).toBe("en");
  });

  it("sanitizes LLM responses by stripping quotes, markdown, labels, and punctuation", () => {
    expect(sanitizeGeneratedName('"Spaghetti Leg Express!"')).toBe(
      "Spaghetti Leg Express"
    );
    expect(sanitizeGeneratedName("**Title: Cardio Chaos Goblin.**\nExtra explanation")).toBe(
      "Cardio Chaos Goblin"
    );
    expect(sanitizeGeneratedName("1. «Jambes en Spaghettis»")).toBe(
      "Jambes en Spaghettis"
    );
    expect(sanitizeGeneratedName("Título: Piernas de Espagueti!")).toBe(
      "Piernas de Espagueti"
    );
    expect(sanitizeGeneratedName("")).toBeNull();
    expect(sanitizeGeneratedName("   \n  ")).toBeNull();
    expect(sanitizeGeneratedName("Solo")).toBeNull();
    expect(sanitizeGeneratedName("One Two Three Four Five")).toBeNull();
    expect(
      sanitizeGeneratedName("Supercalifragilisticexpialidocious Workout Title")
    ).toBeNull();
  });

  it("builds localized prompts containing language, area, goal, and experience", () => {
    const enPrompt = buildWhimsicalNamePrompt(defaultParams, "en");
    expect(enPrompt).toContain("English");
    expect(enPrompt).toContain("legs and glutes");
    expect(enPrompt).toContain("intermediate");

    const esPrompt = buildWhimsicalNamePrompt(
      { goal: "tone", area: "abs", experience: "beginner" },
      "es"
    );
    expect(esPrompt).toContain("Spanish");
    expect(esPrompt).toContain("core and abs");

    const frPrompt = buildWhimsicalNamePrompt(
      { goal: "bulk", area: "upper", experience: "advanced" },
      "fr"
    );
    expect(frPrompt).toContain("French");
    expect(frPrompt).toContain("upper body");
  });

  it("provides whimsical 2–4 word fallback titles across en, es, and fr for every area", () => {
    const locales = ["en", "es", "fr"] as const;
    const areas: GeneratorParams["area"][] = [
      "total",
      "abs",
      "lower",
      "cardio",
      "upper",
      "surprise",
    ];

    for (const locale of locales) {
      for (const area of areas) {
        const title = getFallbackWhimsicalName(
          { goal: "weight_loss", area, experience: "beginner" },
          locale
        );
        const wordCount = title.split(" ").filter(Boolean).length;
        expect(wordCount).toBeGreaterThanOrEqual(2);
        expect(wordCount).toBeLessThanOrEqual(4);
        expect(title.length).toBeLessThanOrEqual(40);
      }
    }
  });

  it("downloads SmolLM2 135M, initializes session, and generates a sanitized whimsical name", async () => {
    const session = createSessionMock(
      jest.fn(async () => ({
        messages: [
          { role: "user", content: "prompt" },
          { role: "assistant", content: '"Wobbly Knee Derby!"' },
        ],
        stats: [],
        finishReason: "stop",
      }))
    );
    mockCreateLLMChatSession.mockResolvedValueOnce(session);

    const name = await generateWhimsicalTimerName(defaultParams, { locale: "en" });

    expect(name).toBe("Wobbly Knee Derby");
    expect(mockDownload).toHaveBeenCalledTimes(1);
    expect(mockDownload).toHaveBeenCalledWith(models.llm.SMOLLM2_135M.DEFAULT);
    expect(mockCreateLLMChatSession).toHaveBeenCalledTimes(1);
    expect(mockCreateLLMChatSession).toHaveBeenCalledWith(
      expect.objectContaining({ modelPath: "/mock/cache/smollm2_135m.pte" }),
      expect.objectContaining({
        resetOnTurn: true,
        generationConfig: expect.objectContaining({
          maxNewTokens: 24,
          temperature: 0.9,
        }),
      })
    );
    expect(session.sendMessage).toHaveBeenCalledTimes(1);
  });

  it("extracts text when assistant message content is an array of parts", async () => {
    const session = createSessionMock(
      jest.fn(async () => ({
        messages: [
          { role: "assistant", content: ["Turbo", "Sweat", "Stampede"] },
        ],
        stats: [],
        finishReason: "stop",
      }))
    );
    mockCreateLLMChatSession.mockResolvedValueOnce(session);

    const name = await generateWhimsicalTimerName(defaultParams, { locale: "en" });
    expect(name).toBe("Turbo Sweat Stampede");
  });

  it("generates localized titles using the active i18n locale (es and fr)", async () => {
    const esSession = createSessionMock(
      jest.fn(async () => ({
        messages: [{ role: "assistant", content: "Piernas de Espagueti" }],
        stats: [],
        finishReason: "stop",
      }))
    );
    mockCreateLLMChatSession.mockResolvedValueOnce(esSession);
    setLocale("es");

    const esName = await generateWhimsicalTimerName(defaultParams);
    expect(esName).toBe("Piernas de Espagueti");
    expect(esSession.sendMessage).toHaveBeenCalledWith(
      expect.stringContaining("Spanish")
    );

    resetTimerNameServiceForTests();
    const frSession = createSessionMock(
      jest.fn(async () => ({
        messages: [{ role: "assistant", content: "Jambes en Spaghettis" }],
        stats: [],
        finishReason: "stop",
      }))
    );
    mockCreateLLMChatSession.mockResolvedValueOnce(frSession);
    setLocale("fr");

    const frName = await generateWhimsicalTimerName(defaultParams);
    expect(frName).toBe("Jambes en Spaghettis");
    expect(frSession.sendMessage).toHaveBeenCalledWith(
      expect.stringContaining("French")
    );
  });

  it("reuses the cached model and session across subsequent generations without re-downloading", async () => {
    const session = createSessionMock(
      jest
        .fn()
        .mockResolvedValueOnce({
          messages: [{ role: "assistant", content: "Squat Goblin Fiesta" }],
          stats: [],
          finishReason: "stop",
        })
        .mockResolvedValueOnce({
          messages: [{ role: "assistant", content: "Noodle Arm Rescue" }],
          stats: [],
          finishReason: "stop",
        })
    );
    mockCreateLLMChatSession.mockResolvedValue(session);

    const first = await generateWhimsicalTimerName(defaultParams);
    const second = await generateWhimsicalTimerName({
      goal: "bulk",
      area: "upper",
      experience: "advanced",
    });

    expect(first).toBe("Squat Goblin Fiesta");
    expect(second).toBe("Noodle Arm Rescue");
    expect(mockDownload).toHaveBeenCalledTimes(1);
    expect(mockCreateLLMChatSession).toHaveBeenCalledTimes(1);
    expect(session.sendMessage).toHaveBeenCalledTimes(2);
  });

  it("deduplicates background warmup calls so download and session init run at most once", async () => {
    let resolveDownload: ((value: unknown) => void) | undefined;
    mockDownload.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveDownload = resolve;
        })
    );

    const firstWarmup = warmupTimerNameModel();
    const secondWarmup = warmupTimerNameModel();

    expect(mockDownload).toHaveBeenCalledTimes(1);
    expect(mockDownload).toHaveBeenCalledWith(models.llm.SMOLLM2_135M.DEFAULT);

    resolveDownload?.({
      modelPath: "/mock/cache/smollm2_135m.pte",
      tokenizerPath: "/mock/cache/tokenizer.json",
      tokenizerConfigPath: "/mock/cache/tokenizer_config.json",
    });

    await Promise.all([firstWarmup, secondWarmup]);
    await warmupTimerNameModel();

    expect(mockDownload).toHaveBeenCalledTimes(1);
    expect(mockCreateLLMChatSession).toHaveBeenCalledTimes(1);
  });

  it("falls back at 2000ms without aborting in-flight background warmup, then reuses cached model on subsequent generation", async () => {
    jest.useFakeTimers();

    let resolveDownload: ((value: unknown) => void) | undefined;
    let capturedSecondArg: unknown = "sentinel";
    mockDownload.mockImplementationOnce((_source: unknown, opts?: unknown) => {
      capturedSecondArg = opts;
      return new Promise((resolve) => {
        resolveDownload = resolve;
      });
    });

    const session = createSessionMock(
      jest.fn(async () => ({
        messages: [{ role: "assistant", content: "Cached Comet Crunch" }],
        stats: [],
        finishReason: "stop",
      }))
    );
    mockCreateLLMChatSession.mockResolvedValueOnce(session);

    // Kick off background warmup at app startup
    const warmup = warmupTimerNameModel();

    // User taps Generate while download is still in flight
    const firstPending = generateWhimsicalTimerName(defaultParams, { locale: "en" });

    jest.advanceTimersByTime(2000);
    const fallbackName = await firstPending;

    // Never aborted and no AbortSignal passed
    expect(capturedSecondArg).toBeUndefined();
    expect(mockDownload).toHaveBeenCalledTimes(1);
    expect(fallbackName.split(" ").length).toBeGreaterThanOrEqual(2);
    expect(fallbackName.split(" ").length).toBeLessThanOrEqual(4);
    expect(session.sendMessage).not.toHaveBeenCalled();

    // Background download completes uninterrupted after the first generation fell back
    resolveDownload?.({
      modelPath: "/mock/cache/smollm2_135m.pte",
      tokenizerPath: "/mock/cache/tokenizer.json",
      tokenizerConfigPath: "/mock/cache/tokenizer_config.json",
    });
    await warmup;

    // Subsequent generation reuses cached model/session without re-downloading
    const secondName = await generateWhimsicalTimerName(defaultParams, {
      locale: "en",
    });

    expect(secondName).toBe("Cached Comet Crunch");
    expect(mockDownload).toHaveBeenCalledTimes(1);
    expect(mockCreateLLMChatSession).toHaveBeenCalledTimes(1);
    expect(session.sendMessage).toHaveBeenCalledTimes(1);
  });

  it("stops active session generation and falls back cleanly when inference exceeds 2000ms", async () => {
    jest.useFakeTimers();

    const session = createSessionMock(
      jest.fn(
        () =>
          new Promise(() => {
            // Never resolves (simulating slow inference)
          })
      )
    );
    mockCreateLLMChatSession.mockResolvedValueOnce(session);

    const pendingName = generateWhimsicalTimerName(defaultParams, { locale: "es" });

    // Let download + createLLMChatSession microtasks settle before advancing timeout
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();

    jest.advanceTimersByTime(2000);
    const name = await pendingName;

    expect(session.stop).toHaveBeenCalledTimes(1);
    expect(name.split(" ").length).toBeGreaterThanOrEqual(2);
    expect(name.split(" ").length).toBeLessThanOrEqual(4);
  });

  it("immediately falls back to curated localized title when offline or download fails", async () => {
    mockDownload.mockRejectedValueOnce(new Error("Network offline"));

    const name = await generateWhimsicalTimerName(defaultParams, { locale: "fr" });

    expect(name).toBeTruthy();
    expect(name.split(" ").length).toBeGreaterThanOrEqual(2);
    expect(name.split(" ").length).toBeLessThanOrEqual(4);
    expect(mockCreateLLMChatSession).not.toHaveBeenCalled();
  });

  it("falls back when native session creation or inference throws", async () => {
    mockCreateLLMChatSession.mockRejectedValueOnce(new Error("Native OOM"));

    const name = await generateWhimsicalTimerName(defaultParams, { locale: "en" });
    expect(name).toBeTruthy();
    expect(name.split(" ").length).toBeGreaterThanOrEqual(2);
  });

  it("falls back when the LLM returns empty or unusable output", async () => {
    const session = createSessionMock(
      jest.fn(async () => ({
        messages: [
          {
            role: "assistant",
            content:
              "Sure! Here is a super long rambling explanation instead of a short title.",
          },
        ],
        stats: [],
        finishReason: "stop",
      }))
    );
    mockCreateLLMChatSession.mockResolvedValueOnce(session);

    const name = await generateWhimsicalTimerName(defaultParams, { locale: "en" });
    expect(name).toBeTruthy();
    expect(name.split(" ").length).toBeGreaterThanOrEqual(2);
    expect(name.split(" ").length).toBeLessThanOrEqual(4);
  });

  describe("lifting workout whimsical naming (shared ExecuTorch session)", () => {
    const defaultLiftingParams: LiftingGeneratorParams = {
      equipment: ["bodyweight", "dumbbells"],
      focus: "upper_body",
      experience: "intermediate",
      workoutLength: "standard",
    };

    it("builds localized lifting-specific prompts containing language, focus, and experience", () => {
      const enPrompt = buildWhimsicalLiftingNamePrompt(defaultLiftingParams, "en");
      expect(enPrompt).toContain("English");
      expect(enPrompt.toLowerCase()).toContain("weight lifting");
      expect(enPrompt).toContain("upper body");
      expect(enPrompt).toContain("intermediate");

      const esPrompt = buildWhimsicalLiftingNamePrompt(
        { ...defaultLiftingParams, focus: "lower_body", experience: "beginner" },
        "es"
      );
      expect(esPrompt).toContain("Spanish");
      expect(esPrompt).toContain("lower body");

      const frPrompt = buildWhimsicalLiftingNamePrompt(
        { ...defaultLiftingParams, focus: "push", experience: "advanced" },
        "fr"
      );
      expect(frPrompt).toContain("French");
      expect(frPrompt).toContain("push");
    });

    it("provides whimsical 2–4 word lifting fallback titles across en, es, and fr for every lifting focus", () => {
      const locales = ["en", "es", "fr"] as const;
      const focuses: LiftingGeneratorParams["focus"][] = [
        "full_body",
        "upper_body",
        "lower_body",
        "push",
        "pull",
        "core",
      ];

      for (const locale of locales) {
        for (const focus of focuses) {
          const title = getFallbackWhimsicalLiftingName(
            { ...defaultLiftingParams, focus },
            locale
          );
          const wordCount = title.split(" ").filter(Boolean).length;
          expect(wordCount).toBeGreaterThanOrEqual(2);
          expect(wordCount).toBeLessThanOrEqual(4);
          expect(title.length).toBeLessThanOrEqual(40);
        }
      }
    });

    it("shares the single warmed-up SMOLLM2_135M download and session across HIIT Timers and Weight Lifting Workouts", async () => {
      const session = createSessionMock(
        jest
          .fn()
          .mockResolvedValueOnce({
            messages: [{ role: "assistant", content: "Sweat Gremlin Sprint" }],
            stats: [],
            finishReason: "stop",
          })
          .mockResolvedValueOnce({
            messages: [{ role: "assistant", content: '"Iron Noodle Express!"' }],
            stats: [],
            finishReason: "stop",
          })
      );
      mockCreateLLMChatSession.mockResolvedValue(session);

      const timerName = await generateWhimsicalTimerName(defaultParams, {
        locale: "en",
      });
      const liftingName = await generateWhimsicalLiftingName(defaultLiftingParams, {
        locale: "en",
      });

      expect(timerName).toBe("Sweat Gremlin Sprint");
      expect(liftingName).toBe("Iron Noodle Express");
      expect(mockDownload).toHaveBeenCalledTimes(1);
      expect(mockDownload).toHaveBeenCalledWith(models.llm.SMOLLM2_135M.DEFAULT);
      expect(mockCreateLLMChatSession).toHaveBeenCalledTimes(1);
      expect(session.sendMessage).toHaveBeenCalledTimes(2);
    });

    it("stops active session and falls back cleanly to localized lifting pool when inference exceeds 2000ms", async () => {
      jest.useFakeTimers();

      const session = createSessionMock(
        jest.fn(
          () =>
            new Promise(() => {
              // Simulate slow inference exceeding 2000ms
            })
        )
      );
      mockCreateLLMChatSession.mockResolvedValueOnce(session);

      const pendingName = generateWhimsicalLiftingName(defaultLiftingParams, {
        locale: "fr",
      });

      await Promise.resolve();
      await Promise.resolve();
      await Promise.resolve();

      jest.advanceTimersByTime(2000);
      const name = await pendingName;

      expect(session.stop).toHaveBeenCalledTimes(1);
      expect(name.split(" ").length).toBeGreaterThanOrEqual(2);
      expect(name.split(" ").length).toBeLessThanOrEqual(4);
    });

    it("falls back to localized lifting pool when offline or LLM output is unusable", async () => {
      mockDownload.mockRejectedValueOnce(new Error("Offline"));
      const offlineName = await generateWhimsicalLiftingName(defaultLiftingParams, {
        locale: "es",
      });
      expect(offlineName.split(" ").length).toBeGreaterThanOrEqual(2);
      expect(offlineName.split(" ").length).toBeLessThanOrEqual(4);
    });
  });

  it("falls back gracefully when the RNExecutorch native TurboModule is unavailable", async () => {
    jest.isolateModules(() => {
      jest.doMock("react-native-executorch", () => {
        throw new Error(
          "TurboModuleRegistry.getEnforcing(...): 'RNExecutorch' could not be found."
        );
      });
    });

    let isolatedGenerate: typeof generateWhimsicalTimerName | undefined;
    jest.isolateModules(() => {
      jest.doMock("react-native-executorch", () => {
        throw new Error(
          "TurboModuleRegistry.getEnforcing(...): 'RNExecutorch' could not be found."
        );
      });
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      isolatedGenerate = require("../timerNameService").generateWhimsicalTimerName;
    });

    const name = await isolatedGenerate!(defaultParams, { locale: "en" });
    expect(name).toBeTruthy();
    expect(name.split(" ").length).toBeGreaterThanOrEqual(2);
    expect(name.split(" ").length).toBeLessThanOrEqual(4);
  });

  it("skips requiring react-native-executorch in Expo Go when TurboModuleRegistry.get returns null", async () => {
    const { TurboModuleRegistry } = require("react-native");
    const spy = jest.spyOn(TurboModuleRegistry, "get").mockReturnValue(null);
    try {
      const name = await generateWhimsicalTimerName(defaultParams, { locale: "en" });
      expect(name).toBeTruthy();
      expect(name.split(" ").length).toBeGreaterThanOrEqual(2);
      expect(name.split(" ").length).toBeLessThanOrEqual(4);
      expect(mockDownload).not.toHaveBeenCalled();
    } finally {
      spy.mockRestore();
    }
  });

  it("declares and resolves react-native-blob-util for react-native-executorch peer dependency", () => {
    const rootPkgPath = path.resolve(__dirname, "../../../package.json");
    const rootPkg = JSON.parse(fs.readFileSync(rootPkgPath, "utf8")) as {
      dependencies?: Record<string, string>;
    };
    expect(rootPkg.dependencies?.["react-native-blob-util"]).toBeDefined();

    const executorchDir = path.dirname(
      require.resolve("react-native-executorch/package.json")
    );
    const resolvedBlobUtil = require.resolve("react-native-blob-util/package.json", {
      paths: [executorchDir],
    });
    expect(fs.existsSync(resolvedBlobUtil)).toBe(true);
  });
});
