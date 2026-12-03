import { download, createLLMChatSession } from "react-native-executorch";
import {
  generateWorkout,
  generateWorkoutWithWhimsicalName,
} from "../timerGenerator";
import { resetTimerNameServiceForTests } from "../timerNameService";
import { INTERVAL_COLOR_PALETTE, INTERVAL_COLORS } from "../../model/Interval";

describe("timerGenerator", () => {
  it("generates a workout for weight_loss goal and total area", () => {
    const timer = generateWorkout({
      goal: "weight_loss",
      area: "total",
      experience: "beginner",
    });

    expect(timer.name).toContain("Fat Burn");
    expect(timer.rounds).toBe(3);
    expect(timer.intervals.length).toBeGreaterThan(0);
    expect(timer.isAiGenerated).toBe(true);

    const firstExercise = timer.intervals[0];
    expect(firstExercise.duration).toBe(30);
    const firstRest = timer.intervals[1];
    expect(firstRest.duration).toBe(15);
  });

  it("generates workout for toned goal and intermediate experience", () => {
    const timer = generateWorkout({
      goal: "toned",
      area: "abs",
      experience: "intermediate",
    });

    expect(timer.name).toContain("Tone & Sculpt");
    expect(timer.rounds).toBe(4);
    expect(timer.intervals[0].duration).toBe(40);
    expect(timer.intervals[1].duration).toBe(15);
  });

  it("generates workout for bulk goal and advanced experience", () => {
    const timer = generateWorkout({
      goal: "bulk",
      area: "upper",
      experience: "advanced",
    });

    expect(timer.name).toContain("Strength Boost");
    expect(timer.rounds).toBe(4);
    expect(timer.intervals[0].duration).toBe(45);
    expect(timer.intervals[1].duration).toBe(15);
  });

  it("generates workout with surprise_me area", () => {
    const timer = generateWorkout({
      goal: "weight_loss",
      area: "surprise_me",
      experience: "beginner",
    });

    expect(timer.name).toBeTruthy();
    expect(timer.intervals.length).toBeGreaterThan(0);
  });

  it("generates workout for cardio and lower body areas", () => {
    const cardioTimer = generateWorkout({
      goal: "weight_loss",
      area: "cardio",
      experience: "intermediate",
    });
    expect(cardioTimer.name).toContain("HIIT Cardio");

    const lowerTimer = generateWorkout({
      goal: "toned",
      area: "lower",
      experience: "advanced",
    });
    expect(lowerTimer.name).toContain("Lower Body");
  });

  it("assigns only approved palette colors across all generated areas and rest intervals", () => {
    const areas = ["total", "abs", "lower", "cardio", "upper", "surprise"] as const;
    for (const area of areas) {
      const timer = generateWorkout({
        goal: "tone",
        area,
        experience: "intermediate",
      });
      for (const interval of timer.intervals) {
        expect(INTERVAL_COLOR_PALETTE).toContain(interval.color);
      }
    }
  });

  it("applies an optional overrideName in synchronous generateWorkout", () => {
    const timer = generateWorkout(
      { goal: "weight_loss", area: "lower", experience: "beginner" },
      "Spaghetti Leg Express"
    );
    expect(timer.name).toBe("Spaghetti Leg Express");
    expect(timer.isAiGenerated).toBe(true);
  });

  it("generates a workout with a whimsical on-device LLM title", async () => {
    resetTimerNameServiceForTests();
    (createLLMChatSession as jest.Mock).mockResolvedValueOnce({
      sendMessage: jest.fn(async () => ({
        messages: [{ role: "assistant", content: "Cardio Chaos Goblin" }],
        stats: [],
        finishReason: "stop",
      })),
      stop: jest.fn(),
      dispose: jest.fn(),
    });

    const timer = await generateWorkoutWithWhimsicalName({
      goal: "weight_loss",
      area: "cardio",
      experience: "intermediate",
    });

    expect(timer.name).toBe("Cardio Chaos Goblin");
    expect(timer.rounds).toBe(4);
    expect(timer.intervals.length).toBeGreaterThan(0);
    expect(timer.isAiGenerated).toBe(true);
    resetTimerNameServiceForTests();
  });

  it("falls back to a curated whimsical name in generateWorkoutWithWhimsicalName when offline", async () => {
    resetTimerNameServiceForTests();
    (download as jest.Mock).mockRejectedValueOnce(new Error("Offline"));

    const timer = await generateWorkoutWithWhimsicalName({
      goal: "tone",
      area: "abs",
      experience: "beginner",
    });

    expect(timer.name.split(" ").length).toBeGreaterThanOrEqual(2);
    expect(timer.name.split(" ").length).toBeLessThanOrEqual(4);
    expect(timer.isAiGenerated).toBe(true);
    resetTimerNameServiceForTests();
  });

  it("fills remaining slots cleanly when a targeted area has fewer exercises than advanced workoutCount", () => {
    const timer = generateWorkout({
      goal: "tone",
      area: "abs",
      experience: "advanced",
    });
    expect(timer.rounds).toBe(4);
    expect(timer.intervals.length).toBeGreaterThanOrEqual(11);
  });

  it("reserves INTERVAL_COLORS.blue exclusively for Rest intervals and assigns unique non-blue palette colors to distinct active exercises", () => {
    const areas = ["total", "abs", "lower", "cardio", "upper", "surprise"] as const;
    const experiences = ["beginner", "intermediate", "advanced"] as const;
    const activePalette = [
      INTERVAL_COLORS.green,
      INTERVAL_COLORS.emerald,
      INTERVAL_COLORS.purple,
      INTERVAL_COLORS.red,
      INTERVAL_COLORS.orange,
      INTERVAL_COLORS.yellow,
    ];

    for (const area of areas) {
      for (const experience of experiences) {
        const timer = generateWorkout({
          goal: "tone",
          area,
          experience,
        });

        const colorByExerciseId = new Map<string, string>();
        const exerciseIdByColor = new Map<string, string>();

        for (const interval of timer.intervals) {
          if (!interval.exerciseId) {
            // Rest interval
            expect(interval.color).toBe(INTERVAL_COLORS.blue);
          } else {
            // Active exercise interval must never use blue
            expect(interval.color).not.toBe(INTERVAL_COLORS.blue);
            expect(activePalette).toContain(interval.color);

            if (colorByExerciseId.has(interval.exerciseId)) {
              // Duplicate exercise gets the exact same color
              expect(interval.color).toBe(colorByExerciseId.get(interval.exerciseId));
            } else {
              colorByExerciseId.set(interval.exerciseId, interval.color);
              // Distinct exercises (up to 6) must receive distinct colors
              expect(exerciseIdByColor.has(interval.color)).toBe(false);
              exerciseIdByColor.set(interval.color, interval.exerciseId);
            }
          }
        }
      }
    }
  });

  it("assigns the exact same color to duplicate exercises when fallback repeats an exercise", () => {
    const randomSpy = jest.spyOn(Math, "random").mockReturnValue(0);
    try {
      // With Math.random() = 0, targeted abs advanced (6 slots) hits fallback
      // and collides with hiitCatalog[0] if already selected, or we can run until a duplicate occurs.
      // Force fallback collision by checking upper/abs/lower/cardio with Math.random() = 0.
      const timer = generateWorkout({
        goal: "tone",
        area: "abs",
        experience: "advanced",
      });
      const activeIntervals = timer.intervals.filter((i) => Boolean(i.exerciseId));
      const colorByExercise = new Map<string, string>();
      for (const interval of activeIntervals) {
        expect(interval.color).not.toBe(INTERVAL_COLORS.blue);
        if (colorByExercise.has(interval.exerciseId!)) {
          expect(interval.color).toBe(colorByExercise.get(interval.exerciseId!));
        } else {
          colorByExercise.set(interval.exerciseId!, interval.color);
        }
      }
      // Verify every Rest interval is blue
      const restIntervals = timer.intervals.filter((i) => !i.exerciseId);
      expect(restIntervals.length).toBeGreaterThan(0);
      expect(restIntervals.every((i) => i.color === INTERVAL_COLORS.blue)).toBe(true);
    } finally {
      randomSpy.mockRestore();
    }
  });
});
