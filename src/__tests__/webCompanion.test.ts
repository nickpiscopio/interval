import * as fs from "fs";
import * as os from "os";
import * as path from "path";
import { spawnSync } from "child_process";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { SHARE_BASE_URL, SHARE_DOMAIN } from "../constants/shareLinks";
import { APP_STORE_LINK, PLAY_STORE_LINK } from "../constants/storeLinks";
import { LiftingWorkout } from "../model/LiftingWorkout";
import { Routine } from "../model/Routine";
import { Timer } from "../model/Timer";
import { importFromUri } from "../services/importService";
import { getLiftingWorkouts } from "../services/liftingService";
import { getRoutines } from "../services/routineService";
import {
  buildLiftingWorkoutShareLink,
  buildRoutineShareLink,
  buildTimerShareLink,
} from "../utils/timerSharing";

const REPO_ROOT = path.resolve(__dirname, "../..");
const WEB_ROOT = path.resolve(REPO_ROOT, "web");

describe("Static Web Companion — Universal Linking & Cloudflare Pages", () => {
  it("uses interval.plyonest.com as the permanent SHARE_DOMAIN and SHARE_BASE_URL", () => {
    expect(SHARE_DOMAIN).toBe("interval.plyonest.com");
    expect(SHARE_BASE_URL).toBe("https://interval.plyonest.com");
  });

  it("configures Expo app.json, iOS entitlements, and Android manifest for interval.plyonest.com with zero placeholder references", () => {
    const appJsonPath = path.join(REPO_ROOT, "app.json");
    const appJsonRaw = fs.readFileSync(appJsonPath, "utf8");
    expect(appJsonRaw).not.toContain("interval-app.pages.dev");
    const appJson = JSON.parse(appJsonRaw);
    expect(appJson.expo.ios.associatedDomains).toContain(
      `applinks:${SHARE_DOMAIN}`
    );
    const androidIntentData = appJson.expo.android.intentFilters.flatMap(
      (filter: { data?: Array<{ scheme?: string; host?: string; pathPrefix?: string }> }) =>
        filter.data ?? []
    );
    for (const prefix of ["/timer", "/workout", "/routine"]) {
      expect(androidIntentData).toContainEqual({
        scheme: "https",
        host: SHARE_DOMAIN,
        pathPrefix: prefix,
      });
    }

    const entitlementsPath = path.join(
      REPO_ROOT,
      "ios",
      "Interval",
      "Interval.entitlements"
    );
    const entitlements = fs.readFileSync(entitlementsPath, "utf8");
    expect(entitlements).toContain(`<string>applinks:${SHARE_DOMAIN}</string>`);
    expect(entitlements).not.toContain("interval-app.pages.dev");

    const manifestPath = path.join(
      REPO_ROOT,
      "android",
      "app",
      "src",
      "main",
      "AndroidManifest.xml"
    );
    const manifest = fs.readFileSync(manifestPath, "utf8");
    expect(manifest).not.toContain("interval-app.pages.dev");
    for (const prefix of ["/timer", "/workout", "/routine"]) {
      expect(manifest).toContain(
        `android:scheme="https" android:host="${SHARE_DOMAIN}" android:pathPrefix="${prefix}"`
      );
    }
  });

  it("provides a valid Apple App Site Association file for Team ID N2GZ9B2SHK and com.plyonest.interval", () => {
    const aasaPath = path.join(
      WEB_ROOT,
      ".well-known",
      "apple-app-site-association"
    );
    expect(fs.existsSync(aasaPath)).toBe(true);

    const parsed = JSON.parse(fs.readFileSync(aasaPath, "utf8"));
    expect(parsed.applinks).toBeDefined();
    expect(Array.isArray(parsed.applinks.details)).toBe(true);
    expect(parsed.applinks.details.length).toBeGreaterThan(0);

    const detail = parsed.applinks.details[0];
    const appIds: string[] = detail.appIDs ?? (detail.appID ? [detail.appID] : []);
    expect(appIds).toContain("N2GZ9B2SHK.com.plyonest.interval");

    // Modern iOS 13+ components
    expect(Array.isArray(detail.components)).toBe(true);
    const componentPaths = detail.components.map(
      (entry: { "/": string }) => entry["/"]
    );
    expect(componentPaths).toEqual(
      expect.arrayContaining(["/timer", "/workout", "/routine"])
    );

    // Legacy iOS paths compatibility
    expect(Array.isArray(detail.paths)).toBe(true);
    expect(detail.paths).toEqual(
      expect.arrayContaining(["/timer", "/workout", "/routine"])
    );
  });

  it("provides a valid Android assetlinks.json for com.plyonest.interval", () => {
    const assetLinksPath = path.join(
      WEB_ROOT,
      ".well-known",
      "assetlinks.json"
    );
    expect(fs.existsSync(assetLinksPath)).toBe(true);

    const parsed = JSON.parse(fs.readFileSync(assetLinksPath, "utf8"));
    expect(Array.isArray(parsed)).toBe(true);
    expect(parsed.length).toBeGreaterThan(0);

    const entry = parsed[0];
    expect(entry.relation).toContain("delegate_permission/common.handle_all_urls");
    expect(entry.target).toMatchObject({
      namespace: "android_app",
      package_name: "com.plyonest.interval",
    });
    expect(Array.isArray(entry.target.sha256_cert_fingerprints)).toBe(true);
    expect(entry.target.sha256_cert_fingerprints.length).toBeGreaterThan(0);
    // Standard 32-byte colon-separated uppercase hex SHA-256 format
    for (const fp of entry.target.sha256_cert_fingerprints) {
      expect(fp).toMatch(/^([0-9A-F]{2}:){31}[0-9A-F]{2}$/);
    }
  });

  it("configures Cloudflare Pages _headers to serve universal-linking files as application/json", () => {
    const headersPath = path.join(WEB_ROOT, "_headers");
    expect(fs.existsSync(headersPath)).toBe(true);

    const content = fs.readFileSync(headersPath, "utf8");
    expect(content).toContain("/.well-known/apple-app-site-association");
    expect(content).toContain("/.well-known/assetlinks.json");
    expect(content).toContain("Content-Type: application/json");
  });

  it("does not include an internal README.md in web/ so every tracked file is a production static asset", () => {
    const readmePath = path.join(WEB_ROOT, "README.md");
    expect(fs.existsSync(readmePath)).toBe(false);
  });
});

describe("Static Web Companion — Cross-Stack Codec Parity", () => {
  const sampleTimer: Timer = {
    id: "timer_1",
    name: "Tabata Éclair 🔥",
    rounds: 4,
    color: "#1ACC6C",
    isAiGenerated: true,
    createdAt: 1700000000000,
    intervals: [
      {
        id: "i1",
        name: "Sprint",
        duration: 40,
        color: "#1ACC6C",
        sound: "whistle",
        exerciseId: "ex_sprint",
      },
      {
        id: "i2",
        name: "Rest",
        duration: 20,
        color: "#3B82F6",
      },
    ],
  };

  const sampleWorkout: LiftingWorkout = {
    id: "lift_1",
    name: "Push Day Fuerza",
    color: "#3B82F6",
    createdAt: 1700000000000,
    updatedAt: 1700000000000,
    exercises: [
      {
        id: "ex1",
        exerciseId: "bench_press",
        name: "Barbell Bench Press",
        notes: "Pause 1s on chest",
        sets: [
          { id: "s1", reps: 8, weightLbs: 135, resistanceType: "weight" },
          { id: "s2", reps: 6, weightLbs: 155, resistanceType: "weight" },
        ],
      },
      {
        id: "ex2",
        name: "Banded Face Pull",
        sets: [
          {
            id: "s3",
            reps: 15,
            weightLbs: 0,
            resistanceType: "band",
            bandColor: "red",
            bandColors: ["red", "purple"],
          },
          { id: "s4", reps: 12, weightLbs: 0, resistanceType: "weight" },
        ],
      },
    ],
  };

  const sampleRoutine: Routine = {
    id: "routine_1",
    name: "Full Body Circuit",
    createdAt: 1700000000000,
    updatedAt: 1700000000000,
    nextSlotIndex: 0,
    slots: [
      { slotId: "slot_1", workoutType: "timer", workoutId: "timer_1" },
      { slotId: "slot_2", workoutType: "lifting", workoutId: "lift_1" },
      { slotId: "slot_3", workoutType: "timer", workoutId: "timer_1" },
    ],
  };

  it("vendors browser-ready fflate UMD bundle in web/assets/fflate.min.js", () => {
    const fflatePath = path.join(WEB_ROOT, "assets", "fflate.min.js");
    expect(fs.existsSync(fflatePath)).toBe(true);
    const fflateLib = require(fflatePath);
    expect(typeof fflateLib.inflateSync).toBe("function");
    expect(typeof fflateLib.strFromU8).toBe("function");
  });

  it("decodes a real HIIT Timer Share Link (?d=v2.) identically in web/assets/codec.js", () => {
    const codec = require(path.join(WEB_ROOT, "assets", "codec.js"));
    const shareLink = buildTimerShareLink(sampleTimer);
    const payload = new URL(shareLink).searchParams.get("d");
    expect(payload).toMatch(/^v2\./);

    const decoded = codec.decodeSharePayload("timer", payload);
    expect(decoded).not.toBeNull();
    expect(decoded).toMatchObject({
      type: "timer",
      name: "Tabata Éclair 🔥",
      rounds: 4,
      totalDurationSeconds: 240,
      color: "#1ACC6C",
      isAiGenerated: true,
    });
    expect(decoded.intervals).toEqual([
      {
        name: "Sprint",
        duration: 40,
        color: "#1ACC6C",
        sound: "whistle",
        exerciseId: "ex_sprint",
      },
      {
        name: "Rest",
        duration: 20,
        color: "#3B82F6",
        sound: undefined,
        exerciseId: undefined,
      },
    ]);
  });

  it("decodes a real Weight Lifting Workout Share Link (?d=v2.) identically (including weights, bands, and notes)", () => {
    const codec = require(path.join(WEB_ROOT, "assets", "codec.js"));
    const shareLink = buildLiftingWorkoutShareLink(sampleWorkout);
    const payload = new URL(shareLink).searchParams.get("d");
    expect(payload).toMatch(/^v2\./);

    const decoded = codec.decodeSharePayload("workout", payload);
    expect(decoded).not.toBeNull();
    expect(decoded).toMatchObject({
      type: "workout",
      name: "Push Day Fuerza",
      color: "#3B82F6",
      exerciseCount: 2,
      totalSets: 4,
    });
    expect(decoded.exercises[0]).toMatchObject({
      name: "Barbell Bench Press",
      exerciseId: "bench_press",
      notes: "Pause 1s on chest",
      sets: [
        { reps: 8, weightLbs: 135, resistanceType: "weight" },
        { reps: 6, weightLbs: 155, resistanceType: "weight" },
      ],
    });
    expect(decoded.exercises[1]).toMatchObject({
      name: "Banded Face Pull",
      sets: [
        {
          reps: 15,
          weightLbs: 0,
          resistanceType: "band",
          bandColors: ["red", "purple"],
        },
        { reps: 12, weightLbs: 0, resistanceType: "weight" },
      ],
    });
    expect(codec.lbsToKg(135)).toBeCloseTo(61.2, 1);
  });

  it("decodes a real Routine Share Link (?d=v2.) with deduplicated bundled workouts and circular order", () => {
    const codec = require(path.join(WEB_ROOT, "assets", "codec.js"));
    const shareLink = buildRoutineShareLink(
      sampleRoutine,
      [sampleTimer],
      [sampleWorkout]
    );
    const payload = new URL(shareLink).searchParams.get("d");
    expect(payload).toMatch(/^v2\./);

    const decoded = codec.decodeSharePayload("routine", payload);
    expect(decoded).not.toBeNull();
    expect(decoded).toMatchObject({
      type: "routine",
      name: "Full Body Circuit",
      workoutCount: 3,
    });
    expect(decoded.bundledTimers).toHaveLength(1);
    expect(decoded.bundledLiftingWorkouts).toHaveLength(1);
    expect(decoded.slots.map((s: { workoutType: string; refIndex: number }) => [s.workoutType, s.refIndex])).toEqual([
      ["timer", 0],
      ["lifting", 0],
      ["timer", 0],
    ]);
    expect(decoded.slots[0].workout.name).toBe("Tabata Éclair 🔥");
    expect(decoded.slots[1].workout.name).toBe("Push Day Fuerza");
    expect(decoded.slots[2].workout.name).toBe("Tabata Éclair 🔥");
  });

  it("returns null gracefully for truncated, corrupted, empty, hash-prefixed, or wrong-type payloads", () => {
    const codec = require(path.join(WEB_ROOT, "assets", "codec.js"));
    const validTimerLink = buildTimerShareLink(sampleTimer);
    const validPayload = new URL(validTimerLink).searchParams.get("d")!;
    const truncated = validPayload.slice(0, Math.floor(validPayload.length / 2));

    expect(codec.decodeSharePayload("timer", "")).toBeNull();
    expect(codec.decodeSharePayload("timer", "#")).toBeNull();
    expect(codec.decodeSharePayload("timer", `#${validPayload}`)).toBeNull();
    expect(codec.decodeSharePayload("timer", "v1.abc")).toBeNull();
    expect(codec.decodeSharePayload("timer", "v2.!!!not-base64!!!")).toBeNull();
    expect(codec.decodeSharePayload("timer", truncated)).toBeNull();
    expect(codec.decodeSharePayload("workout", validPayload)).toBeNull();
    expect(codec.decodeSharePayload("routine", validPayload)).toBeNull();
  });
});

describe("Static Web Companion — i18n & Localized Official Store Badges", () => {
  it("provides 100% key parity across EN, ES, and FR translations with no empty strings", () => {
    const i18n = require(path.join(WEB_ROOT, "assets", "i18n.js"));
    expect(i18n.SUPPORTED_LANGUAGES).toEqual(["en", "es", "fr"]);

    const enKeys = Object.keys(i18n.TRANSLATIONS.en).sort();
    const esKeys = Object.keys(i18n.TRANSLATIONS.es).sort();
    const frKeys = Object.keys(i18n.TRANSLATIONS.fr).sort();

    expect(enKeys.length).toBeGreaterThan(25);
    expect(esKeys).toEqual(enKeys);
    expect(frKeys).toEqual(enKeys);
    expect(enKeys).not.toContain("brand.homeLink");
    expect(enKeys).not.toContain("landing.prevSlide");
    expect(enKeys).not.toContain("landing.nextSlide");
    expect(enKeys).not.toContain("share.aiTag");
    expect(enKeys.filter((k) => k.startsWith("mockup."))).toEqual([]);

    for (const lang of ["en", "es", "fr"]) {
      for (const key of enKeys) {
        const value = i18n.TRANSLATIONS[lang][key];
        expect(typeof value).toBe("string");
        expect(value.trim().length).toBeGreaterThan(0);
      }
    }
  });

  it("detects browser language into en/es/fr and interpolates template parameters", () => {
    const i18n = require(path.join(WEB_ROOT, "assets", "i18n.js"));

    expect(i18n.detectLanguage(["es-MX", "en-US"])).toBe("es");
    expect(i18n.detectLanguage(["fr-CA"])).toBe("fr");
    expect(i18n.detectLanguage(["en-GB"])).toBe("en");
    expect(i18n.detectLanguage(["de-DE", "ja-JP"])).toBe("en");
    expect(i18n.detectLanguage([])).toBe("en");

    expect(i18n.t("en", "share.roundsPlural", { count: 4 })).toContain("4");
    expect(i18n.t("es", "share.roundsPlural", { count: 4 })).toContain("4");
    expect(i18n.t("fr", "share.roundsPlural", { count: 4 })).toContain("4");
  });

  it("provides accurate browser-decoding and zero-server-storage privacy copy across EN, ES, and FR", () => {
    const i18n = require(path.join(WEB_ROOT, "assets", "i18n.js"));
    const enPrivacy = i18n.TRANSLATIONS.en["share.privacyNote"];
    const esPrivacy = i18n.TRANSLATIONS.es["share.privacyNote"];
    const frPrivacy = i18n.TRANSLATIONS.fr["share.privacyNote"];

    expect(enPrivacy).toMatch(/decoded.*browser/i);
    expect(enPrivacy).toMatch(/no account/i);
    expect(enPrivacy).toMatch(/no workouts stored on any server/i);
    expect(enPrivacy).not.toMatch(/never sent to a server/i);

    expect(esPrivacy).toMatch(/decodifica.*navegador/i);
    expect(esPrivacy).toMatch(/sin crear cuenta/i);
    expect(esPrivacy).toMatch(/sin guardar entrenamientos en ningún servidor/i);
    expect(esPrivacy).not.toMatch(/nunca se envía a un servidor/i);

    expect(frPrivacy).toMatch(/décodée.*navigateur/i);
    expect(frPrivacy).toMatch(/sans compte/i);
    expect(frPrivacy).toMatch(/sans stockage sur aucun serveur/i);
    expect(frPrivacy).not.toMatch(/jamais envoyée à un serveur/i);
  });

  it("exports shared detectPlatform, getBadgeOrder, and configureStoreBadges from web/assets/i18n.js", () => {
    const i18n = require(path.join(WEB_ROOT, "assets", "i18n.js"));
    expect(typeof i18n.detectPlatform).toBe("function");
    expect(typeof i18n.getBadgeOrder).toBe("function");
    expect(typeof i18n.configureStoreBadges).toBe("function");

    expect(
      i18n.detectPlatform("Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)")
    ).toBe("ios");
    expect(
      i18n.detectPlatform("Mozilla/5.0 (Linux; Android 15; Pixel 9)")
    ).toBe("android");
    expect(
      i18n.detectPlatform("Mozilla/5.0 (Macintosh; Intel Mac OS X 14_0)")
    ).toBe("desktop");

    expect(i18n.getBadgeOrder("ios")).toEqual(["ios", "android"]);
    expect(i18n.getBadgeOrder("android")).toEqual(["android", "ios"]);
    expect(i18n.getBadgeOrder("desktop")).toEqual(["ios", "android"]);
  });

  it("includes all 6 localized App Store and Google Play SVG badges (EN, ES, FR)", () => {
    const expectedBadges = [
      { file: "app-store-en.svg", expectedText: "App Store" },
      { file: "app-store-es.svg", expectedText: "App Store" },
      { file: "app-store-fr.svg", expectedText: "App Store" },
      { file: "google-play-en.svg", expectedText: "Google Play" },
      { file: "google-play-es.svg", expectedText: "Google Play" },
      { file: "google-play-fr.svg", expectedText: "Google Play" },
    ];

    for (const badge of expectedBadges) {
      const badgePath = path.join(WEB_ROOT, "assets", "badges", badge.file);
      expect(fs.existsSync(badgePath)).toBe(true);
      const svg = fs.readFileSync(badgePath, "utf8");
      expect(svg).toContain("<svg");
      expect(svg).toContain("</svg>");
      expect(svg).toContain(badge.expectedText);
    }
  });

  it("horizontally centers the icon and two-line text block inside all 6 localized store badge SVGs", () => {
    // Expected widest-line text widths (SF Pro / Helvetica midpoint) for each badge
    const badgeSpecs = [
      {
        file: "app-store-en.svg",
        iconLocalMinX: 2.51,
        iconLocalMaxX: 22.0,
        textBlockWidth: 79.2,
      },
      {
        file: "app-store-es.svg",
        iconLocalMinX: 2.51,
        iconLocalMaxX: 22.0,
        textBlockWidth: 77.3,
      },
      {
        file: "app-store-fr.svg",
        iconLocalMinX: 2.51,
        iconLocalMaxX: 22.0,
        textBlockWidth: 83.0,
      },
      {
        file: "google-play-en.svg",
        iconLocalMinX: 1.0,
        iconLocalMaxX: 23.5,
        textBlockWidth: 89.9,
      },
      {
        file: "google-play-es.svg",
        iconLocalMinX: 1.0,
        iconLocalMaxX: 23.5,
        textBlockWidth: 89.9,
      },
      {
        file: "google-play-fr.svg",
        iconLocalMinX: 1.0,
        iconLocalMaxX: 23.5,
        textBlockWidth: 89.9,
      },
    ];

    for (const spec of badgeSpecs) {
      const svg = fs.readFileSync(
        path.join(WEB_ROOT, "assets", "badges", spec.file),
        "utf8"
      );

      const viewBoxMatch = svg.match(/viewBox="0 0 (\d+(?:\.\d+)?) (\d+(?:\.\d+)?)"/);
      expect(viewBoxMatch).not.toBeNull();
      const viewBoxWidth = Number(viewBoxMatch![1]);
      expect(viewBoxWidth).toBe(160);

      const iconTransformMatch = svg.match(
        /<g\b[^>]*transform="translate\(\s*([0-9.]+)\s*,\s*[0-9.]+\s*\)(?:\s*scale\(\s*([0-9.]+)\s*\))?"/
      );
      expect(iconTransformMatch).not.toBeNull();
      const iconTranslateX = Number(iconTransformMatch![1]);
      const iconScale = iconTransformMatch![2] ? Number(iconTransformMatch![2]) : 1;

      const visualIconLeft = iconTranslateX + spec.iconLocalMinX * iconScale;
      const visualIconRight = iconTranslateX + spec.iconLocalMaxX * iconScale;

      const textMatches = Array.from(svg.matchAll(/<text\b[^>]*\bx="([0-9.]+)"/g));
      expect(textMatches).toHaveLength(2);
      const textX1 = Number(textMatches[0][1]);
      const textX2 = Number(textMatches[1][1]);
      expect(textX1).toBe(textX2);

      const iconToTextGap = textX1 - visualIconRight;
      expect(iconToTextGap).toBeGreaterThanOrEqual(6);
      expect(iconToTextGap).toBeLessThanOrEqual(12);

      const contentRight = textX1 + spec.textBlockWidth;
      const leftMargin = visualIconLeft;
      const rightMargin = viewBoxWidth - contentRight;
      const contentCenter = (visualIconLeft + contentRight) / 2;

      expect({
        file: spec.file,
        marginDiff: Math.round(Math.abs(leftMargin - rightMargin) * 10) / 10,
      }).toEqual(
        expect.objectContaining({
          file: spec.file,
          marginDiff: expect.any(Number),
        })
      );
      expect(Math.abs(leftMargin - rightMargin)).toBeLessThanOrEqual(3);
      expect(Math.abs(contentCenter - viewBoxWidth / 2)).toBeLessThanOrEqual(1.5);
    }
  });
});

describe("Static Web Companion — Share Pages, Renderer, Styles & 404", () => {
  it("detects visitor platform, builds interval:// links, and renders safe previews in share-page.js", () => {
    const sharePage = require(path.join(WEB_ROOT, "assets", "share-page.js"));
    const codec = require(path.join(WEB_ROOT, "assets", "codec.js"));

    expect(
      sharePage.detectPlatform(
        "Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X)"
      )
    ).toBe("ios");
    expect(
      sharePage.detectPlatform(
        "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36"
      )
    ).toBe("android");
    expect(
      sharePage.detectPlatform(
        "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)"
      )
    ).toBe("desktop");

    expect(sharePage.buildOpenInAppHref("timer", "v2.abc")).toBe(
      "interval://timer?d=v2.abc"
    );
    expect(sharePage.buildOpenInAppHref("workout", "v2.xyz")).toBe(
      "interval://workout?d=v2.xyz"
    );
    expect(sharePage.buildOpenInAppHref("routine", "v2.r123")).toBe(
      "interval://routine?d=v2.r123"
    );
    expect(sharePage.buildOpenInAppHref("timer", "")).toBe("interval://timer");
    expect(sharePage.buildOpenInAppHref("routine", "   ")).toBe(
      "interval://routine"
    );

    // Timer preview HTML + XSS escaping
    const xssTimer: Timer = {
      id: "t_xss",
      name: "<script>alert(1)</script> Sprint",
      rounds: 3,
      createdAt: 0,
      intervals: [
        { id: "i1", name: "Go!", duration: 30, color: "#1ACC6C" },
        { id: "i2", name: "Rest", duration: 15, color: "#3B82F6" },
      ],
    };
    const timerLink = buildTimerShareLink(xssTimer);
    const decodedTimer = codec.decodeSharePayload(
      "timer",
      new URL(timerLink).searchParams.get("d")
    );
    const timerHtml = sharePage.renderPreviewHtml("timer", decodedTimer, {
      lang: "en",
      unit: "lbs",
      hasPayload: true,
    });
    expect(timerHtml).not.toContain("<script>");
    expect(timerHtml).toContain("&lt;script&gt;alert(1)&lt;/script&gt; Sprint");
    expect(timerHtml).toContain("#1ACC6C");
    expect(timerHtml).toContain("3 rounds");
    expect(timerHtml).toContain("2m 15s");

    // Workout preview HTML with lbs vs kg toggle
    const workout: LiftingWorkout = {
      id: "l_1",
      name: "Upper Power",
      createdAt: 0,
      updatedAt: 0,
      exercises: [
        {
          id: "e1",
          name: "Bench Press",
          notes: "Control eccentric",
          sets: [
            { id: "s1", reps: 5, weightLbs: 200, resistanceType: "weight" },
            {
              id: "s2",
              reps: 12,
              weightLbs: 0,
              resistanceType: "band",
              bandColor: "green",
              bandColors: ["green"],
            },
          ],
        },
      ],
    };
    const workoutLink = buildLiftingWorkoutShareLink(workout);
    const decodedWorkout = codec.decodeSharePayload(
      "workout",
      new URL(workoutLink).searchParams.get("d")
    );
    const workoutLbsHtml = sharePage.renderPreviewHtml("workout", decodedWorkout, {
      lang: "en",
      unit: "lbs",
      hasPayload: true,
    });
    const workoutKgHtml = sharePage.renderPreviewHtml("workout", decodedWorkout, {
      lang: "en",
      unit: "kg",
      hasPayload: true,
    });
    expect(workoutLbsHtml).toContain("200 lbs");
    expect(workoutLbsHtml).toContain("Green");
    expect(workoutLbsHtml).toContain("Control eccentric");
    expect(workoutKgHtml).toContain("90.7 kg");

    // Routine preview HTML
    const routine: Routine = {
      id: "r_1",
      name: "Weekly Split",
      createdAt: 0,
      updatedAt: 0,
      nextSlotIndex: 0,
      slots: [
        { slotId: "s1", workoutType: "timer", workoutId: xssTimer.id },
        { slotId: "s2", workoutType: "lifting", workoutId: workout.id },
      ],
    };
    const routineLink = buildRoutineShareLink(routine, [xssTimer], [workout]);
    const decodedRoutine = codec.decodeSharePayload(
      "routine",
      new URL(routineLink).searchParams.get("d")
    );
    const routineHtml = sharePage.renderPreviewHtml("routine", decodedRoutine, {
      lang: "en",
      unit: "lbs",
      hasPayload: true,
    });
    expect(routineHtml).toContain("Weekly Split");
    expect(routineHtml).toContain("2 workouts");
    expect(routineHtml).toContain("HIIT Timer");
    expect(routineHtml).toContain("Weight Lifting");
    expect(routineHtml).toContain("Upper Power");

    // Broken link fallback
    const brokenHtml = sharePage.renderPreviewHtml("timer", null, {
      lang: "fr",
      unit: "lbs",
      hasPayload: true,
    });
    expect(brokenHtml).toContain("Oups, ce lien de séance semble incomplet");
  });

  it("generates interval://<type>?d=v2.<payload> handoff URLs from HTTPS Share Links that decode and auto-save cleanly through importService", async () => {
    await AsyncStorage.clear();
    const sharePage = require(path.join(WEB_ROOT, "assets", "share-page.js"));

    const timer: Timer = {
      id: "cross_t1",
      name: "Cross-Stack Sprint",
      rounds: 3,
      color: "#1ACC6C",
      createdAt: 1700000000000,
      intervals: [
        { id: "i1", name: "Work", duration: 30, color: "#1ACC6C" },
        { id: "i2", name: "Rest", duration: 15, color: "#3B82F6" },
      ],
    };
    const workout: LiftingWorkout = {
      id: "cross_w1",
      name: "Cross-Stack Push",
      color: "#3B82F6",
      createdAt: 1700000000000,
      updatedAt: 1700000000000,
      exercises: [
        {
          id: "ex1",
          name: "Incline Press",
          sets: [{ id: "s1", reps: 8, weightLbs: 135, resistanceType: "weight" }],
        },
      ],
    };
    const routine: Routine = {
      id: "cross_r1",
      name: "Cross-Stack Circuit",
      createdAt: 1700000000000,
      updatedAt: 1700000000000,
      headIndex: 0,
      slots: [
        { slotId: "sl1", workoutType: "timer", workoutId: timer.id },
        { slotId: "sl2", workoutType: "lifting", workoutId: workout.id },
      ],
    };

    // Public HTTPS Share Links must use canonical trailing-slash ?d=v2. with zero #
    const timerHttps = buildTimerShareLink(timer);
    const workoutHttps = buildLiftingWorkoutShareLink(workout);
    const routineHttps = buildRoutineShareLink(routine, [timer], [workout]);
    expect(timerHttps).toMatch(
      new RegExp(`^${SHARE_BASE_URL}/timer/\\?d=v2\\.[A-Za-z0-9_-]+$`)
    );
    expect(workoutHttps).toMatch(
      new RegExp(`^${SHARE_BASE_URL}/workout/\\?d=v2\\.[A-Za-z0-9_-]+$`)
    );
    expect(routineHttps).toMatch(
      new RegExp(`^${SHARE_BASE_URL}/routine/\\?d=v2\\.[A-Za-z0-9_-]+$`)
    );

    const timerHref = sharePage.buildOpenInAppHref(
      "timer",
      new URL(timerHttps).searchParams.get("d")
    );
    const workoutHref = sharePage.buildOpenInAppHref(
      "workout",
      new URL(workoutHttps).searchParams.get("d")
    );
    const routineHref = sharePage.buildOpenInAppHref(
      "routine",
      new URL(routineHttps).searchParams.get("d")
    );

    expect(timerHref).toMatch(/^interval:\/\/timer\?d=v2\.[A-Za-z0-9_-]+$/);
    expect(workoutHref).toMatch(/^interval:\/\/workout\?d=v2\.[A-Za-z0-9_-]+$/);
    expect(routineHref).toMatch(/^interval:\/\/routine\?d=v2\.[A-Za-z0-9_-]+$/);

    const timerImport = await importFromUri(timerHref);
    expect(timerImport.ok).toBe(true);
    if (timerImport.ok && timerImport.type === "timer") {
      expect(timerImport.timer.name).toBe("Cross-Stack Sprint");
      expect(timerImport.timer.rounds).toBe(3);
      expect(timerImport.timer.intervals).toHaveLength(2);
    }

    const workoutImport = await importFromUri(workoutHref);
    expect(workoutImport.ok).toBe(true);
    if (workoutImport.ok && workoutImport.type === "lifting") {
      expect(workoutImport.workout.name).toBe("Cross-Stack Push");
      expect(workoutImport.workout.exercises[0].name).toBe("Incline Press");
    }

    const routineImport = await importFromUri(routineHref);
    expect(routineImport.ok).toBe(true);
    if (routineImport.ok && routineImport.type === "routine") {
      expect(routineImport.routine.name).toBe("Cross-Stack Circuit");
      expect(routineImport.routine.slots).toHaveLength(2);
    }

    const storedTimers = JSON.parse(
      (await AsyncStorage.getItem("@hiit_timers")) ?? "[]"
    );
    const storedWorkouts = await getLiftingWorkouts();
    const storedRoutines = await getRoutines();
    expect(storedTimers.some((t: Timer) => t.name === "Cross-Stack Sprint")).toBe(
      true
    );
    expect(
      storedWorkouts.some((w) => w.name === "Cross-Stack Push")
    ).toBe(true);
    expect(
      storedRoutines.some((r) => r.name === "Cross-Stack Circuit")
    ).toBe(true);
  });

  it("reads ?d= from window.location.search, toggles lbs/kg, hides Open in Interval on missing/truncated/corrupted/hash-only URLs, and removes hashchange handling", async () => {
    const sharePage = require(path.join(WEB_ROOT, "assets", "share-page.js"));

    const timer: Timer = {
      id: "dom_t1",
      name: "DOM Sprint",
      rounds: 2,
      color: "#1ACC6C",
      createdAt: 1700000000000,
      intervals: [
        { id: "i1", name: "Go", duration: 20, color: "#1ACC6C" },
        { id: "i2", name: "Rest", duration: 10, color: "#3B82F6" },
      ],
    };
    const workout: LiftingWorkout = {
      id: "dom_w1",
      name: "DOM Pull Day",
      color: "#3B82F6",
      createdAt: 1700000000000,
      updatedAt: 1700000000000,
      exercises: [
        {
          id: "ex1",
          name: "Weighted Pull Up",
          sets: [{ id: "s1", reps: 10, weightLbs: 200, resistanceType: "weight" }],
        },
      ],
    };
    const routine: Routine = {
      id: "dom_r1",
      name: "DOM Circuit",
      createdAt: 1700000000000,
      updatedAt: 1700000000000,
      headIndex: 0,
      slots: [
        { slotId: "sl1", workoutType: "timer", workoutId: timer.id },
        { slotId: "sl2", workoutType: "lifting", workoutId: workout.id },
      ],
    };

    const cases: Array<{
      shareType: "timer" | "workout" | "routine";
      validPayload: string;
      expectedName: string;
    }> = [
      {
        shareType: "timer",
        validPayload: new URL(buildTimerShareLink(timer)).searchParams.get("d")!,
        expectedName: "DOM Sprint",
      },
      {
        shareType: "workout",
        validPayload: new URL(buildLiftingWorkoutShareLink(workout)).searchParams.get("d")!,
        expectedName: "DOM Pull Day",
      },
      {
        shareType: "routine",
        validPayload: new URL(
          buildRoutineShareLink(routine, [timer], [workout])
        ).searchParams.get("d")!,
        expectedName: "DOM Circuit",
      },
    ];

    function mountSharePageDom(
      shareType: "timer" | "workout" | "routine",
      initialSearch: string,
      initialHash = ""
    ) {
      const listeners: Record<string, Array<() => void>> = {};
      const storeBadgesEl = { hidden: false, insertBefore: jest.fn() };
      const openWrapEl = { hidden: false };
      const openBtnAttrs: Record<string, string> = {
        href: `interval://${shareType}`,
      };
      const openBtnEl = {
        setAttribute(name: string, value: string) {
          openBtnAttrs[name] = value;
        },
        getAttribute(name: string) {
          return openBtnAttrs[name] ?? null;
        },
        closest(selector: string) {
          return selector === ".open-app-wrap" ? openWrapEl : null;
        },
      };
      const unitButtons: Record<
        string,
        {
          getAttribute: (name: string) => string | null;
          addEventListener: (event: string, cb: (e: { currentTarget: { getAttribute: (n: string) => string | null } }) => void) => void;
          click: () => void;
        }
      > = {};
      const makeUnitButton = (unit: "lbs" | "kg") => {
        let onClick: ((e: { currentTarget: { getAttribute: (n: string) => string | null } }) => void) | null = null;
        const btn = {
          getAttribute: (name: string) => (name === "data-unit" ? unit : null),
          addEventListener: (
            event: string,
            cb: (e: { currentTarget: { getAttribute: (n: string) => string | null } }) => void
          ) => {
            if (event === "click") onClick = cb;
          },
          click: () => {
            if (onClick) onClick({ currentTarget: btn });
          },
        };
        return btn;
      };
      const previewEl = {
        innerHTML: "",
        querySelectorAll(selector: string) {
          if (selector === ".unit-toggle-btn" && this.innerHTML.includes("unit-toggle-btn")) {
            unitButtons.lbs = makeUnitButton("lbs");
            unitButtons.kg = makeUnitButton("kg");
            return [unitButtons.lbs, unitButtons.kg];
          }
          return [];
        },
      };
      const bodyEl = {
        getAttribute(name: string) {
          if (name === "data-share-type") return shareType;
          if (name === "data-badges-prefix") return "../assets/badges/";
          return null;
        },
      };
      const mockWindow = {
        location: { search: initialSearch, hash: initialHash },
        addEventListener(event: string, cb: () => void) {
          listeners[event] = listeners[event] || [];
          listeners[event].push(cb);
        },
      };
      const mockDocument = {
        body: bodyEl,
        documentElement: { lang: "en" },
        getElementById(id: string) {
          if (id === "share-preview") return previewEl;
          if (id === "open-in-app-btn") return openBtnEl;
          if (id === "open-app-wrap") return openWrapEl;
          if (id === "store-badges") return storeBadgesEl;
          return null;
        },
        querySelector(selector: string) {
          if (selector === ".open-app-wrap") return openWrapEl;
          return null;
        },
        querySelectorAll: () => [],
      };

      const g = global as unknown as Record<string, unknown>;
      const prevWindow = g.window;
      const prevDocument = g.document;
      const prevNavigator = g.navigator;
      g.window = mockWindow;
      g.document = mockDocument;
      g.navigator = {
        languages: ["en-US"],
        language: "en-US",
        userAgent: "Mozilla/5.0 (Linux; Android 15; Pixel 10)",
      };

      const cleanup = () => {
        if (prevWindow === undefined) delete g.window;
        else g.window = prevWindow;
        if (prevDocument === undefined) delete g.document;
        else g.document = prevDocument;
        if (prevNavigator === undefined) delete g.navigator;
        else g.navigator = prevNavigator;
      };

      return {
        mockWindow,
        listeners,
        previewEl,
        openBtnEl,
        openWrapEl,
        storeBadgesEl,
        unitButtons,
        cleanup,
      };
    }

    for (const c of cases) {
      await AsyncStorage.clear();

      // 1. Valid ?d= query param (including extra tracking params) -> visible button with ?d= URL that imports cleanly
      const validDom = mountSharePageDom(
        c.shareType,
        `?utm_source=ig&d=${c.validPayload}&fbclid=abc123`
      );
      try {
        sharePage.initPage();
        expect(validDom.listeners.hashchange).toBeUndefined();
        expect(validDom.previewEl.innerHTML).toContain(c.expectedName);
        expect(validDom.openWrapEl.hidden).toBe(false);
        expect(validDom.storeBadgesEl.hidden).toBe(false);
        const generatedHref = validDom.openBtnEl.getAttribute("href");
        expect(generatedHref).toBe(`interval://${c.shareType}?d=${c.validPayload}`);
        const imported = await importFromUri(generatedHref!);
        expect(imported.ok).toBe(true);

        // Verify interactive lbs/kg toggling for Weight Lifting Workouts
        if (c.shareType === "workout") {
          expect(validDom.previewEl.innerHTML).toContain("200 lbs");
          validDom.unitButtons.kg.click();
          expect(validDom.previewEl.innerHTML).toContain("90.7 kg");
          validDom.unitButtons.lbs.click();
          expect(validDom.previewEl.innerHTML).toContain("200 lbs");
        }
      } finally {
        validDom.cleanup();
      }

      // 2. Missing ?d= -> hidden button, missing state + store badges visible
      const missingDom = mountSharePageDom(c.shareType, "");
      try {
        sharePage.initPage();
        expect(missingDom.previewEl.innerHTML).toContain("empty-state");
        expect(missingDom.previewEl.innerHTML).toContain(
          "Ready to import a shared workout?"
        );
        expect(missingDom.openWrapEl.hidden).toBe(true);
        expect(missingDom.storeBadgesEl.hidden).toBe(false);
      } finally {
        missingDom.cleanup();
      }

      // 3. Hash-only URL (#v2.<valid> without ?d=) -> treated as missing, hidden button, store badges visible
      const hashOnlyDom = mountSharePageDom(c.shareType, "", `#${c.validPayload}`);
      try {
        sharePage.initPage();
        expect(hashOnlyDom.previewEl.innerHTML).toContain("empty-state");
        expect(hashOnlyDom.previewEl.innerHTML).toContain(
          "Ready to import a shared workout?"
        );
        expect(hashOnlyDom.openWrapEl.hidden).toBe(true);
        expect(hashOnlyDom.storeBadgesEl.hidden).toBe(false);
      } finally {
        hashOnlyDom.cleanup();
      }

      // 4. Truncated ?d= -> error state, hidden button, store badges visible
      const truncatedDom = mountSharePageDom(
        c.shareType,
        `?d=${c.validPayload.slice(0, Math.floor(c.validPayload.length / 2))}`
      );
      try {
        sharePage.initPage();
        expect(truncatedDom.previewEl.innerHTML).toContain("empty-state");
        expect(truncatedDom.previewEl.innerHTML).toContain(
          "Hmm, this workout link looks incomplete"
        );
        expect(truncatedDom.openWrapEl.hidden).toBe(true);
        expect(truncatedDom.storeBadgesEl.hidden).toBe(false);
      } finally {
        truncatedDom.cleanup();
      }

      // 5. Corrupted ?d= -> error state, hidden button, store badges visible
      const corruptedDom = mountSharePageDom(
        c.shareType,
        "?d=v2.!!!corrupted!!!"
      );
      try {
        sharePage.initPage();
        expect(corruptedDom.previewEl.innerHTML).toContain("empty-state");
        expect(corruptedDom.previewEl.innerHTML).toContain(
          "Hmm, this workout link looks incomplete"
        );
        expect(corruptedDom.openWrapEl.hidden).toBe(true);
        expect(corruptedDom.storeBadgesEl.hidden).toBe(false);
      } finally {
        corruptedDom.cleanup();
      }
    }

    const sharePageSource = fs.readFileSync(
      path.join(WEB_ROOT, "assets", "share-page.js"),
      "utf8"
    );
    expect(sharePageSource).not.toContain("hashchange");
    expect(sharePageSource).not.toContain("location.hash");
  });

  it("renders generated Timer and Weight Lifting Workout Share Page previews with the in-app sparkles badge and no AI text label while keeping codec decoding backward-compatible", () => {
    const sharePage = require(path.join(WEB_ROOT, "assets", "share-page.js"));
    const codec = require(path.join(WEB_ROOT, "assets", "codec.js"));

    const generatedTimer: Timer = {
      id: "t_gen",
      name: "Generated Tabata",
      rounds: 4,
      color: "#1ACC6C",
      isAiGenerated: true,
      createdAt: 0,
      intervals: [
        { id: "i1", name: "Work", duration: 20, color: "#1ACC6C" },
        { id: "i2", name: "Rest", duration: 10, color: "#3B82F6" },
      ],
    };
    const timerPayload = new URL(
      buildTimerShareLink(generatedTimer)
    ).searchParams.get("d");
    const decodedTimer = codec.decodeSharePayload("timer", timerPayload);
    expect(decodedTimer).not.toBeNull();
    expect(decodedTimer.isAiGenerated).toBe(true);

    const generatedWorkout: LiftingWorkout = {
      id: "l_gen",
      name: "Generated Upper",
      isAiGenerated: true,
      createdAt: 0,
      updatedAt: 0,
      exercises: [
        {
          id: "e1",
          name: "Overhead Press",
          sets: [{ id: "s1", reps: 8, weightLbs: 95, resistanceType: "weight" }],
        },
      ],
    };
    const workoutPayload = new URL(
      buildLiftingWorkoutShareLink(generatedWorkout)
    ).searchParams.get("d");
    const decodedWorkout = codec.decodeSharePayload("workout", workoutPayload);
    expect(decodedWorkout).not.toBeNull();
    expect(decodedWorkout.isAiGenerated).toBe(true);

    for (const lang of ["en", "es", "fr"]) {
      const timerHtml = sharePage.renderPreviewHtml("timer", decodedTimer, {
        lang,
        unit: "lbs",
        hasPayload: true,
      });
      expect(timerHtml).toContain("Generated Tabata");
      expect(timerHtml).toContain("Work");
      expect(timerHtml).not.toContain("pill-glass");
      expect(timerHtml).not.toMatch(/AI Crafted|Creado con IA|Créé par IA|share\.aiTag/i);

      const workoutHtml = sharePage.renderPreviewHtml("workout", decodedWorkout, {
        lang,
        unit: "lbs",
        hasPayload: true,
      });
      expect(workoutHtml).toContain("Generated Upper");
      expect(workoutHtml).toContain("Overhead Press");
      expect(workoutHtml).not.toContain("pill-glass");
      expect(workoutHtml).not.toMatch(/AI Crafted|Creado con IA|Créé par IA|share\.aiTag/i);
    }

    const sharePageSource = fs.readFileSync(
      path.join(WEB_ROOT, "assets", "share-page.js"),
      "utf8"
    );
    expect(sharePageSource).not.toContain("share.aiTag");
    expect(sharePageSource).toContain("app-card-badge-generated");
  });

  it("never performs automatic custom-scheme JS redirects in share-page.js", () => {
    const jsSource = fs.readFileSync(
      path.join(WEB_ROOT, "assets", "share-page.js"),
      "utf8"
    );
    expect(jsSource).not.toMatch(/location\.(href|assign|replace)\s*=/);
    expect(jsSource).not.toMatch(/window\.location\s*=/);
    expect(jsSource).not.toMatch(/location\.replace\s*\(/);
    expect(jsSource).not.toMatch(/location\.assign\s*\(/);
  });

  it("provides themed styles, Poppins-Bold brand wordmark weight, and prefers-reduced-motion support in web/assets/styles.css and landing.css", () => {
    const cssPath = path.join(WEB_ROOT, "assets", "styles.css");
    expect(fs.existsSync(cssPath)).toBe(true);
    const css = fs.readFileSync(cssPath, "utf8");
    expect(css).toContain(".theme-timer");
    expect(css).toContain(".theme-workout");
    expect(css).toContain(".theme-routine");
    expect(css).toContain("prefers-reduced-motion: reduce");
    expect(css).toMatch(/\.open-app-wrap\[hidden\]\s*\{[^}]*display:\s*none\s*;/);

    const brandLinkRule = css.match(/\.brand-link\s*\{[^}]*\}/);
    expect(brandLinkRule).not.toBeNull();
    expect(brandLinkRule![0]).toMatch(/font-weight:\s*700\s*;/);
    expect(brandLinkRule![0]).not.toMatch(/font-weight:\s*800\s*;/);

    const landingCss = fs.readFileSync(
      path.join(WEB_ROOT, "assets", "landing.css"),
      "utf8"
    );
    const heroTitleRule = landingCss.match(/\.hero-title\s*\{[^}]*\}/);
    expect(heroTitleRule).not.toBeNull();
    expect(heroTitleRule![0]).toMatch(/font-weight:\s*700\s*;/);
    expect(heroTitleRule![0]).not.toMatch(/font-weight:\s*900\s*;/);

    const heroTaglineRule = landingCss.match(/\.hero-tagline\s*\{[^}]*\}/);
    expect(heroTaglineRule).not.toBeNull();
    expect(heroTaglineRule![0]).toMatch(/font-weight:\s*500\s*;/);
    expect(heroTaglineRule![0]).not.toMatch(/font-weight:\s*800\s*;/);

    expect(css).toMatch(/font-family:\s*["']Poppins["']/);

    const htmlPages = [
      "index.html",
      "404.html",
      path.join("timer", "index.html"),
      path.join("workout", "index.html"),
      path.join("routine", "index.html"),
    ];
    for (const relPath of htmlPages) {
      const html = fs.readFileSync(path.join(WEB_ROOT, relPath), "utf8");
      const poppinsLink = html.match(
        /fonts\.googleapis\.com\/css2\?family=Poppins:wght@([0-9;]+)/
      );
      expect(poppinsLink).not.toBeNull();
      const weights = poppinsLink![1].split(";");
      expect(weights).toEqual(expect.arrayContaining(["500", "700"]));
    }
  });

  it("provides themed Share Pages (/timer/, /workout/, /routine/) with OG tags, store links, manual Open button, and zero auto-redirects", () => {
    const pages = [
      { dir: "timer", themeClass: "theme-timer", ogImage: "og-timer.png" },
      { dir: "workout", themeClass: "theme-workout", ogImage: "og-workout.png" },
      { dir: "routine", themeClass: "theme-routine", ogImage: "og-routine.png" },
    ];

    for (const page of pages) {
      const htmlPath = path.join(WEB_ROOT, page.dir, "index.html");
      expect(fs.existsSync(htmlPath)).toBe(true);

      const html = fs.readFileSync(htmlPath, "utf8");
      const normalizedHtml = html.replace(/\s+/g, " ");
      expect(normalizedHtml).toContain(`data-share-type="${page.dir}"`);
      expect(normalizedHtml).toContain(page.themeClass);
      expect(normalizedHtml).toContain(
        `property="og:url" content="${SHARE_BASE_URL}/${page.dir}"`
      );
      expect(normalizedHtml).toContain(
        `property="og:image" content="${SHARE_BASE_URL}/assets/${page.ogImage}"`
      );
      expect(html).toContain(APP_STORE_LINK);
      expect(html).toContain(PLAY_STORE_LINK);
      expect(html).toContain('id="open-app-wrap"');
      expect(html).toContain('id="open-in-app-btn"');
      expect(html).toContain("../assets/fflate.min.js");
      expect(html).toContain("../assets/codec.js");
      expect(html).toContain("../assets/i18n.js");
      expect(html).toContain("../assets/share-page.js");
      expect(html).toContain("fonts.googleapis.com/css2?family=Poppins");
      expect(html).not.toContain("Explore Interval");
      expect(html).not.toContain("brand.homeLink");
      expect(html).toContain('data-i18n="share.privacyNote"');
      const i18n = require(path.join(WEB_ROOT, "assets", "i18n.js"));
      expect(normalizedHtml).toContain(i18n.TRANSLATIONS.en["share.privacyNote"]);
      expect(normalizedHtml).not.toMatch(/never sent to a server/i);
      expect(normalizedHtml).toContain('<a class="brand-link" href="/">');
      expect(html).not.toMatch(/http-equiv=["']refresh["']/i);
      expect(html).not.toMatch(/window\.location\s*=/);
    }
  });

  it("provides a playful 404.html page with store links, return link, Poppins font, root-relative hosted paths, and a file: protocol fallback", () => {
    const notFoundPath = path.join(WEB_ROOT, "404.html");
    expect(fs.existsSync(notFoundPath)).toBe(true);

    const html = fs.readFileSync(notFoundPath, "utf8");
    expect(html).toContain("notFound.title");
    expect(html).toContain('href="/"');
    expect(html).toContain(APP_STORE_LINK);
    expect(html).toContain(PLAY_STORE_LINK);
    expect(html).toContain("fonts.googleapis.com/css2?family=Poppins");

    // Preserve root-relative /assets/... paths for hosted nested 404 routes
    expect(html).toContain('href="/assets/favicon.png"');
    expect(html).toContain('href="/assets/styles.css"');
    expect(html).toContain('data-badges-prefix="/assets/badges/"');
    expect(html).toContain('src="/assets/icon.png"');
    expect(html).toContain('src="/assets/badges/app-store-en.svg"');
    expect(html).toContain('src="/assets/badges/google-play-en.svg"');
    expect(html).toContain('src="/assets/i18n.js"');
    expect(html).toContain('src="/assets/share-page.js"');

    // Verify inline file: protocol fallback script exists and rewrites /assets/ -> assets/
    const inlineScriptMatch = html.match(/<script>([\s\S]*?)<\/script>/);
    expect(inlineScriptMatch).not.toBeNull();
    const inlineScript = inlineScriptMatch![1];
    expect(inlineScript).toContain("file:");

    // Simulate file: execution against a minimal DOM harness
    const makeEl = (attrs: Record<string, string>) => ({
      attrs: { ...attrs },
      getAttribute(name: string) {
        return this.attrs[name] ?? null;
      },
      setAttribute(name: string, value: string) {
        this.attrs[name] = value;
      },
    });
    const linkEls = [
      makeEl({ href: "/assets/favicon.png" }),
      makeEl({ href: "/assets/styles.css" }),
    ];
    const imgEls = [
      makeEl({ src: "/assets/icon.png" }),
      makeEl({ src: "/assets/badges/app-store-en.svg" }),
      makeEl({ src: "/assets/badges/google-play-en.svg" }),
    ];
    const scriptEls = [
      makeEl({ src: "/assets/fflate.min.js" }),
      makeEl({ src: "/assets/codec.js" }),
      makeEl({ src: "/assets/i18n.js" }),
      makeEl({ src: "/assets/share-page.js" }),
    ];
    const bodyEl = makeEl({ "data-badges-prefix": "/assets/badges/" });
    const appendedScripts: Array<{ src: string; onload?: () => void }> = [];
    let domReadyHandler: (() => void) | null = null;

    const mockDocument = {
      body: Object.assign(bodyEl, {
        appendChild(node: { src: string; onload?: () => void }) {
          appendedScripts.push(node);
          if (typeof node.onload === "function") {
            node.onload();
          }
        },
      }),
      querySelectorAll(selector: string) {
        if (selector.includes("link")) return linkEls;
        if (selector.includes("img")) return imgEls;
        if (selector.includes("script")) return scriptEls;
        return [];
      },
      addEventListener(event: string, cb: () => void) {
        if (event === "DOMContentLoaded") {
          domReadyHandler = cb;
        }
      },
      createElement(_tag: string) {
        return { src: "", onload: undefined as (() => void) | undefined };
      },
    };

    const runFallback = new Function("window", "document", inlineScript);
    runFallback({ location: { protocol: "file:" } }, mockDocument);
    expect(linkEls.map((el) => el.getAttribute("href"))).toEqual([
      "assets/favicon.png",
      "assets/styles.css",
    ]);

    expect(domReadyHandler).not.toBeNull();
    domReadyHandler!();
    expect(bodyEl.getAttribute("data-badges-prefix")).toBe("assets/badges/");
    expect(imgEls.map((el) => el.getAttribute("src"))).toEqual([
      "assets/icon.png",
      "assets/badges/app-store-en.svg",
      "assets/badges/google-play-en.svg",
    ]);
    expect(appendedScripts.map((s) => s.src)).toEqual([
      "assets/fflate.min.js",
      "assets/codec.js",
      "assets/i18n.js",
      "assets/share-page.js",
    ]);
  });
});

describe("Static Web Companion — Social Preview Banners & Open Graph Metadata", () => {
  const PNG_SIGNATURE = Buffer.from([
    0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
  ]);

  function readPngDimensions(filePath: string): { width: number; height: number } {
    const buf = fs.readFileSync(filePath);
    expect(buf.length).toBeGreaterThanOrEqual(24);
    expect(buf.subarray(0, 8).equals(PNG_SIGNATURE)).toBe(true);
    expect(buf.subarray(12, 16).toString("ascii")).toBe("IHDR");
    return {
      width: buf.readUInt32BE(16),
      height: buf.readUInt32BE(20),
    };
  }

  it("provides all 4 crisp 1200x630 PNG social preview banners in web/assets/", () => {
    const banners = [
      "og-default.png",
      "og-timer.png",
      "og-workout.png",
      "og-routine.png",
    ];

    for (const banner of banners) {
      const bannerPath = path.join(WEB_ROOT, "assets", banner);
      expect(fs.existsSync(bannerPath)).toBe(true);
      const { width, height } = readPngDimensions(bannerPath);
      expect({ banner, width, height }).toEqual({
        banner,
        width: 1200,
        height: 630,
      });
    }
  });

  it("embeds the Interval app icon in the landing banner center and in the upper-left of all 3 share banners", () => {
    const zlib = require("zlib");
    function decodePngRgb(filePath: string): { width: number; height: number; data: Buffer; bpp: number } {
      const buf = fs.readFileSync(filePath);
      const width = buf.readUInt32BE(16);
      const height = buf.readUInt32BE(20);
      const colorType = buf[25];
      const bpp = colorType === 6 ? 4 : 3;
      const idatParts: Buffer[] = [];
      let offset = 8;
      while (offset < buf.length) {
        const len = buf.readUInt32BE(offset);
        const type = buf.subarray(offset + 4, offset + 8).toString("ascii");
        if (type === "IDAT") idatParts.push(buf.subarray(offset + 8, offset + 8 + len));
        offset += 12 + len;
      }
      const raw = zlib.inflateSync(Buffer.concat(idatParts));
      const stride = width * bpp;
      const out = Buffer.alloc(height * stride);
      for (let y = 0; y < height; y++) {
        const filter = raw[y * (stride + 1)];
        const rowIn = y * (stride + 1) + 1;
        const rowOut = y * stride;
        for (let i = 0; i < stride; i++) {
          const x = raw[rowIn + i];
          const a = i >= bpp ? out[rowOut + i - bpp] : 0;
          const b = y > 0 ? out[rowOut - stride + i] : 0;
          const c = i >= bpp && y > 0 ? out[rowOut - stride + i - bpp] : 0;
          let val = x;
          if (filter === 1) val = (x + a) & 0xff;
          else if (filter === 2) val = (x + b) & 0xff;
          else if (filter === 3) val = (x + ((a + b) >> 1)) & 0xff;
          else if (filter === 4) {
            const pa = Math.abs(b - c), pb = Math.abs(a - c), pc = Math.abs(a + b - 2 * c);
            val = (x + (pa <= pb && pa <= pc ? a : pb <= pc ? b : c)) & 0xff;
          }
          out[rowOut + i] = val;
        }
      }
      return { width, height, data: out, bpp };
    }

    function hasIntervalIconInRegion(
      filePath: string,
      rx: number,
      ry: number,
      rw: number,
      rh: number
    ): { whiteCount: number; darkBlueCount: number; brightBlueCount: number } {
      const { width, data, bpp } = decodePngRgb(filePath);
      let whiteCount = 0;
      let darkBlueCount = 0;
      let brightBlueCount = 0;
      for (let y = ry; y < ry + rh; y++) {
        for (let x = rx; x < rx + rw; x++) {
          const idx = (y * width + x) * bpp;
          const r = data[idx], g = data[idx + 1], b = data[idx + 2];
          if (r > 240 && g > 240 && b > 240) whiteCount++;
          else if (r < 35 && g > 40 && g < 90 && b > 100 && b < 165) darkBlueCount++;
          else if (r < 50 && g > 85 && g < 145 && b > 175) brightBlueCount++;
        }
      }
      return { whiteCount, darkBlueCount, brightBlueCount };
    }

    const checks = [
      { file: "og-default.png", x: 490, y: 88, w: 220, h: 220, minWhite: 4000, minDark: 1500, minBright: 1500 },
      { file: "og-timer.png", x: 70, y: 35, w: 140, h: 145, minWhite: 1200, minDark: 400, minBright: 400 },
      { file: "og-workout.png", x: 65, y: 45, w: 140, h: 145, minWhite: 1200, minDark: 400, minBright: 400 },
      { file: "og-routine.png", x: 70, y: 30, w: 140, h: 130, minWhite: 1200, minDark: 400, minBright: 400 },
    ];

    for (const c of checks) {
      const stats = hasIntervalIconInRegion(path.join(WEB_ROOT, "assets", c.file), c.x, c.y, c.w, c.h);
      expect({ file: c.file, ok: stats.whiteCount >= c.minWhite && stats.darkBlueCount >= c.minDark && stats.brightBlueCount >= c.minBright, stats }).toEqual(
        expect.objectContaining({ file: c.file, ok: true })
      );
    }
  });

  it("wires Open Graph and Twitter Card metadata to all 4 banners across Landing and Share Pages", () => {
    const pages = [
      {
        file: "index.html",
        url: `${SHARE_BASE_URL}/`,
        ogImage: "og-default.png",
      },
      {
        file: path.join("timer", "index.html"),
        url: `${SHARE_BASE_URL}/timer`,
        ogImage: "og-timer.png",
      },
      {
        file: path.join("workout", "index.html"),
        url: `${SHARE_BASE_URL}/workout`,
        ogImage: "og-workout.png",
      },
      {
        file: path.join("routine", "index.html"),
        url: `${SHARE_BASE_URL}/routine`,
        ogImage: "og-routine.png",
      },
    ];

    for (const page of pages) {
      const htmlPath = path.join(WEB_ROOT, page.file);
      expect(fs.existsSync(htmlPath)).toBe(true);
      const html = fs.readFileSync(htmlPath, "utf8").replace(/\s+/g, " ");
      expect(html).toContain('property="og:type" content="website"');
      expect(html).toContain('property="og:title"');
      expect(html).toContain('property="og:description"');
      expect(html).toContain(`property="og:url" content="${page.url}"`);
      expect(html).toContain(
        `property="og:image" content="${SHARE_BASE_URL}/assets/${page.ogImage}"`
      );
      expect(html).toContain('property="og:image:width" content="1200"');
      expect(html).toContain('property="og:image:height" content="630"');
      expect(html).toContain('name="twitter:card" content="summary_large_image"');
      expect(html).toContain(
        `name="twitter:image" content="${SHARE_BASE_URL}/assets/${page.ogImage}"`
      );
      expect(html).not.toContain("interval-app.pages.dev");
    }
  });

  it("standardizes Landing Page <title>, og:title, twitter:title, and og:image:alt to Interval: HIIT Timer & Lifting", () => {
    const indexHtml = fs.readFileSync(path.join(WEB_ROOT, "index.html"), "utf8");
    expect(indexHtml).toContain("<title>Interval: HIIT Timer &amp; Lifting</title>");
    expect(indexHtml).toContain('<meta property="og:title" content="Interval: HIIT Timer & Lifting" />');
    expect(indexHtml).toContain('<meta name="twitter:title" content="Interval: HIIT Timer & Lifting" />');
    expect(indexHtml).toContain('<meta property="og:image:alt" content="Interval: HIIT Timer & Lifting" />');
  });

  it("enforces uniform store badge dimensions without platform-specific scale distortion across all pages", () => {
    const stylesCss = fs.readFileSync(path.join(WEB_ROOT, "assets", "styles.css"), "utf8");
    const landingCss = fs.readFileSync(path.join(WEB_ROOT, "assets", "landing.css"), "utf8");

    const primaryRule = stylesCss.match(/\.store-badge-link\.is-primary\s*\{[^}]*\}/);
    if (primaryRule) {
      expect(primaryRule[0]).not.toMatch(/transform\s*:\s*scale\(/i);
    }
    expect(stylesCss).not.toMatch(/\.store-badge-link\.is-primary[^{]*\{[^}]*scale\(/i);
    expect(landingCss).not.toMatch(/\.store-badge-link\.is-primary[^{]*\{[^}]*scale\(/i);

    const badgeImgRule = stylesCss.match(/\.store-badge-link\s+img\s*\{[^}]*\}/);
    expect(badgeImgRule).not.toBeNull();
    expect(badgeImgRule![0]).toMatch(/width\s*:\s*160px\s*;/);
    expect(badgeImgRule![0]).toMatch(/height\s*:\s*48px\s*;/);

    const heroBadgeImgRule = landingCss.match(/\.hero-badges\s+\.store-badge-link\s+img\s*\{[^}]*\}/);
    expect(heroBadgeImgRule).not.toBeNull();
    expect(heroBadgeImgRule![0]).toMatch(/width\s*:\s*173px\s*;/);
    expect(heroBadgeImgRule![0]).toMatch(/height\s*:\s*52px\s*;/);

    const badgePages = [
      "index.html",
      "404.html",
      path.join("timer", "index.html"),
      path.join("workout", "index.html"),
      path.join("routine", "index.html"),
    ];
    for (const relPath of badgePages) {
      const html = fs.readFileSync(path.join(WEB_ROOT, relPath), "utf8");
      const imgTags = html.match(/<img\b[^>]*assets\/badges\/(app-store|google-play)-[^>]*>/g) || [];
      expect(imgTags.length).toBeGreaterThanOrEqual(2);
      for (let i = 0; i < imgTags.length; i += 2) {
        const iosTag = imgTags[i];
        const androidTag = imgTags[i + 1];
        const iosW = iosTag.match(/width="(\d+)"/)?.[1];
        const iosH = iosTag.match(/height="(\d+)"/)?.[1];
        const androidW = androidTag.match(/width="(\d+)"/)?.[1];
        const androidH = androidTag.match(/height="(\d+)"/)?.[1];
        expect({ relPath, iosW, iosH }).toEqual({ relPath, iosW: androidW, iosH: androidH });
        expect(Number(iosW)).toBeGreaterThan(0);
        expect(Number(iosH)).toBeGreaterThan(0);
      }
    }
  });
});

describe("Static Web Companion — Playful Landing Page & Whimsical 8-Card Feature Grid", () => {
  it("renders the playful hero with Interval logo, tagline, Free!/100% Offline pills, localized badges, and decorative accents", () => {
    const indexPath = path.join(WEB_ROOT, "index.html");
    expect(fs.existsSync(indexPath)).toBe(true);

    const html = fs.readFileSync(indexPath, "utf8");
    expect(html).toContain("assets/icon.png");
    expect(html).toContain("HIIT Timer &amp; Lifting");
    expect(html).toContain("Free!");
    expect(html).toContain("100% Offline");
    expect(html).toContain(APP_STORE_LINK);
    expect(html).toContain(PLAY_STORE_LINK);
    expect(html).toContain("assets/badges/app-store-en.svg");
    expect(html).toContain("assets/badges/google-play-en.svg");
    expect(html).toContain("assets/landing.css");
    expect(html).toContain("assets/landing.js");
    expect(html).toContain("assets/i18n.js");
    expect(html).toContain("deco-blob");
    expect(html).toContain("deco-sparkle");
    expect(html).toContain("deco-confetti");
  });

  it("replaces phone mockups and carousel controls with a responsive 8-card whimsical illustrated feature grid", () => {
    const html = fs.readFileSync(path.join(WEB_ROOT, "index.html"), "utf8");

    // Zero fake phone frames or carousel controls
    expect(html).not.toContain("phone-frame");
    expect(html).not.toContain("phone-screen");
    expect(html).not.toContain("data-mockup=");
    expect(html).not.toContain("carousel-wrap");
    expect(html).not.toContain("carousel-track");
    expect(html).not.toContain("carousel-controls");
    expect(html).not.toContain("carousel-prev");
    expect(html).not.toContain("carousel-next");
    expect(html).not.toContain("carousel-dot");
    expect(html).not.toContain("mockup-slide");

    expect(html).toContain('class="feature-grid"');

    const expectedFeatures = [
      "timers",
      "lifting",
      "routines",
      "workout-generator",
      "exercises",
      "deloads",
      "analytics-medals",
      "body-fat",
    ];

    expect(html).not.toContain('data-feature="share-links"');

    const cardMatches = Array.from(
      html.matchAll(/<article[^>]*class="[^"]*feature-card[^"]*"[^>]*>[\s\S]*?<\/article>/g)
    ).map((m) => m[0]);
    expect(cardMatches).toHaveLength(8);
    expect(cardMatches[3]).toContain('data-feature="workout-generator"');
    expect(cardMatches[7]).toContain('data-feature="body-fat"');

    for (const featureId of expectedFeatures) {
      const card = cardMatches.find((c) => c.includes(`data-feature="${featureId}"`));
      expect(card).toBeDefined();
      expect(card!).toContain("<svg");
      expect(card!).toContain("</svg>");
      expect(card!).toContain(`data-i18n="feature.${featureId}.title"`);
      expect(card!).toContain(`data-i18n="feature.${featureId}.desc"`);
    }
  });

  it("removes obsolete phone/carousel CSS and pauses decorative and card-artwork animations under prefers-reduced-motion", () => {
    const cssPath = path.join(WEB_ROOT, "assets", "landing.css");
    expect(fs.existsSync(cssPath)).toBe(true);
    const css = fs.readFileSync(cssPath, "utf8");

    expect(css).toContain(".feature-grid");
    expect(css).toContain(".feature-card");
    expect(css).toContain('.feature-card[data-feature="body-fat"]');
    expect(css).not.toContain('.feature-card[data-feature="share-links"]');
    expect(css).not.toContain(".phone-frame");
    expect(css).not.toContain(".carousel-track");
    expect(css).not.toContain(".carousel-controls");
    expect(css).not.toContain(".mockup-slide");

    expect(css).toContain("prefers-reduced-motion: reduce");
    expect(css).toContain("animation: none");
    expect(css).toContain("transition: none");
  });

  it("ensures every data-i18n and data-i18n-aria-label key in web/index.html exists in EN, ES, and FR with glossary-aligned copy", () => {
    const html = fs.readFileSync(path.join(WEB_ROOT, "index.html"), "utf8");
    const i18n = require(path.join(WEB_ROOT, "assets", "i18n.js"));
    const textKeys = Array.from(html.matchAll(/data-i18n="([^"]+)"/g)).map(
      (m) => m[1]
    );
    const ariaKeys = Array.from(
      html.matchAll(/data-i18n-aria-label="([^"]+)"/g)
    ).map((m) => m[1]);

    expect(textKeys.length).toBeGreaterThanOrEqual(24);
    expect(ariaKeys.length).toBeGreaterThanOrEqual(2);

    const uniqueKeys = Array.from(new Set([...textKeys, ...ariaKeys]));
    for (const key of uniqueKeys) {
      for (const lang of ["en", "es", "fr"]) {
        expect(typeof i18n.TRANSLATIONS[lang][key]).toBe("string");
        expect(i18n.TRANSLATIONS[lang][key].trim().length).toBeGreaterThan(0);
      }
    }

    // Spot-check glossary terminology across all 8 English feature cards
    const en = i18n.TRANSLATIONS.en;
    expect(en["feature.timers.desc"]).toMatch(/Interval Sounds/i);
    expect(en["feature.timers.desc"]).toMatch(/Interval Timeline/i);
    expect(en["feature.timers.desc"]).toMatch(/Voice Control/i);
    expect(en["feature.lifting.desc"]).toMatch(/Weight Lifting Workouts/i);
    expect(en["feature.lifting.desc"]).toMatch(/Fitness Band Tracking/i);
    expect(en["feature.routines.desc"]).toMatch(/Circular Routine Order/i);
    expect(en["feature.workout-generator.title"]).toBe("Offline Workout Generator");
    expect(i18n.TRANSLATIONS.es["feature.workout-generator.title"]).toBe(
      "Generador Sin Conexión"
    );
    expect(i18n.TRANSLATIONS.fr["feature.workout-generator.title"]).toBe(
      "Générateur Hors Ligne"
    );
    expect(en["feature.workout-generator.desc"]).toMatch(/Timers/i);
    expect(en["feature.workout-generator.desc"]).toMatch(/Weight Lifting Workouts/i);
    expect(en["landing.showcaseTitle"]).toBe("Everything you need to train smarter");
    expect(en["feature.deloads.title"]).toBe("Smart Deloads");
    expect(en["landing.showcaseSubtitle"]).toMatch(/workout generator/i);
    expect(en["landing.showcaseSubtitle"]).toMatch(/100% offline/i);
    expect(i18n.TRANSLATIONS.es["landing.showcaseSubtitle"]).toMatch(/generador/i);
    expect(i18n.TRANSLATIONS.es["landing.showcaseSubtitle"]).toMatch(/100% sin conexión/i);
    expect(i18n.TRANSLATIONS.fr["landing.showcaseSubtitle"]).toMatch(/générateur/i);
    expect(i18n.TRANSLATIONS.fr["landing.showcaseSubtitle"]).toMatch(/100 % hors ligne/i);
    expect(en["feature.exercises.desc"]).toMatch(/Exercise Library/i);
    expect(en["feature.exercises.desc"]).toMatch(/Physical Therapy/i);
    expect(en["feature.deloads.desc"]).toMatch(/Deload/i);
    expect(en["feature.analytics-medals.title"]).toMatch(/Estimated 1RM/i);
    expect(en["feature.analytics-medals.desc"]).toMatch(/Estimated 1RM/i);
    expect(en["feature.analytics-medals.desc"]).toMatch(/66 Achievement Medals/i);
    expect(i18n.TRANSLATIONS.es["feature.analytics-medals.title"]).toMatch(/1RM/i);
    expect(i18n.TRANSLATIONS.es["feature.analytics-medals.desc"]).toMatch(/1RM estimado/i);
    expect(i18n.TRANSLATIONS.fr["feature.analytics-medals.title"]).toMatch(/1RM/i);
    expect(i18n.TRANSLATIONS.fr["feature.analytics-medals.desc"]).toMatch(/1RM estimé/i);

    expect(en["feature.body-fat.title"]).toMatch(/Body Fat/i);
    expect(en["feature.body-fat.title"]).toMatch(/Weight/i);
    expect(en["feature.body-fat.desc"]).toMatch(/Body Fat Percentage Estimate/i);
    expect(en["feature.body-fat.desc"]).toMatch(/U\.S\. Navy/i);
    expect(en["feature.body-fat.desc"]).toMatch(/Body Weight/i);
    expect(i18n.TRANSLATIONS.es["feature.body-fat.title"]).toMatch(/Grasa Corporal/i);
    expect(i18n.TRANSLATIONS.es["feature.body-fat.desc"]).toMatch(/Marina de EE\. UU\./i);
    expect(i18n.TRANSLATIONS.fr["feature.body-fat.title"]).toMatch(/Masse Grasse/i);
    expect(i18n.TRANSLATIONS.fr["feature.body-fat.desc"]).toMatch(/US Navy/i);

    for (const lang of ["en", "es", "fr"] as const) {
      expect(i18n.TRANSLATIONS[lang]["feature.share-links.title"]).toBeUndefined();
      expect(i18n.TRANSLATIONS[lang]["feature.share-links.desc"]).toBeUndefined();
    }

    // Verify applyTranslations updates both textContent and aria-label
    const textNode = {
      textContent: "",
      getAttribute: (name: string) =>
        name === "data-i18n" ? "feature.timers.title" : null,
    };
    const ariaNode = {
      ariaLabel: "",
      getAttribute: (name: string) =>
        name === "data-i18n-aria-label" ? "landing.featureGridLabel" : null,
      setAttribute(name: string, value: string) {
        if (name === "aria-label") this.ariaLabel = value;
      },
    };
    i18n.applyTranslations("fr", {
      querySelectorAll(selector: string) {
        if (selector === "[data-i18n]") return [textNode];
        if (selector === "[data-i18n-aria-label]") return [ariaNode];
        return [];
      },
    });
    expect(textNode.textContent).toBe(i18n.TRANSLATIONS.fr["feature.timers.title"]);
    expect(ariaNode.ariaLabel).toBe(i18n.TRANSLATIONS.fr["landing.featureGridLabel"]);
  });

  it("removes zero-tracking claims and user-facing SVG jargon across EN, ES, and FR while keeping free and 100% offline copy", () => {
    const i18n = require(path.join(WEB_ROOT, "assets", "i18n.js"));
    const indexHtml = fs.readFileSync(path.join(WEB_ROOT, "index.html"), "utf8");

    // Strip HTML comments and tags to inspect user-facing visible text
    const visibleHtmlText = indexHtml
      .replace(/<!--[\s\S]*?-->/g, " ")
      .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, " ")
      .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, " ")
      .replace(/<[^>]+>/g, " ");

    expect(visibleHtmlText).not.toMatch(/zero tracking/i);
    expect(visibleHtmlText).not.toMatch(/\bSVG\b/i);
    expect(visibleHtmlText).toMatch(/66 Achievement Medals/);
    expect(visibleHtmlText).toMatch(/Free forever and 100% offline/i);

    // Keep underlying SVG illustrations and badge files intact
    expect((indexHtml.match(/<svg\b/g) || []).length).toBeGreaterThanOrEqual(8);
    expect(indexHtml).toContain("assets/badges/app-store-en.svg");

    for (const lang of ["en", "es", "fr"] as const) {
      const dict = i18n.TRANSLATIONS[lang] as Record<string, string>;
      for (const [key, value] of Object.entries(dict)) {
        expect({ lang, key, value }).not.toEqual(
          expect.objectContaining({
            value: expect.stringMatching(/zero tracking|sin rastreo|zéro suivi|\bSVG\b/i),
          })
        );
      }
    }

    expect(i18n.TRANSLATIONS.en["landing.footerCtaSubtitle"]).toMatch(/free/i);
    expect(i18n.TRANSLATIONS.en["landing.footerCtaSubtitle"]).toMatch(/100% offline/i);
    expect(i18n.TRANSLATIONS.es["landing.footerCtaSubtitle"]).toMatch(/gratis/i);
    expect(i18n.TRANSLATIONS.es["landing.footerCtaSubtitle"]).toMatch(/100% sin conexión/i);
    expect(i18n.TRANSLATIONS.fr["landing.footerCtaSubtitle"]).toMatch(/gratuit/i);
    expect(i18n.TRANSLATIONS.fr["landing.footerCtaSubtitle"]).toMatch(/100 % hors ligne/i);

    expect(i18n.TRANSLATIONS.en["feature.analytics-medals.desc"]).toContain("66 Achievement Medals");
    expect(i18n.TRANSLATIONS.es["feature.analytics-medals.desc"]).toContain("66 Medallas de Logros");
    expect(i18n.TRANSLATIONS.fr["feature.analytics-medals.desc"]).toContain("66 Médailles de Réussite");
  });

  it("keeps platform ordering and language switching in web/assets/landing.js while removing obsolete mockup helpers", () => {
    const landing = require(path.join(WEB_ROOT, "assets", "landing.js"));
    expect(landing.EDITOR_COLORS).toBeUndefined();
    expect(landing.LIVE_TIMER_STEPS).toBeUndefined();
    expect(landing.MEDAL_ITEMS).toBeUndefined();
    expect(landing.getLiveTimerStep).toBeUndefined();
    expect(landing.getMedalItem).toBeUndefined();

    expect(
      landing.detectPlatform(
        "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)"
      )
    ).toBe("ios");
    expect(
      landing.detectPlatform("Mozilla/5.0 (Linux; Android 15; Pixel 9)")
    ).toBe("android");
    expect(
      landing.detectPlatform("Mozilla/5.0 (Macintosh; Intel Mac OS X 14_0)")
    ).toBe("desktop");

    expect(landing.getBadgeOrder("ios")).toEqual(["ios", "android"]);
    expect(landing.getBadgeOrder("android")).toEqual(["android", "ios"]);
    expect(landing.getBadgeOrder("desktop")).toEqual(["ios", "android"]);
    expect(typeof landing.initLanding).toBe("function");
  });

  it("removes all AI copy, identifiers, gradient IDs, and comments from Landing Page HTML, CSS, and i18n assets", () => {
    const indexHtml = fs.readFileSync(path.join(WEB_ROOT, "index.html"), "utf8");
    const landingCss = fs.readFileSync(
      path.join(WEB_ROOT, "assets", "landing.css"),
      "utf8"
    );
    const i18nSource = fs.readFileSync(
      path.join(WEB_ROOT, "assets", "i18n.js"),
      "utf8"
    );

    expect(landingCss).toContain('.feature-card[data-feature="workout-generator"]');
    expect(indexHtml).toContain("Offline Workout Generator");
    expect(indexHtml).toContain('id="generatorOrb"');
    expect(indexHtml).toContain('fill="url(#generatorOrb)"');

    for (const source of [indexHtml, landingCss, i18nSource]) {
      expect(source).not.toMatch(/ai-coach/i);
      expect(source).not.toMatch(/aiOrb/i);
      expect(source).not.toMatch(/on-device intelligence/i);
      expect(source).not.toMatch(/inteligencia en tu dispositivo/i);
      expect(source).not.toMatch(/\bAI\b/);
      expect(source).not.toMatch(/\bIA\b/);
    }
  });

  it("scales the Landing Page navigation, feature showcase grid, bottom CTA, and footer on a unified 1920px responsive grid with clean breakpoints and zero horizontal overflow", () => {
    const landingCss = fs.readFileSync(
      path.join(WEB_ROOT, "assets", "landing.css"),
      "utf8"
    );

    // Unified 1920px grid token
    expect(landingCss).toMatch(/--landing-grid-max\s*:\s*1920px\s*;/);
    expect(landingCss).toMatch(/--landing-grid-gutter\s*:/);

    // Every major Landing Page band aligns to the 1920px grid ceiling
    for (const selector of [
      "\\.landing-nav",
      "\\.showcase-section",
      "\\.landing-bottom-cta",
      "\\.landing-footer",
    ]) {
      const ruleMatch = landingCss.match(
        new RegExp(`${selector}\\s*\\{[^}]*\\}`)
      );
      expect(ruleMatch).not.toBeNull();
      expect(ruleMatch![0]).toMatch(
        /max-width\s*:\s*(?:var\(--landing-grid-max\)|1920px)\s*;/
      );
    }

    // Horizontal overflow guards on page body and grid items
    expect(landingCss).toMatch(/\.landing-body\s*\{[^}]*overflow-x\s*:\s*(?:hidden|clip)\s*;/);
    expect(landingCss).toMatch(/\.feature-card\s*\{[^}]*min-width\s*:\s*0\s*;/);

    // Responsive 4 -> 2 -> 1 column breakpoints
    expect(landingCss).toMatch(
      /\.feature-grid\s*\{[^}]*grid-template-columns\s*:\s*repeat\(4,\s*minmax\(0,\s*1fr\)\)\s*;/
    );
    expect(landingCss).toMatch(
      /@media\s*\(max-width\s*:\s*1024px\)\s*\{[\s\S]*?\.feature-grid\s*\{[^}]*grid-template-columns\s*:\s*repeat\(2,\s*minmax\(0,\s*1fr\)\)\s*;/
    );
    expect(landingCss).toMatch(
      /@media\s*\(max-width\s*:\s*560px\)\s*\{[\s\S]*?\.feature-grid\s*\{[^}]*grid-template-columns\s*:\s*1fr\s*;/
    );
  });

  it("renders a brand-compliant, localized secondary Product Hunt link strictly in the Landing Page footer", () => {
    const PRODUCT_HUNT_URL =
      "https://www.producthunt.com/products/interval-ultimate-hiit-timer?utm_source=other&utm_medium=social";
    const indexHtml = fs.readFileSync(path.join(WEB_ROOT, "index.html"), "utf8");
    const landingCss = fs.readFileSync(
      path.join(WEB_ROOT, "assets", "landing.css"),
      "utf8"
    );
    const i18n = require(path.join(WEB_ROOT, "assets", "i18n.js"));

    // Extract hero, main, and footer sections
    const headerMatch = indexHtml.match(/<header\b[^>]*>[\s\S]*?<\/header>/);
    const mainMatch = indexHtml.match(/<main\b[^>]*>[\s\S]*?<\/main>/);
    const footerMatch = indexHtml.match(
      /<footer\b[^>]*class="[^"]*landing-footer[^"]*"[^>]*>[\s\S]*?<\/footer>/
    );
    expect(headerMatch).not.toBeNull();
    expect(mainMatch).not.toBeNull();
    expect(footerMatch).not.toBeNull();

    // Strictly in footer, never in hero, bottom CTA, or Share Pages
    expect(headerMatch![0]).not.toMatch(/producthunt\.com|Product Hunt/i);
    expect(mainMatch![0]).not.toMatch(/producthunt\.com|Product Hunt/i);
    for (const shareRel of [
      path.join("timer", "index.html"),
      path.join("workout", "index.html"),
      path.join("routine", "index.html"),
    ]) {
      const shareHtml = fs.readFileSync(path.join(WEB_ROOT, shareRel), "utf8");
      expect(shareHtml).not.toMatch(/producthunt\.com|Product Hunt/i);
    }

    const footerHtml = footerMatch![0];
    const linkMatch = footerHtml.match(
      /<a\b[^>]*class="[^"]*product-hunt-link[^"]*"[^>]*>[\s\S]*?<\/a>/
    );
    expect(linkMatch).not.toBeNull();
    const linkHtml = linkMatch![0];

    // Exact URL, safe external target/rel, and accessible i18n attributes
    expect(linkHtml).toContain(`href="${PRODUCT_HUNT_URL}"`);
    expect(linkHtml).toContain('target="_blank"');
    expect(linkHtml).toContain('rel="noopener noreferrer"');
    expect(linkHtml).toContain('data-i18n-aria-label="landing.productHuntAriaLabel"');
    expect(linkHtml).toContain('data-i18n="landing.productHuntLabel"');
    expect(linkHtml).toContain("Product Hunt");
    expect(linkHtml).not.toContain("ProductHunt");

    // Official #DA552F circular "P" SVG emblem with unmodified 1:1 proportions
    const svgMatch = linkHtml.match(/<svg\b[^>]*>[\s\S]*?<\/svg>/);
    expect(svgMatch).not.toBeNull();
    const svgHtml = svgMatch![0];
    expect(svgHtml).toContain('viewBox="0 0 40 40"');
    expect(svgHtml).toContain('aria-hidden="true"');
    const widthMatch = svgHtml.match(/width="(\d+)"/);
    const heightMatch = svgHtml.match(/height="(\d+)"/);
    expect(widthMatch).not.toBeNull();
    expect(heightMatch).not.toBeNull();
    expect(widthMatch![1]).toBe(heightMatch![1]);
    expect(svgHtml).toMatch(/<circle\b[^>]*fill="#DA552F"/i);
    expect(svgHtml).toMatch(/<path\b[^>]*fill="#FFFFFF"/i);

    // EN, ES, FR localization parity with exact "Product Hunt" capitalization
    for (const lang of ["en", "es", "fr"] as const) {
      const label = i18n.TRANSLATIONS[lang]["landing.productHuntLabel"];
      const ariaLabel = i18n.TRANSLATIONS[lang]["landing.productHuntAriaLabel"];
      expect(typeof label).toBe("string");
      expect(typeof ariaLabel).toBe("string");
      expect(label).toContain("Product Hunt");
      expect(ariaLabel).toContain("Product Hunt");
      expect(label).not.toContain("ProductHunt");
      expect(ariaLabel).not.toContain("ProductHunt");

      // Dynamic language switching updates both visible label and aria-label
      const textNode = {
        textContent: "",
        getAttribute: (name: string) =>
          name === "data-i18n" ? "landing.productHuntLabel" : null,
      };
      const ariaNode = {
        ariaLabel: "",
        getAttribute: (name: string) =>
          name === "data-i18n-aria-label" ? "landing.productHuntAriaLabel" : null,
        setAttribute(name: string, value: string) {
          if (name === "aria-label") this.ariaLabel = value;
        },
      };
      i18n.applyTranslations(lang, {
        querySelectorAll(selector: string) {
          if (selector === "[data-i18n]") return [textNode];
          if (selector === "[data-i18n-aria-label]") return [ariaNode];
          return [];
        },
      });
      expect(textNode.textContent).toBe(label);
      expect(ariaNode.ariaLabel).toBe(ariaLabel);
    }

    // CSS clear space, accessible focus-visible outline, and reduced motion
    expect(landingCss).toMatch(/\.product-hunt-link\s*\{[^}]*padding\s*:/);
    expect(landingCss).toMatch(/\.product-hunt-link\s*\{[^}]*gap\s*:/);
    expect(landingCss).toMatch(
      /\.product-hunt-link:focus-visible\s*\{[^}]*outline\s*:/
    );
    expect(landingCss).toMatch(
      /@media\s*\(prefers-reduced-motion:\s*reduce\)[\s\S]*?\.product-hunt-link/
    );
  });

  it("renders a localized LinkedIn pill link grouped with Product Hunt strictly in the Landing Page footer", () => {
    const LINKEDIN_URL =
      "https://www.linkedin.com/company/interval-hiit-timer-lifting";
    const indexHtml = fs.readFileSync(path.join(WEB_ROOT, "index.html"), "utf8");
    const landingCss = fs.readFileSync(
      path.join(WEB_ROOT, "assets", "landing.css"),
      "utf8"
    );
    const i18n = require(path.join(WEB_ROOT, "assets", "i18n.js"));

    const headerMatch = indexHtml.match(/<header\b[^>]*>[\s\S]*?<\/header>/);
    const mainMatch = indexHtml.match(/<main\b[^>]*>[\s\S]*?<\/main>/);
    const footerMatch = indexHtml.match(
      /<footer\b[^>]*class="[^"]*landing-footer[^"]*"[^>]*>[\s\S]*?<\/footer>/
    );
    expect(headerMatch).not.toBeNull();
    expect(mainMatch).not.toBeNull();
    expect(footerMatch).not.toBeNull();

    // Strictly in Landing Page footer, never in header, main, or Share Pages
    expect(headerMatch![0]).not.toMatch(/linkedin\.com|LinkedIn/i);
    expect(mainMatch![0]).not.toMatch(/linkedin\.com|LinkedIn/i);
    for (const shareRel of [
      path.join("timer", "index.html"),
      path.join("workout", "index.html"),
      path.join("routine", "index.html"),
    ]) {
      const shareHtml = fs.readFileSync(path.join(WEB_ROOT, shareRel), "utf8");
      expect(shareHtml).not.toMatch(/linkedin\.com|LinkedIn/i);
    }

    const footerHtml = footerMatch![0];
    const groupMatch = footerHtml.match(
      /<div\b[^>]*class="[^"]*landing-footer-links[^"]*"[^>]*>[\s\S]*?<\/div>/
    );
    expect(groupMatch).not.toBeNull();
    const groupHtml = groupMatch![0];

    // Grouped container hosts both Product Hunt and LinkedIn pills
    expect(groupHtml).toContain("product-hunt-link");
    const linkMatch = groupHtml.match(
      /<a\b[^>]*class="[^"]*linkedin-link[^"]*"[^>]*>[\s\S]*?<\/a>/
    );
    expect(linkMatch).not.toBeNull();
    const linkHtml = linkMatch![0];

    // Exact URL, safe external link attributes, and i18n bindings
    expect(linkHtml).toContain(`href="${LINKEDIN_URL}"`);
    expect(linkHtml).toContain('target="_blank"');
    expect(linkHtml).toContain('rel="noopener noreferrer"');
    expect(linkHtml).toContain('data-i18n-aria-label="landing.linkedinAriaLabel"');
    expect(linkHtml).toContain('data-i18n="landing.linkedinLabel"');
    expect(linkHtml).toContain("Follow us on LinkedIn");

    // Brand #0A66C2 inline SVG mark, 1:1 proportions, hidden from assistive tech
    const svgMatch = linkHtml.match(/<svg\b[^>]*>[\s\S]*?<\/svg>/);
    expect(svgMatch).not.toBeNull();
    const svgHtml = svgMatch![0];
    expect(svgHtml).toContain('aria-hidden="true"');
    expect(svgHtml).toContain('focusable="false"');
    const widthMatch = svgHtml.match(/width="(\d+)"/);
    const heightMatch = svgHtml.match(/height="(\d+)"/);
    expect(widthMatch).not.toBeNull();
    expect(heightMatch).not.toBeNull();
    expect(widthMatch![1]).toBe(heightMatch![1]);
    expect(svgHtml).toMatch(/fill="#0A66C2"/i);
    expect(svgHtml).toMatch(/fill="#FFFFFF"/i);

    // EN, ES, FR localization parity and dynamic language switching
    expect(i18n.TRANSLATIONS.en["landing.linkedinLabel"]).toBe(
      "Follow us on LinkedIn"
    );
    expect(i18n.TRANSLATIONS.en["landing.linkedinAriaLabel"]).toBe(
      "Follow Interval on LinkedIn"
    );
    for (const lang of ["en", "es", "fr"] as const) {
      const label = i18n.TRANSLATIONS[lang]["landing.linkedinLabel"];
      const ariaLabel = i18n.TRANSLATIONS[lang]["landing.linkedinAriaLabel"];
      expect(typeof label).toBe("string");
      expect(typeof ariaLabel).toBe("string");
      expect(label).toContain("LinkedIn");
      expect(ariaLabel).toContain("LinkedIn");

      const textNode = {
        textContent: "",
        getAttribute: (name: string) =>
          name === "data-i18n" ? "landing.linkedinLabel" : null,
      };
      const ariaNode = {
        ariaLabel: "",
        getAttribute: (name: string) =>
          name === "data-i18n-aria-label" ? "landing.linkedinAriaLabel" : null,
        setAttribute(name: string, value: string) {
          if (name === "aria-label") this.ariaLabel = value;
        },
      };
      i18n.applyTranslations(lang, {
        querySelectorAll(selector: string) {
          if (selector === "[data-i18n]") return [textNode];
          if (selector === "[data-i18n-aria-label]") return [ariaNode];
          return [];
        },
      });
      expect(textNode.textContent).toBe(label);
      expect(ariaNode.ariaLabel).toBe(ariaLabel);
    }

    // Grouped wrapping container, matching pill styling, #0A66C2 accents, and reduced motion
    expect(landingCss).toMatch(
      /\.landing-footer-links\s*\{[^}]*display\s*:\s*flex/
    );
    expect(landingCss).toMatch(
      /\.landing-footer-links\s*\{[^}]*flex-wrap\s*:\s*wrap/
    );
    expect(landingCss).toMatch(
      /@media\s*\(max-width\s*:\s*768px\)\s*\{[\s\S]*?\.landing-footer-links\s*\{[^}]*justify-content\s*:\s*center/
    );
    expect(landingCss).toMatch(/\.linkedin-link\s*\{[^}]*rgba\(\s*10,\s*102,\s*194/i);
    expect(landingCss).toMatch(
      /\.linkedin-link:hover\s*\{[^}]*translateY\(-2px\)/
    );
    expect(landingCss).toMatch(
      /\.linkedin-link:focus-visible\s*\{[^}]*outline\s*:[^;]*#0a66c2/i
    );
    expect(landingCss).toMatch(
      /@media\s*\(prefers-reduced-motion:\s*reduce\)[\s\S]*?\.linkedin-link/
    );
  });
});

describe("Static Web Companion — In-App Card UI Parity (ADR 0071)", () => {
  it("defines exact in-app card design tokens in web/assets/styles.css", () => {
    const css = fs.readFileSync(path.join(WEB_ROOT, "assets", "styles.css"), "utf8");

    expect(css).toContain(".app-card");
    expect(css).toMatch(/\.app-card\s*\{[\s\S]*?background:\s*#ffffff/i);
    expect(css).toMatch(/\.app-card\s*\{[\s\S]*?border-radius:\s*16px/i);
    expect(css).toMatch(/\.app-card\s*\{[\s\S]*?border:\s*0/i);
    expect(css).toMatch(/2px\s+2px\s+4px\s+rgba\(\s*0,\s*0,\s*0,\s*0\.05\s*\)/);
    expect(css).toMatch(/\.app-card\.has-accent[\s\S]*?border-left:\s*6px\s+solid/i);
    expect(css).toMatch(/\.app-card-play\s*\{[\s\S]*?width:\s*44px[\s\S]*?height:\s*44px[\s\S]*?border-radius:\s*16px[\s\S]*?background:\s*#1a6ccc/i);
    expect(css).toMatch(/\.app-card-next-up-dot\s*\{[\s\S]*?width:\s*8px[\s\S]*?height:\s*8px/i);
  });

  it("renders in-app parity Timer, Weight Lifting Workout, and Routine cards on Share Pages", () => {
    const sharePage = require(path.join(WEB_ROOT, "assets", "share-page.js"));
    const codec = require(path.join(WEB_ROOT, "assets", "codec.js"));

    // 1. Timer card with Workout Color + generated sparkles badge
    const coloredAiTimer: Timer = {
      id: "t_parity_1",
      name: "Morning Tabata",
      rounds: 8,
      color: "#1ACC6C",
      isAiGenerated: true,
      createdAt: 0,
      intervals: [
        { id: "i1", name: "Work", duration: 20, color: "#1ACC6C" },
        { id: "i2", name: "Rest", duration: 10, color: "#3B82F6" },
      ],
    };
    const decodedTimer = codec.decodeSharePayload(
      "timer",
      new URL(buildTimerShareLink(coloredAiTimer)).searchParams.get("d")
    );
    const timerHtml = sharePage.renderPreviewHtml("timer", decodedTimer, {
      lang: "en",
      unit: "lbs",
      hasPayload: true,
    });
    expect(timerHtml).toContain("app-card app-card-timer has-accent");
    expect(timerHtml).toContain("--workout-accent-color:#1ACC6C");
    expect(timerHtml).toContain("app-card-title");
    expect(timerHtml).toContain("Morning Tabata");
    expect(timerHtml).toContain("app-card-badge-generated");
    expect(timerHtml).toContain('data-icon="sparkles"');
    expect(timerHtml).toContain('data-icon="repeat"');
    expect(timerHtml).toContain("8 rounds");
    expect(timerHtml).toContain("app-card-badge-duration");
    expect(timerHtml).toContain('data-icon="time-outline"');
    expect(timerHtml).toContain("4m");
    expect(timerHtml).toContain("app-card-play");
    expect(timerHtml).toContain('data-icon="play"');
    // Card appears above the interval breakdown
    expect(timerHtml.indexOf("app-card-timer")).toBeLessThan(
      timerHtml.indexOf("interval-list")
    );

    // Timer without color or generated flag omits accent class and sparkles badge
    const plainTimer: Timer = {
      id: "t_parity_2",
      name: "Plain Timer",
      rounds: 1,
      createdAt: 0,
      intervals: [{ id: "i1", name: "Work", duration: 30, color: "#1ACC6C" }],
    };
    const decodedPlainTimer = codec.decodeSharePayload(
      "timer",
      new URL(buildTimerShareLink(plainTimer)).searchParams.get("d")
    );
    const plainTimerHtml = sharePage.renderPreviewHtml("timer", decodedPlainTimer, {
      lang: "en",
      unit: "lbs",
      hasPayload: true,
    });
    expect(plainTimerHtml).not.toContain("has-accent");
    expect(plainTimerHtml).not.toContain("app-card-badge-generated");

    // 2. Weight Lifting Workout card with Workout Color + generated sparkles badge
    const coloredAiWorkout: LiftingWorkout = {
      id: "w_parity_1",
      name: "Upper Body Power",
      color: "#3B82F6",
      isAiGenerated: true,
      createdAt: 0,
      updatedAt: 0,
      exercises: [
        {
          id: "e1",
          name: "Bench Press",
          sets: [
            { id: "s1", reps: 5, weightLbs: 185, resistanceType: "weight" },
            { id: "s2", reps: 5, weightLbs: 185, resistanceType: "weight" },
          ],
        },
      ],
    };
    const decodedWorkout = codec.decodeSharePayload(
      "workout",
      new URL(buildLiftingWorkoutShareLink(coloredAiWorkout)).searchParams.get("d")
    );
    const workoutHtml = sharePage.renderPreviewHtml("workout", decodedWorkout, {
      lang: "en",
      unit: "lbs",
      hasPayload: true,
    });
    expect(workoutHtml).toContain("app-card app-card-lifting has-accent");
    expect(workoutHtml).toContain("--workout-accent-color:#3B82F6");
    expect(workoutHtml).toContain("Upper Body Power");
    expect(workoutHtml).toContain("app-card-badge-generated");
    expect(workoutHtml).toContain('data-icon="sparkles"');
    expect(workoutHtml).toContain("app-card-badge-lifting");
    expect(workoutHtml).toContain('data-icon="barbell"');
    expect(workoutHtml).toContain("Weight Lifting");
    expect(workoutHtml).toContain("1 exercise");
    expect(workoutHtml).toContain("2 sets");
    expect(workoutHtml).toContain("app-card-play");
    expect(workoutHtml).toContain('data-icon="play"');
    expect(workoutHtml.indexOf("app-card-lifting")).toBeLessThan(
      workoutHtml.indexOf("exercise-list")
    );

    // 3. Routine card (borderless, NO left accent bar, Next up row with colored dot, workout count + last performed)
    const routine: Routine = {
      id: "r_parity_1",
      name: "Push / Pull / HIIT",
      createdAt: 0,
      updatedAt: 0,
      nextSlotIndex: 0,
      slots: [
        { slotId: "s1", workoutType: "lifting", workoutId: coloredAiWorkout.id },
        { slotId: "s2", workoutType: "timer", workoutId: coloredAiTimer.id },
      ],
    };
    const decodedRoutine = codec.decodeSharePayload(
      "routine",
      new URL(buildRoutineShareLink(routine, [coloredAiTimer], [coloredAiWorkout])).searchParams.get("d")
    );
    const routineHtmlEn = sharePage.renderPreviewHtml("routine", decodedRoutine, {
      lang: "en",
      unit: "lbs",
      hasPayload: true,
    });
    expect(routineHtmlEn).toContain("app-card app-card-routine");
    expect(routineHtmlEn).not.toContain("has-accent");
    expect(routineHtmlEn).toContain("Push / Pull / HIIT");
    expect(routineHtmlEn).toContain("app-card-next-up-dot");
    expect(routineHtmlEn).toContain("--next-up-color:#3B82F6");
    expect(routineHtmlEn).toContain("Next: Upper Body Power");
    expect(routineHtmlEn).toContain('data-icon="repeat"');
    expect(routineHtmlEn).toContain("2 workouts");
    expect(routineHtmlEn).toContain('data-icon="calendar-outline"');
    expect(routineHtmlEn).toContain("Not started yet");
    expect(routineHtmlEn).toContain("app-card-play");
    expect(routineHtmlEn).toContain('data-icon="play"');
    expect(routineHtmlEn.indexOf("app-card-routine")).toBeLessThan(
      routineHtmlEn.indexOf("routine-list")
    );

    // Routine next-up dot falls back to #1A6CCC when next workout has no color, and localizes in ES & FR
    const uncoloredRoutine: Routine = {
      id: "r_parity_2",
      name: "Simple Routine",
      createdAt: 0,
      updatedAt: 0,
      nextSlotIndex: 0,
      slots: [{ slotId: "s1", workoutType: "timer", workoutId: plainTimer.id }],
    };
    const decodedUncoloredRoutine = codec.decodeSharePayload(
      "routine",
      new URL(buildRoutineShareLink(uncoloredRoutine, [plainTimer], [])).searchParams.get("d")
    );
    const routineHtmlEs = sharePage.renderPreviewHtml("routine", decodedUncoloredRoutine, {
      lang: "es",
      unit: "lbs",
      hasPayload: true,
    });
    const routineHtmlFr = sharePage.renderPreviewHtml("routine", decodedUncoloredRoutine, {
      lang: "fr",
      unit: "lbs",
      hasPayload: true,
    });
    expect(routineHtmlEs).toContain("--next-up-color:#1A6CCC");
    expect(routineHtmlEs).toContain("Siguiente: Plain Timer");
    expect(routineHtmlEs).toContain("Sin iniciar aún");
    expect(routineHtmlFr).toContain("Suivant : Plain Timer");
    expect(routineHtmlFr).toContain("Pas encore commencé");
  });

  it("renders exact in-app parity Timer, Weight Lifting Workout, and Routine cards inside the 3 Landing Page showcase cards while keeping SVG illustrations and the other 5 cards intact", () => {
    const indexHtml = fs.readFileSync(path.join(WEB_ROOT, "index.html"), "utf8");
    const landingCss = fs.readFileSync(
      path.join(WEB_ROOT, "assets", "landing.css"),
      "utf8"
    );

    const getCardBlock = (feature: string) => {
      const startMarker = `data-feature="${feature}"`;
      const start = indexHtml.indexOf(startMarker);
      expect(start).toBeGreaterThan(-1);
      const end = indexHtml.indexOf("</article>", start);
      expect(end).toBeGreaterThan(start);
      return indexHtml.slice(start, end);
    };

    // 1. Timers showcase card
    const timersCard = getCardBlock("timers");
    expect(timersCard).toContain("feature-art");
    expect(timersCard).toContain("feature-svg");
    expect(timersCard).toContain("app-card app-card-timer has-accent");
    expect(timersCard).toContain("--workout-accent-color:");
    expect(timersCard.indexOf("feature-art")).toBeLessThan(
      timersCard.indexOf("app-card-timer")
    );
    expect(timersCard).toContain('data-i18n="showcase.timer.title"');
    expect(timersCard).toContain("app-card-badge-generated");
    expect(timersCard).toContain('data-icon="sparkles"');
    expect(timersCard).toContain('data-icon="repeat"');
    expect(timersCard).toContain('data-i18n="showcase.timer.rounds"');
    expect(timersCard).toContain("app-card-badge-duration");
    expect(timersCard).toContain('data-icon="time-outline"');
    expect(timersCard).toContain('data-i18n="showcase.timer.duration"');
    expect(timersCard).toContain("app-card-play");
    expect(timersCard).toContain('data-icon="play"');

    // 2. Weight Lifting showcase card
    const liftingCard = getCardBlock("lifting");
    expect(liftingCard).toContain("feature-art");
    expect(liftingCard).toContain("feature-svg");
    expect(liftingCard).toContain("app-card app-card-lifting has-accent");
    expect(liftingCard).toContain("--workout-accent-color:");
    expect(liftingCard.indexOf("feature-art")).toBeLessThan(
      liftingCard.indexOf("app-card-lifting")
    );
    expect(liftingCard).toContain('data-i18n="showcase.lifting.title"');
    expect(liftingCard).toContain("app-card-badge-generated");
    expect(liftingCard).toContain('data-icon="sparkles"');
    expect(liftingCard).toContain("app-card-badge-lifting");
    expect(liftingCard).toContain('data-icon="barbell"');
    expect(liftingCard).toContain('data-i18n="showcase.lifting.type"');
    expect(liftingCard).toContain('data-i18n="showcase.lifting.exercises"');
    expect(liftingCard).toContain('data-i18n="showcase.lifting.sets"');
    expect(liftingCard).toContain("app-card-play");
    expect(liftingCard).toContain('data-icon="play"');

    // 3. Routines showcase card
    const routinesCard = getCardBlock("routines");
    expect(routinesCard).toContain("feature-art");
    expect(routinesCard).toContain("feature-svg");
    expect(routinesCard).toContain("app-card app-card-routine");
    expect(routinesCard).not.toContain("has-accent");
    expect(routinesCard.indexOf("feature-art")).toBeLessThan(
      routinesCard.indexOf("app-card-routine")
    );
    expect(routinesCard).toContain('data-i18n="showcase.routine.title"');
    expect(routinesCard).toContain("app-card-next-up-dot");
    expect(routinesCard).toContain('data-i18n="showcase.routine.nextUp"');
    expect(routinesCard).toContain('data-icon="repeat"');
    expect(routinesCard).toContain('data-i18n="showcase.routine.workouts"');
    expect(routinesCard).toContain('data-icon="calendar-outline"');
    expect(routinesCard).toContain('data-i18n="showcase.routine.lastPerformed"');
    expect(routinesCard).toContain("app-card-play");
    expect(routinesCard).toContain('data-icon="play"');

    // Other 5 feature cards remain intact without app-card previews
    for (const feature of [
      "workout-generator",
      "exercises",
      "deloads",
      "analytics-medals",
      "body-fat",
    ]) {
      const card = getCardBlock(feature);
      expect(card).toContain("feature-art");
      expect(card).toContain("feature-body");
      expect(card).not.toContain("app-card");
    }

    // Landing CSS styles the preview tray
    expect(landingCss).toContain(".feature-card-preview");
  });

  it("records ADR 0071 and updates .agents/rules/design-system.md to require lockstep website and in-app card UI parity", () => {
    const adrPath = path.join(
      REPO_ROOT,
      "docs",
      "adr",
      "0071-website-and-in-app-card-ui-parity.md"
    );
    expect(fs.existsSync(adrPath)).toBe(true);
    const adr = fs.readFileSync(adrPath, "utf8");
    expect(adr).toContain("# 71.");
    expect(adr).toContain("**Status:** Accepted");
    expect(adr).toMatch(/Timer/i);
    expect(adr).toMatch(/Weight Lifting Workout/i);
    expect(adr).toMatch(/Routine/i);
    expect(adr).toMatch(/Share Page/i);
    expect(adr).toMatch(/Landing Page/i);

    const designRulePath = path.join(
      REPO_ROOT,
      ".agents",
      "rules",
      "design-system.md"
    );
    const designRule = fs.readFileSync(designRulePath, "utf8");
    expect(designRule).toContain("0071");
    expect(designRule).toMatch(/Share Page/i);
    expect(designRule).toMatch(/Landing Page/i);
    expect(designRule).toMatch(/Timer.*Weight Lifting Workout.*Routine/i);
  });
});


describe("Static Web Companion — Staging & Pre-Deploy Validation Utility", () => {
  const SCRIPT_PATH = path.join(REPO_ROOT, "scripts", "stage-and-validate-web.js");
  const tempDirs: string[] = [];

  function makeTempDir(prefix: string): string {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
    tempDirs.push(dir);
    return dir;
  }

  function runCli(args: string[]) {
    return spawnSync(process.execPath, [SCRIPT_PATH, ...args], {
      encoding: "utf8",
    });
  }

  function createValidWebFixture(): string {
    const dir = makeTempDir("interval-web-fixture-");
    fs.cpSync(WEB_ROOT, dir, { recursive: true });
    return dir;
  }

  afterEach(() => {
    while (tempDirs.length > 0) {
      const dir = tempDirs.pop()!;
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it("validates the real Static Web Companion directly in place with --validate-only", () => {
    const result = runCli(["--validate-only", WEB_ROOT]);

    expect(result.status).toBe(0);
    expect(fs.existsSync(path.join(WEB_ROOT, "README.md"))).toBe(false);
  });

  it("stages the real Static Web Companion into a clean directory, excludes README.md and stray dotfiles, preserves .well-known, and passes validation", () => {
    const outDir = path.join(makeTempDir("interval-web-stage-"), "staged");
    const result = runCli(["--source", WEB_ROOT, "--out", outDir]);

    expect(result.status).toBe(0);
    expect(fs.existsSync(path.join(outDir, "index.html"))).toBe(true);
    expect(fs.existsSync(path.join(outDir, "404.html"))).toBe(true);
    expect(fs.existsSync(path.join(outDir, "_headers"))).toBe(true);
    expect(fs.existsSync(path.join(outDir, "timer", "index.html"))).toBe(true);
    expect(fs.existsSync(path.join(outDir, "workout", "index.html"))).toBe(true);
    expect(fs.existsSync(path.join(outDir, "routine", "index.html"))).toBe(true);
    expect(
      fs.existsSync(path.join(outDir, ".well-known", "apple-app-site-association"))
    ).toBe(true);
    expect(
      fs.existsSync(path.join(outDir, ".well-known", "assetlinks.json"))
    ).toBe(true);
    expect(fs.existsSync(path.join(outDir, "assets", "codec.js"))).toBe(true);
    expect(fs.existsSync(path.join(outDir, "README.md"))).toBe(false);
    expect(fs.existsSync(path.join(outDir, ".DS_Store"))).toBe(false);
  });

  it("strips nested stray dotfiles and cleans pre-existing stale files in the output directory", () => {
    const fixtureDir = createValidWebFixture();
    fs.writeFileSync(path.join(fixtureDir, "README.md"), "# Internal doc\n");
    fs.writeFileSync(path.join(fixtureDir, ".DS_Store"), "finder");
    fs.writeFileSync(path.join(fixtureDir, ".env"), "SECRET=1");
    fs.writeFileSync(path.join(fixtureDir, "assets", ".DS_Store"), "finder");
    fs.writeFileSync(path.join(fixtureDir, ".well-known", ".DS_Store"), "finder");

    const outDir = path.join(makeTempDir("interval-web-out-"), "staged");
    fs.mkdirSync(outDir, { recursive: true });
    fs.writeFileSync(path.join(outDir, "stale-file.txt"), "old");

    const result = runCli(["--source", fixtureDir, "--out", outDir]);

    expect(result.status).toBe(0);
    expect(fs.existsSync(path.join(outDir, "stale-file.txt"))).toBe(false);
    expect(fs.existsSync(path.join(outDir, "README.md"))).toBe(false);
    expect(fs.existsSync(path.join(outDir, ".DS_Store"))).toBe(false);
    expect(fs.existsSync(path.join(outDir, ".env"))).toBe(false);
    expect(fs.existsSync(path.join(outDir, "assets", ".DS_Store"))).toBe(false);
    expect(fs.existsSync(path.join(outDir, ".well-known", ".DS_Store"))).toBe(false);
    expect(
      fs.existsSync(path.join(outDir, ".well-known", "apple-app-site-association"))
    ).toBe(true);
    expect(
      fs.existsSync(path.join(outDir, ".well-known", "assetlinks.json"))
    ).toBe(true);
  });

  it.each([
    "index.html",
    "404.html",
    "_headers",
    "timer/index.html",
    "workout/index.html",
    "routine/index.html",
    ".well-known/apple-app-site-association",
    ".well-known/assetlinks.json",
  ])(
    "fails with a non-zero exit code and diagnostic when required entry point %s is missing",
    (missingRelPath) => {
      const fixtureDir = createValidWebFixture();
      fs.rmSync(path.join(fixtureDir, missingRelPath));

      const result = runCli(["--validate-only", fixtureDir]);

      expect(result.status).not.toBe(0);
      expect(result.stderr + result.stdout).toContain(missingRelPath);
    }
  );

  it("fails validation when internal README.md is present in the web directory", () => {
    const fixtureDir = createValidWebFixture();
    fs.writeFileSync(path.join(fixtureDir, "README.md"), "# Leaked internal docs\n");

    const validateResult = runCli(["--validate-only", fixtureDir]);

    expect(validateResult.status).not.toBe(0);
    expect(validateResult.stderr + validateResult.stdout).toMatch(/README\.md/i);
  });

  it.each([
    ".well-known/apple-app-site-association",
    ".well-known/assetlinks.json",
  ])("fails validation when %s contains invalid JSON", (manifestRelPath) => {
    const fixtureDir = createValidWebFixture();
    fs.writeFileSync(path.join(fixtureDir, manifestRelPath), "{ not valid json");

    const result = runCli(["--validate-only", fixtureDir]);

    expect(result.status).not.toBe(0);
    expect(result.stderr + result.stdout).toContain(manifestRelPath);
  });

  it.each([
    [
      "all-zeros placeholder",
      ["00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00"],
    ],
    [
      "lowercase hex fingerprint",
      ["11:6a:70:28:08:f5:8f:3b:c9:ef:6c:ff:08:b5:33:7a:98:3c:97:3e:3c:71:e6:19:97:44:6c:f3:72:b6:61:a5"],
    ],
    ["truncated fingerprint", ["11:6A:70:28"]],
    ["empty fingerprints array", []],
  ])(
    "fails validation when assetlinks.json has invalid SHA-256 fingerprints (%s)",
    (_label, fingerprints) => {
      const fixtureDir = createValidWebFixture();
      const assetLinksPath = path.join(fixtureDir, ".well-known", "assetlinks.json");
      const manifest = JSON.parse(fs.readFileSync(assetLinksPath, "utf8"));
      manifest[0].target.sha256_cert_fingerprints = fingerprints;
      fs.writeFileSync(assetLinksPath, JSON.stringify(manifest, null, 2));

      const result = runCli(["--validate-only", fixtureDir]);

      expect(result.status).not.toBe(0);
      expect(result.stderr + result.stdout).toMatch(/SHA-256|sha256_cert_fingerprints/i);
    }
  );

  it.each([
    [
      "missing apple-app-site-association rule",
      "/.well-known/assetlinks.json\n  Content-Type: application/json\n",
      "/.well-known/apple-app-site-association",
    ],
    [
      "missing assetlinks.json rule",
      "/.well-known/apple-app-site-association\n  Content-Type: application/json\n",
      "/.well-known/assetlinks.json",
    ],
    [
      "assetlinks.json block missing Content-Type: application/json",
      "/.well-known/apple-app-site-association\n  Content-Type: application/json\n\n/.well-known/assetlinks.json\n  Cache-Control: public, max-age=3600\n",
      "/.well-known/assetlinks.json",
    ],
    [
      "apple-app-site-association block using wrong Content-Type",
      "/.well-known/apple-app-site-association\n  Content-Type: text/plain\n\n/.well-known/assetlinks.json\n  Content-Type: application/json\n",
      "/.well-known/apple-app-site-association",
    ],
  ])(
    "fails validation when _headers omits JSON Content-Type (%s)",
    (_label, headersContent, expectedMention) => {
      const fixtureDir = createValidWebFixture();
      fs.writeFileSync(path.join(fixtureDir, "_headers"), headersContent);

      const result = runCli(["--validate-only", fixtureDir]);

      expect(result.status).not.toBe(0);
      expect(result.stderr + result.stdout).toContain(expectedMention);
    }
  );
});

describe("Static Web Companion — GitHub Actions Cloudflare Pages Workflow", () => {
  const WORKFLOW_REL_PATH = ".github/workflows/deploy-web.yml";
  const WORKFLOW_PATH = path.join(REPO_ROOT, WORKFLOW_REL_PATH);

  interface WorkflowStep {
    name?: string;
    uses?: string;
    run?: string;
    with?: Record<string, unknown>;
  }

  interface WorkflowJob {
    "runs-on"?: string;
    steps?: WorkflowStep[];
  }

  interface ParsedWorkflow {
    name?: string;
    on?: Record<string, unknown>;
    concurrency?: {
      group?: string;
      "cancel-in-progress"?: boolean;
    };
    permissions?: Record<string, string>;
    jobs?: Record<string, WorkflowJob>;
  }

  function loadWorkflow(): ParsedWorkflow {
    expect(fs.existsSync(WORKFLOW_PATH)).toBe(true);
    const yaml = require("js-yaml");
    return yaml.load(fs.readFileSync(WORKFLOW_PATH, "utf8")) as ParsedWorkflow;
  }

  it("triggers on every push to master (without a paths filter) plus manual dispatch, with serialized concurrency and minimal permissions", () => {
    const workflow = loadWorkflow();
    const on = workflow.on ?? {};

    expect(on).not.toHaveProperty("pull_request");
    expect(on).not.toHaveProperty("pull_request_target");
    expect(Object.keys(on).sort()).toEqual(["push", "workflow_dispatch"]);

    const push = on.push as { branches?: string[]; paths?: string[] };
    expect(push.branches).toEqual(["master"]);
    expect(push).not.toHaveProperty("paths");

    expect(typeof workflow.concurrency?.group).toBe("string");
    expect(workflow.concurrency?.group?.trim().length).toBeGreaterThan(0);
    expect(workflow.concurrency?.["cancel-in-progress"]).toBe(false);

    expect(workflow.permissions).toEqual({
      contents: "read",
      deployments: "write",
    });
  });

  it("validates web in place without installing npm dependencies or staging, then deploys web directly via cloudflare/wrangler-action@v3 to master", () => {
    const workflow = loadWorkflow();
    const jobs = Object.values(workflow.jobs ?? {});
    expect(jobs.length).toBeGreaterThan(0);

    const steps = jobs.flatMap((job) => job.steps ?? []);
    const allRunScripts = steps.map((step) => step.run ?? "").join("\n");

    expect(allRunScripts).not.toMatch(
      /\b(npm\s+(ci|install)|yarn(\s+install)?|pnpm\s+install|bun\s+install)\b/i
    );
    expect(allRunScripts).not.toMatch(/--out\s+/);

    const validateStepIndex = steps.findIndex(
      (step) =>
        typeof step.run === "string" &&
        /node\s+scripts\/stage-and-validate-web\.js\s+--validate-only\s+web\b/.test(
          step.run
        )
    );
    expect(validateStepIndex).toBeGreaterThanOrEqual(0);

    const deployStepIndex = steps.findIndex(
      (step) => step.uses === "cloudflare/wrangler-action@v3"
    );
    expect(deployStepIndex).toBeGreaterThan(validateStepIndex);

    const deployWith = steps[deployStepIndex].with ?? {};
    expect(deployWith.apiToken).toBe("${{ secrets.CLOUDFLARE_API_TOKEN }}");
    expect(deployWith.accountId).toBe("${{ secrets.CLOUDFLARE_ACCOUNT_ID }}");

    const command = String(deployWith.command ?? "");
    expect(command).toMatch(/\bpages deploy web\b/);
    expect(command).toMatch(
      /--project-name=["']?\$\{\{\s*vars\.CLOUDFLARE_PAGES_PROJECT_NAME\s*\|\|\s*'interval'\s*\}\}["']?/
    );
    expect(command).toMatch(/--branch=master\b/);
  });

  it("runs a post-deploy non-redirecting retry smoke check verifying HTTP 200 and application/json for both well-known manifests", () => {
    const workflow = loadWorkflow();
    const steps = Object.values(workflow.jobs ?? {}).flatMap(
      (job) => job.steps ?? []
    );

    const deployStepIndex = steps.findIndex(
      (step) => step.uses === "cloudflare/wrangler-action@v3"
    );
    expect(deployStepIndex).toBeGreaterThanOrEqual(0);

    const postDeploySteps = steps.slice(deployStepIndex + 1);
    const smokeStep = postDeploySteps.find(
      (step) =>
        typeof step.run === "string" &&
        step.run.includes("apple-app-site-association") &&
        step.run.includes("assetlinks.json")
    );
    expect(smokeStep).toBeDefined();

    const script = smokeStep!.run!;
    expect(script).toContain(
      `${SHARE_BASE_URL}/.well-known/apple-app-site-association`
    );
    expect(script).toContain(`${SHARE_BASE_URL}/.well-known/assetlinks.json`);

    // Must not follow redirects via curl -L or --location (including combined short flags like -sSL)
    expect(script).not.toMatch(/curl[^\n]*(?:\s-[a-zA-Z]*L\b|\s--location\b)/);

    // Retry loop: 5 attempts, 5 seconds apart
    expect(script).toMatch(/(?:max_attempts=5|seq\s+1\s+5|\{1\.\.5\})/);
    expect(script).toMatch(/\bsleep\s+5\b/);

    // Must enforce HTTP 200 and JSON Content-Type
    expect(script).toMatch(/\b200\b/);
    expect(script).toMatch(/content-type/i);
    expect(script).toContain("application/json");
    expect(script).toMatch(/\bexit\s+1\b/);
  });
});

describe("Static Web Companion — Deployment Documentation & ADR-0072", () => {
  it("records ADR-0072 documenting direct-from-web validation, every-merge-to-master deployment, alternatives, and irreversibility constraint", () => {
    const adrPath = path.join(
      REPO_ROOT,
      "docs",
      "adr",
      "0072-cloudflare-pages-direct-upload-web-deployment.md"
    );
    expect(fs.existsSync(adrPath)).toBe(true);

    const adr = fs.readFileSync(adrPath, "utf8");
    expect(adr).toMatch(/\*\*Status:\*\*\s*Accepted/);
    expect(adr).toMatch(/GitHub Actions/i);
    expect(adr).toMatch(/Direct Upload/i);
    expect(adr).toContain("Cloudflare Pages");
    expect(adr).toMatch(/Git integration/i);
    expect(adr).toMatch(/Workers Static Assets/i);
    expect(adr).toContain(".github/workflows/deploy-web.yml");
    expect(adr).toContain("scripts/stage-and-validate-web.js");
    expect(adr).toMatch(/--validate-only\s+web/);
    expect(adr).toMatch(/pages deploy web/);
    expect(adr).toMatch(/every push.*master|every merge.*master/i);
    expect(adr).not.toMatch(/touching `web\/\*\*`/i);
    expect(adr).toMatch(
      /cannot (?:switch|convert).*Git-connected.*Direct Upload|irreversib/i
    );
  });
});
