import {
  afterAll,
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import { StartupExperience } from "../components/startup-experience";

const mocks = await vi.hoisted(async () => {
  const { createRequire } = await import("node:module");
  const require = createRequire(`${process.cwd()}/package.json`);
  const previousPngLoader = require.extensions[".png"];
  require.extensions[".png"] = (module) => {
    module.exports = 1;
  };
  return {
    useState: vi.fn(),
    useRef: vi.fn(),
    useCallback: vi.fn(),
    useEffect: vi.fn(),
    loadActiveSession: vi.fn(),
    loadWorkouts: vi.fn(),
    clearActiveSession: vi.fn(),
    router: { replace: vi.fn() },
    pathname: "/",
    appState: "active",
    reduceMotion: true,
    dataGeneration: 0,
    listeners: new Set<(state: string) => void>(),
    restorePngLoader: () => {
      if (previousPngLoader) require.extensions[".png"] = previousPngLoader;
      else delete require.extensions[".png"];
    },
  };
});
vi.mock("react", () => ({
  useState: mocks.useState,
  useRef: mocks.useRef,
  useCallback: mocks.useCallback,
  useEffect: mocks.useEffect,
}));
vi.mock("expo-router", () => ({
  usePathname: () => mocks.pathname,
  useRouter: () => mocks.router,
  useRootNavigationState: () => ({ key: "root" }),
}));
vi.mock("react-native", () => ({
  View: "View",
  StyleSheet: { absoluteFillObject: {}, create: (value: unknown) => value },
  AppState: {
    get currentState() {
      return mocks.appState;
    },
    addEventListener: (_type: string, listener: (state: string) => void) => {
      mocks.listeners.add(listener);
      return { remove: () => mocks.listeners.delete(listener) };
    },
  },
}));
vi.mock("react-native-reanimated", () => ({
  default: { View: "AnimatedView", Image: "AnimatedImage" },
  cancelAnimation: vi.fn(),
  Easing: { cubic: "cubic", out: (value: unknown) => value },
  runOnJS: (callback: unknown) => callback,
  useSharedValue: (value: unknown) => mocks.useRef({ value }).current,
  useAnimatedStyle: (callback: () => unknown) => callback(),
  withDelay: (_delay: unknown, value: unknown) => value,
  withTiming: (value: unknown) => value,
  withSequence: (...values: unknown[]) => values.at(-1),
}));
vi.mock(
  "@/constants/zaymax-design",
  async () => import("../constants/zaymax-design"),
);
vi.mock("@/components/gold-accent", () => ({ GoldAccent: "GoldAccent" }));
vi.mock("@/lib/glass-preferences", () => ({
  useGlassPreferences: () => ({ reduceMotion: mocks.reduceMotion }),
}));
vi.mock("@/lib/startup-motion", async () => import("../lib/startup-motion"));
vi.mock("@/lib/workouts", () => ({
  loadActiveSession: mocks.loadActiveSession,
  loadWorkouts: mocks.loadWorkouts,
  clearActiveSession: mocks.clearActiveSession,
  getWorkoutDataGeneration: () => mocks.dataGeneration,
  runWorkoutDataTask: (task: () => Promise<unknown>) => task(),
}));

type Slot = {
  value: unknown;
  deps?: readonly unknown[];
  cleanup?: () => void;
  effect?: () => (() => void) | void;
};
const same = (a?: readonly unknown[], b?: readonly unknown[]) =>
  !!a &&
  !!b &&
  a.length === b.length &&
  a.every((value, index) => Object.is(value, b[index]));
const hosts: Host[] = [];
class Host {
  private slots: Slot[] = [];
  private cursor = 0;
  private effects: (() => void)[] = [];
  tree: unknown;
  constructor(private startedAtMs?: number) {
    hosts.push(this);
    mocks.useState.mockImplementation((initial: unknown) => {
      const index = this.cursor++;
      const slot = (this.slots[index] ??= { value: initial });
      return [
        slot.value,
        (next: unknown) => {
          slot.value = typeof next === "function" ? next(slot.value) : next;
        },
      ];
    });
    mocks.useRef.mockImplementation((initial: unknown) => {
      const index = this.cursor++;
      this.slots[index] ??= { value: { current: initial } };
      return this.slots[index].value;
    });
    mocks.useCallback.mockImplementation(
      (callback: unknown, deps: readonly unknown[]) => {
        const index = this.cursor++;
        if (!same(this.slots[index]?.deps, deps))
          this.slots[index] = { value: callback, deps };
        return this.slots[index].value;
      },
    );
    mocks.useEffect.mockImplementation(
      (effect: () => (() => void) | void, deps: readonly unknown[]) => {
        const index = this.cursor++;
        const previous = this.slots[index];
        if (same(previous?.deps, deps)) return;
        const slot: Slot = { value: undefined, effect, deps };
        this.slots[index] = slot;
        this.effects.push(() => {
          previous?.cleanup?.();
          slot.cleanup = effect() || undefined;
        });
      },
    );
    this.render();
  }
  render() {
    this.cursor = 0;
    this.tree = StartupExperience({ startedAtMs: this.startedAtMs });
    for (const effect of this.effects.splice(0)) effect();
  }
  async settle() {
    for (let pass = 0; pass < 8; pass++) {
      await flush();
      this.render();
    }
  }
  replayEffects() {
    for (const slot of this.slots) slot.cleanup?.();
    for (const slot of this.slots) {
      if (slot.effect) slot.cleanup = slot.effect() || undefined;
    }
  }
  unmount() {
    for (const slot of this.slots) {
      slot.cleanup?.();
      slot.cleanup = undefined;
    }
  }
}
function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((done) => {
    resolve = done;
  });
  return { resolve, promise };
}
async function flush() {
  for (let index = 0; index < 12; index++) await Promise.resolve();
}
function appState(state: string) {
  mocks.appState = state;
  for (const listener of mocks.listeners) listener(state);
}
type Session = { workoutId: string; startedAt: string };
const original: Session = {
  workoutId: "push",
  startedAt: "2026-09-11T18:00:00Z",
};
let current: Session | null;
beforeEach(() => {
  vi.resetAllMocks();
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-09-23T12:00:00Z"));
  mocks.listeners.clear();
  mocks.pathname = "/";
  mocks.appState = "active";
  mocks.reduceMotion = true;
  mocks.dataGeneration = 0;
  current = { ...original };
  vi.stubGlobal("React", {
    createElement: (type: unknown, props: unknown) => ({ type, props }),
  });
  mocks.loadActiveSession.mockImplementation(async () =>
    current ? { ...current } : null,
  );
  mocks.loadWorkouts.mockResolvedValue([{ id: "push" }, { id: "pull" }]);
});
afterEach(() => {
  for (const host of hosts.splice(0)) host.unmount();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});
afterAll(() => mocks.restorePngLoader());

describe("startup restore lifecycle", () => {
  it("releases the black overlay within its budget even if storage is still pending", async () => {
    const workouts = deferred<{ id: string }[]>();
    mocks.loadWorkouts.mockReturnValueOnce(workouts.promise);
    const host = new Host();
    expect(host.tree).not.toBeNull();
    await vi.advanceTimersByTimeAsync(900);
    host.render();
    expect(host.tree).toBeNull();
    // A valid session can still be restored once the slow read completes.
    workouts.resolve([{ id: "push" }]);
    await host.settle();
    expect(host.tree).toBeNull();
    expect(mocks.router.replace).toHaveBeenCalledTimes(1);
  });

  it("counts provider startup time and never starts a late intro", async () => {
    mocks.reduceMotion = false;
    current = null;
    const workouts = deferred<{ id: string }[]>();
    mocks.loadWorkouts.mockReturnValueOnce(workouts.promise);
    const host = new Host(Date.now() - 700);
    await vi.advanceTimersByTimeAsync(200);
    host.render();
    expect(host.tree).toBeNull();
    workouts.resolve([]);
    await host.settle();
    expect(host.tree).toBeNull();
  });

  it("does not depend on an animation completion callback to release the app", async () => {
    mocks.reduceMotion = false;
    current = null;
    const host = new Host();
    await host.settle();
    expect(host.tree).not.toBeNull();
    await vi.advanceTimersByTimeAsync(900);
    host.render();
    expect(host.tree).toBeNull();
    host.unmount();
    expect(vi.getTimerCount()).toBe(0);
  });

  it("does not reopen an old snapshot after a backup replacement", async () => {
    const workouts = deferred<{ id: string }[]>();
    mocks.loadWorkouts.mockReturnValueOnce(workouts.promise);
    const host = new Host();
    mocks.dataGeneration += 1;
    workouts.resolve([{ id: "push" }]);
    await host.settle();
    expect(mocks.router.replace).not.toHaveBeenCalled();
    expect(host.tree).toBeNull();
  });

  it("does not reopen a workout that finished while the first restore snapshot was pending", async () => {
    const workouts = deferred<{ id: string }[]>();
    mocks.loadWorkouts.mockReturnValueOnce(workouts.promise);
    const host = new Host();
    current = null;
    workouts.resolve([{ id: "push" }]);
    await host.settle();
    expect(mocks.router.replace).not.toHaveBeenCalled();
    expect(host.tree).toBeNull();
  });

  it("never deletes a newer session because a prior snapshot looked orphaned", async () => {
    const workouts = deferred<{ id: string }[]>();
    mocks.loadWorkouts.mockReturnValueOnce(workouts.promise);
    const host = new Host();
    current = { workoutId: "pull", startedAt: "2026-09-11T19:00:00Z" };
    workouts.resolve([]);
    await host.settle();
    expect(mocks.clearActiveSession).not.toHaveBeenCalled();
    expect(mocks.router.replace).not.toHaveBeenCalled();
  });

  it("does not route after unmount while storage reads finish", async () => {
    const workouts = deferred<{ id: string }[]>();
    mocks.loadWorkouts.mockReturnValueOnce(workouts.promise);
    const host = new Host();
    host.unmount();
    workouts.resolve([{ id: "push" }]);
    await flush();
    expect(mocks.router.replace).not.toHaveBeenCalled();
  });

  it("does not override navigation made after the restore began", async () => {
    const workouts = deferred<{ id: string }[]>();
    mocks.loadWorkouts.mockReturnValueOnce(workouts.promise);
    const host = new Host();
    mocks.pathname = "/training-history";
    host.render();
    workouts.resolve([{ id: "push" }]);
    await host.settle();
    expect(mocks.router.replace).not.toHaveBeenCalled();
  });

  it("only applies the newest foreground restore and stays quiet while backgrounded", async () => {
    current = null;
    const host = new Host();
    await host.settle();
    appState("background");
    current = { ...original };
    const old = deferred<{ id: string }[]>();
    mocks.loadWorkouts.mockReturnValueOnce(old.promise);
    appState("active");
    appState("background");
    current = { workoutId: "pull", startedAt: "2026-09-11T19:00:00Z" };
    appState("active");
    await host.settle();
    expect(mocks.router.replace).toHaveBeenCalledTimes(1);
    expect(mocks.router.replace).toHaveBeenLastCalledWith({
      pathname: "/workout/active/[id]",
      params: { id: "pull" },
    });
    old.resolve([{ id: "push" }]);
    await host.settle();
    expect(mocks.router.replace).toHaveBeenCalledTimes(1);
    expect(host.tree).toBeNull();
  });

  it("distinguishes a restarted session for the same workout by its start timestamp", async () => {
    const workouts = deferred<{ id: string }[]>();
    mocks.loadWorkouts.mockReturnValueOnce(workouts.promise);
    const host = new Host();
    current = { ...original, startedAt: "2026-09-11T19:00:00Z" };
    workouts.resolve([{ id: "push" }]);
    await host.settle();
    expect(mocks.router.replace).not.toHaveBeenCalled();
  });

  it("restores an unchanged valid session without showing an intro", async () => {
    const host = new Host();
    await host.settle();
    expect(mocks.router.replace).toHaveBeenCalledWith({
      pathname: "/workout/active/[id]",
      params: { id: "push" },
    });
    expect(host.tree).toBeNull();
  });

  it("reuses the initial restore through strict effect replay without stranding the intro", async () => {
    const workouts = deferred<{ id: string }[]>();
    mocks.loadWorkouts.mockReturnValueOnce(workouts.promise);
    const host = new Host();
    host.replayEffects();
    workouts.resolve([{ id: "push" }]);
    await host.settle();
    expect(mocks.loadWorkouts).toHaveBeenCalledTimes(1);
    expect(mocks.router.replace).toHaveBeenCalledTimes(1);
    expect(host.tree).toBeNull();
  });

  it("does not navigate when a pending restore finishes in the background", async () => {
    const workouts = deferred<{ id: string }[]>();
    mocks.loadWorkouts.mockReturnValueOnce(workouts.promise);
    const host = new Host();
    appState("background");
    workouts.resolve([{ id: "push" }]);
    await host.settle();
    expect(mocks.router.replace).not.toHaveBeenCalled();
    expect(host.tree).toBeNull();
  });
});
