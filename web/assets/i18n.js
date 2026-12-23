(function (root, factory) {
  if (typeof module === "object" && module.exports) {
    module.exports = factory();
  } else {
    root.IntervalI18n = factory();
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  var SUPPORTED_LANGUAGES = ["en", "es", "fr"];

  var TRANSLATIONS = {
    en: {
      "brand.name": "Interval",
      "brand.tagline": "HIIT Timers, Weight Lifting & Routines — 100% Offline",
      "brand.freePill": "Free!",
      "brand.offlinePill": "100% Offline",
      "brand.homeLink": "Explore Interval",

      "share.badge.timer": "Shared HIIT Timer",
      "share.badge.workout": "Shared Weight Lifting Workout",
      "share.badge.routine": "Shared Routine",
      "share.eyebrow": "Someone shared a workout with you",
      "share.untitledTimer": "Untitled HIIT Timer",
      "share.untitledWorkout": "Untitled Lifting Workout",
      "share.untitledRoutine": "Untitled Routine",
      "share.aiTag": "AI Crafted",

      "share.roundsSingular": "{{count}} round",
      "share.roundsPlural": "{{count}} rounds",
      "share.intervalsSingular": "{{count}} interval",
      "share.intervalsPlural": "{{count}} intervals",
      "share.exercisesSingular": "{{count}} exercise",
      "share.exercisesPlural": "{{count}} exercises",
      "share.setsSingular": "{{count}} set",
      "share.setsPlural": "{{count}} sets",
      "share.workoutsSingular": "{{count}} workout",
      "share.workoutsPlural": "{{count}} workouts",
      "share.repsLabel": "{{count}} reps",
      "share.bodyweight": "Bodyweight",
      "share.bandLabel": "Band",
      "share.circularHint": "Cycles in order from workout 1 back to the start",
      "share.typeTimer": "HIIT Timer",
      "share.typeLifting": "Weight Lifting",
      "share.unitToggleLabel": "Weight units",

      "share.ctaTitle": "Get Interval to train with this workout",
      "share.ctaSubtitle": "Free, private, and 100% offline — no account required.",
      "share.openInApp": "Already have Interval? Open it",
      "share.openInAppHint": "Opens directly in Interval and saves a copy to your library.",
      "share.desktopHint": "Viewing on desktop? Send this link to your phone to import it straight into Interval.",
      "share.privacyNote": "Your workout is decoded right in your browser — never sent to a server.",

      "share.errorTitle": "Hmm, this workout link looks incomplete",
      "share.errorBody": "Some messaging apps trim very long links. Ask your friend to share the link again, or download Interval to build your own workouts.",
      "share.missingTitle": "Ready to import a shared workout?",
      "share.missingBody": "This page previews workouts shared from the Interval app. Ask a friend for a Share Link or download Interval to get started.",

      "band.yellow": "Yellow",
      "band.orange": "Orange",
      "band.red": "Red",
      "band.green": "Green",
      "band.blue": "Blue",
      "band.purple": "Purple",
      "band.black": "Black",

      "store.appStoreAlt": "Download on the App Store",
      "store.googlePlayAlt": "Get it on Google Play",

      "notFound.pill": "Rest Interval — 404",
      "notFound.title": "Oops! That rep went out of bounds.",
      "notFound.body": "We couldn't find the page you're looking for. Catch your breath and head back to Interval.",
      "notFound.backHome": "Back to Interval",
      "notFound.ctaPrompt": "Or grab the app on iOS and Android:",
    },

    es: {
      "brand.name": "Interval",
      "brand.tagline": "Temporizadores HIIT, Pesas y Rutinas — 100% Sin Conexión",
      "brand.freePill": "¡Gratis!",
      "brand.offlinePill": "100% Sin Conexión",
      "brand.homeLink": "Explorar Interval",

      "share.badge.timer": "Temporizador HIIT Compartido",
      "share.badge.workout": "Entrenamiento de Pesas Compartido",
      "share.badge.routine": "Rutina Compartida",
      "share.eyebrow": "Alguien compartió un entrenamiento contigo",
      "share.untitledTimer": "Temporizador HIIT sin título",
      "share.untitledWorkout": "Entrenamiento de Pesas sin título",
      "share.untitledRoutine": "Rutina sin título",
      "share.aiTag": "Creado con IA",

      "share.roundsSingular": "{{count}} ronda",
      "share.roundsPlural": "{{count}} rondas",
      "share.intervalsSingular": "{{count}} intervalo",
      "share.intervalsPlural": "{{count}} intervalos",
      "share.exercisesSingular": "{{count}} ejercicio",
      "share.exercisesPlural": "{{count}} ejercicios",
      "share.setsSingular": "{{count}} serie",
      "share.setsPlural": "{{count}} series",
      "share.workoutsSingular": "{{count}} entrenamiento",
      "share.workoutsPlural": "{{count}} entrenamientos",
      "share.repsLabel": "{{count}} reps",
      "share.bodyweight": "Peso corporal",
      "share.bandLabel": "Banda",
      "share.circularHint": "Se repite en orden desde el entrenamiento 1 hasta volver al inicio",
      "share.typeTimer": "Temporizador HIIT",
      "share.typeLifting": "Pesas",
      "share.unitToggleLabel": "Unidades de peso",

      "share.ctaTitle": "Descarga Interval para entrenar con esta sesión",
      "share.ctaSubtitle": "Gratis, privado y 100% sin conexión — sin crear cuenta.",
      "share.openInApp": "¿Ya tienes Interval? Ábrelo",
      "share.openInAppHint": "Se abre directo en Interval y guarda una copia en tu biblioteca.",
      "share.desktopHint": "¿Lo ves en computadora? Envía este enlace a tu teléfono para importarlo directo en Interval.",
      "share.privacyNote": "Tu entrenamiento se decodifica en tu navegador — nunca se envía a un servidor.",

      "share.errorTitle": "Mmm, este enlace parece estar incompleto",
      "share.errorBody": "Algunas apps de mensajería recortan enlaces muy largos. Pídele a tu amigo que lo comparta de nuevo o descarga Interval para crear los tuyos.",
      "share.missingTitle": "¿Listo para importar un entrenamiento?",
      "share.missingBody": "Esta página muestra entrenamientos compartidos desde Interval. Pide un enlace a un amigo o descarga la app para empezar.",

      "band.yellow": "Amarilla",
      "band.orange": "Naranja",
      "band.red": "Roja",
      "band.green": "Verde",
      "band.blue": "Azul",
      "band.purple": "Morada",
      "band.black": "Negra",

      "store.appStoreAlt": "Consíguelo en el App Store",
      "store.googlePlayAlt": "Disponible en Google Play",

      "notFound.pill": "Descanso — 404",
      "notFound.title": "¡Ups! Esa repetición se salió de lugar.",
      "notFound.body": "No encontramos la página que buscas. Recupera el aliento y vuelve a Interval.",
      "notFound.backHome": "Volver a Interval",
      "notFound.ctaPrompt": "O descarga la app en iOS y Android:",
    },

    fr: {
      "brand.name": "Interval",
      "brand.tagline": "Minuteurs HIIT, Musculation et Routines — 100 % Hors Ligne",
      "brand.freePill": "Gratuit !",
      "brand.offlinePill": "100 % Hors Ligne",
      "brand.homeLink": "Découvrir Interval",

      "share.badge.timer": "Minuteur HIIT Partagé",
      "share.badge.workout": "Séance de Musculation Partagée",
      "share.badge.routine": "Routine Partagée",
      "share.eyebrow": "Quelqu'un a partagé une séance avec vous",
      "share.untitledTimer": "Minuteur HIIT sans titre",
      "share.untitledWorkout": "Séance de Musculation sans titre",
      "share.untitledRoutine": "Routine sans titre",
      "share.aiTag": "Créé par IA",

      "share.roundsSingular": "{{count}} tour",
      "share.roundsPlural": "{{count}} tours",
      "share.intervalsSingular": "{{count}} intervalle",
      "share.intervalsPlural": "{{count}} intervalles",
      "share.exercisesSingular": "{{count}} exercice",
      "share.exercisesPlural": "{{count}} exercices",
      "share.setsSingular": "{{count}} série",
      "share.setsPlural": "{{count}} séries",
      "share.workoutsSingular": "{{count}} séance",
      "share.workoutsPlural": "{{count}} séances",
      "share.repsLabel": "{{count}} réps",
      "share.bodyweight": "Poids du corps",
      "share.bandLabel": "Élastique",
      "share.circularHint": "S'enchaîne dans l'ordre de la séance 1 jusqu'au retour au début",
      "share.typeTimer": "Minuteur HIIT",
      "share.typeLifting": "Musculation",
      "share.unitToggleLabel": "Unités de poids",

      "share.ctaTitle": "Téléchargez Interval pour lancer cette séance",
      "share.ctaSubtitle": "Gratuit, privé et 100 % hors ligne — sans compte requis.",
      "share.openInApp": "Vous avez déjà Interval ? Ouvrir",
      "share.openInAppHint": "S'ouvre directement dans Interval et enregistre une copie.",
      "share.desktopHint": "Sur ordinateur ? Envoyez ce lien à votre téléphone pour l'importer directement dans Interval.",
      "share.privacyNote": "Votre séance est décodée localement dans votre navigateur — jamais envoyée à un serveur.",

      "share.errorTitle": "Oups, ce lien de séance semble incomplet",
      "share.errorBody": "Certaines messageries coupent les liens très longs. Demandez à votre ami de le partager à nouveau, ou téléchargez Interval pour créer vos propres séances.",
      "share.missingTitle": "Prêt à importer une séance partagée ?",
      "share.missingBody": "Cette page affiche les séances partagées depuis l'app Interval. Demandez un lien à un ami ou téléchargez Interval pour commencer.",

      "band.yellow": "Jaune",
      "band.orange": "Orange",
      "band.red": "Rouge",
      "band.green": "Verte",
      "band.blue": "Bleue",
      "band.purple": "Violette",
      "band.black": "Noire",

      "store.appStoreAlt": "Télécharger dans l'App Store",
      "store.googlePlayAlt": "Disponible sur Google Play",

      "notFound.pill": "Temps de Repos — 404",
      "notFound.title": "Oups ! Cette répétition est hors cadre.",
      "notFound.body": "Nous n'avons pas trouvé la page demandée. Reprenez votre souffle et revenez sur Interval.",
      "notFound.backHome": "Retour à Interval",
      "notFound.ctaPrompt": "Ou téléchargez l'app sur iOS et Android :",
    },
  };

  function detectLanguage(browserLanguages) {
    var list = [];
    if (Array.isArray(browserLanguages)) {
      list = browserLanguages;
    } else if (typeof browserLanguages === "string") {
      list = [browserLanguages];
    } else if (typeof navigator !== "undefined") {
      if (Array.isArray(navigator.languages) && navigator.languages.length > 0) {
        list = navigator.languages;
      } else if (navigator.language) {
        list = [navigator.language];
      }
    }

    for (var i = 0; i < list.length; i += 1) {
      var raw = String(list[i] || "").toLowerCase().trim();
      var code = raw.split("-")[0].split("_")[0];
      if (SUPPORTED_LANGUAGES.indexOf(code) !== -1) {
        return code;
      }
    }
    return "en";
  }

  function t(lang, key, params) {
    var safeLang =
      SUPPORTED_LANGUAGES.indexOf(lang) !== -1 ? lang : "en";
    var dict = TRANSLATIONS[safeLang] || TRANSLATIONS.en;
    var template =
      Object.prototype.hasOwnProperty.call(dict, key)
        ? dict[key]
        : TRANSLATIONS.en[key] || key;

    if (!params || typeof params !== "object") {
      return template;
    }

    return template.replace(/\{\{(\w+)\}\}/g, function (_match, name) {
      return params[name] !== undefined && params[name] !== null
        ? String(params[name])
        : "";
    });
  }

  function applyTranslations(lang, rootEl) {
    var container =
      rootEl || (typeof document !== "undefined" ? document : null);
    if (!container) return;

    if (typeof document !== "undefined" && document.documentElement) {
      document.documentElement.lang = lang;
    }

    var nodes = container.querySelectorAll("[data-i18n]");
    for (var i = 0; i < nodes.length; i += 1) {
      var el = nodes[i];
      var key = el.getAttribute("data-i18n");
      if (key) {
        el.textContent = t(lang, key);
      }
    }
  }

  return {
    SUPPORTED_LANGUAGES: SUPPORTED_LANGUAGES,
    TRANSLATIONS: TRANSLATIONS,
    detectLanguage: detectLanguage,
    t: t,
    applyTranslations: applyTranslations,
  };
});
