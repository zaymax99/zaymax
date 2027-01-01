import * as React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { AppExperienceOverlay } from "../components/app-experience-overlay";
import { runProfileTask } from "../lib/profile-tasks";
import type { UserProfile } from "../lib/profile";

vi.mock("@/lib/app-alert", async () => ({
  Alert: (await import("react-native")).Alert,
}));

const mocks = vi.hoisted(() => ({
  useState: vi.fn(),
  useRef: vi.fn(),
  useCallback: vi.fn(),
  useEffect: vi.fn(),
  loadProfile: vi.fn(),
  saveProfile: vi.fn(),
  appStateListener: vi.fn(),
  platform: { OS: "ios" },
  reduceMotion: true,
}));

vi.mock("react", async (importOriginal) => ({
  ...(await importOriginal<typeof import("react")>()),
  useState: mocks.useState,
  useRef: mocks.useRef,
  useCallback: mocks.useCallback,
  useEffect: mocks.useEffect,
}));
vi.mock("react-native", () => ({
  Alert: { alert: vi.fn() },
  AppState: {
    addEventListener: (_event: string, listener: (state: string) => void) => {
      mocks.appStateListener(listener);
      return { remove: vi.fn() };
    },
  },
  Keyboard: { dismiss: vi.fn() },
  KeyboardAvoidingView: "KeyboardAvoidingView",
  Modal: "Modal",
  Platform: mocks.platform,
  ScrollView: "ScrollView",
  StyleSheet: {
    absoluteFill: {},
    create: (value: unknown) => value,
  },
  Text: "Text",
  TextInput: "TextInput",
  View: "View",
}));
vi.mock("react-native-reanimated", () => ({
  default: { View: "AnimatedView" },
  FadeInDown: {
    duration: () => undefined,
    springify: () => ({ damping: () => undefined }),
  },
  useAnimatedStyle: (factory: () => unknown) => factory(),
  useSharedValue: (value: unknown) => ({ value }),
  withDelay: (_delay: number, value: unknown) => value,
  withRepeat: (value: unknown) => value,
  withSequence: (...values: unknown[]) => values.at(-1),
  withTiming: (value: unknown) => value,
}));
vi.mock("expo-router", () => ({
  usePathname: () => "/",
  useRouter: () => ({ push: vi.fn() }),
}));
vi.mock("@react-native-async-storage/async-storage", () => ({
  default: { getItem: vi.fn(), setItem: vi.fn() },
}));
vi.mock("@/lib/profile", async () => ({
  ...(await import("../lib/profile")),
  BIRTHDAY_CELEBRATION_KEY: "zaymax.birthday-celebration.v1",
  isBirthdayToday: () => false,
  loadProfile: mocks.loadProfile,
  saveProfile: mocks.saveProfile,
}));
vi.mock("@/lib/profile-tasks", async () => import("../lib/profile-tasks"));
vi.mock("@/lib/workouts", () => ({
  loadActiveSession: async () => null,
  loadWorkouts: async () => [],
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
vi.mock("@/hooks/use-colors", () => ({
  useColors: () => ({
    background: "#000",
    foreground: "#fff",
    muted: "#888",
    border: "#222",
  }),
}));
vi.mock("@/lib/glass-preferences", () => ({
  useGlassPreferences: () => ({ reduceMotion: mocks.reduceMotion }),
}));
vi.mock("@/lib/i18n", () => ({
  useLanguage: () => ({ language: "de", t: (de: string) => de }),
  usesDecimalComma: () => true,
}));
vi.mock("@/lib/haptics", () => ({
  hapticSuccess: vi.fn(),
  hapticTap: vi.fn(),
  hapticWarning: vi.fn(),
}));
vi.mock(
  "@/constants/zaymax-design",
  async () => import("../constants/zaymax-design"),
);

type StateSlot = { value: unknown; setter: (next: unknown) => void };
type RefSlot = { current: unknown };
type CallbackSlot = { value: unknown; dependencies: readonly unknown[] };
type EffectSlot = {
  callback: () => void | (() => void);
  cleanup?: () => void;
  dependencies?: readonly unknown[];
  pending: boolean;
};

class OverlayHost {
  private stateCursor = 0;
  private refCursor = 0;
  private callbackCursor = 0;
  private effectCursor = 0;
  private states: StateSlot[] = [];
  private refs: RefSlot[] = [];
  private callbacks: CallbackSlot[] = [];
  private effects: EffectSlot[] = [];
  tree!: React.ReactElement;

  constructor(
    private readonly component: () => React.ReactElement = AppExperienceOverlay,
  ) {
    this.render();
    this.commitEffects();
  }

  private useState(initial: unknown) {
    const index = this.stateCursor++;
    if (!this.states[index]) {
      const slot: StateSlot = {
        value: typeof initial === "function" ? initial() : initial,
        setter: (next) => {
          slot.value = typeof next === "function" ? next(slot.value) : next;
        },
      };
      this.states[index] = slot;
    }
    return [this.states[index].value, this.states[index].setter];
  }

  private useRef(initial: unknown) {
    const index = this.refCursor++;
    this.refs[index] ??= { current: initial };
    return this.refs[index];
  }

  private useCallback(callback: unknown, dependencies: readonly unknown[]) {
    const index = this.callbackCursor++;
    const old = this.callbacks[index];
    if (
      !old ||
      dependencies.length !== old.dependencies.length ||
      dependencies.some(
        (value, offset) => !Object.is(value, old.dependencies[offset]),
      )
    ) {
      this.callbacks[index] = { value: callback, dependencies };
    }
    return this.callbacks[index].value;
  }

  private useEffect(
    callback: () => void | (() => void),
    dependencies?: readonly unknown[],
  ) {
    const index = this.effectCursor++;
    const old = this.effects[index];
    const changed =
      !old ||
      !dependencies ||
      !old.dependencies ||
      dependencies.length !== old.dependencies.length ||
      dependencies.some(
        (value, offset) => !Object.is(value, old.dependencies?.[offset]),
      );
    if (changed) {
      old?.cleanup?.();
      this.effects[index] = { callback, dependencies, pending: true };
    }
  }

  render() {
    mocks.useState.mockImplementation(this.useState.bind(this));
    mocks.useRef.mockImplementation(this.useRef.bind(this));
    mocks.useCallback.mockImplementation(this.useCallback.bind(this));
    mocks.useEffect.mockImplementation(this.useEffect.bind(this));
    this.stateCursor = 0;
    this.refCursor = 0;
    this.callbackCursor = 0;
    this.effectCursor = 0;
    // The hooks above provide an isolated host without mounting native UI.
    this.tree = this.component();
    return this.tree;
  }

  commitEffects() {
    this.effects.forEach((effect) => {
      if (!effect.pending) return;
      effect.pending = false;
      effect.cleanup = effect.callback() || undefined;
    });
  }

  update() {
    this.render();
    this.commitEffects();
  }

  unmount() {
    this.effects.forEach((effect) => effect.cleanup?.());
  }
}

function findAll(
  node: React.ReactNode,
  type: unknown,
): React.ReactElement<Record<string, unknown>>[] {
  const matches: React.ReactElement<Record<string, unknown>>[] = [];
  for (const child of React.Children.toArray(node)) {
    if (!React.isValidElement<{ children?: React.ReactNode }>(child)) continue;
    if (child.type === type)
      matches.push(child as React.ReactElement<Record<string, unknown>>);
    matches.push(...findAll(child.props.children, type));
  }
  return matches;
}

async function flush() {
  for (let index = 0; index < 30; index += 1) await Promise.resolve();
}

beforeEach(() => {
  vi.stubGlobal("React", React);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.resetAllMocks();
  mocks.platform.OS = "ios";
  mocks.reduceMotion = true;
});

describe("global profile experience after local-data replacement", () => {
  it("preserves the actual onboarding form draft when the app resumes", async () => {
    const { ProfileForm } = await vi.importActual<
      typeof import("../components/profile-form")
    >("../components/profile-form");
    mocks.loadProfile.mockImplementation(async () => ({
      onboardingCompleted: false,
    }));
    const host = new OverlayHost();
    await flush();
    host.update();
    const form = new OverlayHost(() =>
      ProfileForm(
        findAll(host.tree, "ProfileForm")[0].props as React.ComponentProps<
          typeof ProfileForm
        >,
      ),
    );
    const fields = () =>
      React.Children.toArray(
        (form.tree as React.ReactElement<{ children?: React.ReactNode }>).props
          .children,
      ).filter(
        (
          child,
        ): child is React.ReactElement<{
          label: string;
          value: string;
          onChangeText: (value: string) => void;
        }> =>
          React.isValidElement<{ label?: string }>(child) &&
          "label" in child.props,
      );
    try {
      form.update();
      fields()[0].props.onChangeText("82,5");
      fields()[1].props.onChangeText("181");
      fields()[2].props.onChangeText("23.09.1995");
      form.update();
      expect(fields().map((field) => field.props.value)).toEqual([
        "82,5",
        "181",
        "23.09.1995",
      ]);

      const resume = mocks.appStateListener.mock.calls.at(-1)![0];
      resume("active");
      await flush();
      host.update();
      form.update();
      form.update();
      expect(fields().map((field) => field.props.value)).toEqual([
        "82,5",
        "181",
        "23.09.1995",
      ]);
    } finally {
      form.unmount();
      host.unmount();
    }
  });

  it("still refreshes the saved profile on resume outside onboarding", async () => {
    let stored: UserProfile = { onboardingCompleted: true, weightKg: 75 };
    mocks.loadProfile.mockImplementation(async () => ({ ...stored }));
    const host = new OverlayHost();
    try {
      await flush();
      host.update();
      stored = { onboardingCompleted: true, weightKg: 82 };
      mocks.appStateListener.mock.calls.at(-1)![0]("active");
      await flush();
      host.update();
      expect(findAll(host.tree, "Modal")[0].props.visible).toBe(false);
      expect(findAll(host.tree, "ProfileForm")[0].props.initialProfile).toEqual(
        stored,
      );
    } finally {
      host.unmount();
    }
  });

  it("revalidates onboarding for both import and reset without remounting", async () => {
    let stored: UserProfile = { onboardingCompleted: false };
    mocks.loadProfile.mockImplementation(async () => ({ ...stored }));
    const host = new OverlayHost();
    try {
      await flush();
      host.update();
      expect(findAll(host.tree, "Modal")[0]?.props.visible).toBe(true);

      stored = { onboardingCompleted: true, weightKg: 82, heightCm: 181 };
      await runProfileTask(async () => undefined, { replaceData: true });
      await flush();
      host.update();
      expect(findAll(host.tree, "Modal")[0]?.props.visible).toBe(false);
      expect(
        findAll(host.tree, "ProfileForm")[0]?.props.initialProfile,
      ).toEqual(stored);

      stored = { onboardingCompleted: false };
      await runProfileTask(async () => undefined, { replaceData: true });
      await flush();
      host.update();
      expect(findAll(host.tree, "Modal")[0]?.props.visible).toBe(true);
      expect(
        findAll(host.tree, "ProfileForm")[0]?.props.initialProfile,
      ).toEqual(stored);
    } finally {
      host.unmount();
    }
  });

  it("disables skipping while a profile save is still in flight", async () => {
    const stored: UserProfile = { onboardingCompleted: false };
    mocks.loadProfile.mockResolvedValue({ ...stored });
    let resolveSave!: (value: UserProfile) => void;
    mocks.saveProfile.mockImplementation(
      () =>
        new Promise<UserProfile>((resolve) => {
          resolveSave = resolve;
        }),
    );
    const host = new OverlayHost();
    try {
      await flush();
      host.update();
      const form = findAll(host.tree, "ProfileForm")[0];
      expect(form).toBeDefined();
      const saving = (
        form.props.onSubmit as (
          values: Pick<UserProfile, "weightKg" | "heightCm" | "birthDate">,
        ) => Promise<void>
      )({ weightKg: 80, heightCm: 180, birthDate: "1995-09-23" });
      host.update();

      const skip = findAll(host.tree, "MotionPressable").find(
        (entry) => entry.props.accessibilityLabel === "Onboarding überspringen",
      );
      expect(skip?.props.disabled).toBe(true);
      expect(skip?.props.accessibilityState).toEqual({ disabled: true });
      await (skip?.props.onPress as () => Promise<void>)();
      expect(mocks.saveProfile).toHaveBeenCalledTimes(1);

      resolveSave({ ...stored, onboardingCompleted: true });
      await saving;
      host.update();
      expect(findAll(host.tree, "Modal")[0]?.props.visible).toBe(false);
    } finally {
      host.unmount();
    }
  });

  it("closes and persists a skipped onboarding on web without a CSS fade", async () => {
    // RN Web unmounts a "fade" Modal only after its CSS animationend event.
    // Hidden panes/background tabs never fire it, so the dialog stayed painted
    // after "Jetzt überspringen" although the profile was already saved.
    mocks.platform.OS = "web";
    mocks.reduceMotion = false;
    mocks.loadProfile.mockResolvedValue({ onboardingCompleted: false });
    mocks.saveProfile.mockImplementation(async (profile: UserProfile) => ({
      ...profile,
    }));
    const host = new OverlayHost();
    try {
      await flush();
      host.update();
      const modals = findAll(host.tree, "Modal");
      expect(modals[0]?.props.visible).toBe(true);
      expect(modals.map((modal) => modal.props.animationType)).toEqual([
        "none",
        "none",
      ]);

      const skip = findAll(host.tree, "MotionPressable").find(
        (entry) => entry.props.accessibilityLabel === "Onboarding überspringen",
      );
      await (skip?.props.onPress as () => Promise<void>)();
      host.update();
      expect(mocks.saveProfile).toHaveBeenCalledWith(
        expect.objectContaining({ onboardingCompleted: true }),
        expect.any(Number),
      );
      expect(findAll(host.tree, "Modal")[0]?.props.visible).toBe(false);
    } finally {
      host.unmount();
    }
  });

  it("keeps the native fade unless reduce motion is requested", async () => {
    mocks.reduceMotion = false;
    mocks.loadProfile.mockResolvedValue({ onboardingCompleted: false });
    const host = new OverlayHost();
    try {
      await flush();
      host.update();
      expect(
        findAll(host.tree, "Modal").map((modal) => modal.props.animationType),
      ).toEqual(["fade", "fade"]);
    } finally {
      host.unmount();
    }
  });
});
