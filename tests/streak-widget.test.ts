import { readFileSync } from "node:fs";
import path from "node:path";

import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  STREAK_WIDGET_PAYLOAD_KEY,
  ZAYMAX_STREAK_WIDGET_KIND,
  buildStreakWidgetSnapshot,
  streakWidgetLabels,
  updateStreakWidget,
} from "../lib/streak-widget";
import type { TrainingStreak } from "../lib/training-streaks";

const native = vi.hoisted(() => ({
  getBridge: vi.fn(),
  platform: { OS: "ios" as string },
  getItem: vi.fn(),
}));

vi.mock("react-native", () => ({ Platform: native.platform }));
vi.mock("@react-native-async-storage/async-storage", () => ({
  default: { getItem: native.getItem },
}));
vi.mock("@/native-packages/zaymax-widget-bridge", () => ({
  getZaymaxWidgetBridge: native.getBridge,
}));

const APP_GROUP = "group.com.app.zaymax";
// Wednesday 2026-11-18; the week runs Mon 16 – Sun 22.
const NOW = new Date("2026-11-18T15:00:00");

const streak: TrainingStreak = {
  current: 3,
  best: 7,
  today: "completed",
  startedOn: "2026-10-01",
  plannedDays: ["monday", "wednesday", "friday"],
  creditedDates: ["2026-11-13", "2026-11-16", "2026-11-18"],
  lastMissedDate: null,
  nextTrainingDate: "2026-11-20",
};

function makeBridge(initial?: string) {
  const values = new Map<string, string>();
  if (initial !== undefined) values.set(STREAK_WIDGET_PAYLOAD_KEY, initial);
  return {
    values,
    setString: vi.fn((key: string, value: string) => {
      values.set(key, value);
      return true;
    }),
    getString: vi.fn((key: string) => values.get(key) ?? null),
    reloadWidget: vi.fn(),
  };
}

beforeEach(() => {
  vi.resetAllMocks();
  native.platform.OS = "ios";
  native.getItem.mockResolvedValue("de");
});

describe("buildStreakWidgetSnapshot", () => {
  it("maps the displayed streak to a Monday–Sunday week", () => {
    expect(buildStreakWidgetSnapshot(streak, { now: NOW })).toEqual({
      version: 1,
      today: "2026-11-18",
      hasPlan: true,
      currentStreak: 3,
      bestStreak: 7,
      todayPlanned: true,
      todayDone: true,
      weekDays: [
        { planned: true, done: true },
        { planned: false, done: false },
        { planned: true, done: true },
        { planned: false, done: false },
        { planned: true, done: false },
        { planned: false, done: false },
        { planned: false, done: false },
      ],
      updatedAt: NOW.getTime(),
    });
  });

  it("treats Sunday as the last day of the current week", () => {
    const sunday = new Date("2026-11-22T23:30:00");
    const snapshot = buildStreakWidgetSnapshot(
      {
        ...streak,
        today: "pending",
        plannedDays: ["sunday"],
        creditedDates: ["2026-11-15", "2026-11-22"],
      },
      { now: sunday },
    );
    expect(snapshot.today).toBe("2026-11-22");
    expect(snapshot.todayDone).toBe(false);
    expect(snapshot.weekDays.map((day) => day.planned)).toEqual([
      false,
      false,
      false,
      false,
      false,
      false,
      true,
    ]);
    // 2026-11-15 is the previous Sunday and must not appear this week.
    expect(snapshot.weekDays.filter((day) => day.done)).toHaveLength(1);
    expect(snapshot.weekDays[6].done).toBe(true);
  });

  it("marks a missing plan and sanitises counters", () => {
    const snapshot = buildStreakWidgetSnapshot(
      {
        ...streak,
        current: Number.NaN,
        best: -2,
        today: "unplanned",
        startedOn: null,
        nextTrainingDate: null,
        plannedDays: [],
        creditedDates: [],
      },
      { now: NOW },
    );
    expect(snapshot).toMatchObject({
      hasPlan: false,
      currentStreak: 0,
      bestStreak: 0,
      todayPlanned: false,
      todayDone: false,
    });
  });

  it("provides seven weekday letters in every language", () => {
    for (const language of ["de", "en", "pl"] as const) {
      const labels = streakWidgetLabels(language);
      expect(labels.weekdays).toHaveLength(7);
      expect(labels.done).toBeTruthy();
    }
    expect(streakWidgetLabels("de").done).toBe("Heute erledigt");
    expect(streakWidgetLabels("de").pending).toBe("Heute trainieren");
  });
});

describe("updateStreakWidget", () => {
  it("is a no-op outside iOS", async () => {
    native.platform.OS = "android";
    await expect(updateStreakWidget(streak, { now: NOW })).resolves.toBe(
      "unsupported",
    );
    expect(native.getBridge).not.toHaveBeenCalled();
  });

  it("reports binaries without the bridge", async () => {
    native.getBridge.mockReturnValue(null);
    await expect(updateStreakWidget(streak, { now: NOW })).resolves.toBe(
      "requires-native-build",
    );
  });

  it("writes the payload to the App Group and reloads only the streak widget", async () => {
    const bridge = makeBridge();
    native.getBridge.mockReturnValue(bridge);
    native.getItem.mockResolvedValue("en");

    await expect(updateStreakWidget(streak, { now: NOW })).resolves.toBe(
      "updated",
    );
    expect(bridge.setString).toHaveBeenCalledWith(
      STREAK_WIDGET_PAYLOAD_KEY,
      expect.any(String),
      APP_GROUP,
    );
    const payload = JSON.parse(bridge.values.get(STREAK_WIDGET_PAYLOAD_KEY)!);
    expect(payload).toMatchObject({
      currentStreak: 3,
      bestStreak: 7,
      todayDone: true,
      labels: { done: "Done today", streak: "Streak" },
    });
    expect(bridge.reloadWidget).toHaveBeenCalledTimes(1);
    expect(bridge.reloadWidget).toHaveBeenCalledWith(ZAYMAX_STREAK_WIDGET_KIND);
  });

  it("skips writes and reloads when only the timestamp would change", async () => {
    const bridge = makeBridge();
    native.getBridge.mockReturnValue(bridge);
    await updateStreakWidget(streak, { now: NOW });
    await expect(
      updateStreakWidget(streak, {
        now: new Date(NOW.getTime() + 60_000),
      }),
    ).resolves.toBe("unchanged");
    expect(bridge.setString).toHaveBeenCalledTimes(1);
    expect(bridge.reloadWidget).toHaveBeenCalledTimes(1);

    await expect(
      updateStreakWidget({ ...streak, current: 4 }, { now: NOW }),
    ).resolves.toBe("updated");
    await expect(
      updateStreakWidget(
        { ...streak, current: 4 },
        { now: NOW, language: "pl" },
      ),
    ).resolves.toBe("updated");
    expect(bridge.reloadWidget).toHaveBeenCalledTimes(3);
  });

  it("rewrites a corrupt stored payload", async () => {
    const bridge = makeBridge("{not json");
    native.getBridge.mockReturnValue(bridge);
    await expect(updateStreakWidget(streak, { now: NOW })).resolves.toBe(
      "updated",
    );
  });

  it("falls back to German labels when the language cannot be read", async () => {
    const bridge = makeBridge();
    native.getBridge.mockReturnValue(bridge);
    native.getItem.mockRejectedValue(new Error("storage"));
    await updateStreakWidget(streak, { now: NOW });
    expect(
      JSON.parse(bridge.values.get(STREAK_WIDGET_PAYLOAD_KEY)!).labels.done,
    ).toBe("Heute erledigt");
  });

  it("returns statuses instead of throwing on native failures", async () => {
    const refused = makeBridge();
    refused.setString.mockReturnValue(false);
    native.getBridge.mockReturnValue(refused);
    await expect(updateStreakWidget(streak, { now: NOW })).resolves.toBe(
      "storage-unavailable",
    );
    expect(refused.reloadWidget).not.toHaveBeenCalled();

    const throwing = makeBridge();
    throwing.setString.mockImplementation(() => {
      throw new Error("native");
    });
    native.getBridge.mockReturnValue(throwing);
    await expect(updateStreakWidget(streak, { now: NOW })).resolves.toBe(
      "storage-unavailable",
    );

    native.getBridge.mockImplementation(() => {
      throw new Error("module");
    });
    await expect(updateStreakWidget(streak, { now: NOW })).resolves.toBe(
      "storage-unavailable",
    );
  });
});

describe("native streak widget sources", () => {
  const widgetDir = path.join(process.cwd(), "targets", "ZaymaxNoteWidget");
  const read = (...parts: string[]) =>
    readFileSync(path.join(widgetDir, ...parts), "utf8").replace(/\r\n/g, "\n");
  const source = read("ZaymaxStreakWidget.swift");

  it("registers the widget in the existing bundle", () => {
    expect(read("ZaymaxNoteWidget.swift")).toMatch(
      /struct ZaymaxNoteWidgetBundle: WidgetBundle \{[\s\S]*ZaymaxPinnedNoteWidget\(\)[\s\S]*ZaymaxStreakWidget\(\)[\s\S]*ZaymaxWorkoutLiveActivity\(\)/,
    );
  });

  it("reads the same App Group key and widget kind as the app", () => {
    expect(source).toContain(`"${APP_GROUP}"`);
    expect(source).toContain(`"${STREAK_WIDGET_PAYLOAD_KEY}"`);
    expect(source).toContain(`let kind = "${ZAYMAX_STREAK_WIDGET_KIND}"`);
    expect(source).toContain('.widgetURL(URL(string: "zaymax://"))');
    expect(source).toContain("policy: .atEnd");
  });

  it.each(["de", "en", "pl"])(
    "localizes every streak widget string in %s",
    (language) => {
      const strings = read(`${language}.lproj`, "Localizable.strings");
      const entries = new Map(
        [...strings.matchAll(/^"([^"\n]+)"\s*=\s*"([^"\n]+)";$/gm)].map(
          (match) => [match[1], match[2]],
        ),
      );
      const keys = new Set(
        [...source.matchAll(/"(streak\.[a-z.]+)"/g)].map((match) => match[1]),
      );
      expect(keys.size).toBeGreaterThanOrEqual(10);
      for (const key of keys) {
        expect(entries.get(key), `${language}: ${key}`).toBeTruthy();
      }
      expect(entries.get("streak.weekdays")?.split(",")).toHaveLength(7);
    },
  );
});
