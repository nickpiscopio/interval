import { download, createLLMChatSession } from "react-native-executorch";
import {
  generateWorkout,
  generateWorkoutWithWhimsicalName,
} from "../timerGenerator";
import { resetTimerNameServiceForTests } from "../timerNameService";
import { INTERVAL_COLOR_PALETTE } from "../../model/Interval";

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
});
