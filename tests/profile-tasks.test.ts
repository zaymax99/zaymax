import { describe, expect, it, vi } from "vitest";

import {
  getProfileGeneration,
  ProfileTaskSupersededError,
  runProfileTask,
  subscribeToProfileReplacement,
} from "../lib/profile-tasks";

function deferred() {
  let resolve!: () => void;
  const promise = new Promise<void>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

describe("manual profile data coordination", () => {
  it("keeps a replacement authoritative over work captured by stale UI", async () => {
    const oldGeneration = getProfileGeneration();
    await expect(
      runProfileTask(async () => "replacement", { replaceData: true }),
    ).resolves.toBe("replacement");
    await expect(
      runProfileTask(async () => "stale-write", {
        generation: oldGeneration,
      }),
    ).rejects.toBeInstanceOf(ProfileTaskSupersededError);
  });

  it("invalidates actions initiated while a replacement is running", async () => {
    const entered = deferred();
    const release = deferred();
    const replacement = runProfileTask(
      async () => {
        entered.resolve();
        await release.promise;
        return "restored";
      },
      { replaceData: true },
    );
    await entered.promise;
    const duringReplacement = getProfileGeneration();
    const stale = runProfileTask(async () => "old-screen-write", {
      generation: duringReplacement,
    });
    const observed = stale.catch((error) => error);
    release.resolve();
    await expect(replacement).resolves.toBe("restored");
    expect(await observed).toBeInstanceOf(ProfileTaskSupersededError);
  });

  it("notifies long-lived UI after the final replacement generation is active", async () => {
    const listener = vi.fn();
    const unsubscribe = subscribeToProfileReplacement(listener);
    try {
      await runProfileTask(async () => undefined, { replaceData: true });
      expect(listener).toHaveBeenCalledOnce();
      expect(listener).toHaveBeenCalledWith(getProfileGeneration());
    } finally {
      unsubscribe();
    }
  });

  it("releases the lock and revalidates UI after a partial replacement failure", async () => {
    const listener = vi.fn();
    const unsubscribe = subscribeToProfileReplacement(listener);
    const failure = new Error("restore failed");
    try {
      await expect(
        runProfileTask(
          async () => {
            throw failure;
          },
          { replaceData: true },
        ),
      ).rejects.toBe(failure);
      expect(listener).toHaveBeenCalledWith(getProfileGeneration());
      await expect(runProfileTask(async () => "next-write")).resolves.toBe(
        "next-write",
      );
    } finally {
      unsubscribe();
    }
  });
});
