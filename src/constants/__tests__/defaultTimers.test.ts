import { DEFAULT_AI_TIMERS } from "../defaultTimers";
import { INTERVAL_COLOR_PALETTE } from "../../model/Interval";

describe("defaultTimers Constants", () => {
  it("contains 5 default AI-generated timers with stable IDs, cleaned emoji names, descending order, and approved interval colors", () => {
    const expectedTimers = [
      { id: "default_day_1", name: "💥 Full Body Power Blast!" },
      { id: "default_day_2", name: "🔥 Six-Pack Turbo Abs" },
      { id: "default_day_3", name: "💪 Upper Body Muscle Mania" },
      { id: "default_day_4", name: "🦵 Thunder Legs" },
      { id: "default_day_5", name: "🧘‍♀️ Stretch & Chill" },
    ];

    expect(DEFAULT_AI_TIMERS.length).toBe(5);
    expect(DEFAULT_AI_TIMERS.map((t) => ({ id: t.id, name: t.name }))).toEqual(
      expectedTimers
    );

    for (let i = 0; i < DEFAULT_AI_TIMERS.length; i++) {
      const timer = DEFAULT_AI_TIMERS[i];
      expect(timer.name).not.toMatch(/^Day\s+\d+:/i);
      expect(timer.isAiGenerated).toBe(true);
      expect(timer.rounds).toBeGreaterThanOrEqual(1);
      expect(timer.intervals.length).toBeGreaterThan(0);

      if (i > 0) {
        expect(timer.createdAt).toBeLessThan(DEFAULT_AI_TIMERS[i - 1].createdAt!);
      }

      for (const interval of timer.intervals) {
        expect(interval.id).toBeTruthy();
        expect(interval.name).toBeTruthy();
        expect(interval.duration).toBeGreaterThan(0);
        expect(INTERVAL_COLOR_PALETTE).toContain(interval.color);
      }
    }
  });
});
