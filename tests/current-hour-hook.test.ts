import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useCurrentHour } from "../hooks/use-current-hour";

const runtime = vi.hoisted(() => ({
  currentState: "active" as string | null,
  listeners: new Set<(state: string) => void>(),
  setHour: vi.fn(),
  cleanup: null as null | (() => void),
}));

vi.mock("react", () => ({
  useState: (initial: () => number) => [initial(), runtime.setHour],
  useEffect: (effect: () => void | (() => void)) => {
    runtime.cleanup = effect() ?? null;
  },
}));

vi.mock("react-native", () => ({
  AppState: {
    get currentState() {
      return runtime.currentState;
    },
    addEventListener: vi.fn(
      (_event: string, listener: (state: string) => void) => {
        runtime.listeners.add(listener);
        return { remove: () => runtime.listeners.delete(listener) };
      },
    ),
  },
}));

function changeAppState(state: string) {
  runtime.currentState = state;
  for (const listener of [...runtime.listeners]) listener(state);
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date(2026, 8, 23, 10, 37, 0, 0));
  runtime.currentState = "active";
  runtime.listeners.clear();
  runtime.setHour.mockReset();
  runtime.cleanup = null;
});

afterEach(() => {
  runtime.cleanup?.();
  vi.useRealTimers();
});

describe("useCurrentHour", () => {
  it("updates at the next local full hour instead of polling every minute", () => {
    expect(useCurrentHour()).toBe(10);
    runtime.setHour.mockClear();

    vi.advanceTimersByTime(22 * 60_000 + 59_000);
    expect(runtime.setHour).not.toHaveBeenCalled();

    vi.advanceTimersByTime(1_000);
    expect(runtime.setHour).toHaveBeenCalledOnce();
    const update = runtime.setHour.mock.calls[0][0] as (hour: number) => number;
    expect(update(10)).toBe(11);
    expect(vi.getTimerCount()).toBe(1);
  });

  it("clears the timer in background and realigns immediately on return", () => {
    useCurrentHour();
    runtime.setHour.mockClear();

    changeAppState("background");
    expect(vi.getTimerCount()).toBe(0);
    vi.setSystemTime(new Date(2026, 8, 23, 14, 12, 0, 0));

    changeAppState("active");
    expect(runtime.setHour).toHaveBeenCalledOnce();
    const update = runtime.setHour.mock.calls[0][0] as (hour: number) => number;
    expect(update(10)).toBe(14);
    expect(vi.getTimerCount()).toBe(1);
  });

  it("does not schedule until an unresolved native lifecycle becomes active", () => {
    runtime.currentState = null;
    expect(useCurrentHour()).toBe(10);
    expect(vi.getTimerCount()).toBe(0);

    changeAppState("active");
    expect(vi.getTimerCount()).toBe(1);
  });

  it("removes both the listener and pending timer on cleanup", () => {
    useCurrentHour();
    expect(runtime.listeners.size).toBe(1);
    expect(vi.getTimerCount()).toBe(1);

    runtime.cleanup?.();
    runtime.cleanup = null;
    expect(runtime.listeners.size).toBe(0);
    expect(vi.getTimerCount()).toBe(0);
  });
});
