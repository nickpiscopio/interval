(function (root, factory) {
  if (typeof module === "object" && module.exports) {
    module.exports = factory(require("./i18n.js"));
  } else {
    root.IntervalLanding = factory(root.IntervalI18n);
    if (typeof document !== "undefined") {
      if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", function () {
          root.IntervalLanding.initLanding();
        });
      } else {
        root.IntervalLanding.initLanding();
      }
    }
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function (i18n) {
  "use strict";

  var EDITOR_COLORS = [
    "#1ACC6C",
    "#3B82F6",
    "#F97316",
    "#EF4444",
    "#8338EC",
    "#EAB308",
    "#06B6D4",
  ];

  var LIVE_TIMER_STEPS = [
    { index: 0, time: "0:30", color: "#EAB308", labelKey: "mockup.liveTimer.phase1" },
    { index: 1, time: "0:40", color: "#1ACC6C", labelKey: "mockup.liveTimer.phase2" },
    { index: 2, time: "0:20", color: "#3B82F6", labelKey: "mockup.liveTimer.phase3" },
    { index: 3, time: "0:45", color: "#F97316", labelKey: "mockup.liveTimer.phase4" },
  ];

  var MEDAL_ITEMS = [
    { id: "m1", titleKey: "mockup.medals.m1", descKey: "mockup.medals.m1Desc" },
    { id: "m2", titleKey: "mockup.medals.m2", descKey: "mockup.medals.m2Desc" },
    { id: "m3", titleKey: "mockup.medals.m3", descKey: "mockup.medals.m3Desc" },
    { id: "m4", titleKey: "mockup.medals.m4", descKey: "mockup.medals.m4Desc" },
    { id: "m5", titleKey: "mockup.medals.m5", descKey: "mockup.medals.m5Desc" },
    { id: "m6", titleKey: "mockup.medals.m6", descKey: "mockup.medals.m6Desc" },
  ];

  function detectPlatform(userAgent) {
    var ua =
      typeof userAgent === "string"
        ? userAgent
        : typeof navigator !== "undefined" && navigator.userAgent
        ? navigator.userAgent
        : "";
    if (/android/i.test(ua)) {
      return "android";
    }
    if (/iPad|iPhone|iPod/i.test(ua)) {
      return "ios";
    }
    if (
      typeof navigator !== "undefined" &&
      navigator.platform === "MacIntel" &&
      navigator.maxTouchPoints > 1
    ) {
      return "ios";
    }
    return "desktop";
  }

  function getBadgeOrder(platform) {
    return platform === "android" ? ["android", "ios"] : ["ios", "android"];
  }

  function getLiveTimerStep(index) {
    var safeIndex =
      ((Number(index) || 0) % LIVE_TIMER_STEPS.length + LIVE_TIMER_STEPS.length) %
      LIVE_TIMER_STEPS.length;
    return LIVE_TIMER_STEPS[safeIndex];
  }

  function getMedalItem(id) {
    for (var i = 0; i < MEDAL_ITEMS.length; i += 1) {
      if (MEDAL_ITEMS[i].id === id) {
        return MEDAL_ITEMS[i];
      }
    }
    return MEDAL_ITEMS[0];
  }

  function updateStoreBadges(lang, platform) {
    var groups = document.querySelectorAll("[data-store-badges]");
    var order = getBadgeOrder(platform);
    for (var g = 0; g < groups.length; g += 1) {
      var container = groups[g];
      var iosLink = container.querySelector('[data-badge-platform="ios"]');
      var androidLink = container.querySelector('[data-badge-platform="android"]');
      var iosImg = iosLink ? iosLink.querySelector("img") : null;
      var androidImg = androidLink ? androidLink.querySelector("img") : null;

      if (iosImg) {
        iosImg.src = "assets/badges/app-store-" + lang + ".svg";
        iosImg.alt = i18n.t(lang, "store.appStoreAlt");
      }
      if (androidImg) {
        androidImg.src = "assets/badges/google-play-" + lang + ".svg";
        androidImg.alt = i18n.t(lang, "store.googlePlayAlt");
      }

      if (iosLink && androidLink) {
        iosLink.classList.toggle("is-primary", platform === "ios");
        androidLink.classList.toggle("is-primary", platform === "android");
        if (order[0] === "android") {
          container.insertBefore(androidLink, iosLink);
        } else {
          container.insertBefore(iosLink, androidLink);
        }
      }
    }
  }

  function initLanding() {
    if (typeof document === "undefined") return;

    var state = {
      lang: i18n.detectLanguage(),
      platform: detectPlatform(),
      liveStep: 1,
      medalId: "m2",
      deloadApplied: false,
      routineSlot: 0,
    };

    function syncDynamicText() {
      i18n.applyTranslations(state.lang, document);
      updateStoreBadges(state.lang, state.platform);

      // Update language switcher active pill
      var langBtns = document.querySelectorAll("[data-set-lang]");
      for (var i = 0; i < langBtns.length; i += 1) {
        var btnLang = langBtns[i].getAttribute("data-set-lang");
        var isCurrent = btnLang === state.lang;
        langBtns[i].classList.toggle("is-active", isCurrent);
        langBtns[i].setAttribute("aria-pressed", isCurrent ? "true" : "false");
      }

      // Sync Live Timer active label
      var step = getLiveTimerStep(state.liveStep);
      var phaseEl = document.getElementById("live-timer-phase");
      if (phaseEl) {
        phaseEl.textContent = i18n.t(state.lang, step.labelKey);
      }

      // Sync Medal active detail
      var medal = getMedalItem(state.medalId);
      var medalTitleEl = document.getElementById("medal-detail-title");
      var medalDescEl = document.getElementById("medal-detail-desc");
      if (medalTitleEl) medalTitleEl.textContent = i18n.t(state.lang, medal.titleKey);
      if (medalDescEl) medalDescEl.textContent = i18n.t(state.lang, medal.descKey);

      // Sync Deload CTA button
      var deloadBtn = document.getElementById("deload-cta-btn");
      if (deloadBtn) {
        deloadBtn.textContent = i18n.t(
          state.lang,
          state.deloadApplied ? "mockup.deloads.applied" : "mockup.deloads.cta"
        );
      }
    }

    // 0. Language switcher
    var langButtons = document.querySelectorAll("[data-set-lang]");
    for (var l = 0; l < langButtons.length; l += 1) {
      langButtons[l].addEventListener("click", function (ev) {
        var nextLang = ev.currentTarget.getAttribute("data-set-lang");
        if (nextLang && i18n.SUPPORTED_LANGUAGES.indexOf(nextLang) !== -1) {
          state.lang = nextLang;
          syncDynamicText();
        }
      });
    }

    // 1. Workouts list filter tabs
    var workoutTabs = document.querySelectorAll("[data-workout-filter]");
    var workoutCards = document.querySelectorAll("[data-workout-kind]");
    for (var w = 0; w < workoutTabs.length; w += 1) {
      workoutTabs[w].addEventListener("click", function (ev) {
        var filter = ev.currentTarget.getAttribute("data-workout-filter");
        for (var j = 0; j < workoutTabs.length; j += 1) {
          workoutTabs[j].classList.toggle("is-active", workoutTabs[j] === ev.currentTarget);
        }
        for (var k = 0; k < workoutCards.length; k += 1) {
          var kind = workoutCards[k].getAttribute("data-workout-kind");
          workoutCards[k].hidden = filter !== "all" && kind !== filter;
        }
      });
    }

    // 2. Interval Editor 7 bold color dots
    var colorDots = document.querySelectorAll("[data-editor-color]");
    var activeEditorCard = document.getElementById("editor-active-card");
    for (var c = 0; c < colorDots.length; c += 1) {
      colorDots[c].addEventListener("click", function (ev) {
        var color = ev.currentTarget.getAttribute("data-editor-color");
        for (var j = 0; j < colorDots.length; j += 1) {
          colorDots[j].classList.toggle("is-selected", colorDots[j] === ev.currentTarget);
        }
        if (activeEditorCard && color) {
          activeEditorCard.style.setProperty("--phase-color", color);
        }
      });
    }

    // 3. Live HIIT Timer tap-to-jump timeline bars
    var timerBars = document.querySelectorAll("[data-timer-step]");
    var timerRing = document.getElementById("live-timer-ring");
    var timerClock = document.getElementById("live-timer-clock");
    var timerNextBtn = document.getElementById("live-timer-next");

    function applyTimerStep(stepIndex) {
      var step = getLiveTimerStep(stepIndex);
      state.liveStep = step.index;
      if (timerRing) {
        timerRing.style.setProperty("--live-color", step.color);
      }
      if (timerClock) {
        timerClock.textContent = step.time;
      }
      for (var j = 0; j < timerBars.length; j += 1) {
        var idx = Number(timerBars[j].getAttribute("data-timer-step"));
        timerBars[j].classList.toggle("is-active", idx === step.index);
      }
      syncDynamicText();
    }

    for (var tIdx = 0; tIdx < timerBars.length; tIdx += 1) {
      timerBars[tIdx].addEventListener("click", function (ev) {
        applyTimerStep(Number(ev.currentTarget.getAttribute("data-timer-step")));
      });
    }
    if (timerNextBtn) {
      timerNextBtn.addEventListener("click", function () {
        applyTimerStep(state.liveStep + 1);
      });
    }

    // 5. 66 Shiny Medals tap-to-inspect
    var medalTiles = document.querySelectorAll("[data-medal-id]");
    for (var m = 0; m < medalTiles.length; m += 1) {
      medalTiles[m].addEventListener("click", function (ev) {
        state.medalId = ev.currentTarget.getAttribute("data-medal-id") || "m1";
        for (var j = 0; j < medalTiles.length; j += 1) {
          medalTiles[j].classList.toggle("is-selected", medalTiles[j] === ev.currentTarget);
        }
        syncDynamicText();
      });
    }

    // 6. Circular Routines tap-to-cycle active slot
    var routineSlots = document.querySelectorAll("[data-routine-slot]");
    for (var r = 0; r < routineSlots.length; r += 1) {
      routineSlots[r].addEventListener("click", function (ev) {
        var nextIdx = Number(ev.currentTarget.getAttribute("data-routine-slot"));
        state.routineSlot = nextIdx;
        for (var j = 0; j < routineSlots.length; j += 1) {
          var isNext = j === nextIdx;
          routineSlots[j].classList.toggle("is-next", isNext);
          var badge = routineSlots[j].querySelector(".routine-next-tag");
          if (badge) {
            badge.hidden = !isNext;
          }
        }
      });
    }

    // 8. Smart Deload toggle
    var deloadBtn = document.getElementById("deload-cta-btn");
    if (deloadBtn) {
      deloadBtn.addEventListener("click", function () {
        state.deloadApplied = !state.deloadApplied;
        deloadBtn.classList.toggle("is-applied", state.deloadApplied);
        syncDynamicText();
      });
    }

    // Carousel navigation
    var track = document.getElementById("showcase-track");
    var prevBtn = document.getElementById("carousel-prev");
    var nextBtn = document.getElementById("carousel-next");
    var dots = document.querySelectorAll("[data-slide-dot]");
    var slides = document.querySelectorAll(".mockup-slide");

    function scrollToSlide(index) {
      if (!track || !slides.length) return;
      var clamped = Math.max(0, Math.min(slides.length - 1, index));
      var target = slides[clamped];
      if (target && typeof track.scrollTo === "function") {
        track.scrollTo({ left: target.offsetLeft - 16, behavior: "smooth" });
      }
      for (var i = 0; i < dots.length; i += 1) {
        dots[i].classList.toggle("is-active", i === clamped);
      }
    }

    function getActiveSlideIndex() {
      if (!track || !slides.length) return 0;
      var center = track.scrollLeft + track.clientWidth / 2;
      var bestIdx = 0;
      var bestDist = Infinity;
      for (var i = 0; i < slides.length; i += 1) {
        var slideCenter = slides[i].offsetLeft + slides[i].offsetWidth / 2;
        var dist = Math.abs(slideCenter - center);
        if (dist < bestDist) {
          bestDist = dist;
          bestIdx = i;
        }
      }
      return bestIdx;
    }

    if (prevBtn) {
      prevBtn.addEventListener("click", function () {
        scrollToSlide(getActiveSlideIndex() - 1);
      });
    }
    if (nextBtn) {
      nextBtn.addEventListener("click", function () {
        scrollToSlide(getActiveSlideIndex() + 1);
      });
    }
    for (var d = 0; d < dots.length; d += 1) {
      dots[d].addEventListener("click", function (ev) {
        scrollToSlide(Number(ev.currentTarget.getAttribute("data-slide-dot")));
      });
    }
    if (track) {
      track.addEventListener(
        "scroll",
        function () {
          var active = getActiveSlideIndex();
          for (var i = 0; i < dots.length; i += 1) {
            dots[i].classList.toggle("is-active", i === active);
          }
        },
        { passive: true }
      );
    }

    syncDynamicText();
  }

  return {
    EDITOR_COLORS: EDITOR_COLORS,
    LIVE_TIMER_STEPS: LIVE_TIMER_STEPS,
    MEDAL_ITEMS: MEDAL_ITEMS,
    detectPlatform: detectPlatform,
    getBadgeOrder: getBadgeOrder,
    getLiveTimerStep: getLiveTimerStep,
    getMedalItem: getMedalItem,
    initLanding: initLanding,
  };
});
