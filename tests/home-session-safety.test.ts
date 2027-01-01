import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import HomeScreen from "../app/(tabs)/index";
import type { Workout } from "../lib/workouts";

vi.mock("@/components/motion-presets", () => ({
  easeOut: () => undefined,
  slideIn: () => undefined,
  softFadeIn: () => undefined,
  popIn: () => undefined,
  useValueTick: () => ({}),
  usePop: () => ({}),
}));
vi.mock("@/lib/app-alert", async () => ({
  Alert: (await import("react-native")).Alert,
}));

const mocks = vi.hoisted(() => ({
  useState: vi.fn(),
  useRef: vi.fn(),
  useFocusEffect: vi.fn(),
  loadWorkouts: vi.fn(),
  loadActiveSession: vi.fn(),
  saveWorkouts: vi.fn(),
  duplicateWorkout: vi.fn(),
  toggleWorkoutLock: vi.fn(),
  deleteWorkout: vi.fn(),
  workoutGeneration: 0,
  clearActiveSession: vi.fn(),
  alert: vi.fn(),
  platform: { OS: "web" },
  actionSheet: vi.fn(),
  router: { push: vi.fn() },
  dimensions: { width: 390, fontScale: 1 },
  currentHour: 9,
}));
vi.mock("react", () => ({
  useState: mocks.useState,
  useRef: mocks.useRef,
  useCallback: (value: unknown) => value,
  useMemo: (factory: () => unknown) => factory(),
}));
vi.mock("react-native", () => ({
  Alert: { alert: mocks.alert },
  Modal: "Modal",
  Platform: mocks.platform,
  ActionSheetIOS: { showActionSheetWithOptions: mocks.actionSheet },
  ScrollView: "ScrollView",
  Text: "Text",
  View: "View",
  StyleSheet: {
    hairlineWidth: 0.5,
    absoluteFill: {},
    create: <T>(styles: T) => styles,
  },
  useWindowDimensions: () => mocks.dimensions,
}));
vi.mock("expo-router", () => ({
  useFocusEffect: mocks.useFocusEffect,
  useRouter: () => mocks.router,
}));
vi.mock("react-native-reanimated", () => {
  const transition = { duration: () => transition, delay: () => transition };
  return {
    default: { View: "AnimatedView" },
    FadeInDown: transition,
    Layout: transition,
  };
});
vi.mock("@/components/glass-button", () => ({ GlassButton: "GlassButton" }));
vi.mock("@/components/motion-pressable", () => ({
  MotionPressable: "MotionPressable",
}));
vi.mock("@/components/screen-container", () => ({
  ScreenContainer: "ScreenContainer",
}));
vi.mock("@/components/ui/icon-symbol", () => ({ IconSymbol: "IconSymbol" }));
vi.mock("@/components/training-streak", () => ({
  TrainingStreak: "TrainingStreak",
}));
vi.mock(
  "@/constants/zaymax-design",
  async () => import("../constants/zaymax-design"),
);
vi.mock(
  "@/lib/workout-card-summary",
  async () => import("../lib/workout-card-summary"),
);
vi.mock("@/lib/workouts", () => ({
  getWorkoutDataGeneration: () => mocks.workoutGeneration,
  loadWorkouts: mocks.loadWorkouts,
  loadActiveSession: mocks.loadActiveSession,
  saveWorkouts: mocks.saveWorkouts,
  duplicateWorkout: mocks.duplicateWorkout,
  toggleWorkoutLock: mocks.toggleWorkoutLock,
  deleteWorkout: mocks.deleteWorkout,
  runWorkoutDataTask: (task: () => Promise<unknown>) => task(),
  clearActiveSession: mocks.clearActiveSession,
}));
vi.mock("@/lib/i18n", () => ({
  useLanguage: () => ({ language: "de", t: (de: string) => de }),
}));
vi.mock("@/lib/glass-preferences", () => ({
  useGlassPreferences: () => ({ reduceMotion: true }),
}));
vi.mock("@/hooks/use-colors", () => ({
  useColors: () => ({
    foreground: "white",
    background: "black",
    muted: "gray",
    surface: "gray",
    border: "gray",
  }),
}));
vi.mock("@/hooks/use-current-hour", () => ({
  useCurrentHour: () => mocks.currentHour,
}));
vi.mock("@/lib/haptics", () => ({
  hapticAction: vi.fn(),
  hapticSelection: vi.fn(),
  hapticTap: vi.fn(),
  hapticWarning: vi.fn(),
}));

type Node = {
  type: unknown;
  props: { children?: unknown; workout?: Workout; [key: string]: unknown };
};
function nodes(value: unknown): Node[] {
  if (Array.isArray(value)) return value.flatMap(nodes);
  if (!value || typeof value !== "object" || !("props" in value)) return [];
  const node = value as Node;
  return [node, ...nodes(node.props.children)];
}
class HomeHost {
  private cursor = 0;
  private slots: { value: unknown }[] = [];
  private focusCallback: () => (() => void) | void = () => undefined;
  private cleanup?: () => void;
  tree: unknown;
  constructor() {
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
    mocks.useFocusEffect.mockImplementation(
      (callback: () => (() => void) | void) => {
        this.focusCallback = callback;
      },
    );
    this.render();
  }
  render() {
    this.cursor = 0;
    this.tree = HomeScreen();
  }
  focus() {
    this.cleanup = this.focusCallback() || undefined;
  }
  blur() {
    this.cleanup?.();
    this.cleanup = undefined;
  }
  async settle() {
    for (let index = 0; index < 15; index += 1) await Promise.resolve();
    this.render();
  }
  card(id = "push") {
    const card = nodes(this.tree).find((node) => node.props.workout?.id === id);
    if (!card) throw new Error(`Missing workout card ${id}`);
    return card.props;
  }
}
function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}
const workout: Workout = {
  id: "push",
  title: "Push",
  createdAt: "2026-09-11T18:00:00Z",
  updatedAt: "2026-09-11T18:00:00Z",
  exercises: [],
};
let stored: Workout[];
const storedCopy = () => structuredClone(stored);
const deleteConfirmation = () =>
  (
    mocks.alert.mock.lastCall?.[2] as { style?: string; onPress?: () => void }[]
  ).find((choice) => choice.style === "destructive")!.onPress!;

beforeEach(() => {
  vi.resetAllMocks();
  mocks.dimensions = { width: 390, fontScale: 1 };
  mocks.workoutGeneration = 0;
  mocks.currentHour = 9;
  mocks.platform.OS = "web";
  vi.stubGlobal("React", {
    Fragment: "Fragment",
    createElement: (
      type: unknown,
      props: Record<string, unknown> | null,
      ...children: unknown[]
    ) => ({ type, props: { ...props, children } }),
  });
  stored = [structuredClone(workout)];
  mocks.loadWorkouts.mockImplementation(async () => storedCopy());
  mocks.loadActiveSession.mockResolvedValue(null);
  mocks.saveWorkouts.mockImplementation(async (all: Workout[]) => {
    stored = structuredClone(all);
  });
  mocks.duplicateWorkout.mockImplementation(async () => {
    const copy = { ...workout, id: "copy", title: "Push (Kopie)" };
    stored = [copy, ...stored];
    return { copy, workouts: storedCopy() };
  });
  mocks.toggleWorkoutLock.mockImplementation(async (id: string) => {
    const current = stored.find((item) => item.id === id);
    if (!current) return { status: "missing" };
    current.lockedAt = current.lockedAt ? undefined : "2026-09-23T12:00:00Z";
    return { status: "updated", workouts: storedCopy() };
  });
  mocks.deleteWorkout.mockImplementation(async (id: string) => {
    const current = stored.find((item) => item.id === id);
    if (!current) return { status: "missing" };
    const active = await mocks.loadActiveSession();
    if (active?.workoutId === id) return { status: "active" };
    if (current.lockedAt) return { status: "locked" };
    stored = stored.filter((item) => item.id !== id);
    return { status: "deleted", workouts: storedCopy() };
  });
});
afterEach(() => vi.unstubAllGlobals());

describe("home screen session and mutation safety", () => {
  it("uses the native iOS menu without expanding the row and keeps deletion behind confirmation", async () => {
    mocks.platform.OS = "ios";
    const host = new HomeHost();
    host.focus();
    await host.settle();
    const open = host.card().onToggleExpanded as () => void;
    open();
    open();
    expect(mocks.actionSheet).toHaveBeenCalledOnce();
    const [options, select] = mocks.actionSheet.mock.lastCall!;
    expect(options).toMatchObject({
      options: [
        "Bearbeiten",
        "Duplizieren",
        "Schützen",
        "Löschen",
        "Abbrechen",
      ],
      cancelButtonIndex: 4,
      destructiveButtonIndex: 3,
      userInterfaceStyle: "dark",
    });
    expect(host.card().expanded).toBe(false);
    select(3);
    expect(mocks.deleteWorkout).not.toHaveBeenCalled();
    expect(mocks.alert).toHaveBeenCalledWith(
      "Workout löschen?",
      expect.any(String),
      expect.any(Array),
    );
  });

  it("ignores a native menu choice after leaving Home", async () => {
    mocks.platform.OS = "ios";
    const host = new HomeHost();
    host.focus();
    await host.settle();
    (host.card().onToggleExpanded as () => void)();
    const select = mocks.actionSheet.mock.lastCall![1];
    host.blur();
    select(1);
    expect(mocks.duplicateWorkout).not.toHaveBeenCalled();
  });

  it("opens a workout only once for rapid taps and permits opening after returning Home", async () => {
    const host = new HomeHost();
    host.focus();
    await host.settle();
    const start = host.card().onStart as () => void;
    start();
    start();
    expect(mocks.router.push).toHaveBeenCalledTimes(1);
    host.blur();
    host.focus();
    await host.settle();
    (host.card().onStart as () => void)();
    expect(mocks.router.push).toHaveBeenCalledTimes(2);
  });

  it("updates the greeting when the local hour changes", () => {
    const host = new HomeHost();
    expect(JSON.stringify(host.tree)).toContain("Guten Morgen");
    mocks.currentHour = 12;
    host.render();
    expect(JSON.stringify(host.tree)).toContain("Guten Tag");
    mocks.currentHour = 18;
    host.render();
    expect(JSON.stringify(host.tree)).toContain("Guten Abend");
  });
  it("exposes duplication as a separate accessible 44px action even on a narrow screen", async () => {
    mocks.dimensions = { width: 320, fontScale: 1.5 };
    const host = new HomeHost();
    host.focus();
    await host.settle();
    const renderRow = () => {
      const card = nodes(host.tree).find(
        (node) => node.props.workout?.id === "push",
      )!;
      return (card.type as (props: Node["props"]) => unknown)(card.props);
    };
    // Row actions live behind the "…" options toggle.
    const options = nodes(renderRow()).find(
      (node) => node.props.testID === "workout-options-push",
    )!;
    expect(options.props.accessibilityRole).toBe("button");
    expect(options.props.accessibilityLabel).toBe("Optionen für Push");
    expect(options.props.accessibilityState).toEqual({ expanded: false });
    expect(
      nodes(renderRow()).some(
        (node) => node.props.testID === "duplicate-workout-push",
      ),
    ).toBe(false);
    (options.props.onPress as () => void)();
    host.render();
    expect(host.card().expanded).toBe(true);
    const element = nodes(renderRow()).find(
      (node) => node.props.testID === "duplicate-workout-push",
    )!;
    const action = (element.type as (props: Node["props"]) => Node)(
      element.props,
    );
    expect(action.props.testID).toBe("duplicate-workout-push");
    expect(action.props.accessibilityRole).toBe("button");
    expect(action.props.accessibilityLabel).toBe("Workout duplizieren: Push");
    expect(action.props.accessibilityState).toEqual({
      disabled: false,
      busy: false,
    });
    const style = (
      action.props.style as (state: { pressed: boolean }) => {
        minHeight: number;
      }
    )({ pressed: false });
    expect(style.minHeight).toBeGreaterThanOrEqual(44);
    (action.props.onPress as () => void)();
    await host.settle();
    expect(mocks.duplicateWorkout).toHaveBeenCalledTimes(1);
  });
  it("duplicates an active or protected template without blocking it or altering the running session", async () => {
    stored[0].lockedAt = "2026-09-23T10:00:00Z";
    mocks.loadActiveSession.mockResolvedValue({ workoutId: "push" });
    const host = new HomeHost();
    host.focus();
    await host.settle();
    (host.card().onDuplicate as () => void)();
    await host.settle();
    expect(mocks.duplicateWorkout).toHaveBeenCalledWith("push", "de", 0);
    expect(host.card("copy").workout?.title).toBe("Push (Kopie)");
    expect(host.card().isActive).toBe(true);
    expect(mocks.clearActiveSession).not.toHaveBeenCalled();
    expect(mocks.router.push).not.toHaveBeenCalled();
  });
  it("blocks repeated duplicate taps until the first copy finishes", async () => {
    const host = new HomeHost();
    host.focus();
    await host.settle();
    const pending = deferred<{ copy: Workout; workouts: Workout[] }>();
    mocks.duplicateWorkout.mockReturnValueOnce(pending.promise);
    const duplicate = host.card().onDuplicate as () => void;
    duplicate();
    duplicate();
    host.render();
    expect(host.card().duplicateBusy).toBe(true);
    expect(host.card().isDuplicating).toBe(true);
    pending.resolve({ copy: workout, workouts: storedCopy() });
    await host.settle();
    expect(mocks.duplicateWorkout).toHaveBeenCalledTimes(1);
    expect(host.card().duplicateBusy).toBe(false);
  });
  it("reports a failed duplicate and keeps the original list editable", async () => {
    const host = new HomeHost();
    host.focus();
    await host.settle();
    mocks.duplicateWorkout.mockRejectedValueOnce(new Error("full"));
    (host.card().onDuplicate as () => void)();
    await host.settle();
    expect(mocks.alert).toHaveBeenCalled();
    expect(host.card().duplicateBusy).toBe(false);
    expect(stored).toHaveLength(1);
  });
  it("does not show a stale successful copy after the data generation is replaced", async () => {
    const host = new HomeHost();
    host.focus();
    await host.settle();
    const pending = deferred<{ copy: Workout; workouts: Workout[] }>();
    mocks.duplicateWorkout.mockReturnValueOnce(pending.promise);
    (host.card().onDuplicate as () => void)();
    mocks.workoutGeneration += 1;
    pending.resolve({
      copy: { ...workout, id: "stale" },
      workouts: [{ ...workout, id: "stale" }],
    });
    await host.settle();
    expect(() => host.card("stale")).toThrow();
    expect(mocks.alert).not.toHaveBeenCalled();
  });
  it("reloads a copy when focus returned while its save was still pending", async () => {
    const host = new HomeHost();
    host.focus();
    await host.settle();
    const pending = deferred<{ copy: Workout; workouts: Workout[] }>();
    mocks.duplicateWorkout.mockReturnValueOnce(pending.promise);
    (host.card().onDuplicate as () => void)();
    host.blur();
    host.focus();
    await host.settle();
    const copy = { ...workout, id: "copy" };
    stored = [copy, workout];
    pending.resolve({ copy, workouts: storedCopy() });
    await host.settle();
    expect(host.card("copy").workout?.id).toBe("copy");
  });
  it("marks the active workout card as a resume action without creating another session", async () => {
    mocks.loadActiveSession.mockResolvedValue({ workoutId: "push" });
    const host = new HomeHost();
    host.focus();
    await host.settle();
    expect(host.card().isActive).toBe(true);
    (host.card().onStart as () => void)();
    expect(mocks.router.push).toHaveBeenCalledWith({
      pathname: "/workout/active/[id]",
      params: { id: "push" },
    });
    expect(mocks.saveWorkouts).not.toHaveBeenCalled();
  });

  it("keeps compact plan rows readable with actions in a separate dismissible menu", async () => {
    stored = [{ ...workout, title: "A very long push workout title" }];
    const host = new HomeHost();
    host.focus();
    await host.settle();
    (host.card().onToggleExpanded as () => void)();
    host.render();
    const card = nodes(host.tree).find(
      (node) => node.props.workout?.id === "push",
    )!;
    const row = nodes(
      (card.type as (props: Node["props"]) => unknown)(card.props),
    );
    const start = row.find(
      (node) => node.props.testID === "workout-start-push",
    )!;
    const startStyle = (
      start.props.style as (state: {
        pressed: boolean;
      }) => Record<string, unknown>
    )({ pressed: false });
    // The tappable row shrinks instead of pushing the options button away.
    expect(startStyle).toMatchObject({ flex: 1, minWidth: 0 });
    expect(startStyle.minHeight as number).toBeGreaterThanOrEqual(44);
    const title = row.find(
      (node) =>
        (node.props.children as unknown[] | undefined)?.[0] ===
        "A very long push workout title",
    )!;
    expect(title.props.numberOfLines).toBe(1);
    const options = row.find(
      (node) => node.props.testID === "workout-options-push",
    )!;
    const optionsStyle = (
      options.props.style as (state: { pressed: boolean }) => {
        width: number;
        minHeight: number;
      }
    )({ pressed: false });
    expect(optionsStyle.width).toBeGreaterThanOrEqual(44);
    expect(optionsStyle.minHeight).toBeGreaterThanOrEqual(44);
    const strip = row.find(
      (node) => node.props.testID === "workout-actions-push",
    )!;
    expect(strip.props.style).toMatchObject({
      flexDirection: "column",
    });
    const modal = row.find((node) => node.type === "Modal")!;
    expect(modal.props.transparent).toBe(true);
    expect(modal.props.animationType).toBe("none");
    (modal.props.onRequestClose as () => void)();
    host.render();
    expect(host.card().expanded).toBe(false);
    const actions = nodes(strip.props.children).filter(
      (node) => typeof node.type === "function",
    );
    expect(actions).toHaveLength(4);
    for (const element of actions) {
      const action = (element.type as (props: Node["props"]) => Node)(
        element.props,
      );
      expect(action.props.accessibilityRole).toBe("button");
      expect(action.props.accessibilityLabel).toBeTruthy();
      const style = (
        action.props.style as (state: { pressed: boolean }) => {
          minHeight: number;
        }
      )({ pressed: false });
      expect(style.minHeight).toBeGreaterThanOrEqual(44);
    }
  });
  it("ignores an old focus response after blur and a newer focus response", async () => {
    const old = deferred<Workout[]>();
    mocks.loadWorkouts.mockReturnValueOnce(old.promise);
    const host = new HomeHost();
    host.focus();
    host.blur();
    stored[0].title = "Newest";
    host.focus();
    await host.settle();
    expect(host.card().workout?.title).toBe("Newest");
    old.resolve([{ ...workout, title: "Outdated" }]);
    await host.settle();
    expect(host.card().workout?.title).toBe("Newest");
  });

  it("does not delete a session from an orphaned home read snapshot", async () => {
    mocks.loadActiveSession.mockResolvedValue({ workoutId: "not-in-snapshot" });
    const host = new HomeHost();
    host.focus();
    await host.settle();
    expect(mocks.clearActiveSession).not.toHaveBeenCalled();
    expect(host.card().workout?.id).toBe("push");
  });

  it("toggles the current stored protection instead of the rendered old snapshot", async () => {
    const host = new HomeHost();
    host.focus();
    await host.settle();
    stored[0].lockedAt = "2026-09-11T19:00:00Z";
    (host.card().onToggleLock as () => void)();
    await host.settle();
    expect(stored[0].lockedAt).toBeUndefined();
    expect(mocks.toggleWorkoutLock).toHaveBeenCalledWith("push", 0);
    expect(mocks.saveWorkouts).not.toHaveBeenCalled();
  });

  it("blocks duplicate lock taps before the first asynchronous read resolves", async () => {
    const host = new HomeHost();
    host.focus();
    await host.settle();
    const pending = deferred<{ status: "updated"; workouts: Workout[] }>();
    mocks.toggleWorkoutLock.mockReturnValueOnce(pending.promise);
    const toggle = host.card().onToggleLock as () => void;
    toggle();
    toggle();
    stored[0].lockedAt = "2026-09-23T12:00:00Z";
    pending.resolve({ status: "updated", workouts: storedCopy() });
    await host.settle();
    expect(mocks.toggleWorkoutLock).toHaveBeenCalledTimes(1);
    expect(stored[0].lockedAt).toBeTruthy();
  });

  it("does not replace a lock result with a previously started refresh", async () => {
    const host = new HomeHost();
    host.focus();
    await host.settle();
    const old = deferred<Workout[]>();
    mocks.loadWorkouts.mockReturnValueOnce(old.promise);
    host.focus();
    (host.card().onToggleLock as () => void)();
    await host.settle();
    expect(host.card().workout?.lockedAt).toBeTruthy();
    old.resolve([structuredClone(workout)]);
    await host.settle();
    expect(host.card().workout?.lockedAt).toBeTruthy();
  });

  it("rechecks a newly active session when a delayed delete confirmation arrives", async () => {
    const host = new HomeHost();
    host.focus();
    await host.settle();
    (host.card().onDelete as () => void)();
    const confirm = deleteConfirmation();
    mocks.loadActiveSession.mockResolvedValue({ workoutId: "push" });
    confirm();
    await host.settle();
    expect(mocks.saveWorkouts).not.toHaveBeenCalled();
    const choices = mocks.alert.mock.lastCall?.[2] as {
      text: string;
      onPress?: () => void;
    }[];
    choices.find((choice) => choice.text === "Laufendes Training öffnen")!
      .onPress!();
    expect(mocks.router.push).toHaveBeenCalledWith({
      pathname: "/workout/active/[id]",
      params: { id: "push" },
    });
  });

  it("rechecks protection and blocks repeated delete confirmations", async () => {
    const host = new HomeHost();
    host.focus();
    await host.settle();
    (host.card().onDelete as () => void)();
    const confirm = deleteConfirmation();
    stored[0].lockedAt = "2026-09-11T19:00:00Z";
    confirm();
    confirm();
    await host.settle();
    expect(mocks.saveWorkouts).not.toHaveBeenCalled();
    expect(stored).toHaveLength(1);
    expect(mocks.deleteWorkout).toHaveBeenCalledTimes(1);
  });

  it("discards a pending list snapshot after data replacement", async () => {
    const stale = deferred<Workout[]>();
    mocks.loadWorkouts.mockReturnValueOnce(stale.promise);
    const host = new HomeHost();
    host.focus();
    mocks.workoutGeneration += 1;
    stale.resolve([workout]);
    await host.settle();
    expect(
      nodes(host.tree).some((node) => node.props.workout?.id === "push"),
    ).toBe(false);
  });

  it("hides the old library and active session while a replacement reload is pending", async () => {
    mocks.loadActiveSession.mockResolvedValue({ workoutId: "push" });
    const host = new HomeHost();
    host.focus();
    await host.settle();
    expect(host.card().isActive).toBe(true);
    host.blur();
    mocks.workoutGeneration += 1;
    const pending = deferred<Workout[]>();
    mocks.loadWorkouts.mockReturnValueOnce(pending.promise);
    mocks.loadActiveSession.mockResolvedValue(null);
    host.focus();
    host.render();
    expect(
      nodes(host.tree).some((node) => node.props.workout?.id === "push"),
    ).toBe(false);
    expect(
      nodes(host.tree).some(
        (node) =>
          node.props.accessibilityLabel === "Laufendes Training fortsetzen",
      ),
    ).toBe(false);
    pending.resolve([{ ...workout, id: "new-data", title: "Restored" }]);
    await host.settle();
    expect(host.card("new-data").workout?.title).toBe("Restored");
  });

  it("refreshes after a lock operation crosses a quick tab roundtrip", async () => {
    const host = new HomeHost();
    host.focus();
    await host.settle();
    const pending = deferred<{ status: "updated"; workouts: Workout[] }>();
    mocks.toggleWorkoutLock.mockReturnValueOnce(pending.promise);
    (host.card().onToggleLock as () => void)();
    host.blur();
    host.focus();
    await host.settle();
    stored[0].title = "Authoritative";
    stored[0].lockedAt = "2026-09-23T12:00:00Z";
    pending.resolve({ status: "updated", workouts: [workout] });
    await host.settle();
    expect(host.card().workout?.title).toBe("Authoritative");
    expect(host.card().workout?.lockedAt).toBeTruthy();
  });

  it("uses the atomic delete result including other newly saved plans", async () => {
    const host = new HomeHost();
    host.focus();
    await host.settle();
    (host.card().onDelete as () => void)();
    const other = { ...workout, id: "pull", title: "Pull" };
    mocks.deleteWorkout.mockResolvedValueOnce({
      status: "deleted",
      workouts: [other],
    });
    deleteConfirmation()();
    await host.settle();
    expect(host.card("pull").workout?.title).toBe("Pull");
    expect(
      nodes(host.tree).some((node) => node.props.workout?.id === "push"),
    ).toBe(false);
    expect(mocks.saveWorkouts).not.toHaveBeenCalled();
  });

  it("refreshes instead of keeping a deleted stale card when a target no longer exists", async () => {
    const host = new HomeHost();
    host.focus();
    await host.settle();
    stored = [];
    (host.card().onToggleLock as () => void)();
    await host.settle();
    expect(
      nodes(host.tree).some((node) => node.props.workout?.id === "push"),
    ).toBe(false);
  });

  it("offers a retry instead of pretending a failed initial read means an empty library", async () => {
    mocks.loadWorkouts.mockRejectedValueOnce(new Error("storage unavailable"));
    const host = new HomeHost();
    host.focus();
    await host.settle();
    const retry = nodes(host.tree).find(
      (node) => node.props.accessibilityLabel === "Workouts erneut laden",
    )!;
    expect(retry).toBeDefined();
    expect(JSON.stringify(host.tree)).not.toContain(
      "Noch kein eigenes Workout",
    );
    (retry.props.onPress as () => void)();
    await host.settle();
    expect(host.card().workout?.title).toBe("Push");
    expect(
      nodes(host.tree).some(
        (node) => node.props.accessibilityLabel === "Workouts erneut laden",
      ),
    ).toBe(false);
    expect(mocks.router.push).not.toHaveBeenCalled();
  });

  it("retains the last good library and exposes retry when a later refresh fails", async () => {
    const host = new HomeHost();
    host.focus();
    await host.settle();
    host.blur();
    mocks.loadActiveSession.mockRejectedValueOnce(
      new Error("session read failed"),
    );
    host.focus();
    await host.settle();
    expect(host.card().workout?.title).toBe("Push");
    const retry = nodes(host.tree).find(
      (node) => node.props.accessibilityLabel === "Workouts erneut laden",
    )!;
    expect(retry).toBeDefined();
    (retry.props.onPress as () => void)();
    await host.settle();
    expect(
      nodes(host.tree).some(
        (node) => node.props.accessibilityLabel === "Workouts erneut laden",
      ),
    ).toBe(false);
  });

  it("does not display an obsolete read failure after leaving the screen", async () => {
    let reject!: (reason: Error) => void;
    mocks.loadWorkouts.mockReturnValueOnce(
      new Promise<Workout[]>((_resolve, fail) => {
        reject = fail;
      }),
    );
    const host = new HomeHost();
    host.focus();
    host.blur();
    reject(new Error("obsolete read failed"));
    await host.settle();
    expect(
      nodes(host.tree).some(
        (node) => node.props.accessibilityLabel === "Workouts erneut laden",
      ),
    ).toBe(false);
  });
});
