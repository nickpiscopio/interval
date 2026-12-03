import { TurboModuleRegistry } from "react-native";
import type { LLMChatSession, LLMModel } from "react-native-executorch";
import { getLocale } from "../i18n";
import type { GeneratorParams } from "./timerGenerator";
import type { LiftingFocus, LiftingGeneratorParams } from "./liftingGenerator";

type ExecuTorchModule = typeof import("react-native-executorch");

function isNativeExecuTorchRegistered(): boolean {
  try {
    return (
      TurboModuleRegistry.get("RnExecutorch") != null ||
      TurboModuleRegistry.get("RNExecutorch") != null
    );
  } catch {
    return false;
  }
}

function loadExecuTorchModule(): ExecuTorchModule | null {
  // Check TurboModule registration before calling require(). In Metro/Expo Go,
  // calling require() on an uninitialized module that throws at evaluation time
  // triggers guardedLoadModule -> ErrorUtils.reportFatalError() before try/catch.
  if (!isNativeExecuTorchRegistered()) {
    return null;
  }
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const mod = require("react-native-executorch") as ExecuTorchModule;
    if (
      !mod ||
      typeof mod.download !== "function" ||
      typeof mod.createLLMChatSession !== "function" ||
      !mod.models?.llm?.SMOLLM2_135M?.DEFAULT
    ) {
      return null;
    }
    return mod;
  } catch {
    return null;
  }
}

/**
 * Inference wait budget (in milliseconds) aligned with the Generate Timer
 * 2000ms minimum loading floor before falling back to the localized curated
 * whimsical name pool while background warmup continues uninterrupted.
 */
export const LLM_NAME_TIMEOUT_MS = 2000;

export type SupportedLocale = "en" | "es" | "fr";

export interface GenerateWhimsicalNameOptions {
  timeoutMs?: number;
  locale?: string;
}

const MAX_TITLE_LENGTH = 40;
const MIN_WORD_COUNT = 2;
const MAX_WORD_COUNT = 4;

const LANGUAGE_LABELS: Record<SupportedLocale, string> = {
  en: "English",
  es: "Spanish",
  fr: "French",
};

const GOAL_PROMPT_DESCRIPTIONS: Record<GeneratorParams["goal"], string> = {
  weight_loss: "fat burning and calorie scorching",
  tone: "toning and sculpting",
  bulk: "strength and muscle building",
};

const AREA_PROMPT_DESCRIPTIONS: Record<GeneratorParams["area"], string> = {
  total: "full body",
  abs: "core and abs",
  lower: "legs and glutes",
  cardio: "high-intensity cardio",
  upper: "upper body and arms",
  surprise: "wildcard surprise full body",
};

const LIFTING_FOCUS_PROMPT_DESCRIPTIONS: Record<LiftingFocus, string> = {
  full_body: "full body strength",
  upper_body: "upper body chest, back, and arms",
  lower_body: "lower body legs and glutes",
  push: "push muscles chest, shoulders, and triceps",
  pull: "pull muscles back and biceps",
  core: "core and abs strength",
};

const WHIMSICAL_FALLBACK_POOLS: Record<
  SupportedLocale,
  Record<GeneratorParams["area"], readonly string[]>
> = {
  en: {
    total: [
      "Sweat Gremlin Sprint",
      "Chaos Calorie Circus",
      "Full Body Fiasco",
      "Gravity Revenge Tour",
    ],
    abs: [
      "Abs of Steel-ish",
      "Core Meltdown Express",
      "Plank Goblin Party",
      "Crunch Crisis Club",
    ],
    lower: [
      "Spaghetti Leg Express",
      "Glute Apocalypse Now",
      "Squat Goblin Fiesta",
      "Wobbly Knee Derby",
    ],
    cardio: [
      "Cardio Chaos Goblin",
      "Lung Buster Boogie",
      "Turbo Sweat Stampede",
      "Heart Rate Rodeo",
    ],
    upper: [
      "Noodle Arm Rescue",
      "Pushup Panic Party",
      "Bicep Bandit Blitz",
      "T-Rex Arm Rehab",
    ],
    surprise: [
      "Mystery Sweat Roulette",
      "Wildcard Burn Bonanza",
      "Chaos Coach Special",
      "Plot Twist Sweatfest",
    ],
  },
  es: {
    total: [
      "Caos Sudoroso Express",
      "Circo Quema Calorías",
      "Furia Corporal Total",
      "Misión Sudor Supremo",
    ],
    abs: [
      "Abdomen de Acero",
      "Fiesta del Core",
      "Plancha Sin Piedad",
      "Tormenta Abdominal Total",
    ],
    lower: [
      "Piernas de Espagueti",
      "Apocalipsis de Glúteos",
      "Festival de Sentadillas",
      "Temblor de Rodillas",
    ],
    cardio: [
      "Cardio Caos Total",
      "Turbo Pulmón Express",
      "Maratón del Sudor",
      "Locura Cardiovascular Rápida",
    ],
    upper: [
      "Brazos de Fideo",
      "Fiesta de Flexiones",
      "Rescate de Bíceps",
      "Furia Tren Superior",
    ],
    surprise: [
      "Ruleta del Sudor",
      "Sorpresa Quema Todo",
      "Caos Sorpresa Total",
      "Giro Fitness Salvaje",
    ],
  },
  fr: {
    total: [
      "Sprint du Chaos",
      "Cirque Anti-Gravité",
      "Tempête Sueur Totale",
      "Mission Cardio Folie",
    ],
    abs: [
      "Abdos en Béton",
      "Fête du Gainage",
      "Planche Sans Pitié",
      "Tornade Abdos Express",
    ],
    lower: [
      "Jambes en Spaghettis",
      "Apocalypse des Fessiers",
      "Festival de Squats",
      "Genoux en Coton",
    ],
    cardio: [
      "Cardio Chaos Express",
      "Souffle en Fuite",
      "Rodéo du Pouls",
      "Turbo Sueur Folie",
    ],
    upper: [
      "Bras en Nouilles",
      "Panique aux Pompes",
      "Blitz des Biceps",
      "Folie Haut Corps",
    ],
    surprise: [
      "Roulette de Sueur",
      "Surprise Brûle Tout",
      "Chaos Coach Spécial",
      "Défi Surprise Sauvage",
    ],
  },
};

const WHIMSICAL_LIFTING_FALLBACK_POOLS: Record<
  SupportedLocale,
  Record<LiftingFocus, readonly string[]>
> = {
  en: {
    full_body: [
      "Iron Goblin Gala",
      "Gravity Defiance Club",
      "Barbell Wizard Quest",
      "Full Body Titan",
    ],
    upper_body: [
      "Bicep Bandit Banquet",
      "Noodle Arm Retirement",
      "Shoulder Boulder Express",
      "Iron Sleeve Fiesta",
    ],
    lower_body: [
      "Staircase Nemesis Club",
      "Quadzilla Rampage Tour",
      "Glute Gravity Revolt",
      "Squat Rack Shenanigans",
    ],
    push: [
      "Bench Press Shenanigans",
      "Tricep Thunder Party",
      "Chest Quest Express",
      "Pressing Matter Club",
    ],
    pull: [
      "Row Boat Rodeo",
      "Lat Attack Fiesta",
      "Curl Goblin Syndicate",
      "Pull Day Pandemonium",
    ],
    core: [
      "Iron Plank Circus",
      "Abs of Titanium",
      "Core Fortress Quest",
      "Torso Torque Fiesta",
    ],
  },
  es: {
    full_body: [
      "Fiesta del Hierro",
      "Club Anti Gravedad",
      "Misión Titán Total",
      "Circo de Pesas",
    ],
    upper_body: [
      "Rescate de Bíceps",
      "Furia Tren Superior",
      "Hombros de Roca",
      "Banquete de Mancuernas",
    ],
    lower_body: [
      "Terror de Escaleras",
      "Festival de Sentadillas",
      "Piernas de Acero",
      "Rebelión de Glúteos",
    ],
    push: [
      "Fiesta de Empuje",
      "Trueno de Tríceps",
      "Misión Pecho Fuerte",
      "Locura de Press",
    ],
    pull: [
      "Rodeo de Remo",
      "Ataque de Espalda",
      "Club de Tracción",
      "Furia de Bíceps",
    ],
    core: [
      "Abdomen de Titanio",
      "Fortaleza del Core",
      "Circo de Planchas",
      "Tormenta de Hierro",
    ],
  },
  fr: {
    full_body: [
      "Gala de Fonte",
      "Club Anti-Gravité",
      "Quête Titan Total",
      "Cirque des Haltères",
    ],
    upper_body: [
      "Banquet des Biceps",
      "Épaules en Granit",
      "Folie Haut Corps",
      "Adieu Bras Nouilles",
    ],
    lower_body: [
      "Terreur des Escaliers",
      "Festival de Squats",
      "Jambes en Acier",
      "Révolte des Fessiers",
    ],
    push: [
      "Fête de Poussée",
      "Tonnerre des Triceps",
      "Mission Pecs Béton",
      "Défi Développé Fou",
    ],
    pull: [
      "Rodéo du Rowing",
      "Attaque du Dos",
      "Club du Tirage",
      "Blitz des Biceps",
    ],
    core: [
      "Abdos en Titane",
      "Forteresse du Gainage",
      "Cirque de Planches",
      "Tempête du Core",
    ],
  },
};

let cachedLocalModel: LLMModel | null = null;
let cachedSession: LLMChatSession | null = null;
let warmupPromise: Promise<LLMChatSession | null> | null = null;
let serviceEpoch = 0;

/**
 * Normalizes a locale tag (e.g. "es-MX", "fr_CA", "en-US") into one of the
 * app's supported locales (`en`, `es`, `fr`), defaulting to `en`.
 */
export function resolveSupportedLocale(rawLocale?: string): SupportedLocale {
  const normalized = (rawLocale || "en").toLowerCase().split(/[-_]/)[0];
  if (normalized === "es" || normalized === "fr") {
    return normalized;
  }
  return "en";
}

/**
 * Returns a playful, whimsical 2–4 word fallback timer title in the target
 * locale tailored to the user's selected focus area.
 */
export function getFallbackWhimsicalName(
  params: GeneratorParams,
  locale?: string
): string {
  const resolvedLocale = resolveSupportedLocale(locale ?? getLocale());
  const localePools = WHIMSICAL_FALLBACK_POOLS[resolvedLocale];
  const areaPool = localePools[params.area] ?? localePools.surprise;
  return areaPool[Math.floor(Math.random() * areaPool.length)];
}

/**
 * Returns a playful, whimsical 2–4 word fallback weight lifting workout title
 * in the target locale tailored to the user's selected focus area.
 */
export function getFallbackWhimsicalLiftingName(
  params: Pick<LiftingGeneratorParams, "focus">,
  locale?: string
): string {
  const resolvedLocale = resolveSupportedLocale(locale ?? getLocale());
  const localePools = WHIMSICAL_LIFTING_FALLBACK_POOLS[resolvedLocale];
  const focusPool = localePools[params.focus] ?? localePools.full_body;
  return focusPool[Math.floor(Math.random() * focusPool.length)];
}

/**
 * Builds a tight instruction prompt asking the on-device LLM for a single
 * short, whimsical, funny 2–4 word HIIT timer name in the active language.
 */
export function buildWhimsicalNamePrompt(
  params: GeneratorParams,
  locale: SupportedLocale
): string {
  const language = LANGUAGE_LABELS[locale];
  const goalDesc = GOAL_PROMPT_DESCRIPTIONS[params.goal] ?? "high-energy fitness";
  const areaDesc = AREA_PROMPT_DESCRIPTIONS[params.area] ?? "full body";

  return (
    `Invent one whimsical, funny, punchy 2 to 4 word HIIT workout title in ${language}. ` +
    `Workout focus: ${areaDesc}, goal: ${goalDesc}, level: ${params.experience}. ` +
    `Reply with ONLY the title in ${language}. No quotes, no numbering, no explanation.`
  );
}

/**
 * Builds a tight instruction prompt asking the on-device LLM for a single
 * short, whimsical, funny 2–4 word Weight Lifting Workout title in the active language.
 */
export function buildWhimsicalLiftingNamePrompt(
  params: LiftingGeneratorParams,
  locale: SupportedLocale
): string {
  const language = LANGUAGE_LABELS[locale];
  const focusDesc =
    LIFTING_FOCUS_PROMPT_DESCRIPTIONS[params.focus] ?? "full body strength";

  return (
    `Invent one whimsical, funny, punchy 2 to 4 word weight lifting workout title in ${language}. ` +
    `Workout focus: ${focusDesc}, level: ${params.experience}. ` +
    `Reply with ONLY the title in ${language}. No quotes, no numbering, no explanation.`
  );
}

/**
 * Sanitizes raw LLM output into a clean 2–4 word title (<= 40 chars).
 * Returns null if the model output is empty or unusable.
 */
export function sanitizeGeneratedName(raw: string): string | null {
  if (!raw || typeof raw !== "string") {
    return null;
  }

  const firstLine = raw
    .split(/\r?\n/)
    .map((line) => line.trim())
    .find((line) => line.length > 0);

  if (!firstLine) {
    return null;
  }

  let cleaned = firstLine
    // Strip leading markdown headings, bullets, or numbering
    .replace(/^[#>*\-\d.)\s]+/, "")
    // Strip common LLM labels like "Title:" / "Name:" / "Workout:"
    .replace(/^(?:title|name|workout|título|nombre|titre|nom)\s*:\s*/i, "")
    // Strip markdown emphasis / code markers
    .replace(/[*_`~]/g, "")
    // Strip surrounding quotes (straight, curly, guillemets)
    .replace(/^["'“”‘’«»\s]+|["'“”‘’«»\s]+$/g, "")
    // Strip trailing sentence punctuation
    .replace(/[.!?:;,]+$/g, "")
    // Collapse internal whitespace
    .replace(/\s+/g, " ")
    .trim();

  if (!cleaned || cleaned.length > MAX_TITLE_LENGTH) {
    return null;
  }

  const words = cleaned.split(" ").filter(Boolean);
  if (words.length < MIN_WORD_COUNT || words.length > MAX_WORD_COUNT) {
    return null;
  }

  return cleaned;
}

function extractAssistantText(
  messages: ReadonlyArray<{
    role: string;
    content?: string | readonly (string | unknown)[];
  }>
): string | null {
  for (let i = messages.length - 1; i >= 0; i--) {
    const message = messages[i];
    if (message.role !== "assistant" || message.content === undefined) {
      continue;
    }
    if (typeof message.content === "string") {
      return message.content;
    }
    if (Array.isArray(message.content)) {
      const textParts = message.content.filter(
        (part): part is string => typeof part === "string"
      );
      if (textParts.length > 0) {
        return textParts.join(" ");
      }
    }
  }
  return null;
}

function ensureModelReady(): Promise<LLMChatSession | null> {
  if (cachedSession) {
    return Promise.resolve(cachedSession);
  }
  if (warmupPromise) {
    return warmupPromise;
  }

  const epoch = serviceEpoch;
  warmupPromise = (async (): Promise<LLMChatSession | null> => {
    try {
      const executorch = loadExecuTorchModule();
      if (!executorch) {
        return null;
      }

      if (!cachedLocalModel) {
        const downloaded = await executorch.download(
          executorch.models.llm.SMOLLM2_135M.DEFAULT
        );
        if (epoch !== serviceEpoch) {
          return null;
        }
        cachedLocalModel = downloaded;
      }

      if (!cachedSession) {
        const session = await executorch.createLLMChatSession(cachedLocalModel, {
          resetOnTurn: true,
          generationConfig: {
            maxNewTokens: 24,
            temperature: 0.9,
          },
        });
        if (epoch !== serviceEpoch) {
          session.dispose();
          return null;
        }
        cachedSession = session;
      }

      return cachedSession;
    } catch {
      return null;
    }
  })();

  return warmupPromise;
}

/**
 * Starts a single, non-aborting background download and session warmup for
 * the on-device naming model. Safe to call once at app startup without
 * blocking launch or UI rendering; repeated calls are deduplicated across the
 * app lifecycle.
 */
export async function warmupTimerNameModel(): Promise<void> {
  await ensureModelReady();
}

async function runWhimsicalNameInference(
  prompt: string,
  getFallback: () => string,
  timeoutMs: number
): Promise<string> {
  let timedOut = false;
  let activeSession: LLMChatSession | null = null;
  let timeoutId: ReturnType<typeof setTimeout> | undefined;

  const inferencePromise = (async (): Promise<string | null> => {
    try {
      const session = await ensureModelReady();
      if (timedOut || !session) {
        return null;
      }

      activeSession = session;
      const result = await session.sendMessage(prompt);
      activeSession = null;
      if (timedOut) {
        return null;
      }

      const rawText = extractAssistantText(result.messages);
      return rawText ? sanitizeGeneratedName(rawText) : null;
    } catch {
      activeSession = null;
      return null;
    }
  })();

  const timeoutPromise = new Promise<null>((resolve) => {
    timeoutId = setTimeout(() => {
      timedOut = true;
      if (activeSession) {
        try {
          activeSession.stop();
        } catch {
          // Ignore stop failures during timeout fallback
        }
      }
      resolve(null);
    }, timeoutMs);
  });

  try {
    const generated = await Promise.race([inferencePromise, timeoutPromise]);
    if (generated) {
      return generated;
    }
    return getFallback();
  } finally {
    if (timeoutId !== undefined) {
      clearTimeout(timeoutId);
    }
  }
}

/**
 * Generates a whimsical, funny 2–4 word timer title using on-device ExecuTorch
 * (SmolLM2 135M). Reuses the singleton background warmup and cached session,
 * waiting only within the tight budget aligned to the 2000ms loading floor.
 * Falls back cleanly to a localized curated whimsical title if the background
 * warmup is still in flight, offline, or inference fails/exceeds budget, while
 * letting the background download complete uninterrupted.
 */
export async function generateWhimsicalTimerName(
  params: GeneratorParams,
  options?: GenerateWhimsicalNameOptions
): Promise<string> {
  const locale = resolveSupportedLocale(options?.locale ?? getLocale());
  const timeoutMs = options?.timeoutMs ?? LLM_NAME_TIMEOUT_MS;
  const prompt = buildWhimsicalNamePrompt(params, locale);
  return runWhimsicalNameInference(
    prompt,
    () => getFallbackWhimsicalName(params, locale),
    timeoutMs
  );
}

/**
 * Generates a whimsical, funny 2–4 word Weight Lifting Workout title using the
 * shared on-device ExecuTorch (SmolLM2 135M) session, 2000ms timeout, and
 * output sanitizer, falling back to curated localized lifting pools.
 */
export async function generateWhimsicalLiftingName(
  params: LiftingGeneratorParams,
  options?: GenerateWhimsicalNameOptions
): Promise<string> {
  const locale = resolveSupportedLocale(options?.locale ?? getLocale());
  const timeoutMs = options?.timeoutMs ?? LLM_NAME_TIMEOUT_MS;
  const prompt = buildWhimsicalLiftingNamePrompt(params, locale);
  return runWhimsicalNameInference(
    prompt,
    () => getFallbackWhimsicalLiftingName(params, locale),
    timeoutMs
  );
}

/**
 * Resets cached ExecuTorch model and session state. Intended strictly for test
 * isolation.
 */
export function resetTimerNameServiceForTests(): void {
  serviceEpoch += 1;
  warmupPromise = null;
  if (cachedSession) {
    try {
      cachedSession.dispose();
    } catch {
      // Ignore dispose errors in test teardown
    }
  }
  cachedSession = null;
  cachedLocalModel = null;
}
