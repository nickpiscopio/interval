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
      "brand.tagline": "HIIT Timers, Weight Lifting & Routines (100% Offline)",
      "brand.freePill": "Free!",
      "brand.offlinePill": "100% Offline",

      "share.badge.timer": "Shared HIIT Timer",
      "share.badge.workout": "Shared Weight Lifting Workout",
      "share.badge.routine": "Shared Routine",
      "share.eyebrow": "Someone shared a workout with you",
      "share.untitledTimer": "Untitled HIIT Timer",
      "share.untitledWorkout": "Untitled Lifting Workout",
      "share.untitledRoutine": "Untitled Routine",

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
      "share.ctaSubtitle": "Free, private, and 100% offline, with no account required.",
      "share.openInApp": "Already have Interval? Open it",
      "share.openInAppHint": "Opens directly in Interval and saves a copy to your library.",
      "share.desktopHint": "Viewing on desktop? Send this link to your phone to import it straight into Interval.",
      "share.privacyNote": "Your workout is decoded right in your browser, with no account required and no workouts stored on any server.",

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

      "notFound.pill": "Rest Interval: 404",
      "notFound.title": "Oops! That rep went out of bounds.",
      "notFound.body": "We couldn't find the page you're looking for. Catch your breath and head back to Interval.",
      "notFound.backHome": "Back to Interval",
      "notFound.ctaPrompt": "Or grab the app on iOS and Android:",

      "landing.heroTagline": "HIIT Timer & Lifting",
      "landing.heroLead": "Build colorful HIIT Timers, log every lift and PR, cycle circular Routines, and train 100% offline, completely free.",
      "landing.pillPrivacy": "No Account Needed",
      "landing.navLabel": "Primary navigation",
      "landing.langLabel": "Language",
      "landing.featureGridLabel": "Interval features",
      "landing.showcaseEyebrow": "What's Inside",
      "landing.showcaseTitle": "Everything you need to train smarter",
      "landing.showcaseSubtitle": "HIIT Timers, Weight Lifting Workouts, Routines, and a built-in workout generator, all 100% offline.",
      "landing.footerCtaTitle": "Ready to train on your terms?",
      "landing.footerCtaSubtitle": "Free forever and 100% offline on iOS & Android.",
      "landing.footerPrivacy": "Interval: Built for athletes who just want to press start.",
      "landing.productHuntLabel": "Find us on Product Hunt",
      "landing.productHuntAriaLabel": "View Interval on Product Hunt",
      "landing.linkedinLabel": "Follow us on LinkedIn",
      "landing.linkedinAriaLabel": "Follow Interval on LinkedIn",

      "feature.timers.title": "Colorful HIIT Timers",
      "feature.timers.desc": "Build crisp Timers with 7 bold Interval colors, Interval Sounds, a tap-to-jump Interval Timeline, and hands-free Voice Control.",
      "feature.lifting.title": "Weight Lifting & Bands",
      "feature.lifting.desc": "Log Weight Lifting Workouts with sets, reps, lbs or kg, and stacked resistance bands via per-set Fitness Band Tracking.",
      "feature.routines.title": "Circular Routines",
      "feature.routines.desc": "Mix HIIT Timers and Weight Lifting Workouts into a self-rotating Routine in Circular Routine Order that always queues what's next.",
      "feature.workout-generator.title": "Offline Workout Generator",
      "feature.workout-generator.desc": "Generate custom HIIT Timers and Weight Lifting Workouts right on your device, with no internet, subscription, or account required.",
      "feature.exercises.title": "109 Moves + PT Guides",
      "feature.exercises.desc": "Explore a 109-move Exercise Library with Physical Therapy / Corrective Exercise form cues, mobility guides, and Body Part Focus filters.",
      "feature.deloads.title": "Smart Deloads",
      "feature.deloads.desc": "Spot staleness early with Deload & Comeback Progression: scale weights down for recovery weeks and climb back stronger.",
      "feature.analytics-medals.title": "Estimated 1RM, PRs & 66 Medals",
      "feature.analytics-medals.desc": "Track Estimated 1RM strength trends, volume charts, and PRs alongside 66 Achievement Medals that celebrate consistency.",
      "feature.body-fat.title": "Body Fat % & Weight Tracking",
      "feature.body-fat.desc": "Log offline Body Fat Percentage Estimate via the U.S. Navy Circumference Method alongside Body Weight trend charts.",
      "card.nextUpPrefix": "Next: {{name}}",
      "card.neverPerformed": "Not started yet",
      "card.generatedLabel": "Generated Workout",
      "card.playLabel": "Play",
      "showcase.timer.title": "Morning Tabata",
      "showcase.timer.rounds": "8 rounds",
      "showcase.timer.duration": "4m",
      "showcase.lifting.title": "Upper Body Power",
      "showcase.lifting.type": "Weight Lifting",
      "showcase.lifting.exercises": "5 exercises",
      "showcase.lifting.sets": "18 sets",
      "showcase.routine.title": "Push / Pull / HIIT",
      "showcase.routine.nextUp": "Next: Upper Body Power",
      "showcase.routine.workouts": "3 workouts",
      "showcase.routine.lastPerformed": "Not started yet",
    },

    es: {
      "brand.name": "Interval",
      "brand.tagline": "Temporizadores HIIT, Pesas y Rutinas (100% Sin Conexión)",
      "brand.freePill": "¡Gratis!",
      "brand.offlinePill": "100% Sin Conexión",

      "share.badge.timer": "Temporizador HIIT Compartido",
      "share.badge.workout": "Entrenamiento de Pesas Compartido",
      "share.badge.routine": "Rutina Compartida",
      "share.eyebrow": "Alguien compartió un entrenamiento contigo",
      "share.untitledTimer": "Temporizador HIIT sin título",
      "share.untitledWorkout": "Entrenamiento de Pesas sin título",
      "share.untitledRoutine": "Rutina sin título",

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
      "share.ctaSubtitle": "Gratis, privado y 100% sin conexión, sin crear cuenta.",
      "share.openInApp": "¿Ya tienes Interval? Ábrelo",
      "share.openInAppHint": "Se abre directo en Interval y guarda una copia en tu biblioteca.",
      "share.desktopHint": "¿Lo ves en computadora? Envía este enlace a tu teléfono para importarlo directo en Interval.",
      "share.privacyNote": "Tu entrenamiento se decodifica directamente en tu navegador, sin crear cuenta y sin guardar entrenamientos en ningún servidor.",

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

      "notFound.pill": "Descanso: 404",
      "notFound.title": "¡Ups! Esa repetición se salió de lugar.",
      "notFound.body": "No encontramos la página que buscas. Recupera el aliento y vuelve a Interval.",
      "notFound.backHome": "Volver a Interval",
      "notFound.ctaPrompt": "O descarga la app en iOS y Android:",

      "landing.heroTagline": "Temporizador HIIT y Pesas",
      "landing.heroLead": "Crea temporizadores HIIT vibrantes, registra cada serie y récord, repite rutinas circulares y entrena 100% sin conexión, totalmente gratis.",
      "landing.pillPrivacy": "Sin Cuenta",
      "landing.navLabel": "Navegación principal",
      "landing.langLabel": "Idioma",
      "landing.featureGridLabel": "Funciones de Interval",
      "landing.showcaseEyebrow": "Qué Incluye",
      "landing.showcaseTitle": "Todo lo que necesitas para entrenar mejor",
      "landing.showcaseSubtitle": "Temporizadores HIIT, entrenamientos de pesas, rutinas y un generador de entrenamientos integrado, 100% sin conexión.",
      "landing.footerCtaTitle": "¿Listo para entrenar a tu ritmo?",
      "landing.footerCtaSubtitle": "Gratis para siempre y 100% sin conexión en iOS y Android.",
      "landing.footerPrivacy": "Interval: Hecho para atletas que solo quieren darle a iniciar.",
      "landing.productHuntLabel": "Encuéntranos en Product Hunt",
      "landing.productHuntAriaLabel": "Ver Interval en Product Hunt",
      "landing.linkedinLabel": "Síguenos en LinkedIn",
      "landing.linkedinAriaLabel": "Seguir a Interval en LinkedIn",

      "feature.timers.title": "Temporizadores HIIT Coloridos",
      "feature.timers.desc": "Crea Temporizadores con 7 colores de Intervalo, Sonidos de Intervalo, Línea de Tiempo táctil y Control por Voz manos libres.",
      "feature.lifting.title": "Pesas y Bandas",
      "feature.lifting.desc": "Registra Entrenamientos de Pesas con series, repeticiones, lbs o kg y bandas apilables con seguimiento de bandas por serie.",
      "feature.routines.title": "Rutinas Circulares",
      "feature.routines.desc": "Combina Temporizadores HIIT y Entrenamientos de Pesas en una Rutina de orden circular que siempre prepara tu próxima sesión.",
      "feature.workout-generator.title": "Generador Sin Conexión",
      "feature.workout-generator.desc": "Genera Temporizadores HIIT y Entrenamientos de Pesas a medida directamente en tu dispositivo, sin internet ni cuenta.",
      "feature.exercises.title": "109 Ejercicios + Guías PT",
      "feature.exercises.desc": "Explora una Biblioteca de 109 ejercicios con guías de Fisioterapia y Ejercicios Correctivos, técnica clara y filtros por zona.",
      "feature.deloads.title": "Descargas Inteligentes",
      "feature.deloads.desc": "Detecta el estancamiento a tiempo con Progresión de Descarga y Regreso: ajusta tus pesos para recuperarte y volver más fuerte.",
      "feature.analytics-medals.title": "1RM Estimado, Récords y 66 Medallas",
      "feature.analytics-medals.desc": "Sigue tendencias de 1RM estimado, gráficas de volumen y récords junto a 66 Medallas de Logros que celebran tu constancia.",
      "feature.body-fat.title": "Grasa Corporal y Peso",
      "feature.body-fat.desc": "Registra tu Grasa Corporal Estimada sin conexión con el método de circunferencia de la Marina de EE. UU. y gráficas de peso corporal.",
      "card.nextUpPrefix": "Siguiente: {{name}}",
      "card.neverPerformed": "Sin iniciar aún",
      "card.generatedLabel": "Entrenamiento generado",
      "card.playLabel": "Reproducir",
      "showcase.timer.title": "Tabata Matutino",
      "showcase.timer.rounds": "8 rondas",
      "showcase.timer.duration": "4m",
      "showcase.lifting.title": "Fuerza Tren Superior",
      "showcase.lifting.type": "Pesas",
      "showcase.lifting.exercises": "5 ejercicios",
      "showcase.lifting.sets": "18 series",
      "showcase.routine.title": "Empuje / Tirón / HIIT",
      "showcase.routine.nextUp": "Siguiente: Fuerza Tren Superior",
      "showcase.routine.workouts": "3 entrenamientos",
      "showcase.routine.lastPerformed": "Sin iniciar aún",
    },

    fr: {
      "brand.name": "Interval",
      "brand.tagline": "Minuteurs HIIT, Musculation et Routines (100 % Hors Ligne)",
      "brand.freePill": "Gratuit !",
      "brand.offlinePill": "100 % Hors Ligne",

      "share.badge.timer": "Minuteur HIIT Partagé",
      "share.badge.workout": "Séance de Musculation Partagée",
      "share.badge.routine": "Routine Partagée",
      "share.eyebrow": "Quelqu'un a partagé une séance avec vous",
      "share.untitledTimer": "Minuteur HIIT sans titre",
      "share.untitledWorkout": "Séance de Musculation sans titre",
      "share.untitledRoutine": "Routine sans titre",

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
      "share.ctaSubtitle": "Gratuit, privé et 100 % hors ligne, sans compte requis.",
      "share.openInApp": "Vous avez déjà Interval ? Ouvrir",
      "share.openInAppHint": "S'ouvre directement dans Interval et enregistre une copie.",
      "share.desktopHint": "Sur ordinateur ? Envoyez ce lien à votre téléphone pour l'importer directement dans Interval.",
      "share.privacyNote": "Votre séance est décodée directement dans votre navigateur, sans compte requis et sans stockage sur aucun serveur.",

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

      "notFound.pill": "Temps de Repos : 404",
      "notFound.title": "Oups ! Cette répétition est hors cadre.",
      "notFound.body": "Nous n'avons pas trouvé la page demandée. Reprenez votre souffle et revenez sur Interval.",
      "notFound.backHome": "Retour à Interval",
      "notFound.ctaPrompt": "Ou téléchargez l'app sur iOS et Android :",

      "landing.heroTagline": "Minuteur HIIT & Musculation",
      "landing.heroLead": "Créez des minuteurs HIIT colorés, suivez chaque série et record, enchaînez vos routines circulaires et entraînez-vous 100 % hors ligne, gratuitement.",
      "landing.pillPrivacy": "Sans Compte",
      "landing.navLabel": "Navigation principale",
      "landing.langLabel": "Langue",
      "landing.featureGridLabel": "Fonctionnalités d'Interval",
      "landing.showcaseEyebrow": "Tout Ce Qui Vous Attend",
      "landing.showcaseTitle": "Tout pour vous entraîner plus intelligemment",
      "landing.showcaseSubtitle": "Minuteurs HIIT, séances de musculation, routines et un générateur de séances intégré, le tout 100 % hors ligne.",
      "landing.footerCtaTitle": "Prêt à vous entraîner sans limites ?",
      "landing.footerCtaSubtitle": "Gratuit pour toujours et 100 % hors ligne sur iOS et Android.",
      "landing.footerPrivacy": "Interval : Conçu pour les athlètes qui veulent simplement lancer leur séance.",
      "landing.productHuntLabel": "Retrouvez-nous sur Product Hunt",
      "landing.productHuntAriaLabel": "Voir Interval sur Product Hunt",
      "landing.linkedinLabel": "Suivez-nous sur LinkedIn",
      "landing.linkedinAriaLabel": "Suivre Interval sur LinkedIn",

      "feature.timers.title": "Minuteurs HIIT Colorés",
      "feature.timers.desc": "Créez des Minuteurs avec 7 couleurs d'Intervalle, des Sons d'Intervalle, une Chronologie tactile et le Contrôle Vocal mains libres.",
      "feature.lifting.title": "Musculation & Élastiques",
      "feature.lifting.desc": "Enregistrez vos Séances de Musculation avec séries, répétitions, lbs ou kg et élastiques cumulables par série.",
      "feature.routines.title": "Routines Circulaires",
      "feature.routines.desc": "Combinez Minuteurs HIIT et Séances de Musculation dans une Routine circulaire qui prépare toujours votre prochaine séance.",
      "feature.workout-generator.title": "Générateur Hors Ligne",
      "feature.workout-generator.desc": "Générez des Minuteurs HIIT et Séances de Musculation sur mesure directement sur votre appareil, sans internet ni compte.",
      "feature.exercises.title": "109 Mouvements + Guides Kiné",
      "feature.exercises.desc": "Parcourez une Bibliothèque de 109 exercices avec conseils de Kinésithérapie / Exercices Correctifs et filtres par zone du corps.",
      "feature.deloads.title": "Décharges Intelligentes",
      "feature.deloads.desc": "Repérez la fatigue tôt grâce à la Progression Décharge & Retour : allégez vos charges pour récupérer et revenir plus fort.",
      "feature.analytics-medals.title": "1RM Estimé, Records & 66 Médailles",
      "feature.analytics-medals.desc": "Suivez l'évolution de votre 1RM estimé, vos graphiques de volume et records avec 66 Médailles de Réussite qui célèbrent votre régularité.",
      "feature.body-fat.title": "Masse Grasse & Poids",
      "feature.body-fat.desc": "Suivez votre Masse Grasse Estimée hors ligne avec la méthode des mensurations US Navy et des graphiques de poids corporel.",
      "card.nextUpPrefix": "Suivant : {{name}}",
      "card.neverPerformed": "Pas encore commencé",
      "card.generatedLabel": "Séance générée",
      "card.playLabel": "Lire",
      "showcase.timer.title": "Tabata du Matin",
      "showcase.timer.rounds": "8 tours",
      "showcase.timer.duration": "4m",
      "showcase.lifting.title": "Puissance Haut du Corps",
      "showcase.lifting.type": "Musculation",
      "showcase.lifting.exercises": "5 exercices",
      "showcase.lifting.sets": "18 séries",
      "showcase.routine.title": "Poussée / Tirage / HIIT",
      "showcase.routine.nextUp": "Suivant : Puissance Haut du Corps",
      "showcase.routine.workouts": "3 entraînements",
      "showcase.routine.lastPerformed": "Pas encore commencé",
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

    var ariaNodes = container.querySelectorAll("[data-i18n-aria-label]");
    for (var j = 0; j < ariaNodes.length; j += 1) {
      var ariaEl = ariaNodes[j];
      var ariaKey = ariaEl.getAttribute("data-i18n-aria-label");
      if (ariaKey) {
        ariaEl.setAttribute("aria-label", t(lang, ariaKey));
      }
    }
  }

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

  function updateBadgeGroup(
    container,
    iosLink,
    androidLink,
    iosImg,
    androidImg,
    lang,
    platform,
    prefix
  ) {
    if (iosImg) {
      iosImg.src = prefix + "app-store-" + lang + ".svg";
      iosImg.alt = t(lang, "store.appStoreAlt");
    }
    if (androidImg) {
      androidImg.src = prefix + "google-play-" + lang + ".svg";
      androidImg.alt = t(lang, "store.googlePlayAlt");
    }

    if (container && iosLink && androidLink) {
      var order = getBadgeOrder(platform);
      iosLink.classList.toggle("is-primary", platform === "ios");
      androidLink.classList.toggle("is-primary", platform === "android");
      if (order[0] === "android") {
        container.insertBefore(androidLink, iosLink);
      } else {
        container.insertBefore(iosLink, androidLink);
      }
    }
  }

  function configureStoreBadges(lang, platform, assetPrefix, rootEl) {
    var containerRoot =
      rootEl || (typeof document !== "undefined" ? document : null);
    if (!containerRoot) return;

    var prefix = assetPrefix || "../assets/badges/";
    var handled = false;

    if (typeof containerRoot.querySelectorAll === "function") {
      var groups = containerRoot.querySelectorAll("[data-store-badges]");
      for (var g = 0; g < groups.length; g += 1) {
        var group = groups[g];
        var iosLink = group.querySelector('[data-badge-platform="ios"]');
        var androidLink = group.querySelector('[data-badge-platform="android"]');
        var iosImg = iosLink ? iosLink.querySelector("img") : null;
        var androidImg = androidLink ? androidLink.querySelector("img") : null;
        updateBadgeGroup(
          group,
          iosLink,
          androidLink,
          iosImg,
          androidImg,
          lang,
          platform,
          prefix
        );
        handled = true;
      }
    }

    if (!handled && typeof containerRoot.getElementById === "function") {
      var badgesWrap = containerRoot.getElementById("store-badges");
      var singleIosLink = containerRoot.getElementById("badge-ios");
      var singleAndroidLink = containerRoot.getElementById("badge-android");
      var singleIosImg = containerRoot.getElementById("badge-ios-img");
      var singleAndroidImg = containerRoot.getElementById("badge-android-img");
      updateBadgeGroup(
        badgesWrap,
        singleIosLink,
        singleAndroidLink,
        singleIosImg,
        singleAndroidImg,
        lang,
        platform,
        prefix
      );
    }

    if (typeof containerRoot.getElementById === "function") {
      var desktopHint = containerRoot.getElementById("desktop-hint");
      if (desktopHint) {
        desktopHint.hidden = platform !== "desktop";
      }
    }
  }

  return {
    SUPPORTED_LANGUAGES: SUPPORTED_LANGUAGES,
    TRANSLATIONS: TRANSLATIONS,
    detectLanguage: detectLanguage,
    detectPlatform: detectPlatform,
    getBadgeOrder: getBadgeOrder,
    configureStoreBadges: configureStoreBadges,
    t: t,
    applyTranslations: applyTranslations,
  };
});
