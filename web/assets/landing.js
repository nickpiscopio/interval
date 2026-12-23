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

  function detectPlatform(userAgent) {
    return i18n.detectPlatform(userAgent);
  }

  function getBadgeOrder(platform) {
    return i18n.getBadgeOrder(platform);
  }

  function updateStoreBadges(lang, platform) {
    i18n.configureStoreBadges(lang, platform, "assets/badges/");
  }

  function initLanding() {
    if (typeof document === "undefined") return;

    var state = {
      lang: i18n.detectLanguage(),
      platform: detectPlatform(),
    };

    function syncLanguageAndBadges() {
      i18n.applyTranslations(state.lang, document);
      updateStoreBadges(state.lang, state.platform);

      var langBtns = document.querySelectorAll("[data-set-lang]");
      for (var i = 0; i < langBtns.length; i += 1) {
        var btnLang = langBtns[i].getAttribute("data-set-lang");
        var isCurrent = btnLang === state.lang;
        langBtns[i].classList.toggle("is-active", isCurrent);
        langBtns[i].setAttribute("aria-pressed", isCurrent ? "true" : "false");
      }
    }

    var langButtons = document.querySelectorAll("[data-set-lang]");
    for (var l = 0; l < langButtons.length; l += 1) {
      langButtons[l].addEventListener("click", function (ev) {
        var nextLang = ev.currentTarget.getAttribute("data-set-lang");
        if (nextLang && i18n.SUPPORTED_LANGUAGES.indexOf(nextLang) !== -1) {
          state.lang = nextLang;
          syncLanguageAndBadges();
        }
      });
    }

    syncLanguageAndBadges();
  }

  return {
    detectPlatform: detectPlatform,
    getBadgeOrder: getBadgeOrder,
    initLanding: initLanding,
  };
});
