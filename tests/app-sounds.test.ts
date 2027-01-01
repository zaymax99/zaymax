import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { AppSoundEvent } from "../lib/sound-assets";

const mocks = vi.hoisted(() => ({
  platform: { OS: "ios" },
  appState: {
    currentState: "active" as string | null,
    addEventListener: vi.fn(),
  },
  setAudioModeAsync: vi.fn(),
  createAudioPlayer: vi.fn(),
  fromModule: vi.fn(),
}));
vi.mock("react-native", () => ({
  Platform: mocks.platform,
  AppState: mocks.appState,
}));
vi.mock("expo-audio", () => ({
  setAudioModeAsync: mocks.setAudioModeAsync,
  createAudioPlayer: mocks.createAudioPlayer,
}));
vi.mock("expo-asset", () => ({ Asset: { fromModule: mocks.fromModule } }));
vi.mock("../lib/sound-assets", () => ({
  APP_SOUND_ASSETS: Object.fromEntries(
    ["silk", "bloom", "glass"].map((theme) => [
      theme,
      Object.fromEntries(
        ["setComplete", "improvement", "restComplete", "workoutComplete"].map(
          (event) => [event, `${theme}/${event}.wav`],
        ),
      ),
    ]),
  ),
  APP_SOUND_DURATION_MS: {
    setComplete: 220,
    improvement: 460,
    restComplete: 640,
    workoutComplete: 960,
  },
}));

type FakePlayer = {
  volume: number;
  loop: boolean;
  play: ReturnType<typeof vi.fn>;
  remove: ReturnType<typeof vi.fn>;
  removeListener: ReturnType<typeof vi.fn>;
  addListener: ReturnType<typeof vi.fn>;
  emit: (status: { didJustFinish: boolean }) => void;
};
let engine: typeof import("../lib/app-sounds");
let players: FakePlayer[];
let appStateListeners: Set<(state: string) => void>;

beforeEach(async () => {
  vi.resetModules();
  vi.resetAllMocks();
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-09-23T20:00:00Z"));
  mocks.platform.OS = "ios";
  mocks.appState.currentState = "active";
  players = [];
  appStateListeners = new Set();
  mocks.appState.addEventListener.mockImplementation(
    (_event: string, listener: (state: string) => void) => {
      appStateListeners.add(listener);
      return { remove: () => appStateListeners.delete(listener) };
    },
  );
  mocks.setAudioModeAsync.mockResolvedValue(undefined);
  mocks.createAudioPlayer.mockImplementation(() => {
    let listener: (status: { didJustFinish: boolean }) => void = () => {};
    const player: FakePlayer = {
      volume: 1,
      loop: true,
      play: vi.fn(),
      remove: vi.fn(),
      removeListener: vi.fn(),
      addListener: vi.fn((_name, callback) => {
        listener = callback;
        return { remove: player.removeListener };
      }),
      emit: (status) => listener(status),
    };
    players.push(player);
    return player;
  });
  mocks.fromModule.mockImplementation((source: string) => ({ uri: source }));
  engine = await import("../lib/app-sounds");
});

afterEach(() => {
  engine.stopAppSounds();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("optional original workout sounds", () => {
  it("keeps per-set sounds off by default and does not load native audio", async () => {
    await engine.playAppSound("setComplete");
    expect(mocks.setAudioModeAsync).not.toHaveBeenCalled();
    expect(mocks.createAudioPlayer).not.toHaveBeenCalled();
  });

  it("respects master mute and disabled rest timers", async () => {
    await engine.playAppSound("workoutComplete", { soundsEnabled: false });
    await engine.playAppSound("restComplete", { restTimerEnabled: false });
    expect(mocks.createAudioPlayer).not.toHaveBeenCalled();
  });

  it.each([
    ["setComplete", "soundSetComplete"],
    ["improvement", "soundImprovement"],
    ["restComplete", "soundRestComplete"],
    ["workoutComplete", "soundWorkoutComplete"],
  ] as const)("respects the %s category toggle", async (event, setting) => {
    await engine.playAppSound(event, { [setting]: false });
    expect(mocks.createAudioPlayer).not.toHaveBeenCalled();
  });

  it.each(["silk", "bloom", "glass"] as const)(
    "selects all four offline assets from %s",
    async (soundTheme) => {
      for (const event of [
        "setComplete",
        "improvement",
        "restComplete",
        "workoutComplete",
      ] as AppSoundEvent[]) {
        await engine.playAppSound(event, {
          soundTheme,
          soundSetComplete: true,
        });
        expect(mocks.createAudioPlayer).toHaveBeenLastCalledWith(
          `${soundTheme}/${event}.wav`,
          expect.objectContaining({ keepAudioSessionActive: false }),
        );
        engine.stopAppSounds();
      }
      expect(mocks.setAudioModeAsync).toHaveBeenCalledTimes(1);
    },
  );

  it("preview bypasses only app toggles, stays below full scale and respects iPhone silent mode", async () => {
    await engine.playAppSound(
      "setComplete",
      { soundsEnabled: false, soundSetComplete: false, soundTheme: "bloom" },
      { preview: true },
    );
    expect(players[0].play).toHaveBeenCalledOnce();
    expect(players[0].volume).toBe(0.82);
    expect(players[0].volume).toBeLessThan(1);
    expect(players[0].loop).toBe(false);
    expect(mocks.setAudioModeAsync).toHaveBeenCalledWith({
      playsInSilentMode: false,
      interruptionMode: "mixWithOthers",
      shouldPlayInBackground: false,
      allowsRecording: false,
      allowsBackgroundRecording: false,
      shouldRouteThroughEarpiece: false,
    });
  });

  it("drops rapid repeated/lower-priority effects and preempts for important events", async () => {
    await engine.playAppSound("setComplete", { soundSetComplete: true });
    await engine.playAppSound("setComplete", { soundSetComplete: true });
    expect(players).toHaveLength(1);
    await engine.playAppSound("improvement");
    expect(players[0].remove).toHaveBeenCalledOnce();
    await engine.playAppSound("setComplete", { soundSetComplete: true });
    expect(players).toHaveLength(2);
    await engine.playAppSound("workoutComplete");
    expect(players).toHaveLength(3);
    expect(players[1].remove).toHaveBeenCalledOnce();
  });

  it("rate-limits even if a player finishes immediately", async () => {
    await engine.playAppSound("improvement");
    players[0].emit({ didJustFinish: true });
    await engine.playAppSound("improvement");
    expect(players).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(180);
    await engine.playAppSound("improvement");
    expect(players).toHaveLength(2);
  });

  it("does not suppress later feedback when the device clock moves backwards", async () => {
    await engine.playAppSound("improvement");
    players[0].emit({ didJustFinish: true });
    vi.setSystemTime(Date.now() - 60 * 60 * 1000);
    await vi.advanceTimersByTimeAsync(180);
    await engine.playAppSound("improvement");
    expect(players).toHaveLength(2);
  });

  it("disposes players/listeners on completion and on the fallback timeout", async () => {
    await engine.playAppSound("restComplete");
    players[0].emit({ didJustFinish: true });
    expect(players[0].removeListener).toHaveBeenCalledOnce();
    expect(players[0].remove).toHaveBeenCalledOnce();
    expect(appStateListeners.size).toBe(0);
    await vi.advanceTimersByTimeAsync(1000);
    await engine.playAppSound("restComplete");
    await vi.advanceTimersByTimeAsync(3000);
    expect(players[1].remove).toHaveBeenCalledOnce();
    expect(appStateListeners.size).toBe(0);
  });

  it("preview replaces a still-playing preview instead of overlapping", async () => {
    await engine.playAppSound(
      "setComplete",
      { soundTheme: "silk" },
      { preview: true },
    );
    await engine.playAppSound(
      "setComplete",
      { soundTheme: "glass" },
      { preview: true },
    );
    expect(players).toHaveLength(2);
    expect(players[0].remove).toHaveBeenCalledOnce();
    expect(players[1].play).toHaveBeenCalledOnce();
  });

  it("does not play in the background and stops current audio on leaving the app", async () => {
    await engine.playAppSound("restComplete");
    mocks.appState.currentState = "background";
    for (const listener of [...appStateListeners]) listener("background");
    expect(players[0].remove).toHaveBeenCalledOnce();
    await engine.playAppSound("workoutComplete", {}, { preview: true });
    expect(players).toHaveLength(1);
  });

  it("stays silent until the native foreground lifecycle is known", async () => {
    mocks.appState.currentState = null;

    await engine.playAppSound("workoutComplete", {}, { preview: true });

    expect(mocks.setAudioModeAsync).not.toHaveBeenCalled();
    expect(mocks.createAudioPlayer).not.toHaveBeenCalled();
    expect(appStateListeners.size).toBe(0);
  });

  it("stop invalidates a pending native module initialization", async () => {
    let release!: () => void;
    mocks.setAudioModeAsync.mockImplementationOnce(
      () =>
        new Promise<void>((resolve) => {
          release = resolve;
        }),
    );
    const pending = engine.playAppSound("improvement");
    // Wait until the dynamic import has reached the deliberately blocked setup.
    await vi.waitFor(() => expect(release).toBeTypeOf("function"));
    engine.stopAppSounds();
    release();
    await pending;
    expect(mocks.createAudioPlayer).not.toHaveBeenCalled();
  });

  it("a more important pending event supersedes an older initialization", async () => {
    let release!: () => void;
    mocks.setAudioModeAsync.mockImplementationOnce(
      () =>
        new Promise<void>((resolve) => {
          release = resolve;
        }),
    );
    const first = engine.playAppSound("improvement");
    await vi.waitFor(() => expect(release).toBeTypeOf("function"));
    const second = engine.playAppSound("workoutComplete");
    release();
    await Promise.all([first, second]);
    expect(mocks.createAudioPlayer).toHaveBeenCalledOnce();
    expect(mocks.createAudioPlayer).toHaveBeenCalledWith(
      "silk/workoutComplete.wav",
      expect.anything(),
    );
  });

  it("drops audio that finishes initializing too late", async () => {
    mocks.setAudioModeAsync.mockImplementationOnce(async () => {
      await vi.advanceTimersByTimeAsync(1250);
    });
    await engine.playAppSound("improvement");
    expect(mocks.createAudioPlayer).not.toHaveBeenCalled();
    expect(appStateListeners.size).toBe(0);
  });

  it("contains missing native-module/setup failures and allows a later retry", async () => {
    mocks.setAudioModeAsync.mockRejectedValueOnce(
      new Error("ExpoAudio not available"),
    );
    await expect(engine.playAppSound("improvement")).resolves.toBeUndefined();
    expect(appStateListeners.size).toBe(0);
    engine.stopAppSounds();
    await engine.playAppSound("improvement");
    expect(players).toHaveLength(1);
  });

  it("contains player/play/dispose failures without breaking workout actions", async () => {
    mocks.createAudioPlayer.mockImplementationOnce(() => {
      throw new Error("no player");
    });
    await expect(engine.playAppSound("improvement")).resolves.toBeUndefined();
    engine.stopAppSounds();
    await engine.playAppSound("improvement");
    players[0].remove.mockImplementation(() => {
      throw new Error("already removed");
    });
    expect(() => engine.stopAppSounds()).not.toThrow();
    expect(appStateListeners.size).toBe(0);
  });
});

describe("web sound previews", () => {
  function installWebAudio() {
    mocks.platform.OS = "web";
    const elements: FakeAudio[] = [];
    class FakeAudio {
      volume = 1;
      loop = true;
      onended: (() => void) | null = null;
      onerror: (() => void) | null = null;
      play = vi.fn().mockResolvedValue(undefined);
      pause = vi.fn();
      load = vi.fn();
      removeAttribute = vi.fn();
      constructor(public src: string) {
        elements.push(this);
      }
    }
    const listeners = new Set<() => void>();
    const document = {
      visibilityState: "visible",
      addEventListener: vi.fn((_name: string, fn: () => void) =>
        listeners.add(fn),
      ),
      removeEventListener: vi.fn((_name: string, fn: () => void) =>
        listeners.delete(fn),
      ),
    };
    vi.stubGlobal("Audio", FakeAudio);
    vi.stubGlobal("document", document);
    return { elements, document, listeners };
  }

  it("plays the real selected asset immediately in the user gesture without native imports", async () => {
    const { elements } = installWebAudio();
    const pending = engine.playAppSound(
      "setComplete",
      { soundTheme: "glass" },
      { preview: true },
    );
    expect(elements[0].play).toHaveBeenCalledOnce();
    expect(elements[0].src).toBe("glass/setComplete.wav");
    expect(elements[0].volume).toBe(0.82);
    expect(elements[0].volume).toBeLessThan(1);
    expect(mocks.setAudioModeAsync).not.toHaveBeenCalled();
    await pending;
    elements[0].onended?.();
    expect(elements[0].pause).toHaveBeenCalledOnce();
    expect(elements[0].removeAttribute).toHaveBeenCalledWith("src");
  });

  it("catches rejected browser play promises and releases the failed element", async () => {
    const { elements } = installWebAudio();
    mocks.fromModule.mockImplementationOnce(() => {
      // Configure the fake constructor's next play without deferring user input.
      const PreviousAudio = Audio;
      vi.stubGlobal(
        "Audio",
        class extends PreviousAudio {
          constructor(src: string) {
            super(src);
            this.play = vi
              .fn()
              .mockRejectedValue(new Error("autoplay blocked"));
          }
        },
      );
      return { uri: "silk/improvement.wav" };
    });
    await expect(engine.playAppSound("improvement")).resolves.toBeUndefined();
    expect(elements[0].pause).toHaveBeenCalledOnce();
    expect(appStateListeners.size).toBe(0);
  });

  it("does not play in hidden tabs and cancels when the tab becomes hidden", async () => {
    const { elements, document, listeners } = installWebAudio();
    document.visibilityState = "hidden";
    await engine.playAppSound("restComplete");
    expect(elements).toHaveLength(0);
    document.visibilityState = "visible";
    await engine.playAppSound("restComplete");
    document.visibilityState = "hidden";
    for (const listener of [...listeners]) listener();
    expect(elements[0].pause).toHaveBeenCalledOnce();
    expect(listeners.size).toBe(0);
  });
});
