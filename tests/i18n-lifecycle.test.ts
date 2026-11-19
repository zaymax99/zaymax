import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LanguageProvider } from "../lib/i18n";

const mocks = vi.hoisted(() => ({
  getItem: vi.fn(),
  setItem: vi.fn(),
  useState: vi.fn(),
  useRef: vi.fn(),
  useEffect: vi.fn(),
}));
vi.mock("@react-native-async-storage/async-storage", () => ({
  default: { getItem: mocks.getItem, setItem: mocks.setItem },
}));
vi.mock("react", () => ({
  createContext: () => ({ Provider: "Provider" }),
  useContext: vi.fn(),
  useState: mocks.useState,
  useRef: mocks.useRef,
  useEffect: mocks.useEffect,
  useCallback: (callback: unknown) => callback,
  useMemo: (factory: () => unknown) => factory(),
}));
type Context = {
  language: string;
  ready: boolean;
  setLanguage: (value: string) => Promise<void>;
  applyStoredLanguage: (value: string) => void;
};
let states: unknown[],
  refs: { current: unknown }[],
  cleanups: (() => void)[],
  context: Context;
function render() {
  let stateIndex = 0,
    refIndex = 0;
  mocks.useState.mockImplementation((initial: unknown) => {
    const index = stateIndex++;
    if (!(index in states)) states[index] = initial;
    return [
      states[index],
      (value: unknown) => {
        states[index] = value;
      },
    ];
  });
  mocks.useRef.mockImplementation(
    (initial: unknown) =>
      refs[refIndex++] ?? (refs[refIndex - 1] = { current: initial }),
  );
  mocks.useEffect.mockImplementation((effect: () => () => void) => {
    if (!cleanups.length) cleanups.push(effect());
  });
  const tree = LanguageProvider({ children: "APP" }) as unknown as {
    props: { value: Context; children: unknown[] };
  };
  context = tree.props.value;
  return tree.props.children[0];
}
function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((done) => {
    resolve = done;
  });
  return { resolve, promise };
}
async function settle() {
  for (let pass = 0; pass < 8; pass++) await Promise.resolve();
  return render();
}
beforeEach(() => {
  vi.resetAllMocks();
  vi.useFakeTimers();
  states = [];
  refs = [];
  cleanups = [];
  mocks.getItem.mockResolvedValue("pl");
  mocks.setItem.mockResolvedValue(undefined);
  vi.stubGlobal("React", {
    createElement: (
      type: unknown,
      props: Record<string, unknown>,
      ...children: unknown[]
    ) => ({ type, props: { ...props, children } }),
  });
});
afterEach(() => {
  cleanups.forEach((cleanup) => cleanup());
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("language startup/replacement lifecycle", () => {
  it("normally hydrates the saved language before mounting app content", async () => {
    expect(render()).toBeNull();
    expect(await settle()).toBe("APP");
    expect(context.language).toBe("pl");
    expect(vi.getTimerCount()).toBe(0);
  });
  it("unblocks navigation within 900 ms if storage never finishes", async () => {
    mocks.getItem.mockReturnValue(new Promise(() => {}));
    expect(render()).toBeNull();
    await vi.advanceTimersByTimeAsync(900);
    expect(render()).toBe("APP");
    expect(context.language).toBe("de");
  });
  it("never overwrites a new explicit choice with a late initial read", async () => {
    const initial = deferred<string>();
    mocks.getItem.mockReturnValue(initial.promise);
    render();
    await vi.advanceTimersByTimeAsync(900);
    render();
    await context.setLanguage("en");
    render();
    initial.resolve("pl");
    await settle();
    expect(context.language).toBe("en");
  });
  it("does not revert a backup/reset language after an old pending write finishes", async () => {
    render();
    await settle();
    const write = deferred<void>();
    mocks.setItem.mockReturnValueOnce(write.promise);
    const pending = context.setLanguage("en");
    context.applyStoredLanguage("de");
    write.resolve();
    await pending;
    render();
    expect(context.language).toBe("de");
  });
  it("keeps a restored language when the initial read completes later", async () => {
    const initial = deferred<string>();
    mocks.getItem.mockReturnValue(initial.promise);
    render();
    context.applyStoredLanguage("en");
    render();
    initial.resolve("pl");
    await settle();
    expect(context.language).toBe("en");
    expect(context.ready).toBe(true);
  });
  it("cleans up its deadline on unmount and ignores late read results", async () => {
    const initial = deferred<string>();
    mocks.getItem.mockReturnValue(initial.promise);
    render();
    cleanups.forEach((cleanup) => cleanup());
    expect(vi.getTimerCount()).toBe(0);
    initial.resolve("pl");
    await settle();
    expect(context.language).toBe("de");
    expect(context.ready).toBe(false);
  });
});
