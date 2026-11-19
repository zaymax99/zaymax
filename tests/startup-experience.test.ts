import fs from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";
import {
  COLD_START_BUDGET_MS,
  getStartupMotion,
  isReturningToApp,
} from "../lib/startup-motion";

const startupSource = fs
  .readFileSync(
    path.join(process.cwd(), "components", "startup-experience.tsx"),
    "utf8",
  )
  .replace(/\r\n/g, "\n");
const activeWorkoutSource = fs.readFileSync(
  path.join(process.cwd(), "app", "workout", "active", "[id].tsx"),
  "utf8",
);

describe("startup and background workout experience", () => {
  it("ships the supplied wordmark and completes the cold-start intro in one second", () => {
    expect(
      fs.existsSync(
        path.join(process.cwd(), "assets", "images", "zaymax-wordmark.png"),
      ),
    ).toBe(true);
    expect(COLD_START_BUDGET_MS).toBeLessThanOrEqual(1000);
    expect(startupSource).toContain("getStartupMotion(");
    expect(startupSource).toContain("Date.now() - startedAt.current");
    expect(startupSource).toContain("motion.fadeDuration");
    expect(startupSource).toContain("<GoldAccent />");
    expect(startupSource).toContain("bottom: -26");
    expect(startupSource).not.toContain("tintColor:");
  });

  it("restores an active workout without replaying the intro on app resume", () => {
    expect(startupSource).toContain("loadActiveSession()");
    expect(startupSource).toContain('AppState.addEventListener("change"');
    expect(startupSource).toContain(
      'setPhase(restored || !introAllowed.current ? "done" : "intro")',
    );
    expect(startupSource).toContain("introAllowed.current = false");
    expect(activeWorkoutSource).toContain("calculateRunningWorkoutSeconds(");
    expect(activeWorkoutSource).not.toContain("pauseWorkoutClock");
  });

  it("keeps restore read-only so an orphaned snapshot cannot delete newer data", () => {
    expect(startupSource).toContain("loadWorkouts()");
    expect(startupSource).not.toContain("clearActiveSession");
    expect(startupSource).toContain(
      "currentSession?.startedAt !== activeSession.startedAt",
    );
  });

  it("reuses the initial restore on effect replay without a stuck checking screen", () => {
    expect(startupSource).toContain(
      "initialRestoreRef.current ??= restoreActiveWorkout()",
    );
    expect(startupSource).toContain("initialResultApplied.current = true");
    expect(startupSource).not.toContain("initialCheckStarted");
  });

  it.each([0, 100, 350, 660])(
    "includes %i ms of loading in the intro budget",
    (elapsed) => {
      const motion = getStartupMotion(elapsed, false)!;
      expect(motion).not.toBeNull();
      expect(elapsed + motion.fadeDelay + motion.fadeDuration).toBe(
        COLD_START_BUDGET_MS,
      );
      expect(motion.logoDelay + motion.logoDuration).toBeLessThan(
        motion.fadeDelay,
      );
      expect(
        motion.accentDelay + motion.accentInDuration + motion.accentOutDuration,
      ).toBeLessThanOrEqual(motion.fadeDelay);
    },
  );

  it("adds no animation wait for reduced motion or slow loading", () => {
    expect(getStartupMotion(0, true)).toBeNull();
    for (const elapsed of [661, 900, 2400, Infinity, NaN]) {
      expect(getStartupMotion(elapsed, false)).toBeNull();
    }
    expect(getStartupMotion(-500, false)).toEqual(getStartupMotion(0, false));
  });

  it("starts the time budget before language/provider hydration", () => {
    const root = fs.readFileSync(
      path.join(process.cwd(), "app/_layout.tsx"),
      "utf8",
    );
    expect(root).toContain("startupStartedAt = useRef(Date.now())");
    expect(root).toContain(
      "<StartupExperience startedAtMs={startupStartedAt.current}",
    );
    expect(startupSource).toContain("useRef(startedAtMs ?? Date.now())");
  });

  it("does not mistake iOS initial activation for returning from the background", () => {
    expect(isReturningToApp("inactive", "active", false, false)).toBe(false);
    expect(isReturningToApp("unknown", "active", false, false)).toBe(false);
    expect(isReturningToApp(null, "active", false, false)).toBe(false);
    expect(isReturningToApp("active", "active", true, true)).toBe(false);
    expect(isReturningToApp("inactive", "active", true, false)).toBe(true);
    expect(isReturningToApp("background", "active", false, true)).toBe(true);
  });
});
