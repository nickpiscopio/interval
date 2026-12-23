(function (root, factory) {
  if (typeof module === "object" && module.exports) {
    module.exports = factory(require("./fflate.min.js"));
  } else {
    root.IntervalCodec = factory(root.fflate);
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function (fflate) {
  "use strict";

  var VERSION_PREFIX = "v2.";

  var INTERVAL_COLORS = {
    green: "#1ACC6C",
    emerald: "#10B981",
    blue: "#3B82F6",
    purple: "#8338EC",
    red: "#E63946",
    orange: "#F95738",
    yellow: "#F9C74F",
  };

  var INTERVAL_COLOR_PALETTE = [
    INTERVAL_COLORS.green,
    INTERVAL_COLORS.emerald,
    INTERVAL_COLORS.blue,
    INTERVAL_COLORS.purple,
    INTERVAL_COLORS.red,
    INTERVAL_COLORS.orange,
    INTERVAL_COLORS.yellow,
  ];

  var LEGACY_COLOR_REMAP = {
    "#4B5563": INTERVAL_COLORS.blue,
    "#6B7280": INTERVAL_COLORS.blue,
    "#F59E0B": INTERVAL_COLORS.yellow,
    "#059669": INTERVAL_COLORS.emerald,
  };

  var BAND_COLORS = [
    "yellow",
    "orange",
    "red",
    "green",
    "blue",
    "purple",
    "black",
  ];

  var BAND_COLOR_HEX = {
    yellow: "#EAB308",
    orange: "#F97316",
    red: "#EF4444",
    green: "#22C55E",
    blue: "#3B82F6",
    purple: "#9333EA",
    black: "#1F2937",
  };

  var BASE64URL_ALPHABET =
    "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
  var BASE64URL_LOOKUP = {};
  for (var i = 0; i < BASE64URL_ALPHABET.length; i += 1) {
    BASE64URL_LOOKUP[BASE64URL_ALPHABET.charAt(i)] = i;
  }

  function decodeBase64UrlToBytes(input) {
    if (typeof input !== "string" || input.length === 0) {
      return null;
    }
    var cleaned = input.replace(/=+$/, "");
    if (cleaned.length % 4 === 1) {
      return null;
    }
    var outputLength = Math.floor((cleaned.length * 3) / 4);
    var bytes = new Uint8Array(outputLength);
    var byteIndex = 0;

    for (var idx = 0; idx < cleaned.length; idx += 4) {
      var c0 = BASE64URL_LOOKUP[cleaned.charAt(idx)];
      var c1 = BASE64URL_LOOKUP[cleaned.charAt(idx + 1)];
      if (c0 === undefined || c1 === undefined) {
        return null;
      }

      var hasC2 = idx + 2 < cleaned.length;
      var hasC3 = idx + 3 < cleaned.length;
      var c2 = hasC2 ? BASE64URL_LOOKUP[cleaned.charAt(idx + 2)] : 0;
      var c3 = hasC3 ? BASE64URL_LOOKUP[cleaned.charAt(idx + 3)] : 0;
      if ((hasC2 && c2 === undefined) || (hasC3 && c3 === undefined)) {
        return null;
      }

      var triplet = (c0 << 18) | (c1 << 12) | (c2 << 6) | c3;
      bytes[byteIndex++] = (triplet >> 16) & 0xff;
      if (hasC2 && byteIndex < outputLength) {
        bytes[byteIndex++] = (triplet >> 8) & 0xff;
      }
      if (hasC3 && byteIndex < outputLength) {
        bytes[byteIndex++] = triplet & 0xff;
      }
    }

    return bytes;
  }

  function normalizeIntervalColor(color) {
    if (typeof color !== "string" || !color.trim()) {
      return INTERVAL_COLORS.green;
    }
    var upper = color.trim().toUpperCase();
    if (INTERVAL_COLOR_PALETTE.indexOf(upper) !== -1) {
      return upper;
    }
    if (Object.prototype.hasOwnProperty.call(LEGACY_COLOR_REMAP, upper)) {
      return LEGACY_COLOR_REMAP[upper];
    }
    return INTERVAL_COLORS.green;
  }

  function normalizeWorkoutColor(color) {
    if (typeof color !== "string") {
      return undefined;
    }
    var upper = color.trim().toUpperCase();
    return INTERVAL_COLOR_PALETTE.indexOf(upper) !== -1 ? upper : undefined;
  }

  function normalizeBandColors(raw) {
    var seen = {};
    if (Array.isArray(raw)) {
      for (var i = 0; i < raw.length; i += 1) {
        var item = raw[i];
        if (typeof item === "string" && BAND_COLORS.indexOf(item) !== -1) {
          seen[item] = true;
        }
      }
    }
    var ordered = [];
    for (var j = 0; j < BAND_COLORS.length; j += 1) {
      if (seen[BAND_COLORS[j]]) {
        ordered.push(BAND_COLORS[j]);
      }
    }
    return ordered.length > 0 ? ordered : ["red"];
  }

  function hydrateTimerV2(parsed) {
    if (!parsed || typeof parsed !== "object") {
      return null;
    }
    if (typeof parsed.r !== "number" || !Array.isArray(parsed.i)) {
      return null;
    }

    var intervals = [];
    var singleRoundSeconds = 0;
    for (var i = 0; i < parsed.i.length; i += 1) {
      var raw = parsed.i[i] || {};
      var duration = Number(raw.d) || 0;
      singleRoundSeconds += duration;
      intervals.push({
        name:
          typeof raw.n === "string" && raw.n.length > 0
            ? raw.n
            : "Interval " + (i + 1),
        duration: duration,
        color: normalizeIntervalColor(raw.c),
        sound: typeof raw.s === "string" ? raw.s : undefined,
        exerciseId: typeof raw.e === "string" ? raw.e : undefined,
      });
    }

    var color = normalizeWorkoutColor(parsed.c);
    var result = {
      type: "timer",
      name: typeof parsed.n === "string" ? parsed.n : "",
      rounds: parsed.r,
      totalDurationSeconds: singleRoundSeconds * parsed.r,
      intervals: intervals,
      isAiGenerated: parsed.ai === 1 || parsed.ai === true ? true : undefined,
    };
    if (color !== undefined) {
      result.color = color;
    }
    return result;
  }

  function hydrateWorkoutV2(parsed) {
    if (!parsed || typeof parsed !== "object" || !Array.isArray(parsed.x)) {
      return null;
    }

    var exercises = [];
    var totalSets = 0;

    for (var i = 0; i < parsed.x.length; i += 1) {
      var rawEx = parsed.x[i];
      if (!rawEx || typeof rawEx !== "object") {
        continue;
      }
      var rawSets = Array.isArray(rawEx.s) ? rawEx.s : [];
      var sets = [];

      for (var j = 0; j < rawSets.length; j += 1) {
        var rawSet = rawSets[j];
        if (!rawSet || typeof rawSet !== "object") {
          continue;
        }
        var reps =
          typeof rawSet.r === "number" &&
          isFinite(rawSet.r) &&
          rawSet.r >= 0
            ? rawSet.r
            : 0;

        if (Array.isArray(rawSet.b)) {
          sets.push({
            reps: reps,
            weightLbs: 0,
            resistanceType: "band",
            bandColors: normalizeBandColors(rawSet.b),
          });
        } else {
          var weightLbs =
            typeof rawSet.w === "number" &&
            isFinite(rawSet.w) &&
            rawSet.w >= 0
              ? rawSet.w
              : 0;
          sets.push({
            reps: reps,
            weightLbs: weightLbs,
            resistanceType: "weight",
          });
        }
      }

      totalSets += sets.length;
      exercises.push({
        name:
          typeof rawEx.n === "string" && rawEx.n.trim().length > 0
            ? rawEx.n
            : "Exercise " + (i + 1),
        exerciseId: typeof rawEx.e === "string" ? rawEx.e : undefined,
        notes: typeof rawEx.nt === "string" ? rawEx.nt : undefined,
        sets: sets,
      });
    }

    var color = normalizeWorkoutColor(parsed.c);
    var result = {
      type: "workout",
      name: typeof parsed.n === "string" ? parsed.n : "",
      exerciseCount: exercises.length,
      totalSets: totalSets,
      exercises: exercises,
      isAiGenerated: parsed.ai === 1 || parsed.ai === true ? true : undefined,
    };
    if (color !== undefined) {
      result.color = color;
    }
    return result;
  }

  function hydrateRoutineV2(parsed) {
    if (!parsed || typeof parsed !== "object") {
      return null;
    }
    if (typeof parsed.n !== "string" || !Array.isArray(parsed.sl)) {
      return null;
    }

    var rawTimers = parsed.t === undefined ? [] : parsed.t;
    var rawLifting = parsed.l === undefined ? [] : parsed.l;
    if (!Array.isArray(rawTimers) || !Array.isArray(rawLifting)) {
      return null;
    }

    var bundledTimers = [];
    for (var i = 0; i < rawTimers.length; i += 1) {
      var hydratedTimer = hydrateTimerV2(rawTimers[i]);
      if (!hydratedTimer) {
        return null;
      }
      bundledTimers.push(hydratedTimer);
    }

    var bundledLiftingWorkouts = [];
    for (var j = 0; j < rawLifting.length; j += 1) {
      var hydratedWorkout = hydrateWorkoutV2(rawLifting[j]);
      if (!hydratedWorkout) {
        return null;
      }
      bundledLiftingWorkouts.push(hydratedWorkout);
    }

    var slots = [];
    for (var k = 0; k < parsed.sl.length; k += 1) {
      var rawSlot = parsed.sl[k];
      if (!Array.isArray(rawSlot) || rawSlot.length < 2) {
        continue;
      }
      var typeCode = rawSlot[0];
      var refIndex = rawSlot[1];
      if (
        typeof refIndex !== "number" ||
        Math.floor(refIndex) !== refIndex ||
        refIndex < 0
      ) {
        continue;
      }
      if (typeCode === 0 && refIndex < bundledTimers.length) {
        slots.push({
          workoutType: "timer",
          refIndex: refIndex,
          workout: bundledTimers[refIndex],
        });
      } else if (typeCode === 1 && refIndex < bundledLiftingWorkouts.length) {
        slots.push({
          workoutType: "lifting",
          refIndex: refIndex,
          workout: bundledLiftingWorkouts[refIndex],
        });
      }
    }

    return {
      type: "routine",
      name: parsed.n,
      workoutCount: slots.length,
      slots: slots,
      bundledTimers: bundledTimers,
      bundledLiftingWorkouts: bundledLiftingWorkouts,
    };
  }

  function decompressV2Fragment(rawFragment) {
    if (typeof rawFragment !== "string") {
      return null;
    }
    var trimmed = rawFragment.trim();
    if (trimmed.charAt(0) === "#") {
      trimmed = trimmed.slice(1);
    }
    if (trimmed.indexOf(VERSION_PREFIX) !== 0) {
      return null;
    }
    var encoded = trimmed.slice(VERSION_PREFIX.length);
    var bytes = decodeBase64UrlToBytes(encoded);
    if (!bytes || bytes.length === 0) {
      return null;
    }
    if (!fflate || typeof fflate.inflateSync !== "function") {
      return null;
    }
    try {
      var inflated = fflate.inflateSync(bytes);
      var jsonStr = fflate.strFromU8(inflated);
      return JSON.parse(jsonStr);
    } catch (_err) {
      return null;
    }
  }

  function decodeShareFragment(type, rawFragment) {
    var parsed = decompressV2Fragment(rawFragment);
    if (!parsed) {
      return null;
    }
    if (type === "timer") {
      return hydrateTimerV2(parsed);
    }
    if (type === "workout") {
      return hydrateWorkoutV2(parsed);
    }
    if (type === "routine") {
      return hydrateRoutineV2(parsed);
    }
    return null;
  }

  function lbsToKg(lbs) {
    if (typeof lbs !== "number" || !isFinite(lbs) || lbs <= 0) {
      return 0;
    }
    return Math.round(lbs * 0.45359237 * 10) / 10;
  }

  function formatDuration(totalSeconds) {
    var safe = Math.max(0, Math.floor(isFinite(totalSeconds) ? totalSeconds : 0));
    var hours = Math.floor(safe / 3600);
    var mins = Math.floor((safe % 3600) / 60);
    var secs = safe % 60;
    if (hours > 0) {
      var parts = [hours + "h"];
      if (mins > 0) parts.push(mins + "m");
      if (secs > 0) parts.push(secs + "s");
      return parts.join(" ");
    }
    if (mins > 0) {
      return secs > 0 ? mins + "m " + secs + "s" : mins + "m";
    }
    return secs + "s";
  }

  return {
    VERSION_PREFIX: VERSION_PREFIX,
    INTERVAL_COLORS: INTERVAL_COLORS,
    INTERVAL_COLOR_PALETTE: INTERVAL_COLOR_PALETTE,
    BAND_COLORS: BAND_COLORS,
    BAND_COLOR_HEX: BAND_COLOR_HEX,
    decodeShareFragment: decodeShareFragment,
    lbsToKg: lbsToKg,
    formatDuration: formatDuration,
  };
});
