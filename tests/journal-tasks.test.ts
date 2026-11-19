import { describe, expect, it, vi } from "vitest";

import {
  JournalTaskSupersededError,
  runJournalTask,
} from "../lib/journal-tasks";

function deferred() {
  let resolve!: () => void;
  const promise = new Promise<void>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

describe("shared journal replacement lock", () => {
  it("rejects old queued edits instead of writing them after a replacement", async () => {
    const started = deferred();
    const release = deferred();
    const first = runJournalTask(async () => {
      started.resolve();
      await release.promise;
      return "saved";
    });
    await started.promise;
    const replacement = runJournalTask(async () => "replaced", {
      replaceData: true,
    });
    const staleEdit = vi.fn(async () => "stale edit");
    const stale = runJournalTask(staleEdit);
    const rejected = expect(stale).rejects.toBeInstanceOf(
      JournalTaskSupersededError,
    );
    release.resolve();
    await expect(first).resolves.toBe("saved");
    await expect(replacement).resolves.toBe("replaced");
    await rejected;
    expect(staleEdit).not.toHaveBeenCalled();
    await expect(runJournalTask(async () => "new data")).resolves.toBe(
      "new data",
    );
  });

  it("rejects an edit submitted while replacement was in progress", async () => {
    const started = deferred();
    const release = deferred();
    const replacement = runJournalTask(
      async () => {
        started.resolve();
        await release.promise;
      },
      { replaceData: true },
    );
    await started.promise;
    const staleEdit = vi.fn(async () => undefined);
    const rejected = expect(runJournalTask(staleEdit)).rejects.toBeInstanceOf(
      JournalTaskSupersededError,
    );
    release.resolve();
    await replacement;
    await rejected;
    expect(staleEdit).not.toHaveBeenCalled();
  });

  it("recovers the queue even when a replacement fails", async () => {
    await expect(
      runJournalTask(
        async () => {
          throw new Error("Replacement failed");
        },
        { replaceData: true },
      ),
    ).rejects.toThrow("Replacement failed");
    await expect(runJournalTask(async () => 42)).resolves.toBe(42);
  });
});
