import AsyncStorage from "@react-native-async-storage/async-storage";
import { Platform } from "react-native";

import { LANGUAGE_STORAGE_KEY, type AppLanguage } from "@/lib/i18n";
import { ZAYMAX_APP_GROUP } from "@/lib/lock-screen-widget";
import {
  STREAK_WEEKDAYS,
  localTrainingDate,
  type TrainingStreak,
} from "@/lib/training-streaks";
import { getZaymaxWidgetBridge } from "@/native-packages/zaymax-widget-bridge";

/** WidgetKit kind of `ZaymaxStreakWidget` in targets/ZaymaxNoteWidget. */
export const ZAYMAX_STREAK_WIDGET_KIND = "ZaymaxTrainingStreak";
/** App Group key holding the JSON payload read by the Swift provider. */
export const STREAK_WIDGET_PAYLOAD_KEY = "zaymax.widget.training-streak";

export type StreakWidgetLabels = {
  /** "Heute erledigt" */
  done: string;
  /** "Heute trainieren" */
  pending: string;
  /** "Heute Ruhetag" */
  rest: string;
  /** "Serie" */
  streak: string;
  /** "Rekord" */
  best: string;
  /** Shown when no training days are chosen yet. */
  setup: string;
  /** Seven one-letter weekday labels, Monday first. */
  weekdays: string[];
};

export type StreakWidgetDay = { planned: boolean; done: boolean };

export type StreakWidgetSnapshot = {
  version: 1;
  /** Local calendar day (YYYY-MM-DD) the snapshot describes. */
  today: string;
  hasPlan: boolean;
  currentStreak: number;
  bestStreak: number;
  todayPlanned: boolean;
  todayDone: boolean;
  /** Monday–Sunday of the week containing `today`. */
  weekDays: StreakWidgetDay[];
  /** Epoch milliseconds of the last write. */
  updatedAt: number;
  labels?: StreakWidgetLabels;
};

export type StreakWidgetUpdateStatus =
  | "updated"
  | "unchanged"
  | "unsupported"
  | "requires-native-build"
  | "storage-unavailable";

const LABELS: Record<AppLanguage, StreakWidgetLabels> = {
  de: {
    done: "Heute erledigt",
    pending: "Heute trainieren",
    rest: "Heute Ruhetag",
    streak: "Serie",
    best: "Rekord",
    setup: "Trainingstage in Zaymax wählen",
    weekdays: ["M", "D", "M", "D", "F", "S", "S"],
  },
  en: {
    done: "Done today",
    pending: "Train today",
    rest: "Rest day",
    streak: "Streak",
    best: "Best",
    setup: "Choose training days in Zaymax",
    weekdays: ["M", "T", "W", "T", "F", "S", "S"],
  },
  pl: {
    done: "Dziś zaliczone",
    pending: "Dziś trening",
    rest: "Dziś odpoczynek",
    streak: "Seria",
    best: "Rekord",
    setup: "Wybierz dni treningowe w Zaymax",
    weekdays: ["P", "W", "Ś", "C", "P", "S", "N"],
  },
};

export function streakWidgetLabels(language: AppLanguage): StreakWidgetLabels {
  return LABELS[language] ?? LABELS.de;
}

function count(value: number) {
  return Number.isFinite(value) && value > 0 ? Math.floor(value) : 0;
}

/** Pure mapping from the streak the app shows to the widget payload. */
export function buildStreakWidgetSnapshot(
  streak: TrainingStreak,
  options: { now?: Date; labels?: StreakWidgetLabels } = {},
): StreakWidgetSnapshot {
  const now = options.now ?? new Date();
  const monday = new Date(now);
  monday.setHours(12, 0, 0, 0);
  monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7));
  const credited = new Set(streak.creditedDates);
  const weekDays = Array.from({ length: 7 }, (_, index) => {
    const day = new Date(monday);
    day.setDate(monday.getDate() + index);
    return {
      planned: streak.plannedDays.includes(STREAK_WEEKDAYS[day.getDay()]),
      done: credited.has(localTrainingDate(day)),
    };
  });
  const snapshot: StreakWidgetSnapshot = {
    version: 1,
    today: localTrainingDate(now),
    hasPlan: streak.startedOn !== null || streak.nextTrainingDate !== null,
    currentStreak: count(streak.current),
    bestStreak: Math.max(count(streak.best), count(streak.current)),
    todayPlanned: streak.today !== "unplanned",
    todayDone: streak.today === "completed",
    weekDays,
    updatedAt: now.getTime(),
  };
  if (options.labels) snapshot.labels = options.labels;
  return snapshot;
}

/** Payload identity without the write timestamp. */
function contentKey(value: unknown): string | null {
  if (!value || typeof value !== "object") return null;
  const content: Record<string, unknown> = { ...value };
  delete content.updatedAt;
  return JSON.stringify(content);
}

async function storedLanguage(): Promise<AppLanguage> {
  try {
    const saved = await AsyncStorage.getItem(LANGUAGE_STORAGE_KEY);
    return saved === "en" || saved === "pl" ? saved : "de";
  } catch {
    return "de";
  }
}

/**
 * Mirrors the streak into the App Group and reloads the home-screen widget.
 * Never throws: web/Android, binaries without the bridge and storage
 * failures resolve to a status. Unchanged payloads are not rewritten.
 */
export async function updateStreakWidget(
  streak: TrainingStreak,
  options: { now?: Date; language?: AppLanguage } = {},
): Promise<StreakWidgetUpdateStatus> {
  try {
    if (Platform.OS !== "ios") return "unsupported";
    const bridge = getZaymaxWidgetBridge();
    if (!bridge) return "requires-native-build";

    const language = options.language ?? (await storedLanguage());
    const snapshot = buildStreakWidgetSnapshot(streak, {
      now: options.now,
      labels: streakWidgetLabels(language),
    });
    let previous: unknown = null;
    try {
      const raw = bridge.getString(STREAK_WIDGET_PAYLOAD_KEY, ZAYMAX_APP_GROUP);
      previous = raw ? JSON.parse(raw) : null;
    } catch {
      previous = null;
    }
    if (contentKey(previous) === contentKey(snapshot)) return "unchanged";

    const json = JSON.stringify(snapshot);
    const wrote = bridge.setString(
      STREAK_WIDGET_PAYLOAD_KEY,
      json,
      ZAYMAX_APP_GROUP,
    );
    if (!wrote) return "storage-unavailable";
    bridge.reloadWidget(ZAYMAX_STREAK_WIDGET_KIND);
    return "updated";
  } catch {
    return "storage-unavailable";
  }
}

/**
 * Removes the stored streak (e.g. after "delete all local data") so the
 * widget falls back to its placeholder right away. Never throws.
 */
export async function clearStreakWidget(): Promise<StreakWidgetUpdateStatus> {
  try {
    if (Platform.OS !== "ios") return "unsupported";
    const bridge = getZaymaxWidgetBridge();
    if (!bridge) return "requires-native-build";
    const wrote = bridge.setString(
      STREAK_WIDGET_PAYLOAD_KEY,
      "",
      ZAYMAX_APP_GROUP,
    );
    if (!wrote) return "storage-unavailable";
    bridge.reloadWidget(ZAYMAX_STREAK_WIDGET_KIND);
    return "updated";
  } catch {
    return "storage-unavailable";
  }
}
