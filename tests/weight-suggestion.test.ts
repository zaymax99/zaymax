import { describe, expect, it } from "vitest";

import {
  formatSuggestedWeight,
  suggestNextWeight,
  suggestionChangesSets,
  weightIncrement,
} from "../lib/weight-suggestion";

const targets = (reps: number, count = 3) =>
  Array.from({ length: count }, () => ({ reps }));
const sets = (reps: number[], weightKg: number | null | undefined) =>
  reps.map((value, index) => ({
    setNumber: index + 1,
    reps: value,
    weightKg,
  }));

describe("suggestNextWeight", () => {
  it("adds 2.5 kg when every set hit its target reps", () => {
    expect(
      suggestNextWeight({
        lastSets: sets([10, 10, 10], 20),
        targets: targets(10),
        unit: "kg",
      }),
    ).toEqual({
      weightKg: 22.5,
      displayWeight: 22.5,
      increment: 2.5,
      previousWeightKg: 20,
    });
  });

  it("counts more reps than planned as a hit", () => {
    expect(
      suggestNextWeight({
        lastSets: sets([12, 11, 10], 60),
        targets: targets(10),
        unit: "kg",
      })?.weightKg,
    ).toBe(62.5);
  });

  it("uses the per-set targets of a varied plan", () => {
    const plan = [{ reps: 12 }, { reps: 10 }, { reps: 8 }];
    expect(
      suggestNextWeight({
        lastSets: sets([12, 10, 8], 40),
        targets: plan,
        unit: "kg",
      })?.weightKg,
    ).toBe(42.5);
    expect(
      suggestNextWeight({
        lastSets: sets([12, 9, 8], 40),
        targets: plan,
        unit: "kg",
      }),
    ).toBeNull();
  });

  it("does not suggest when a set fell short of its target", () => {
    expect(
      suggestNextWeight({
        lastSets: sets([10, 10, 8], 20),
        targets: targets(10),
        unit: "kg",
      }),
    ).toBeNull();
  });

  it("does not suggest when not every planned set was done", () => {
    expect(
      suggestNextWeight({
        lastSets: sets([10, 10], 20),
        targets: targets(10),
        unit: "kg",
      }),
    ).toBeNull();
    // Unperformed (0-rep) sets do not count as done.
    expect(
      suggestNextWeight({
        lastSets: sets([10, 10, 0], 20),
        targets: targets(10),
        unit: "kg",
      }),
    ).toBeNull();
  });

  it("orders sets by set number before matching targets", () => {
    const shuffled = [
      { setNumber: 3, reps: 8, weightKg: 30 },
      { setNumber: 1, reps: 12, weightKg: 30 },
      { setNumber: 2, reps: 10, weightKg: 30 },
    ];
    expect(
      suggestNextWeight({
        lastSets: shuffled,
        targets: [{ reps: 12 }, { reps: 10 }, { reps: 8 }],
        unit: "kg",
      })?.weightKg,
    ).toBe(32.5);
  });

  it.each([0, null, undefined])(
    "skips bodyweight exercises (weight %s)",
    (weightKg) => {
      expect(
        suggestNextWeight({
          lastSets: sets([15, 15, 15], weightKg),
          targets: targets(15),
          unit: "kg",
        }),
      ).toBeNull();
    },
  );

  it("skips pyramids and drop sets without one straight weight", () => {
    expect(
      suggestNextWeight({
        lastSets: [
          { setNumber: 1, reps: 10, weightKg: 20 },
          { setNumber: 2, reps: 10, weightKg: 22.5 },
          { setNumber: 3, reps: 10, weightKg: 25 },
        ],
        targets: targets(10),
        unit: "kg",
      }),
    ).toBeNull();
  });

  it("uses a smaller step for light weights", () => {
    expect(
      suggestNextWeight({
        lastSets: sets([12, 12, 12], 8),
        targets: targets(12),
        unit: "kg",
      })?.weightKg,
    ).toBe(9);
    expect(weightIncrement(19.5, "kg")).toBe(1);
    expect(weightIncrement(20, "kg")).toBe(2.5);
  });

  it("steps in pounds for lbs users", () => {
    // 100 lbs stored in kg.
    const kg = 100 / 2.20462;
    const suggestion = suggestNextWeight({
      lastSets: sets([8, 8, 8], kg),
      targets: targets(8),
      unit: "lbs",
    });
    expect(suggestion?.displayWeight).toBe(105);
    expect(suggestion?.increment).toBe(5);
    expect(suggestion?.weightKg).toBeCloseTo(105 / 2.20462, 6);
    expect(weightIncrement(30, "lbs")).toBe(2.5);
  });

  it("ignores extra sets beyond today's plan", () => {
    expect(
      suggestNextWeight({
        lastSets: sets([10, 10, 10, 6], 50),
        targets: targets(10),
        unit: "kg",
      })?.weightKg,
    ).toBe(52.5);
  });

  it("returns nothing without a plan or beyond the weight limit", () => {
    expect(
      suggestNextWeight({
        lastSets: sets([10], 20),
        targets: [],
        unit: "kg",
      }),
    ).toBeNull();
    expect(
      suggestNextWeight({
        lastSets: sets([1], 4999),
        targets: targets(1, 1),
        unit: "kg",
      }),
    ).toBeNull();
  });
});

describe("suggestion helpers", () => {
  const suggestion = suggestNextWeight({
    lastSets: sets([10, 10, 10], 20),
    targets: targets(10),
    unit: "kg",
  })!;

  it("only offers the suggestion while an open set is still lighter", () => {
    expect(suggestionChangesSets(suggestion, [20, 20], "kg")).toBe(true);
    expect(suggestionChangesSets(suggestion, [null], "kg")).toBe(true);
    expect(suggestionChangesSets(suggestion, [22.5, 25], "kg")).toBe(false);
    expect(suggestionChangesSets(suggestion, [], "kg")).toBe(false);
  });

  it("formats with the user's decimal separator", () => {
    expect(formatSuggestedWeight(suggestion, "kg", true)).toBe("22,5 kg");
    expect(formatSuggestedWeight(suggestion, "kg", false)).toBe("22.5 kg");
  });
});
