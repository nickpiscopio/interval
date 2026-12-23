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

      "landing.heroTagline": "HIIT Timer & Lifting",
      "landing.heroLead": "Build colorful HIIT timers, log every lift and PR, cycle circular routines, and train 100% offline — completely free.",
      "landing.pillPrivacy": "No Account Needed",
      "landing.showcaseEyebrow": "Interactive Feature Tour",
      "landing.showcaseTitle": "Everything you need to train smarter",
      "landing.showcaseHint": "Swipe or use the arrows — tap color dots, timer bars, and medals inside the phones!",
      "landing.prevSlide": "Previous feature",
      "landing.nextSlide": "Next feature",
      "landing.footerCtaTitle": "Ready to train on your terms?",
      "landing.footerCtaSubtitle": "Free forever, zero tracking, and 100% offline on iOS & Android.",
      "landing.footerPrivacy": "Interval — Built for athletes who just want to press start.",

      "mockup.workouts.title": "All Your Workouts",
      "mockup.workouts.desc": "Keep HIIT timers and weight lifting sessions organized in one fast, clutter-free library.",
      "mockup.workouts.header": "Workouts",
      "mockup.workouts.tabAll": "All",
      "mockup.workouts.tabHiit": "HIIT",
      "mockup.workouts.tabLift": "Lifting",
      "mockup.workouts.item1Name": "Morning Tabata",
      "mockup.workouts.item1Meta": "8 rounds · 4m 00s",
      "mockup.workouts.item2Name": "Push Day Strength",
      "mockup.workouts.item2Meta": "5 exercises · 18 sets",
      "mockup.workouts.item3Name": "Core Finisher",
      "mockup.workouts.item3Meta": "4 rounds · 6m 00s",

      "mockup.editor.title": "7 Bold Interval Colors",
      "mockup.editor.desc": "Color-code every sprint, hold, and rest phase so you can read your workout from across the gym.",
      "mockup.editor.header": "Interval Editor",
      "mockup.editor.rounds": "4 Rounds",
      "mockup.editor.colorLabel": "Tap a color dot:",
      "mockup.editor.phase1": "Warmup",
      "mockup.editor.phase2": "All-Out Sprint",
      "mockup.editor.phase3": "Active Rest",

      "mockup.liveTimer.title": "Live HIIT Timer",
      "mockup.liveTimer.desc": "Crystal-clear countdowns with audio cues and tap-to-jump timeline bars.",
      "mockup.liveTimer.roundBadge": "Round 2 / 4",
      "mockup.liveTimer.tapHint": "Tap any bar to jump",
      "mockup.liveTimer.phase1": "Warmup",
      "mockup.liveTimer.phase2": "Sprint",
      "mockup.liveTimer.phase3": "Recover",
      "mockup.liveTimer.phase4": "Finisher",
      "mockup.liveTimer.pause": "Pause",
      "mockup.liveTimer.next": "Next",

      "mockup.analytics.title": "Analytics & PR Charts",
      "mockup.analytics.desc": "Watch your estimated 1RM, total volume, and personal records climb week after week.",
      "mockup.analytics.header": "Bench Press PR",
      "mockup.analytics.badge": "New PR!",
      "mockup.analytics.stat1Label": "Est. 1RM",
      "mockup.analytics.stat2Label": "Sessions",
      "mockup.analytics.trend": "+25 lbs in 8 weeks",

      "mockup.medals.title": "66 Shiny Medals",
      "mockup.medals.desc": "Unlock playful trophies for streaks, milestones, volume clubs, and consistency.",
      "mockup.medals.header": "Trophy Case",
      "mockup.medals.count": "66 Medals",
      "mockup.medals.tapHint": "Tap a medal to inspect",
      "mockup.medals.m1": "First Sweat",
      "mockup.medals.m1Desc": "Complete your very first workout.",
      "mockup.medals.m2": "7-Day Streak",
      "mockup.medals.m2Desc": "Train 7 days in a row without missing.",
      "mockup.medals.m3": "100 Sets Club",
      "mockup.medals.m3Desc": "Log 100 total weight lifting sets.",
      "mockup.medals.m4": "HIIT Hero",
      "mockup.medals.m4Desc": "Finish 25 high-intensity timer sessions.",
      "mockup.medals.m5": "Iron PR",
      "mockup.medals.m5Desc": "Smash a new personal record on any lift.",
      "mockup.medals.m6": "Routine Pro",
      "mockup.medals.m6Desc": "Complete a full circular routine cycle.",

      "mockup.routines.title": "Circular Routines",
      "mockup.routines.desc": "Mix HIIT timers and lifting days into a rotating split that always queues what's next.",
      "mockup.routines.header": "Weekly Split",
      "mockup.routines.upNext": "Up Next",
      "mockup.routines.slot1": "Push Day Strength",
      "mockup.routines.slot2": "Tabata Sprint HIIT",
      "mockup.routines.slot3": "Pull & Legs Power",
      "mockup.routines.cycleHint": "Loops automatically after slot 3",

      "mockup.exercises.title": "109 Moves + PT Guides",
      "mockup.exercises.desc": "Browse 109 built-in exercises with physical-therapist form cues and muscle targets.",
      "mockup.exercises.header": "Exercise Library",
      "mockup.exercises.count": "109 Moves",
      "mockup.exercises.moveName": "Romanian Deadlift",
      "mockup.exercises.muscles": "Hamstrings · Glutes",
      "mockup.exercises.ptBadge": "PT Form Guide",
      "mockup.exercises.cue1": "Hinge at hips with soft knees and flat back.",
      "mockup.exercises.cue2": "Keep bar gliding close along your shins.",

      "mockup.deloads.title": "Smart Deloads",
      "mockup.deloads.desc": "Spot fatigue early and automatically scale weights for a smart recovery week.",
      "mockup.deloads.header": "Smart Deload",
      "mockup.deloads.status": "Recovery Week Ready",
      "mockup.deloads.beforeLabel": "Working Set",
      "mockup.deloads.afterLabel": "Deload (-20%)",
      "mockup.deloads.cta": "Apply Recovery Week",
      "mockup.deloads.applied": "Recovery Week Applied ✓",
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

      "landing.heroTagline": "Temporizador HIIT y Pesas",
      "landing.heroLead": "Crea temporizadores HIIT vibrantes, registra cada serie y récord, repite rutinas circulares y entrena 100% sin conexión — totalmente gratis.",
      "landing.pillPrivacy": "Sin Cuenta",
      "landing.showcaseEyebrow": "Recorrido Interactivo",
      "landing.showcaseTitle": "Todo lo que necesitas para entrenar mejor",
      "landing.showcaseHint": "Desliza o usa las flechas — ¡toca los puntos de color, barras del temporizador y medallas!",
      "landing.prevSlide": "Función anterior",
      "landing.nextSlide": "Siguiente función",
      "landing.footerCtaTitle": "¿Listo para entrenar a tu ritmo?",
      "landing.footerCtaSubtitle": "Gratis para siempre, sin rastreo y 100% sin conexión en iOS y Android.",
      "landing.footerPrivacy": "Interval — Hecho para atletas que solo quieren darle a iniciar.",

      "mockup.workouts.title": "Todos Tus Entrenamientos",
      "mockup.workouts.desc": "Organiza tus temporizadores HIIT y sesiones de pesas en una biblioteca rápida y clara.",
      "mockup.workouts.header": "Entrenamientos",
      "mockup.workouts.tabAll": "Todos",
      "mockup.workouts.tabHiit": "HIIT",
      "mockup.workouts.tabLift": "Pesas",
      "mockup.workouts.item1Name": "Tabata Matutino",
      "mockup.workouts.item1Meta": "8 rondas · 4m 00s",
      "mockup.workouts.item2Name": "Fuerza de Empuje",
      "mockup.workouts.item2Meta": "5 ejercicios · 18 series",
      "mockup.workouts.item3Name": "Cierre de Core",
      "mockup.workouts.item3Meta": "4 rondas · 6m 00s",

      "mockup.editor.title": "7 Colores Vibrantes",
      "mockup.editor.desc": "Asigna colores a cada sprint, pausa y descanso para leer tu sesión desde cualquier ángulo.",
      "mockup.editor.header": "Editor de Intervalos",
      "mockup.editor.rounds": "4 Rondas",
      "mockup.editor.colorLabel": "Toca un color:",
      "mockup.editor.phase1": "Calentamiento",
      "mockup.editor.phase2": "Sprint Máximo",
      "mockup.editor.phase3": "Descanso Activo",

      "mockup.liveTimer.title": "Temporizador HIIT en Vivo",
      "mockup.liveTimer.desc": "Conteo claro con alertas de audio y barras interactivas para saltar al instante.",
      "mockup.liveTimer.roundBadge": "Ronda 2 / 4",
      "mockup.liveTimer.tapHint": "Toca una barra para saltar",
      "mockup.liveTimer.phase1": "Calentar",
      "mockup.liveTimer.phase2": "Sprint",
      "mockup.liveTimer.phase3": "Recuperar",
      "mockup.liveTimer.phase4": "Final",
      "mockup.liveTimer.pause": "Pausa",
      "mockup.liveTimer.next": "Siguiente",

      "mockup.analytics.title": "Analíticas y Gráficas PR",
      "mockup.analytics.desc": "Observa cómo suben tu 1RM estimado, volumen total y récords personales semana a semana.",
      "mockup.analytics.header": "PR Press de Banca",
      "mockup.analytics.badge": "¡Nuevo PR!",
      "mockup.analytics.stat1Label": "1RM Est.",
      "mockup.analytics.stat2Label": "Sesiones",
      "mockup.analytics.trend": "+25 lbs en 8 semanas",

      "mockup.medals.title": "66 Medallas Brillantes",
      "mockup.medals.desc": "Desbloquea trofeos divertidos por rachas, metas de volumen y constancia.",
      "mockup.medals.header": "Vitrina de Trofeos",
      "mockup.medals.count": "66 Medallas",
      "mockup.medals.tapHint": "Toca una medalla para verla",
      "mockup.medals.m1": "Primer Sudor",
      "mockup.medals.m1Desc": "Completa tu primer entrenamiento.",
      "mockup.medals.m2": "Racha de 7 Días",
      "mockup.medals.m2Desc": "Entrena 7 días seguidos sin faltar.",
      "mockup.medals.m3": "Club 100 Series",
      "mockup.medals.m3Desc": "Registra 100 series de pesas en total.",
      "mockup.medals.m4": "Héroe HIIT",
      "mockup.medals.m4Desc": "Termina 25 sesiones de temporizador HIIT.",
      "mockup.medals.m5": "PR de Hierro",
      "mockup.medals.m5Desc": "Supera un nuevo récord personal en pesas.",
      "mockup.medals.m6": "Pro de Rutinas",
      "mockup.medals.m6Desc": "Completa un ciclo completo de rutina circular.",

      "mockup.routines.title": "Rutinas Circulares",
      "mockup.routines.desc": "Combina HIIT y pesas en un ciclo rotativo que siempre prepara tu siguiente sesión.",
      "mockup.routines.header": "Ciclo Semanal",
      "mockup.routines.upNext": "Siguiente",
      "mockup.routines.slot1": "Fuerza de Empuje",
      "mockup.routines.slot2": "Tabata Sprint HIIT",
      "mockup.routines.slot3": "Jalón y Piernas",
      "mockup.routines.cycleHint": "Vuelve al inicio tras el paso 3",

      "mockup.exercises.title": "109 Ejercicios + Guías PT",
      "mockup.exercises.desc": "Explora 109 ejercicios integrados con consejos de fisioterapia y músculos objetivo.",
      "mockup.exercises.header": "Biblioteca",
      "mockup.exercises.count": "109 Ejercicios",
      "mockup.exercises.moveName": "Peso Muerto Rumano",
      "mockup.exercises.muscles": "Isquios · Glúteos",
      "mockup.exercises.ptBadge": "Guía PT",
      "mockup.exercises.cue1": "Flexiona la cadera con rodillas suaves y espalda recta.",
      "mockup.exercises.cue2": "Mantén la barra pegada a tus espinillas.",

      "mockup.deloads.title": "Descargas Inteligentes",
      "mockup.deloads.desc": "Detecta la fatiga a tiempo y ajusta los pesos automáticamente para una semana de descarga.",
      "mockup.deloads.header": "Descarga Inteligente",
      "mockup.deloads.status": "Semana de Descarga Lista",
      "mockup.deloads.beforeLabel": "Serie Normal",
      "mockup.deloads.afterLabel": "Descarga (-20%)",
      "mockup.deloads.cta": "Aplicar Semana de Descarga",
      "mockup.deloads.applied": "Semana de Descarga Aplicada ✓",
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

      "landing.heroTagline": "Minuteur HIIT & Musculation",
      "landing.heroLead": "Créez des minuteurs HIIT colorés, suivez chaque série et record, enchaînez vos routines circulaires et entraînez-vous 100 % hors ligne — gratuitement.",
      "landing.pillPrivacy": "Sans Compte",
      "landing.showcaseEyebrow": "Visite Interactive",
      "landing.showcaseTitle": "Tout pour vous entraîner plus intelligemment",
      "landing.showcaseHint": "Glissez ou utilisez les flèches — touchez les pastilles de couleur, barres et médailles !",
      "landing.prevSlide": "Fonction précédente",
      "landing.nextSlide": "Fonction suivante",
      "landing.footerCtaTitle": "Prêt à vous entraîner sans limites ?",
      "landing.footerCtaSubtitle": "Gratuit pour toujours, zéro suivi et 100 % hors ligne sur iOS et Android.",
      "landing.footerPrivacy": "Interval — Conçu pour les athlètes qui veulent simplement lancer leur séance.",

      "mockup.workouts.title": "Toutes Vos Séances",
      "mockup.workouts.desc": "Retrouvez vos minuteurs HIIT et séances de musculation dans une bibliothèque rapide et claire.",
      "mockup.workouts.header": "Séances",
      "mockup.workouts.tabAll": "Tout",
      "mockup.workouts.tabHiit": "HIIT",
      "mockup.workouts.tabLift": "Muscu",
      "mockup.workouts.item1Name": "Tabata Matinal",
      "mockup.workouts.item1Meta": "8 tours · 4m 00s",
      "mockup.workouts.item2Name": "Force Poussée",
      "mockup.workouts.item2Meta": "5 exercices · 18 séries",
      "mockup.workouts.item3Name": "Gainage Express",
      "mockup.workouts.item3Meta": "4 tours · 6m 00s",

      "mockup.editor.title": "7 Couleurs Vives",
      "mockup.editor.desc": "Associez une couleur à chaque sprint et repos pour lire votre séance d'un seul coup d'œil.",
      "mockup.editor.header": "Éditeur d'Intervalles",
      "mockup.editor.rounds": "4 Tours",
      "mockup.editor.colorLabel": "Touchez une couleur :",
      "mockup.editor.phase1": "Échauffement",
      "mockup.editor.phase2": "Sprint Intense",
      "mockup.editor.phase3": "Repos Actif",

      "mockup.liveTimer.title": "Minuteur HIIT en Direct",
      "mockup.liveTimer.desc": "Compte à rebours ultra-lisible avec alertes audio et barres tactiles pour sauter de phase.",
      "mockup.liveTimer.roundBadge": "Tour 2 / 4",
      "mockup.liveTimer.tapHint": "Touchez une barre pour sauter",
      "mockup.liveTimer.phase1": "Échauff.",
      "mockup.liveTimer.phase2": "Sprint",
      "mockup.liveTimer.phase3": "Récup",
      "mockup.liveTimer.phase4": "Final",
      "mockup.liveTimer.pause": "Pause",
      "mockup.liveTimer.next": "Suivant",

      "mockup.analytics.title": "Analyses et Graphiques PR",
      "mockup.analytics.desc": "Suivez la progression de votre 1RM estimé, de votre volume et de vos records personnels.",
      "mockup.analytics.header": "PR Développé Couché",
      "mockup.analytics.badge": "Nouveau PR !",
      "mockup.analytics.stat1Label": "1RM Est.",
      "mockup.analytics.stat2Label": "Séances",
      "mockup.analytics.trend": "+25 lbs en 8 semaines",

      "mockup.medals.title": "66 Médailles Brillantes",
      "mockup.medals.desc": "Débloquez des trophées ludiques pour vos séries, paliers de volume et régularité.",
      "mockup.medals.header": "Trophées",
      "mockup.medals.count": "66 Médailles",
      "mockup.medals.tapHint": "Touchez une médaille",
      "mockup.medals.m1": "Premier Effort",
      "mockup.medals.m1Desc": "Terminez votre toute première séance.",
      "mockup.medals.m2": "Série 7 Jours",
      "mockup.medals.m2Desc": "Entraînez-vous 7 jours consécutifs.",
      "mockup.medals.m3": "Club 100 Séries",
      "mockup.medals.m3Desc": "Enregistrez 100 séries de musculation.",
      "mockup.medals.m4": "Héros HIIT",
      "mockup.medals.m4Desc": "Complétez 25 séances de minuteur HIIT.",
      "mockup.medals.m5": "Record d'Acier",
      "mockup.medals.m5Desc": "Battez un nouveau record personnel.",
      "mockup.medals.m6": "Pro des Routines",
      "mockup.medals.m6Desc": "Terminez un cycle complet de routine.",

      "mockup.routines.title": "Routines Circulaires",
      "mockup.routines.desc": "Alternez HIIT et musculation dans un cycle qui prépare toujours votre prochaine séance.",
      "mockup.routines.header": "Cycle Hebdo",
      "mockup.routines.upNext": "À Suivre",
      "mockup.routines.slot1": "Force Poussée",
      "mockup.routines.slot2": "Tabata Sprint HIIT",
      "mockup.routines.slot3": "Tirage & Jambes",
      "mockup.routines.cycleHint": "Recommence automatiquement après 3",

      "mockup.exercises.title": "109 Mouvements + Guides Kiné",
      "mockup.exercises.desc": "Parcourez 109 exercices intégrés avec conseils de kinésithérapie et muscles ciblés.",
      "mockup.exercises.header": "Bibliothèque",
      "mockup.exercises.count": "109 Mouvements",
      "mockup.exercises.moveName": "Soulevé de Terre Roumain",
      "mockup.exercises.muscles": "Ischios · Fessiers",
      "mockup.exercises.ptBadge": "Guide Kiné",
      "mockup.exercises.cue1": "Fléchissez les hanches, genoux souples et dos droit.",
      "mockup.exercises.cue2": "Gardez la barre proche de vos tibias.",

      "mockup.deloads.title": "Semaines de Décharge",
      "mockup.deloads.desc": "Détectez la fatigue tôt et réduisez automatiquement vos charges pour mieux récupérer.",
      "mockup.deloads.header": "Décharge Smart",
      "mockup.deloads.status": "Semaine de Récup Prête",
      "mockup.deloads.beforeLabel": "Série Habituelle",
      "mockup.deloads.afterLabel": "Décharge (-20%)",
      "mockup.deloads.cta": "Appliquer la Décharge",
      "mockup.deloads.applied": "Semaine de Décharge Activée ✓",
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
