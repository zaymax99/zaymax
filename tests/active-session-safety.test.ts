import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

const activeSource = readFileSync(
  join(process.cwd(), "app", "workout", "active", "[id].tsx"),
  "utf8",
);
const homeSource = readFileSync(
  join(process.cwd(), "app", "(tabs)", "index.tsx"),
  "utf8",
);

describe("active workout session safety", () => {
  it("uses the shared write order and captures the data generation for session writes", () => {
    expect(activeSource).not.toContain("sessionWriteQueue");
    expect(activeSource).toContain("runWorkoutDataTask(");
    expect(activeSource).toContain(
      "saveActiveSession(session, expectedGeneration)",
    );
    expect(activeSource).toContain(
      "clearActiveSession(activeSession, expectedGeneration)",
    );
    expect(activeSource).toContain(
      "initializeActiveSession(initial, existing, expectedGeneration)",
    );
    expect(activeSource).toContain(
      "if (!session || finishingRef.current || abortingRef.current) return;",
    );
  });

  it("redirects deep links and home actions to an existing active workout", () => {
    expect(activeSource).toContain(
      "existing?.workoutId && existing.workoutId !== id",
    );
    expect(homeSource).toContain(
      "activeWorkoutId && activeWorkoutId !== workout.id",
    );
    expect(homeSource).toContain("showActiveWorkoutAlert(workout)");
  });

  it("lets a restored workout return home when no navigation history exists", () => {
    expect(activeSource).toMatch(
      /if \(router\.canGoBack\(\)\)\s*\{\s*router\.back\(\);\s*\} else \{\s*router\.replace\("\/"\);\s*\}/,
    );
  });

  it("keeps animated exercise card spacing explicit and respects reduced motion", () => {
    expect(activeSource).not.toContain('className="mt-3 bg-surface p-4"');
    expect(activeSource).toMatch(/marginTop: 12,\s*padding: 16,/);
    expect(activeSource).toMatch(
      /entering=\{\s*reduceMotion\s*\? undefined\s*: FadeInDown/,
    );
    expect(activeSource).toMatch(
      /layout=\{\s*reduceMotion\s*\? undefined\s*: Layout\.duration/,
    );
  });

  it("retains at least 44-point touch targets for the compact set controls", () => {
    expect(activeSource).toMatch(
      /accessibilityRole="checkbox"\s*hitSlop=\{5\}/,
    );
    expect(activeSource).toMatch(
      /accessibilityLabel=\{t\("Satz entfernen", "Remove set"\)\}\s*hitSlop=\{3\}/,
    );
    expect(activeSource).toMatch(
      /accessibilityLabel=\{t\("Satz hinzufügen", "Add set"\)\}\s*hitSlop=\{3\}/,
    );
  });
});
