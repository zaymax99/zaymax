import * as React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AppExperienceOverlay } from "../components/app-experience-overlay";
import { runProfileTask } from "../lib/profile-tasks";

vi.mock("@/lib/app-alert", async () => ({
  Alert: (await import("react-native")).Alert,
}));

const runtime = vi.hoisted(() => ({
  useState: vi.fn(),
  useRef: vi.fn(),
  useCallback: vi.fn(),
  useEffect: vi.fn(),
  getItem: vi.fn(),
  setItem: vi.fn(),
  removeItem: vi.fn(),
  success: vi.fn(),
  pathname: "/",
  profile: { onboardingCompleted: true, birthDate: "1995-09-23" } as {
    onboardingCompleted: boolean;
    birthDate?: string;
  },
}));
vi.mock("react", async (original) => ({
  ...(await original<typeof import("react")>()),
  useState: runtime.useState,
  useRef: runtime.useRef,
  useCallback: runtime.useCallback,
  useEffect: runtime.useEffect,
}));
vi.mock("react-native", () => ({
  Alert: { alert: vi.fn() },
  AppState: { addEventListener: () => ({ remove: vi.fn() }) },
  Modal: "Modal",
  KeyboardAvoidingView: "KeyboardAvoidingView",
  Platform: { OS: "ios" },
  ScrollView: "ScrollView",
  View: "View",
  Text: "Text",
  StyleSheet: { absoluteFill: {}, create: (value: unknown) => value },
}));
vi.mock("react-native-reanimated", () => ({
  default: { View: "AnimatedView" },
  FadeInDown: { duration: () => undefined },
  useSharedValue: (value: unknown) => ({ value }),
  useAnimatedStyle: (callback: () => unknown) => callback(),
  withDelay: (_delay: number, value: unknown) => value,
  withRepeat: (value: unknown) => value,
  withSequence: (...values: unknown[]) => values.at(-1),
  withTiming: (value: unknown) => value,
}));
vi.mock("expo-router", () => ({
  usePathname: () => runtime.pathname,
  useRouter: () => ({ push: vi.fn() }),
}));
vi.mock("@react-native-async-storage/async-storage", () => ({
  default: {
    getItem: runtime.getItem,
    setItem: runtime.setItem,
    removeItem: runtime.removeItem,
  },
}));
vi.mock("@/lib/profile", async () => ({
  ...(await import("../lib/profile")),
  loadProfile: async () => ({ ...runtime.profile }),
}));
vi.mock("@/lib/profile-tasks", async () => import("../lib/profile-tasks"));
vi.mock("@/lib/workouts", () => ({
  loadWorkouts: async () => [],
  loadActiveSession: async () => null,
}));
vi.mock("@/components/glass-material", () => ({
  GlassMaterial: "GlassMaterial",
}));
vi.mock("@/components/profile-form", () => ({ ProfileForm: "ProfileForm" }));
vi.mock("@/components/keyboard-dismiss-button", () => ({
  KeyboardDismissButton: "KeyboardDismissButton",
}));
vi.mock("@/components/motion-pressable", () => ({
  MotionPressable: "MotionPressable",
}));
vi.mock("@/hooks/use-colors", () => ({ useColors: () => ({}) }));
vi.mock("@/lib/glass-preferences", () => ({
  useGlassPreferences: () => ({ reduceMotion: true }),
}));
vi.mock("@/lib/i18n", () => ({
  useLanguage: () => ({ t: (de: string) => de }),
}));
vi.mock("@/lib/haptics", () => ({
  hapticSuccess: runtime.success,
  hapticTap: vi.fn(),
  hapticWarning: vi.fn(),
}));
vi.mock(
  "@/constants/zaymax-design",
  async () => import("../constants/zaymax-design"),
);

type Slot = {
  value?: unknown;
  deps?: unknown[];
  cleanup?: () => void;
  set?: (next: unknown) => void;
};
const hosts: OverlayHost[] = [];
const same = (left?: unknown[], right?: unknown[]) =>
  !!left &&
  !!right &&
  left.length === right.length &&
  left.every((value, index) => Object.is(value, right[index]));
class OverlayHost {
  slots: Slot[] = [];
  cursor = 0;
  effects: (() => void)[] = [];
  tree!: React.ReactNode;
  constructor() {
    hosts.push(this);
    runtime.useState.mockImplementation((initial: unknown) => {
      const index = this.cursor++;
      if (!this.slots[index]) {
        const slot: Slot = {
          value: typeof initial === "function" ? initial() : initial,
        };
        slot.set = (next) => {
          slot.value = typeof next === "function" ? next(slot.value) : next;
        };
        this.slots[index] = slot;
      }
      return [this.slots[index].value, this.slots[index].set];
    });
    runtime.useRef.mockImplementation((value: unknown) => {
      const index = this.cursor++;
      this.slots[index] ??= { value: { current: value } };
      return this.slots[index].value;
    });
    runtime.useCallback.mockImplementation(
      (value: unknown, deps: unknown[]) => {
        const index = this.cursor++;
        if (!same(this.slots[index]?.deps, deps))
          this.slots[index] = { value, deps };
        return this.slots[index].value;
      },
    );
    runtime.useEffect.mockImplementation(
      (callback: () => (() => void) | void, deps: unknown[]) => {
        const index = this.cursor++;
        const old = this.slots[index];
        if (same(old?.deps, deps)) return;
        const slot: Slot = { deps };
        this.slots[index] = slot;
        this.effects.push(() => {
          old?.cleanup?.();
          slot.cleanup = callback() || undefined;
        });
      },
    );
    this.update();
  }
  update() {
    this.cursor = 0;
    this.tree = AppExperienceOverlay();
    for (const effect of this.effects.splice(0)) effect();
  }
  async settle() {
    for (let pass = 0; pass < 8; pass++) {
      await flush();
      this.update();
    }
  }
  birthdayVisible() {
    const modals = React.Children.toArray(
      (this.tree as React.ReactElement<{ children: React.ReactNode }>).props
        .children,
    ) as React.ReactElement<{ visible: boolean }>[];
    return modals[1].props.visible;
  }
  unmount() {
    for (const slot of this.slots) slot.cleanup?.();
  }
}
async function flush() {
  for (let index = 0; index < 25; index++) await Promise.resolve();
}
function deferred() {
  let resolve!: () => void;
  const promise = new Promise<void>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}
const marker = "zaymax.birthday-celebration.v1";
let stored: Map<string, string>;
beforeEach(async () => {
  await runProfileTask(async () => undefined, { replaceData: true });
  vi.resetAllMocks();
  vi.useFakeTimers();
  vi.setSystemTime(new Date(2026, 8, 23, 23, 59, 59));
  vi.stubGlobal("React", React);
  runtime.pathname = "/";
  runtime.profile = { onboardingCompleted: true, birthDate: "1995-09-23" };
  stored = new Map();
  runtime.getItem.mockImplementation(
    async (key: string) => stored.get(key) ?? null,
  );
  runtime.setItem.mockImplementation(async (key: string, value: string) => {
    stored.set(key, value);
  });
  runtime.removeItem.mockImplementation(async (key: string) => {
    stored.delete(key);
  });
});
afterEach(() => {
  for (const host of hosts.splice(0)) host.unmount();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("birthday claim lifecycle", () => {
  it("does not claim or show yesterday's birthday after a read crosses midnight", async () => {
    const pending = deferred();
    runtime.getItem.mockImplementationOnce(async () => {
      await pending.promise;
      return null;
    });
    const host = new OverlayHost();
    await flush();
    vi.setSystemTime(new Date(2026, 8, 24, 0, 0, 1));
    pending.resolve();
    await host.settle();
    expect(host.birthdayVisible()).toBe(false);
    expect(runtime.setItem).not.toHaveBeenCalled();
    expect(runtime.success).not.toHaveBeenCalled();
  });

  it("releases a claim if the write crosses midnight without showing the greeting", async () => {
    const pending = deferred();
    runtime.setItem.mockImplementationOnce(
      async (key: string, value: string) => {
        await pending.promise;
        stored.set(key, value);
      },
    );
    const host = new OverlayHost();
    await flush();
    vi.setSystemTime(new Date(2026, 8, 24, 0, 0, 1));
    pending.resolve();
    await host.settle();
    expect(host.birthdayVisible()).toBe(false);
    expect(stored.has(marker)).toBe(false);
    expect(runtime.removeItem).toHaveBeenCalledWith(marker);
  });

  it("does not consume the greeting when a workout starts during its read", async () => {
    const pending = deferred();
    runtime.getItem.mockImplementationOnce(async () => {
      await pending.promise;
      return null;
    });
    const host = new OverlayHost();
    await flush();
    runtime.pathname = "/workout/active/push";
    host.update();
    pending.resolve();
    await host.settle();
    expect(stored.has(marker)).toBe(false);
    expect(host.birthdayVisible()).toBe(false);
    runtime.pathname = "/";
    await host.settle();
    expect(host.birthdayVisible()).toBe(true);
  });

  it("releases a never-shown claim on a workout route change during its write", async () => {
    const pending = deferred();
    runtime.setItem.mockImplementationOnce(
      async (key: string, value: string) => {
        await pending.promise;
        stored.set(key, value);
      },
    );
    const host = new OverlayHost();
    await flush();
    runtime.pathname = "/workout/active/push";
    host.update();
    pending.resolve();
    await host.settle();
    expect(host.birthdayVisible()).toBe(false);
    expect(stored.has(marker)).toBe(false);
    runtime.pathname = "/";
    await host.settle();
    expect(host.birthdayVisible()).toBe(true);
    expect(stored.get(marker)).toBe("2026-1995-09-23");
    expect(runtime.success).toHaveBeenCalledOnce();
  });

  it("never removes an imported token while releasing a stale generation's claim", async () => {
    const pending = deferred();
    runtime.setItem.mockImplementationOnce(
      async (key: string, value: string) => {
        await pending.promise;
        stored.set(key, value);
      },
    );
    const host = new OverlayHost();
    await flush();
    runtime.profile = { onboardingCompleted: true };
    const imported = runProfileTask(
      async () => {
        stored.set(marker, "imported-marker");
      },
      { replaceData: true },
    );
    pending.resolve();
    await imported;
    await host.settle();
    expect(stored.get(marker)).toBe("imported-marker");
    expect(runtime.removeItem).not.toHaveBeenCalled();
    expect(host.birthdayVisible()).toBe(false);
  });

  it("retains a previously displayed birthday token and never celebrates twice", async () => {
    stored.set(marker, "2026-1995-09-23");
    const host = new OverlayHost();
    await host.settle();
    expect(host.birthdayVisible()).toBe(false);
    expect(runtime.setItem).not.toHaveBeenCalled();
    expect(runtime.removeItem).not.toHaveBeenCalled();
  });
});
