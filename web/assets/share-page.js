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


  var CARD_ICONS = {
    repeat:
      '<svg class="app-card-icon" data-icon="repeat" width="12" height="12" viewBox="0 0 512 512" fill="none" aria-hidden="true"><path d="M320 120l48 48-48 48" stroke="currentColor" stroke-width="32" stroke-linecap="round" stroke-linejoin="round"/><path d="M352 168H144a80.24 80.24 0 00-80 80v16M192 392l-48-48 48-48" stroke="currentColor" stroke-width="32" stroke-linecap="round" stroke-linejoin="round"/><path d="M160 344h208a80.24 80.24 0 0080-80v-16" stroke="currentColor" stroke-width="32" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    "time-outline":
      '<svg class="app-card-icon" data-icon="time-outline" width="12" height="12" viewBox="0 0 512 512" fill="none" aria-hidden="true"><path d="M256 64C150 64 64 150 64 256s86 192 192 192 192-86 192-192S362 64 256 64z" stroke="currentColor" stroke-width="32" stroke-miterlimit="10"/><path d="M256 128v144h96" stroke="currentColor" stroke-width="32" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    barbell:
      '<svg class="app-card-icon" data-icon="barbell" width="12" height="12" viewBox="0 0 512 512" fill="currentColor" aria-hidden="true"><path d="M467 176a29.94 29.94 0 00-25.32 14h-13.73a32 32 0 00-31.95-30h-16a32 32 0 00-32 32v40H164v-40a32 32 0 00-32-32h-16a32 32 0 00-31.95 30H70.32A30 30 0 0016 206v100a30 30 0 0054.32 16h13.73A32 32 0 00116 352h16a32 32 0 0032-32v-40h184v40a32 32 0 0032 32h16a32 32 0 0031.95-30h13.73A30 30 0 00496 306V206a30 30 0 00-29-30z"/></svg>',
    "calendar-outline":
      '<svg class="app-card-icon" data-icon="calendar-outline" width="12" height="12" viewBox="0 0 512 512" fill="none" aria-hidden="true"><rect x="48" y="80" width="416" height="384" rx="48" stroke="currentColor" stroke-width="32" stroke-linejoin="round"/><path d="M128 48v32M384 48v32M464 160H48" stroke="currentColor" stroke-width="32" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    sparkles:
      '<svg class="app-card-icon" data-icon="sparkles" width="12" height="12" viewBox="0 0 512 512" fill="currentColor" aria-hidden="true"><path d="M208 512a24.84 24.84 0 01-23.34-16l-39.84-103.6a16.06 16.06 0 00-9.19-9.19L32 343.34a25 25 0 010-46.68l103.6-39.84a16.06 16.06 0 009.19-9.19L184.66 144a25 25 0 0146.68 0l39.84 103.6a16.06 16.06 0 009.19 9.19l103.6 39.84a25 25 0 010 46.68l-103.6 39.84a16.06 16.06 0 00-9.19 9.19L231.34 496A24.84 24.84 0 01208 512zm216-304a16 16 0 01-15-10.39l-18.31-48.84a8 8 0 00-4.46-4.46L337.39 126a16 16 0 010-30l48.84-18.31a8 8 0 004.46-4.46L409 24.39a16 16 0 0130 0l18.31 48.84a8 8 0 004.46 4.46L510.61 96a16 16 0 010 30l-48.84 18.31a8 8 0 00-4.46 4.46L439 197.61A16 16 0 01424 208z"/></svg>',
    play:
      '<svg class="app-card-play-icon" data-icon="play" width="20" height="20" viewBox="0 0 512 512" fill="currentColor" aria-hidden="true"><path d="M133 440a35.37 35.37 0 01-17.5-4.67c-12-6.8-19.46-20-19.46-34.33V111c0-14.37 7.46-27.53 19.46-34.33a35.13 35.13 0 0135.77.45l247.85 148.36a36 36 0 010 61l-247.89 148.4A35.5 35.5 0 01133 440z"/></svg>',
  };

  function renderPlayButton(lang) {
    return (
      '<span class="app-card-play" role="img" aria-label="' +
      escapeHtml(i18n.t(lang, "card.playLabel")) +
      '">' +
      CARD_ICONS.play +
      "</span>"
    );
  }

  function renderGeneratedBadge(lang) {
    return (
      '<span class="app-card-badge app-card-badge-generated" role="img" aria-label="' +
      escapeHtml(i18n.t(lang, "card.generatedLabel")) +
      '">' +
      CARD_ICONS.sparkles +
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
    var durationLabel = codec.formatDuration(timer.totalDurationSeconds);
    var accentClass = timer.color ? " has-accent" : "";
    var accentStyle = timer.color
      ? ' style="--workout-accent-color:' + escapeHtml(timer.color) + '"'
      : "";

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

    var cardHtml =
      '<div class="app-card app-card-timer' +
      accentClass +
      '"' +
      accentStyle +
      ">" +
      '<div class="app-card-inner">' +
      '<div class="app-card-meta">' +
      '<h1 class="app-card-title">' +
      escapeHtml(title) +
      "</h1>" +
      '<div class="app-card-badges">' +
      (timer.isAiGenerated ? renderGeneratedBadge(lang) : "") +
      '<span class="app-card-badge app-card-badge-rounds">' +
      CARD_ICONS.repeat +
      "<span>" +
      escapeHtml(roundsLabel) +
      "</span>" +
      "</span>" +
      '<span class="app-card-badge app-card-badge-duration">' +
      CARD_ICONS["time-outline"] +
      "<span>" +
      escapeHtml(durationLabel) +
      "</span>" +
      "</span>" +
      "</div>" +
      "</div>" +
      renderPlayButton(lang) +
      "</div>" +
      "</div>";

    return (
      '<div class="share-card-hero">' +
      '<p class="share-eyebrow">' +
      escapeHtml(i18n.t(lang, "share.badge.timer")) +
      "</p>" +
      cardHtml +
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
    var accentClass = workout.color ? " has-accent" : "";
    var accentStyle = workout.color
      ? ' style="--workout-accent-color:' + escapeHtml(workout.color) + '"'
      : "";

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

    var cardHtml =
      '<div class="app-card app-card-lifting' +
      accentClass +
      '"' +
      accentStyle +
      ">" +
      '<div class="app-card-inner">' +
      '<div class="app-card-meta">' +
      '<h1 class="app-card-title">' +
      escapeHtml(title) +
      "</h1>" +
      '<div class="app-card-badges">' +
      (workout.isAiGenerated ? renderGeneratedBadge(lang) : "") +
      '<span class="app-card-badge app-card-badge-lifting">' +
      CARD_ICONS.barbell +
      "<span>" +
      escapeHtml(i18n.t(lang, "share.typeLifting")) +
      "</span>" +
      "</span>" +
      '<span class="app-card-badge">' +
      escapeHtml(exLabel) +
      "</span>" +
      '<span class="app-card-badge">' +
      escapeHtml(setsLabel) +
      "</span>" +
      "</div>" +
      "</div>" +
      renderPlayButton(lang) +
      "</div>" +
      "</div>";

    return (
      '<div class="share-card-hero">' +
      '<p class="share-eyebrow">' +
      escapeHtml(i18n.t(lang, "share.badge.workout")) +
      "</p>" +
      cardHtml +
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
    var firstSlot = routine.slots && routine.slots.length > 0 ? routine.slots[0] : null;
    var firstWorkout = firstSlot && firstSlot.workout ? firstSlot.workout : null;
    var nextUpName = firstWorkout
      ? firstWorkout.name ||
        i18n.t(
          lang,
          firstSlot.workoutType === "timer"
            ? "share.untitledTimer"
            : "share.untitledWorkout"
        )
      : "";
    var nextUpColor = firstWorkout && firstWorkout.color ? firstWorkout.color : "#1A6CCC";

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

    var nextUpHtml = nextUpName
      ? '<div class="app-card-next-up">' +
        '<span class="app-card-next-up-dot" style="--next-up-color:' +
        escapeHtml(nextUpColor) +
        '" aria-hidden="true"></span>' +
        '<span class="app-card-next-up-text">' +
        escapeHtml(i18n.t(lang, "card.nextUpPrefix", { name: nextUpName })) +
        "</span>" +
        "</div>"
      : "";

    var cardHtml =
      '<div class="app-card app-card-routine">' +
      '<div class="app-card-inner">' +
      '<div class="app-card-meta">' +
      '<h1 class="app-card-title">' +
      escapeHtml(title) +
      "</h1>" +
      nextUpHtml +
      '<div class="app-card-badges">' +
      '<span class="app-card-badge">' +
      CARD_ICONS.repeat +
      "<span>" +
      escapeHtml(workoutsLabel) +
      "</span>" +
      "</span>" +
      '<span class="app-card-badge">' +
      CARD_ICONS["calendar-outline"] +
      "<span>" +
      escapeHtml(i18n.t(lang, "card.neverPerformed")) +
      "</span>" +
      "</span>" +
      "</div>" +
      "</div>" +
      (firstSlot ? renderPlayButton(lang) : "") +
      "</div>" +
      "</div>";

    return (
      '<div class="share-card-hero">' +
      '<p class="share-eyebrow">' +
      escapeHtml(i18n.t(lang, "share.badge.routine")) +
      "</p>" +
      cardHtml +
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
