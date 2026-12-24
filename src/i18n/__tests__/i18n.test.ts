import fs from "fs";
import path from "path";
import { t, i18n } from "../index";
import { EXERCISE_CATALOG } from "../../constants/exerciseCatalog";
import { BADGE_CATALOG } from "../../constants/badges";

describe("i18n Localization Test Suite", () => {
  const en = require("../en.json");
  const es = require("../es.json");
  const fr = require("../fr.json");

  function flattenKeys(obj: Record<string, any>, prefix = ""): string[] {
    let keys: string[] = [];
    for (const k of Object.keys(obj)) {
      const full = prefix ? `${prefix}.${k}` : k;
      if (typeof obj[k] === "object" && !Array.isArray(obj[k]) && obj[k] !== null) {
        keys = keys.concat(flattenKeys(obj[k], full));
      } else {
        keys.push(full);
      }
    }
    return keys;
  }

  function getNested(obj: any, keyPath: string): any {
    const parts = keyPath.split(".");
    let curr = obj;
    for (const p of parts) {
      if (curr === undefined || curr === null) return undefined;
      curr = curr[p];
    }
    return curr;
  }

  it("translates basic key with t() helper", () => {
    expect(t("common.appName")).toBe("Interval");
    expect(t("common.save")).toBe("Save");
  });

  it("handles fallback translations when key is missing", () => {
    expect(t("non_existent_key", { defaultValue: "Fallback" })).toBe("Fallback");
  });

  it("uses self-describing All Categories copy and removes obsolete filter section label keys across EN, ES, and FR", () => {
    expect(en.exercises.allCategories).toBe("All Categories");
    expect(es.exercises.allCategories).toBe("Todas las Categorías");
    expect(fr.exercises.allCategories).toBe("Toutes les Catégories");

    for (const dict of [en, es, fr]) {
      expect(dict.exercises.categoryLabel).toBeUndefined();
      expect(dict.exercises.bodyPartLabel).toBeUndefined();
    }
  });

  it("removes obsolete short-rounds keys across EN, ES, and FR while preserving full round labels", () => {
    for (const dict of [en, es, fr]) {
      expect(dict.createTimer.roundsShort).toBeUndefined();
      expect(dict.createTimer.roundsShortSingular).toBeUndefined();
      expect(dict.common.roundSingular).toContain("%{count}");
      expect(dict.common.roundPlural).toContain("%{count}");
    }
  });

  it("ensures 100% key parity across EN, ES, and FR dictionaries", () => {
    const enKeys = new Set(flattenKeys(en));
    const esKeys = new Set(flattenKeys(es));
    const frKeys = new Set(flattenKeys(fr));

    const missingInEs = [...enKeys].filter((k) => !esKeys.has(k));
    const missingInFr = [...enKeys].filter((k) => !frKeys.has(k));
    const missingInEnFromEs = [...esKeys].filter((k) => !enKeys.has(k));
    const missingInEnFromFr = [...frKeys].filter((k) => !enKeys.has(k));

    expect(missingInEs).toEqual([]);
    expect(missingInFr).toEqual([]);
    expect(missingInEnFromEs).toEqual([]);
    expect(missingInEnFromFr).toEqual([]);
  });

  it("ensures every exercise in EXERCISE_CATALOG is translated across all 3 languages", () => {
    for (const exercise of EXERCISE_CATALOG) {
      expect(getNested(en, `exercises.${exercise.id}.name`)).toBeTruthy();
      expect(getNested(en, `exercises.${exercise.id}.instructions`)).toBeTruthy();

      expect(getNested(es, `exercises.${exercise.id}.name`)).toBeTruthy();
      expect(getNested(es, `exercises.${exercise.id}.instructions`)).toBeTruthy();

      expect(getNested(fr, `exercises.${exercise.id}.name`)).toBeTruthy();
      expect(getNested(fr, `exercises.${exercise.id}.instructions`)).toBeTruthy();
    }
  });

  it("ensures every badge in BADGE_CATALOG is translated across all 3 languages", () => {
    for (const badge of BADGE_CATALOG) {
      expect(getNested(en, `badges.${badge.id}.name`)).toBeTruthy();
      expect(getNested(en, `badges.${badge.id}.description`)).toBeTruthy();
      expect(getNested(en, `badges.${badge.id}.tagline`)).toBeTruthy();

      expect(getNested(es, `badges.${badge.id}.name`)).toBeTruthy();
      expect(getNested(es, `badges.${badge.id}.description`)).toBeTruthy();
      expect(getNested(es, `badges.${badge.id}.tagline`)).toBeTruthy();

      expect(getNested(fr, `badges.${badge.id}.name`)).toBeTruthy();
      expect(getNested(fr, `badges.${badge.id}.description`)).toBeTruthy();
      expect(getNested(fr, `badges.${badge.id}.tagline`)).toBeTruthy();
    }
  });

  it("scans all codebase t() calls and guarantees zero missing keys", () => {
    const srcDir = path.resolve(__dirname, "../../");
    function getAllFiles(dir: string, fileList: string[] = []): string[] {
      const files = fs.readdirSync(dir);
      for (const file of files) {
        const fullPath = path.join(dir, file);
        if (fs.statSync(fullPath).isDirectory()) {
          if (!fullPath.includes("node_modules") && !fullPath.includes("__tests__")) {
            getAllFiles(fullPath, fileList);
          }
        } else if (file.endsWith(".ts") || file.endsWith(".tsx")) {
          fileList.push(fullPath);
        }
      }
      return fileList;
    }

    const allCodeFiles = getAllFiles(srcDir);
    const tRegex = /\bt\(\s*["']([a-zA-Z0-9_.]+)["']/g;
    const missingKeys: { file: string; key: string }[] = [];

    for (const file of allCodeFiles) {
      const content = fs.readFileSync(file, "utf8");
      let match;
      while ((match = tRegex.exec(content)) !== null) {
        const key = match[1];
        if (key === "window") continue; // Dimensions.get("window") artifact
        if (getNested(en, key) === undefined) {
          missingKeys.push({ file: path.basename(file), key });
        }
      }
    }

    expect(missingKeys).toEqual([]);
  });

  it("handles getLocale, setLocale, and dynamic string interpolations", () => {
    const { getLocale, setLocale, t: translate } = require("../index");
    expect(getLocale()).toBeTruthy();

    setLocale("es");
    expect(getLocale()).toBe("es");
    expect(translate("selectTimer.greeting")).toBe("¡A Entrenar! ⚡️");

    setLocale("fr");
    expect(getLocale()).toBe("fr");
    expect(translate("selectTimer.greeting")).toBe("C'est l'heure du sport ! ⚡️");

    setLocale("en");
    expect(getLocale()).toBe("en");
    expect(translate("selectTimer.greeting")).toBe("Let's Workout! ⚡️");

    // Dynamic parameter interpolation
    const interpolated = translate("timer.roundOf", { current: 2, total: 5 });
    expect(interpolated).toBe("Round 2 of 5");
  });

  it("includes both App Store and Play Store links in all share templates and provides localized round and badge-streak keys across EN, ES, and FR", () => {
    const localeConfigs = [
      {
        dict: en,
        expectedAppStoreLine: "App Store: %{appStoreLink}",
        expectedPlayStoreLine: "Play Store: %{playStoreLink}",
      },
      {
        dict: es,
        expectedAppStoreLine: "App Store: %{appStoreLink}",
        expectedPlayStoreLine: "Play Store: %{playStoreLink}",
      },
      {
        dict: fr,
        expectedAppStoreLine: "App Store : %{appStoreLink}",
        expectedPlayStoreLine: "Play Store : %{playStoreLink}",
      },
    ];

    for (const { dict, expectedAppStoreLine, expectedPlayStoreLine } of localeConfigs) {
      const shareLinkTemplates = [
        dict.selectTimer.shareMessage,
        dict.selectTimer.shareLiftingMessage,
        dict.selectTimer.shareRoutineMessage,
        dict.completion.shareMessage,
        dict.completion.shareLiftingMessage,
      ];

      for (const template of shareLinkTemplates) {
        expect(template).toContain("%{shareLink}");
        expect(template).not.toContain("%{appStoreLink}");
        expect(template).not.toContain("%{playStoreLink}");
        expect(template).not.toContain(".interval");
      }

      const storeLinkTemplates = [
        dict.completion.shareBadgeMessage,
        dict.awards.shareAppMessage,
      ];

      for (const template of storeLinkTemplates) {
        expect(template).toContain(
          `${expectedAppStoreLine}\n${expectedPlayStoreLine}`
        );
      }

      expect(dict.common.roundSingular).toContain("%{count}");
      expect(dict.common.roundPlural).toContain("%{count}");
      expect(dict.completion.shareBadgeStreakSuffix).toContain("%{streak}");
    }

    // Hype Machine description reflects workouts, Timers, Routines, and badges across EN/ES/FR
    expect(en.badges.hype_machine.description).toContain("Timers");
    expect(en.badges.hype_machine.description).toContain("Routines");
    expect(en.badges.hype_machine.description).toContain("badges");
    expect(es.badges.hype_machine.description).toContain("Temporizadores");
    expect(es.badges.hype_machine.description).toContain("Rutinas");
    expect(es.badges.hype_machine.description).toContain("insignias");
    expect(fr.badges.hype_machine.description).toContain("Minuteurs");
    expect(fr.badges.hype_machine.description).toContain("Routines");
    expect(fr.badges.hype_machine.description).toContain("badges");
  });

  it("provides localized Interval Reorder Mode keys across EN, ES, and FR", () => {
    expect(en.createTimer.reorderTitle).toBe("Reorder Intervals");
    expect(es.createTimer.reorderTitle).toBe("Reordenar Intervalos");
    expect(fr.createTimer.reorderTitle).toBe("Réorganiser les Intervalles");

    expect(en.createTimer.doneReorder).toBe("Done");
    expect(es.createTimer.doneReorder).toBe("Listo");
    expect(fr.createTimer.doneReorder).toBe("Terminé");
  });

  it("provides localized body weight inline calendar keys and deload recommended badge across EN, ES, and FR", () => {
    expect(en.analytics.dateInputLabel).toBe("Date");
    expect(es.analytics.dateInputLabel).toBe("Fecha");
    expect(fr.analytics.dateInputLabel).toBe("Date");

    const monthKeys = [
      "jan",
      "feb",
      "mar",
      "apr",
      "may",
      "jun",
      "jul",
      "aug",
      "sep",
      "oct",
      "nov",
      "dec",
    ];
    const weekdayKeys = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];

    for (const dict of [en, es, fr]) {
      expect(dict.analytics.datePlaceholder).toBeUndefined();
      expect(dict.analytics.invalidDateError).toBeTruthy();
      expect(dict.analytics.invalidDateError).not.toContain("MM-DD-");
      expect(dict.analytics.invalidDateError).not.toContain("MM-JJ-");
      expect(dict.analytics.calendarPrevMonth).toBeTruthy();
      expect(dict.analytics.calendarNextMonth).toBeTruthy();
      for (const m of monthKeys) {
        expect(dict.analytics.calendarMonths[m]).toBeTruthy();
      }
      for (const w of weekdayKeys) {
        expect(dict.analytics.calendarWeekdays[w]).toBeTruthy();
      }
    }

    expect(en.deload.recommendedBadge).toBe("Recommended");
    expect(es.deload.recommendedBadge).toBe("Recomendado");
    expect(fr.deload.recommendedBadge).toBe("Recommandé");
  });

  it("provides localized Overwrite vs. Save as New alert keys across EN, ES, and FR", () => {
    for (const dict of [en, es, fr]) {
      expect(dict.common.saveChangesTitle).toBeTruthy();
      expect(dict.common.overwrite).toBeTruthy();
      expect(dict.common.saveAsNew).toBeTruthy();
      expect(dict.createTimer.saveOverwriteMessage).toContain("%{name}");
      expect(dict.lifting.saveOverwriteMessage).toContain("%{name}");
    }

    expect(en.common.overwrite).toBe("Overwrite");
    expect(en.common.saveAsNew).toBe("Save as New");
    expect(es.common.overwrite).toBe("Sobrescribir");
    expect(es.common.saveAsNew).toBe("Guardar como Nuevo");
    expect(fr.common.overwrite).toBe("Remplacer");
    expect(fr.common.saveAsNew).toBe("Enregistrer comme Nouveau");
  });

  it("preserves workweek_warrior badge ID while renaming display copy to 5-Day Streak across EN, ES, FR and fallback catalog", () => {
    const catalogEntry = BADGE_CATALOG.find((b) => b.id === "workweek_warrior");
    expect(catalogEntry).toBeDefined();
    expect(catalogEntry?.name).toBe("5-Day Streak");
    expect(catalogEntry?.tagline).toBe("Five days straight — unstoppable!");
    expect(catalogEntry?.description).toBe("Achieved a 5-day workout streak.");

    expect(en.badges.workweek_warrior).toEqual({
      name: "5-Day Streak",
      tagline: "Five days straight — unstoppable!",
      description: "Achieved a 5-day workout streak.",
    });

    expect(es.badges.workweek_warrior.name).toBe("Racha de 5 Días");
    expect(es.badges.workweek_warrior.tagline).toBeTruthy();
    expect(es.badges.workweek_warrior.description).toBeTruthy();
    expect(es.badges.workweek_warrior.tagline.toLowerCase()).not.toContain("lunes");
    expect(es.badges.workweek_warrior.description.toLowerCase()).not.toContain("laboral");

    expect(fr.badges.workweek_warrior.name).toBe("Série de 5 Jours");
    expect(fr.badges.workweek_warrior.tagline).toBeTruthy();
    expect(fr.badges.workweek_warrior.description).toBeTruthy();
    expect(fr.badges.workweek_warrior.tagline.toLowerCase()).not.toContain("lundi");
    expect(fr.badges.workweek_warrior.description.toLowerCase()).not.toContain("travail");
  });

  it("provides localized Workout Color accessibility strings with no orphan workoutColor or legacy trigger keys across EN, ES, and FR", () => {
    for (const dict of [en, es, fr]) {
      expect(dict.workoutColor).toBeUndefined();
      expect(dict.accessibility.workoutColorTriggerSelected).toContain("%{color}");
      expect(
        (dict.accessibility as Record<string, unknown>).workoutColorTriggerNone
      ).toBeUndefined();
      expect(
        (dict.accessibility as Record<string, unknown>).workoutColorTriggerHint
      ).toBeUndefined();
      expect(dict.accessibility.workoutColorOption).toContain("%{color}");
      expect(dict.accessibility.workoutColorNoneOption).toBeTruthy();
    }
  });

  it("provides localized Exercise Details sheet keys across EN, ES, and FR", () => {
    expect(en.lifting.exerciseDetailsTitle).toBe("Exercise Details");
    expect(es.lifting.exerciseDetailsTitle).toBe("Detalles del Ejercicio");
    expect(fr.lifting.exerciseDetailsTitle).toBe("Détails de l'Exercice");

    expect(en.lifting.nameLabel).toBe("Name");
    expect(es.lifting.nameLabel).toBe("Nombre");
    expect(fr.lifting.nameLabel).toBe("Nom");

    for (const dict of [en, es, fr]) {
      expect(dict.lifting.exerciseNameRequiredError).toBeTruthy();
      expect(dict.lifting.duplicateExercise).toBeTruthy();
      expect(dict.lifting.editExerciseHint).toBeTruthy();
    }
  });

  it("provides localized action-specific undo toast keys across EN, ES, and FR", () => {
    expect(en.common.undoToast).toEqual({
      nameChange: "Name change undone",
      colorSelection: "Color selection undone",
      roundsChange: "Rounds change undone",
      move: "Move undone",
      delete: "Delete undone",
      duplicate: "Duplicate undone",
      add: "Add undone",
      edit: "Edit undone",
      fallback: "Previous action undone",
    });

    const expectedKeys = [
      "nameChange",
      "colorSelection",
      "roundsChange",
      "move",
      "delete",
      "duplicate",
      "add",
      "edit",
      "fallback",
    ];

    for (const dict of [en, es, fr]) {
      for (const key of expectedKeys) {
        expect(dict.common.undoToast[key]).toBeTruthy();
      }
    }
  });

  it("uses unified Workout(s) copy across Workouts tab and Completion while keeping HIIT-specific labels as Timer across EN, ES, and FR", () => {
    expect(en.selectTimer.subGreeting).toBe("Choose or generate a workout to start");
    expect(en.selectTimer.noTimersTitle).toBe("No Workouts Yet");
    expect(en.selectTimer.noTimersText).toBe(
      "Create your own custom workout or let the AI coach design one for you."
    );
    expect(en.selectTimer.emptyTitle).toBe("No Workouts Yet");
    expect(en.selectTimer.emptySubtitle).toBe(
      "Create your first workout or browse the exercise library to start."
    );
    expect(en.selectTimer.reorderTitle).toBe("Rearrange Workouts");
    expect(en.selectTimer.deleteConfirmTitle).toBe("Delete Workouts");
    expect(en.selectTimer.deleteConfirmMessage).toBe(
      "Are you sure you want to delete the selected workout(s)?"
    );
    expect(en.completion.doneButton).toBe("Back to Workouts");

    expect(es.selectTimer.subGreeting).toBe("Elige o genera un entrenamiento para comenzar");
    expect(es.selectTimer.noTimersTitle).toBe("Aún no hay entrenamientos");
    expect(es.selectTimer.noTimersText).toBe(
      "Crea tu entrenamiento personalizado o deja que el entrenador de IA diseñe uno para ti."
    );
    expect(es.selectTimer.emptyTitle).toBe("Aún no hay entrenamientos");
    expect(es.selectTimer.emptySubtitle).toBe(
      "Crea tu primer entrenamiento o explora la biblioteca de ejercicios."
    );
    expect(es.selectTimer.reorderTitle).toBe("Reordenar Entrenamientos");
    expect(es.selectTimer.deleteConfirmTitle).toBe("Eliminar Entrenamientos");
    expect(es.selectTimer.deleteConfirmMessage).toBe(
      "¿Estás seguro de que deseas eliminar el o los entrenamientos seleccionados?"
    );
    expect(es.completion.doneButton).toBe("Volver a Entrenamientos");

    expect(fr.selectTimer.subGreeting).toBe(
      "Choisissez ou générez un entraînement pour commencer"
    );
    expect(fr.selectTimer.noTimersTitle).toBe("Aucun entraînement");
    expect(fr.selectTimer.noTimersText).toBe(
      "Créez votre entraînement personnalisé ou laissez le coach IA en concevoir un pour vous."
    );
    expect(fr.selectTimer.emptyTitle).toBe("Pas encore d'entraînements");
    expect(fr.selectTimer.emptySubtitle).toBe(
      "Créez votre premier entraînement ou explorez la bibliothèque."
    );
    expect(fr.selectTimer.reorderTitle).toBe("Réorganiser les Entraînements");
    expect(fr.selectTimer.deleteConfirmTitle).toBe("Supprimer les Entraînements");
    expect(fr.selectTimer.deleteConfirmMessage).toBe(
      "Es-tu sûr de vouloir supprimer le(s) entraînement(s) sélectionné(s) ?"
    );
    expect(fr.completion.doneButton).toBe("Retour aux Entraînements");

    // HIIT-specific labels remain Timer
    expect(en.selectTimer.timerTypeBadge).toBe("HIIT Timer");
    expect(en.selectTimer.aiGeneratedBadge).toBe("Generated Timer");
    expect(en.createTimer.titleCreate).toBe("Create Timer");
    expect(en.routines.timersSection).toBe("HIIT Timers");
  });

  it("provides localized duplicate confirmation toast copy across EN, ES, and FR", () => {
    expect(en.common.duplicatedToast).toBe("%{name} created");
    expect(es.common.duplicatedToast).toBe("%{name} creado");
    expect(fr.common.duplicatedToast).toBe("%{name} créé");
  });

  it("provides localized singular and plural completion streak pill copy across EN, ES, and FR", () => {
    expect(en.completion.streakPillSingular).toBe("🔥 1-Day Streak");
    expect(en.completion.streakPillPlural).toBe("🔥 %{count}-Day Streak");

    expect(es.completion.streakPillSingular).toBe("🔥 Racha de 1 Día");
    expect(es.completion.streakPillPlural).toBe("🔥 Racha de %{count} Días");

    expect(fr.completion.streakPillSingular).toBe("🔥 Série de 1 Jour");
    expect(fr.completion.streakPillPlural).toBe("🔥 Série de %{count} Jours");
  });

  it("provides localized Page Not Found alert copy and removes unused NotFoundScreen link key across EN, ES, and FR", () => {
    expect(en.notFound.title).toBe("Page Not Found");
    expect(en.notFound.message).toBeTruthy();

    expect(es.notFound.title).toBe("Página No Encontrada");
    expect(es.notFound.message).toBeTruthy();

    expect(fr.notFound.title).toBe("Page Introuvable");
    expect(fr.notFound.message).toBeTruthy();

    for (const dict of [en, es, fr]) {
      expect(dict.notFound.link).toBeUndefined();
    }
  });
});
