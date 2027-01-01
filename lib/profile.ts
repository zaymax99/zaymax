import AsyncStorage from "@react-native-async-storage/async-storage";
import { normalizeCoach, type CoachPreferences } from "./training-coach";

import {
  getProfileGeneration,
  ProfileTaskSupersededError,
  runProfileTask,
} from "./profile-tasks";

export type UserProfile = {
  coach?: CoachPreferences;
  weightHistory?: { date: string; weightKg: number }[];
  weightKg?: number;
  heightCm?: number;
  birthDate?: string;
  onboardingCompleted: boolean;
  updatedAt?: string;
};

export type BmiLevel = "low" | "healthy" | "elevated" | "high";

export const PROFILE_STORAGE_KEY = "zaymax.profile.v1";
export const BIRTHDAY_CELEBRATION_KEY = "zaymax.birthday-celebration.v1";

const EMPTY_PROFILE: UserProfile = { onboardingCompleted: false };

export async function loadProfile(): Promise<UserProfile> {
  const raw = await AsyncStorage.getItem(PROFILE_STORAGE_KEY);
  if (!raw) return EMPTY_PROFILE;
  try {
    const parsed = JSON.parse(raw) as Partial<UserProfile>;
    return normalizeProfile(parsed);
  } catch {
    return EMPTY_PROFILE;
  }
}

export async function saveProfile(
  profile: UserProfile,
  generation = getProfileGeneration(),
) {
  const normalized = normalizeProfile({
    ...profile,
    updatedAt: new Date().toISOString(),
  });
  try {
    return await runProfileTask(
      async () => {
        const latest = normalized.coach ? await loadProfile() : undefined;
        const next = normalized.coach
          ? recordProfileWeight({
              ...normalized,
              weightHistory: latest?.weightHistory ?? normalized.weightHistory,
            })
          : normalized;
        await AsyncStorage.setItem(PROFILE_STORAGE_KEY, JSON.stringify(next));
        return next;
      },
      { generation },
    );
  } catch (error) {
    // Editors treat an authoritative reset/import as cancellation, then reload
    // the replacement profile instead of showing a misleading storage error.
    if (error instanceof ProfileTaskSupersededError) return undefined;
    throw error;
  }
}

export function normalizeProfile(profile: Partial<UserProfile>): UserProfile {
  const weightKg = Number(profile.weightKg);
  const heightCm = Number(profile.heightCm);
  const birthDate = isValidBirthDate(profile.birthDate)
    ? profile.birthDate
    : undefined;
  return {
    onboardingCompleted: Boolean(profile.onboardingCompleted),
    ...(normalizeCoach(profile.coach)
      ? { coach: normalizeCoach(profile.coach) }
      : {}),
    ...(Array.isArray(profile.weightHistory)
      ? {
          weightHistory: [
            ...new Map(
              profile.weightHistory
                .filter(
                  (item) =>
                    item &&
                    isValidBirthDate(item.date) &&
                    Number.isFinite(item.weightKg) &&
                    item.weightKg >= 20 &&
                    item.weightKg <= 500,
                )
                .map((item) => [
                  item.date,
                  { date: item.date, weightKg: item.weightKg },
                ]),
            ).values(),
          ]
            .sort((a, b) => a.date.localeCompare(b.date))
            .slice(-730),
        }
      : {}),
    weightKg:
      Number.isFinite(weightKg) && weightKg >= 20 && weightKg <= 500
        ? Number(weightKg.toFixed(1))
        : undefined,
    heightCm:
      Number.isFinite(heightCm) && heightCm >= 80 && heightCm <= 250
        ? Number(heightCm.toFixed(1))
        : undefined,
    birthDate,
    updatedAt:
      typeof profile.updatedAt === "string" ? profile.updatedAt : undefined,
  };
}

export function recordProfileWeight(
  profile: UserProfile,
  now = new Date(),
): UserProfile {
  if (!profile.weightKg || !Number.isFinite(profile.weightKg)) return profile;
  const date = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
  const history = profile.weightHistory ?? [];
  if (
    history.at(-1)?.weightKg === profile.weightKg &&
    history.at(-1)?.date !== date
  )
    return profile;
  return {
    ...profile,
    weightHistory: [
      ...history.filter((item) => item.date !== date),
      { date, weightKg: profile.weightKg },
    ].slice(-730),
  };
}

export function parseDecimalInput(value: string) {
  const normalized = value
    .trim()
    .replace(/\s*(?:kg|cm)$/i, "")
    .trim();
  if (!/^\d+(?:[.,]\d+)?$/.test(normalized)) return 0;
  const decimal = normalized.replace(",", ".");
  const parsed = Number(decimal);
  return Number.isFinite(parsed) ? parsed : 0;
}

export function parseBirthDateInput(value: string) {
  const trimmed = value.trim();
  const germanMatch = /^(\d{1,2})[./-](\d{1,2})[./-](\d{4})$/.exec(trimmed);
  if (germanMatch) {
    const [, day, month, year] = germanMatch;
    const iso = `${year}-${month.padStart(2, "0")}-${day.padStart(2, "0")}`;
    return isValidBirthDate(iso) ? iso : undefined;
  }
  return isValidBirthDate(trimmed) ? trimmed : undefined;
}

export function formatBirthDateInput(value?: string) {
  if (!isValidBirthDate(value)) return "";
  const [year, month, day] = value.split("-");
  // The editable field and its placeholder use DD.MM.YYYY in every language.
  return `${day}.${month}.${year}`;
}

export function isValidBirthDate(
  value?: string,
  now = new Date(),
): value is string {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  if (!(now instanceof Date) || !Number.isFinite(now.getTime())) return false;
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  const notAfterToday =
    year < now.getFullYear() ||
    (year === now.getFullYear() &&
      (month < now.getMonth() + 1 ||
        (month === now.getMonth() + 1 && day <= now.getDate())));
  return (
    year >= 1900 &&
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day &&
    notAfterToday
  );
}

export function formatBirthDate(value?: string, locale = "de-DE") {
  if (!isValidBirthDate(value)) return "—";
  const [year, month, day] = value.split("-").map(Number);
  return new Intl.DateTimeFormat(locale, {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(Date.UTC(year, month - 1, day)));
}

export function calculateAge(value?: string, now = new Date()) {
  if (!isValidBirthDate(value, now)) return undefined;
  const [year, month, day] = value.split("-").map(Number);
  let age = now.getFullYear() - year;
  if (
    now.getMonth() + 1 < month ||
    (now.getMonth() + 1 === month && now.getDate() < day)
  ) {
    age -= 1;
  }
  return Math.max(0, age);
}

export function calculateBmi(
  profile: Pick<UserProfile, "weightKg" | "heightCm">,
) {
  const weightKg = Number(profile.weightKg);
  const heightCm = Number(profile.heightCm);
  if (
    !Number.isFinite(weightKg) ||
    !Number.isFinite(heightCm) ||
    weightKg <= 0 ||
    heightCm <= 0
  )
    return undefined;
  const meters = heightCm / 100;
  const bmi = weightKg / (meters * meters);
  return Number.isFinite(bmi) ? Number(bmi.toFixed(1)) : undefined;
}

export function bmiLevel(bmi: number): BmiLevel {
  if (bmi < 18.5) return "low";
  if (bmi < 25) return "healthy";
  if (bmi < 30) return "elevated";
  return "high";
}

export function bmiMarkerPosition(bmi: number) {
  const minimum = 14;
  const maximum = 40;
  return Math.max(
    2,
    Math.min(98, ((bmi - minimum) / (maximum - minimum)) * 100),
  );
}

export function isBirthdayToday(value?: string, now = new Date()) {
  if (!isValidBirthDate(value, now)) return false;
  const [, month, day] = value.split("-").map(Number);
  return month === now.getMonth() + 1 && day === now.getDate();
}
