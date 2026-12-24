(function (root, factory) {
  if (typeof module === "object" && module.exports) {
    module.exports = factory(
      require("./codec.js"),
      require("./i18n.js")
    );
  } else {
    root.IntervalSharePage = factory(root.IntervalCodec, root.IntervalI18n);
    if (typeof document !== "undefined") {
      if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", function () {
          root.IntervalSharePage.initPage();
        });
      } else {
        root.IntervalSharePage.initPage();
      }
    }
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function (codec, i18n) {
  "use strict";

  function escapeHtml(value) {
    return String(value === undefined || value === null ? "" : value)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function detectPlatform(userAgent) {
    return i18n.detectPlatform(userAgent);
  }

  function extractPayloadFromSearch(search) {
    if (typeof search !== "string" || !search) {
      return "";
    }
    if (typeof URLSearchParams === "function") {
      try {
        var params = new URLSearchParams(search);
        var val = params.get("d");
        return typeof val === "string" ? val.trim() : "";
      } catch (_err) {
        // Fall through to manual parser
      }
    }
    var query = search.charAt(0) === "?" ? search.slice(1) : search;
    var pairs = query.split("&");
    for (var i = 0; i < pairs.length; i += 1) {
      var pair = pairs[i];
      if (!pair) continue;
      var eqIndex = pair.indexOf("=");
      var key = eqIndex === -1 ? pair : pair.slice(0, eqIndex);
      if (key === "d") {
        var rawValue = eqIndex === -1 ? "" : pair.slice(eqIndex + 1);
        try {
          return decodeURIComponent(rawValue.replace(/\+/g, " ")).trim();
        } catch (_decodeErr) {
          return rawValue.trim();
        }
      }
    }
    return "";
  }

  function buildOpenInAppHref(shareType, rawPayload) {
    var cleanType =
      shareType === "timer" || shareType === "workout" || shareType === "routine"
        ? shareType
        : "timer";
    var payload = typeof rawPayload === "string" ? rawPayload.trim() : "";
    if (!payload) {
      return "interval://" + cleanType;
    }
    return "interval://" + cleanType + "?d=" + encodeURIComponent(payload);
  }

  function pluralLabel(lang, count, singularKey, pluralKey) {
    return i18n.t(lang, count === 1 ? singularKey : pluralKey, { count: count });
  }

  function renderBandSummary(bandColors, lang) {
    var colors = Array.isArray(bandColors) && bandColors.length > 0 ? bandColors : ["red"];
    var parts = [];
    for (var i = 0; i < colors.length; i += 1) {
      var colorKey = colors[i];
      var hex = codec.BAND_COLOR_HEX[colorKey] || "#EF4444";
      var label = i18n.t(lang, "band." + colorKey);
      parts.push(
        '<span class="band-dot" style="background:' +
          escapeHtml(hex) +
          '" aria-hidden="true"></span>' +
          escapeHtml(label)
      );
    }
    return parts.join(" + ") + " " + escapeHtml(i18n.t(lang, "share.bandLabel"));
  }

  function renderSetChip(set, lang, unit) {
    var repsText = escapeHtml(i18n.t(lang, "share.repsLabel", { count: set.reps }));
    if (set.resistanceType === "band") {
      return (
        '<span class="set-chip">' +
        repsText +
        " · " +
        renderBandSummary(set.bandColors, lang) +
        "</span>"
      );
    }
    if (!set.weightLbs || set.weightLbs <= 0) {
      return (
        '<span class="set-chip">' +
        repsText +
        " · " +
        escapeHtml(i18n.t(lang, "share.bodyweight")) +
        "</span>"
      );
    }
    var weightText =
      unit === "kg"
        ? codec.lbsToKg(set.weightLbs) + " kg"
        : set.weightLbs + " lbs";
    return (
      '<span class="set-chip">' +
      repsText +
      " @ " +
      escapeHtml(weightText) +
      "</span>"
    );
  }

  function renderTimerPreview(timer, lang) {
    var title = timer.name || i18n.t(lang, "share.untitledTimer");
    var roundsLabel = pluralLabel(
      lang,
      timer.rounds,
      "share.roundsSingular",
      "share.roundsPlural"
    );
    var intervalsLabel = pluralLabel(
      lang,
      timer.intervals.length,
      "share.intervalsSingular",
      "share.intervalsPlural"
    );
    var durationLabel = codec.formatDuration(timer.totalDurationSeconds);

    var itemsHtml = "";
    for (var i = 0; i < timer.intervals.length; i += 1) {
      var item = timer.intervals[i];
      itemsHtml +=
        '<li class="interval-item" style="--interval-color:' +
        escapeHtml(item.color) +
        '">' +
        '<div class="interval-main">' +
        '<span class="interval-dot" aria-hidden="true"></span>' +
        '<span class="interval-name">' +
        escapeHtml(item.name) +
        "</span>" +
        "</div>" +
        '<span class="interval-duration">' +
        escapeHtml(codec.formatDuration(item.duration)) +
        "</span>" +
        "</li>";
    }

    return (
      '<div class="share-card-hero">' +
      '<p class="share-eyebrow">' +
      escapeHtml(i18n.t(lang, "share.badge.timer")) +
      "</p>" +
      '<div class="share-title-row">' +
      '<h1 class="share-title">' +
      escapeHtml(title) +
      "</h1>" +
      "</div>" +
      '<div class="share-stats">' +
      '<span class="stat-chip">🔁 ' +
      escapeHtml(roundsLabel) +
      "</span>" +
      '<span class="stat-chip">⏱ ' +
      escapeHtml(durationLabel) +
      "</span>" +
      '<span class="stat-chip">⚡ ' +
      escapeHtml(intervalsLabel) +
      "</span>" +
      "</div>" +
      "</div>" +
      '<div class="share-card-body">' +
      '<ul class="interval-list">' +
      itemsHtml +
      "</ul>" +
      "</div>"
    );
  }

  function renderWorkoutPreview(workout, lang, unit) {
    var title = workout.name || i18n.t(lang, "share.untitledWorkout");
    var exLabel = pluralLabel(
      lang,
      workout.exerciseCount,
      "share.exercisesSingular",
      "share.exercisesPlural"
    );
    var setsLabel = pluralLabel(
      lang,
      workout.totalSets,
      "share.setsSingular",
      "share.setsPlural"
    );

    var exercisesHtml = "";
    for (var i = 0; i < workout.exercises.length; i += 1) {
      var ex = workout.exercises[i];
      var setCountLabel = pluralLabel(
        lang,
        ex.sets.length,
        "share.setsSingular",
        "share.setsPlural"
      );
      var setChipsHtml = "";
      for (var j = 0; j < ex.sets.length; j += 1) {
        setChipsHtml += renderSetChip(ex.sets[j], lang, unit);
      }
      exercisesHtml +=
        '<li class="exercise-card">' +
        '<div class="exercise-header">' +
        '<h2 class="exercise-name">' +
        escapeHtml(ex.name) +
        "</h2>" +
        '<span class="exercise-set-count">' +
        escapeHtml(setCountLabel) +
        "</span>" +
        "</div>" +
        (ex.notes
          ? '<p class="exercise-notes">' + escapeHtml(ex.notes) + "</p>"
          : "") +
        '<div class="set-chips">' +
        setChipsHtml +
        "</div>" +
        "</li>";
    }

    return (
      '<div class="share-card-hero">' +
      '<p class="share-eyebrow">' +
      escapeHtml(i18n.t(lang, "share.badge.workout")) +
      "</p>" +
      '<div class="share-title-row">' +
      '<h1 class="share-title">' +
      escapeHtml(title) +
      "</h1>" +
      "</div>" +
      '<div class="share-stats">' +
      '<span class="stat-chip">🏋️ ' +
      escapeHtml(exLabel) +
      "</span>" +
      '<span class="stat-chip">📋 ' +
      escapeHtml(setsLabel) +
      "</span>" +
      "</div>" +
      "</div>" +
      '<div class="share-card-body">' +
      '<div class="preview-toolbar">' +
      '<span class="preview-hint">' +
      escapeHtml(i18n.t(lang, "share.unitToggleLabel")) +
      "</span>" +
      '<div class="unit-toggle" role="group" aria-label="' +
      escapeHtml(i18n.t(lang, "share.unitToggleLabel")) +
      '">' +
      '<button type="button" class="unit-toggle-btn' +
      (unit === "lbs" ? " is-active" : "") +
      '" data-unit="lbs" aria-pressed="' +
      (unit === "lbs" ? "true" : "false") +
      '">lbs</button>' +
      '<button type="button" class="unit-toggle-btn' +
      (unit === "kg" ? " is-active" : "") +
      '" data-unit="kg" aria-pressed="' +
      (unit === "kg" ? "true" : "false") +
      '">kg</button>' +
      "</div>" +
      "</div>" +
      '<ul class="exercise-list">' +
      exercisesHtml +
      "</ul>" +
      "</div>"
    );
  }

  function renderRoutinePreview(routine, lang) {
    var title = routine.name || i18n.t(lang, "share.untitledRoutine");
    var workoutsLabel = pluralLabel(
      lang,
      routine.workoutCount,
      "share.workoutsSingular",
      "share.workoutsPlural"
    );

    var slotsHtml = "";
    for (var i = 0; i < routine.slots.length; i += 1) {
      var slot = routine.slots[i];
      var isTimer = slot.workoutType === "timer";
      var workout = slot.workout || {};
      var slotTitle =
        workout.name ||
        i18n.t(
          lang,
          isTimer ? "share.untitledTimer" : "share.untitledWorkout"
        );
      var meta = isTimer
        ? pluralLabel(
            lang,
            workout.rounds || 0,
            "share.roundsSingular",
            "share.roundsPlural"
          ) +
          " · " +
          codec.formatDuration(workout.totalDurationSeconds || 0)
        : pluralLabel(
            lang,
            workout.exerciseCount || 0,
            "share.exercisesSingular",
            "share.exercisesPlural"
          ) +
          " · " +
          pluralLabel(
            lang,
            workout.totalSets || 0,
            "share.setsSingular",
            "share.setsPlural"
          );

      slotsHtml +=
        '<li class="routine-slot">' +
        '<span class="routine-order-badge">' +
        (i + 1) +
        "</span>" +
        '<div class="routine-slot-body">' +
        '<p class="routine-slot-name">' +
        escapeHtml(slotTitle) +
        "</p>" +
        '<p class="routine-slot-meta">' +
        escapeHtml(meta) +
        "</p>" +
        "</div>" +
        '<span class="type-badge ' +
        (isTimer ? "type-badge-timer" : "type-badge-lifting") +
        '">' +
        escapeHtml(
          i18n.t(lang, isTimer ? "share.typeTimer" : "share.typeLifting")
        ) +
        "</span>" +
        "</li>";
    }

    return (
      '<div class="share-card-hero">' +
      '<p class="share-eyebrow">' +
      escapeHtml(i18n.t(lang, "share.badge.routine")) +
      "</p>" +
      '<div class="share-title-row">' +
      '<h1 class="share-title">' +
      escapeHtml(title) +
      "</h1>" +
      "</div>" +
      '<div class="share-stats">' +
      '<span class="stat-chip">🔄 ' +
      escapeHtml(workoutsLabel) +
      "</span>" +
      "</div>" +
      "</div>" +
      '<div class="share-card-body">' +
      '<p class="preview-hint" style="margin-bottom:14px">' +
      escapeHtml(i18n.t(lang, "share.circularHint")) +
      "</p>" +
      '<ol class="routine-list">' +
      slotsHtml +
      "</ol>" +
      "</div>"
    );
  }

  function renderEmptyOrError(shareType, lang, hasPayload) {
    var badgeKey = "share.badge." + (shareType || "timer");
    var titleKey = hasPayload ? "share.errorTitle" : "share.missingTitle";
    var bodyKey = hasPayload ? "share.errorBody" : "share.missingBody";
    var icon = hasPayload ? "🧩" : "✨";

    return (
      '<div class="share-card-hero">' +
      '<p class="share-eyebrow">' +
      escapeHtml(i18n.t(lang, badgeKey)) +
      "</p>" +
      '<h1 class="share-title">' +
      escapeHtml(i18n.t(lang, titleKey)) +
      "</h1>" +
      "</div>" +
      '<div class="share-card-body">' +
      '<div class="empty-state">' +
      '<span class="empty-state-icon" aria-hidden="true">' +
      icon +
      "</span>" +
      '<p class="empty-state-body">' +
      escapeHtml(i18n.t(lang, bodyKey)) +
      "</p>" +
      "</div>" +
      "</div>"
    );
  }

  function renderPreviewHtml(shareType, decoded, options) {
    var opts = options || {};
    var lang = opts.lang || "en";
    var unit = opts.unit === "kg" ? "kg" : "lbs";
    var hasPayload = Boolean(opts.hasPayload);

    if (!decoded) {
      return renderEmptyOrError(shareType, lang, hasPayload);
    }
    if (shareType === "timer") {
      return renderTimerPreview(decoded, lang);
    }
    if (shareType === "workout") {
      return renderWorkoutPreview(decoded, lang, unit);
    }
    if (shareType === "routine") {
      return renderRoutinePreview(decoded, lang);
    }
    return renderEmptyOrError(shareType, lang, hasPayload);
  }

  function configureStoreBadges(lang, platform, assetPrefix) {
    i18n.configureStoreBadges(lang, platform, assetPrefix || "../assets/badges/");
  }

  function initPage() {
    if (typeof document === "undefined") return;
    var body = document.body;
    if (!body) return;

    var lang = i18n.detectLanguage();
    var platform = detectPlatform();
    i18n.applyTranslations(lang, document);

    var assetPrefix = body.getAttribute("data-badges-prefix") || "../assets/badges/";
    configureStoreBadges(lang, platform, assetPrefix);

    var shareType = body.getAttribute("data-share-type");
    var previewEl = document.getElementById("share-preview");
    if (!shareType || !previewEl) {
      return;
    }

    var currentUnit = "lbs";

    function renderFromSearch() {
      var search =
        typeof window !== "undefined" && window.location
          ? window.location.search || ""
          : "";
      var payload = extractPayloadFromSearch(search);
      var hasPayload = payload.length > 0;
      var decoded = hasPayload
        ? codec.decodeSharePayload(shareType, payload)
        : null;

      previewEl.innerHTML = renderPreviewHtml(shareType, decoded, {
        lang: lang,
        unit: currentUnit,
        hasPayload: hasPayload,
      });

      var openBtn = document.getElementById("open-in-app-btn");
      if (openBtn) {
        openBtn.setAttribute(
          "href",
          buildOpenInAppHref(shareType, decoded ? payload : "")
        );
      }

      var openWrap = document.getElementById("open-app-wrap");
      if (openWrap) {
        openWrap.hidden = !decoded;
      }

      var toggleButtons = previewEl.querySelectorAll(".unit-toggle-btn");
      for (var i = 0; i < toggleButtons.length; i += 1) {
        toggleButtons[i].addEventListener("click", function (event) {
          var nextUnit = event.currentTarget.getAttribute("data-unit");
          if (nextUnit === "lbs" || nextUnit === "kg") {
            currentUnit = nextUnit;
            renderFromSearch();
          }
        });
      }
    }

    renderFromSearch();
  }

  return {
    escapeHtml: escapeHtml,
    detectPlatform: detectPlatform,
    buildOpenInAppHref: buildOpenInAppHref,
    renderPreviewHtml: renderPreviewHtml,
    configureStoreBadges: configureStoreBadges,
    initPage: initPage,
  };
});
