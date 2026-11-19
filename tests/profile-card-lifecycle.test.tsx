import * as React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { ProfileBmiCard } from "../components/profile-bmi-card";
import type { UserProfile } from "../lib/profile";
import { runProfileTask } from "../lib/profile-tasks";

vi.mock("@/lib/app-alert", async () => ({
  Alert: (await import("react-native")).Alert,
}));

const mocks = vi.hoisted(() => ({
  useState: vi.fn(),
  useRef: vi.fn(),
  useFocusEffect: vi.fn(),
  loadProfile: vi.fn(),
  saveProfile: vi.fn(),
  success: vi.fn(),
  warning: vi.fn(),
}));

vi.mock("react", async (importOriginal) => ({
  ...(await importOriginal<typeof import("react")>()),
  useState: mocks.useState,
  useRef: mocks.useRef,
  useCallback: (callback: unknown) => callback,
  useMemo: (callback: () => unknown) => callback(),
}));
vi.mock("react-native", () => ({
  Alert: { alert: vi.fn() },
  KeyboardAvoidingView: "KeyboardAvoidingView",
  Modal: "Modal",
  Platform: { OS: "ios" },
  ScrollView: "ScrollView",
  Text: "Text",
  View: "View",
  useWindowDimensions: () => ({ width: 393, fontScale: 1 }),
}));
vi.mock("expo-router", () => ({ useFocusEffect: mocks.useFocusEffect }));
vi.mock("react-native-safe-area-context", () => ({
  useSafeAreaInsets: () => ({ top: 44, bottom: 34 }),
}));
vi.mock("@react-native-async-storage/async-storage", () => ({ default: {} }));
vi.mock("@/lib/profile", async () => ({
  ...(await import("../lib/profile")),
  loadProfile: mocks.loadProfile,
  saveProfile: mocks.saveProfile,
}));
vi.mock("@/lib/profile-tasks", async () => import("../lib/profile-tasks"));
vi.mock("@/lib/i18n", () => ({
  useLanguage: () => ({ locale: "de-DE", t: (de: string) => de }),
}));
vi.mock("@/hooks/use-colors", () => ({
  useColors: () => ({ foreground: "#fff", muted: "#aaa", background: "#000" }),
}));
vi.mock("@/lib/glass-preferences", () => ({
  useGlassPreferences: () => ({ reduceMotion: true }),
}));
vi.mock("@/lib/haptics", () => ({
  hapticTap: vi.fn(),
  hapticSuccess: mocks.success,
  hapticWarning: mocks.warning,
}));
vi.mock("@/components/profile-form", () => ({ ProfileForm: "ProfileForm" }));
vi.mock("@/components/glass-material", () => ({
  GlassMaterial: "GlassMaterial",
}));
vi.mock("@/components/keyboard-dismiss-button", () => ({
  KeyboardDismissButton: "KeyboardDismissButton",
}));
vi.mock("@/components/motion-pressable", () => ({
  MotionPressable: "MotionPressable",
}));
vi.mock("@/components/ui/icon-symbol", () => ({ IconSymbol: "IconSymbol" }));
vi.mock(
  "@/constants/zaymax-design",
  async () => import("../constants/zaymax-design"),
);

type Props = {
  children?: React.ReactNode;
  onSubmit?: (profile: UserProfile) => void;
  onCancel?: () => void;
  onPress?: () => void;
  accessibilityLabel?: string;
  initialProfile?: UserProfile;
};

function findForm(
  node: React.ReactNode,
  match = (child: React.ReactElement<Props>) => child.type === "ProfileForm",
): React.ReactElement<Props> | undefined {
  for (const child of React.Children.toArray(node)) {
    if (!React.isValidElement<Props>(child)) continue;
    if (match(child)) return child;
    const form = findForm(child.props.children, match);
    if (form) return form;
  }
}

// Drive the actual component's focus callbacks, state setters and form submit
// callback while deferring storage replies. No device or real profile is touched.
class ProfileHost {
  private stateCursor = 0;
  private refCursor = 0;
  private state: { value: unknown; setter: (next: unknown) => void }[] = [];
  private refs: { current: unknown }[] = [];
  private effect?: () => void | (() => void);
  private cleanup?: () => void;
  profileWrites = 0;

  constructor() {
    mocks.useState.mockImplementation((initial: unknown) => {
      const index = this.stateCursor++;
      this.state[index] ??= {
        value: typeof initial === "function" ? initial() : initial,
        setter: (next) => {
          if (index === 0) this.profileWrites += 1;
          this.state[index].value =
            typeof next === "function" ? next(this.state[index].value) : next;
        },
      };
      return [this.state[index].value, this.state[index].setter];
    });
    mocks.useRef.mockImplementation((initial: unknown) => {
      const index = this.refCursor++;
      this.refs[index] ??= { current: initial };
      return this.refs[index];
    });
    mocks.useFocusEffect.mockImplementation(
      (effect: () => void | (() => void)) => {
        this.effect = effect;
      },
    );
    this.render();
  }

  render() {
    this.stateCursor = 0;
    this.refCursor = 0;
    return ProfileBmiCard();
  }
  focus() {
    this.cleanup = this.effect?.() || undefined;
  }
  blur() {
    this.cleanup?.();
    this.cleanup = undefined;
  }
  submit(profile: UserProfile) {
    findForm(this.render())!.props.onSubmit!(profile);
  }
  open() {
    findForm(
      this.render(),
      (child) => child.props.accessibilityLabel === "Körperdaten bearbeiten",
    )!.props.onPress!();
  }
  cancel() {
    findForm(this.render())!.props.onCancel!();
  }
  get formProfile() {
    return findForm(this.render())!.props.initialProfile;
  }
  get profile() {
    return this.state[0].value;
  }
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason: Error) => void;
  const promise = new Promise<T>((yes, no) => {
    resolve = yes;
    reject = no;
  });
  return { promise, resolve, reject };
}
async function flush() {
  for (let i = 0; i < 8; i += 1) await Promise.resolve();
}

const previous: UserProfile = {
  weightKg: 75,
  heightCm: 180,
  birthDate: "1999-01-10",
  onboardingCompleted: true,
};
const updated: UserProfile = { ...previous, weightKg: 82 };

beforeEach(() => {
  vi.resetAllMocks();
  vi.stubGlobal("React", React);
  mocks.loadProfile.mockResolvedValue(previous);
  mocks.saveProfile.mockResolvedValue(updated);
});
afterEach(() => vi.unstubAllGlobals());

describe("profile card refresh lifecycle", () => {
  it("does not replace a newly opened editor's initial profile with a delayed focus read", async () => {
    const pending = deferred<UserProfile>();
    mocks.loadProfile.mockReturnValueOnce(pending.promise);
    const host = new ProfileHost();
    host.focus();
    host.open();
    const draftProfile = host.formProfile;
    pending.resolve(previous);
    await flush();
    expect(host.formProfile).toBe(draftProfile);
    host.cancel();
    await flush();
    expect(host.profile).toEqual(previous);
    expect(mocks.saveProfile).not.toHaveBeenCalled();
  });

  it("does not replace an open editor's draft on a focus round trip", async () => {
    const host = new ProfileHost();
    host.focus();
    await flush();
    host.open();
    const draftProfile = host.formProfile;
    host.blur();
    mocks.loadProfile.mockResolvedValueOnce(updated);
    host.focus();
    await flush();
    expect(host.formProfile).toBe(draftProfile);
    expect(mocks.saveProfile).not.toHaveBeenCalled();
  });

  it("does not display pre-reset body data while a new focus read is pending", async () => {
    const host = new ProfileHost();
    host.focus();
    await flush();
    host.blur();
    await runProfileTask(async () => undefined, { replaceData: true });
    const pending = deferred<UserProfile>();
    mocks.loadProfile.mockReturnValueOnce(pending.promise);
    host.focus();
    const visible = host.profile;
    pending.resolve({ onboardingCompleted: false });
    await flush();
    expect(visible).toEqual({ onboardingCompleted: true });
    expect(host.profile).toEqual({ onboardingCompleted: false });
  });
  it("ignores a delayed read after leaving the journal", async () => {
    const pending = deferred<UserProfile>();
    mocks.loadProfile.mockReturnValueOnce(pending.promise);
    const host = new ProfileHost();
    host.focus();
    host.blur();
    pending.resolve(previous);
    await flush();
    expect(host.profileWrites).toBe(0);
    expect(host.profile).toEqual({ onboardingCompleted: true });
  });

  it("lets the new focus win when an older focus completes later (also effect replay)", async () => {
    const old = deferred<UserProfile>();
    mocks.loadProfile
      .mockReturnValueOnce(old.promise)
      .mockResolvedValueOnce(updated);
    const host = new ProfileHost();
    host.focus();
    host.blur();
    host.focus();
    await flush();
    expect(host.profile).toEqual(updated);
    old.resolve(previous);
    await flush();
    expect(host.profile).toEqual(updated);
    expect(host.profileWrites).toBe(1);
  });

  it("does not overwrite a saved profile with a read started before saving", async () => {
    const old = deferred<UserProfile>();
    mocks.loadProfile.mockReturnValueOnce(old.promise);
    const host = new ProfileHost();
    host.focus();
    host.submit(updated);
    await flush();
    expect(mocks.saveProfile).toHaveBeenCalledWith(updated, expect.any(Number));
    expect(host.profile).toEqual(updated);
    old.resolve(previous);
    await flush();
    expect(host.profile).toEqual(updated);
    expect(host.profileWrites).toBe(1);
  });

  it.each(["before save", "after save"])(
    "ignores a stale refocus read settling %s",
    async (timing) => {
      const saving = deferred<UserProfile>();
      const oldRead = deferred<UserProfile>();
      mocks.saveProfile.mockReturnValueOnce(saving.promise);
      mocks.loadProfile
        .mockResolvedValueOnce(previous)
        .mockReturnValueOnce(oldRead.promise);
      const host = new ProfileHost();
      host.focus();
      await flush();
      host.submit(updated);
      host.blur();
      host.focus();
      if (timing === "before save") {
        oldRead.resolve(previous);
        await flush();
        expect(host.profileWrites).toBe(1);
      }
      saving.resolve(updated);
      await flush();
      oldRead.resolve(previous);
      await flush();
      expect(host.profile).toEqual(updated);
      expect(host.profileWrites).toBe(2);
      expect(mocks.success).toHaveBeenCalledOnce();
    },
  );

  it("retains the last visible profile after read failure and can refresh again", async () => {
    const host = new ProfileHost();
    host.focus();
    await flush();
    host.blur();
    mocks.loadProfile.mockRejectedValueOnce(
      new Error("temporary storage failure"),
    );
    host.focus();
    await flush();
    expect(host.profile).toEqual(previous);
    host.blur();
    mocks.loadProfile.mockResolvedValueOnce(updated);
    host.focus();
    await flush();
    expect(host.profile).toEqual(updated);
    expect(mocks.saveProfile).not.toHaveBeenCalled();
  });
});
