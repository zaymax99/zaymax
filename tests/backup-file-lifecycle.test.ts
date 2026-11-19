import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  cleanupInternalBackupFiles,
  createBackup,
  createBackupSnapshot,
  pickBackup,
  type ZaymaxBackup,
} from "../lib/backup";

const mocks = vi.hoisted(() => ({
  documentDirectory: "file:///app/documents/" as string | null,
  cacheDirectory: "file:///app/cache/" as string | null,
  platform: "ios",
  info: vi.fn(),
  list: vi.fn(),
  write: vi.fn(),
  remove: vi.fn(),
  available: vi.fn(),
  share: vi.fn(),
  keys: vi.fn(),
  read: vi.fn(),
  pick: vi.fn(),
  readFile: vi.fn(),
}));

vi.mock("@react-native-async-storage/async-storage", () => ({
  default: { getAllKeys: mocks.keys, multiGet: mocks.read },
}));
vi.mock("expo-document-picker", () => ({ getDocumentAsync: mocks.pick }));
vi.mock("expo-file-system/legacy", () => ({
  get documentDirectory() {
    return mocks.documentDirectory;
  },
  get cacheDirectory() {
    return mocks.cacheDirectory;
  },
  getInfoAsync: mocks.info,
  readDirectoryAsync: mocks.list,
  writeAsStringAsync: mocks.write,
  deleteAsync: mocks.remove,
  readAsStringAsync: mocks.readFile,
}));
vi.mock("expo-sharing", () => ({
  isAvailableAsync: mocks.available,
  shareAsync: mocks.share,
}));
vi.mock("react-native", () => ({
  Platform: {
    get OS() {
      return mocks.platform;
    },
  },
}));

const snapshot: ZaymaxBackup = {
  app: "Zaymax",
  version: 1,
  exportedAt: "2026-09-28T12:00:00.000Z",
  data: { "zaymax.language.v1": "de" },
};
const legacy = "zaymax-backup-2026-09-28.json";
const temporary = "zaymax-backup-2026-09-28-export-m123-1-0123abcd.json";
const pickerFile = "12345678-1234-4abc-8def-123456789abc.json";
let files: Map<string, string>;
let directories: Set<string>;

function deferred() {
  let resolve!: () => void;
  const promise = new Promise<void>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

async function settle() {
  for (let i = 0; i < 12; i++) await Promise.resolve();
}

beforeEach(() => {
  vi.resetAllMocks();
  mocks.documentDirectory = "file:///app/documents/";
  mocks.cacheDirectory = "file:///app/cache/";
  mocks.platform = "ios";
  files = new Map();
  directories = new Set();
  mocks.info.mockImplementation(async (uri: string) => ({
    exists: files.has(uri) || directories.has(uri),
    isDirectory: directories.has(uri),
    uri,
  }));
  mocks.list.mockImplementation(async (root: string) =>
    [...files.keys(), ...directories].flatMap((uri) => {
      const name = uri.startsWith(root) ? uri.slice(root.length) : "";
      return name && !name.includes("/") ? [name] : [];
    }),
  );
  mocks.write.mockImplementation(async (uri: string, contents: string) => {
    files.set(uri, contents);
  });
  mocks.remove.mockImplementation(async (uri: string) => {
    files.delete(uri);
  });
  mocks.available.mockResolvedValue(true);
  mocks.share.mockResolvedValue(undefined);
  mocks.keys.mockResolvedValue([]);
  mocks.read.mockResolvedValue([]);
  mocks.pick.mockResolvedValue({ canceled: true });
  mocks.readFile.mockImplementation(async (uri: string) => {
    const contents = files.get(uri);
    if (contents === undefined) throw new Error("file-not-found");
    return contents;
  });
});

describe("backup export file lifecycle", () => {
  it("keeps a cache file until sharing resolves, including a cancelled share sheet", async () => {
    const sharing = deferred();
    mocks.share.mockReturnValue(sharing.promise);
    const exporting = createBackup(snapshot);
    await settle();
    const uri = mocks.share.mock.calls[0][0] as string;
    expect(uri).toMatch(
      /^file:\/\/\/app\/cache\/zaymax-backup-2026-09-28-export-.*\.json$/,
    );
    expect(files.has(uri)).toBe(true);
    expect(mocks.remove).not.toHaveBeenCalled();
    // expo-sharing resolves void for either completed or dismissed sharing.
    sharing.resolve();
    const name = await exporting;
    expect(uri).toBe(`${mocks.cacheDirectory}${name}`);
    expect(mocks.remove).toHaveBeenCalledOnce();
    expect(mocks.remove).toHaveBeenCalledWith(uri, { idempotent: true });
    expect(files.has(uri)).toBe(false);
  });

  it.each(["share", "unavailable", "partial-write"])(
    "removes the temporary file after %s fails",
    async (failure) => {
      if (failure === "share")
        mocks.share.mockRejectedValue(new Error("share-failed"));
      if (failure === "unavailable") mocks.available.mockResolvedValue(false);
      if (failure === "partial-write") {
        mocks.write.mockImplementation(
          async (uri: string, contents: string) => {
            files.set(uri, contents);
            throw new Error("partial-write");
          },
        );
      }
      await expect(createBackup(snapshot)).rejects.toThrow(
        failure === "unavailable" ? "sharing-unavailable" : failure,
      );
      expect(files.size).toBe(0);
      expect(mocks.remove).toHaveBeenCalledOnce();
    },
  );

  it("uses the app documents directory only when the cache directory is unavailable", async () => {
    mocks.cacheDirectory = null;
    await createBackup(snapshot);
    expect(mocks.write.mock.calls[0][0]).toMatch(
      /^file:\/\/\/app\/documents\//,
    );
    expect(files.size).toBe(0);
  });

  it("gives simultaneous exports independent files and does not clean an active share", async () => {
    const firstShare = deferred();
    const secondShare = deferred();
    mocks.share
      .mockReturnValueOnce(firstShare.promise)
      .mockReturnValueOnce(secondShare.promise);
    const first = createBackup(snapshot);
    const second = createBackup(snapshot);
    await settle();
    const firstUri = mocks.share.mock.calls[0][0] as string;
    const secondUri = mocks.share.mock.calls[1][0] as string;
    expect(firstUri).not.toBe(secondUri);
    expect(files.size).toBe(2);
    firstShare.resolve();
    await first;
    expect(files.has(firstUri)).toBe(false);
    expect(files.has(secondUri)).toBe(true);
    await expect(cleanupInternalBackupFiles()).rejects.toThrow(
      "backup-export-in-progress",
    );
    expect(files.has(secondUri)).toBe(true);
    secondShare.resolve();
    await second;
    expect(files.size).toBe(0);
  });

  it("reports cleanup failure and lets explicit local-data cleanup retry the remaining copy", async () => {
    mocks.remove.mockRejectedValueOnce(new Error("cleanup-denied"));
    await expect(createBackup(snapshot)).rejects.toThrow("cleanup-denied");
    expect(files.size).toBe(1);
    await cleanupInternalBackupFiles();
    expect(files.size).toBe(0);
  });

  it.each(["snapshot", "write"])(
    "blocks local-data cleanup while export %s is pending before sharing",
    async (phase) => {
      const pending = deferred();
      if (phase === "snapshot") {
        mocks.keys.mockImplementation(async () => {
          await pending.promise;
          return [];
        });
      } else {
        mocks.write.mockImplementation(
          async (uri: string, contents: string) => {
            files.set(uri, contents);
            await pending.promise;
          },
        );
      }
      const exporting = createBackup(
        phase === "snapshot" ? undefined : snapshot,
      );
      await settle();
      const cleaning = cleanupInternalBackupFiles();
      await expect(cleaning).rejects.toThrow("backup-export-in-progress");
      expect(mocks.list).not.toHaveBeenCalled();
      expect(mocks.remove).not.toHaveBeenCalled();
      pending.resolve();
      await exporting;
      await cleanupInternalBackupFiles();
      expect(files.size).toBe(0);
    },
  );

  it("keeps the original sharing failure when cleanup also fails", async () => {
    mocks.share.mockRejectedValue(new Error("share-failed"));
    mocks.remove.mockRejectedValueOnce(new Error("cleanup-denied"));
    await expect(createBackup(snapshot)).rejects.toThrow("share-failed");
    expect(files.size).toBe(1);
    await cleanupInternalBackupFiles();
    expect(files.size).toBe(0);
  });

  it("canonicalizes a parsed export date and preserves encoded app-directory spaces", async () => {
    mocks.cacheDirectory = "file:///app/My%20Cache/";
    await createBackup({ ...snapshot, exportedAt: "2026/09/28 12:00:00 GMT" });
    const uri = mocks.write.mock.calls[0][0] as string;
    expect(uri).toMatch(
      /^file:\/\/\/app\/My%20Cache\/zaymax-backup-2026-09-28-export-/,
    );
    expect(mocks.remove).toHaveBeenCalledWith(uri, { idempotent: true });
  });

  it("never overwrites an existing export path", async () => {
    mocks.info.mockImplementationOnce(async (uri: string) => {
      files.set(uri, "older export");
      return { exists: true, isDirectory: false, uri };
    });
    await createBackup(snapshot);
    expect([...files.values()]).toEqual(["older export"]);
    expect(mocks.write).toHaveBeenCalledOnce();
  });

  it("never removes a directory if the export path unexpectedly becomes one", async () => {
    mocks.write.mockImplementation(async (uri: string) => {
      directories.add(uri);
      throw new Error("write-is-directory");
    });
    await expect(createBackup(snapshot)).rejects.toThrow("write-is-directory");
    expect(mocks.remove).not.toHaveBeenCalled();
    expect(directories.size).toBe(1);
  });
});

describe("cleanup of app-internal backup copies", () => {
  it("rejects a previously prepared snapshot after local-data cleanup", async () => {
    const prepared = await createBackupSnapshot();
    await cleanupInternalBackupFiles();
    await expect(createBackup(prepared)).rejects.toThrow(
      "backup-snapshot-expired",
    );
    expect(mocks.write).not.toHaveBeenCalled();
    expect(mocks.share).not.toHaveBeenCalled();
    await createBackup(await createBackupSnapshot());
    expect(mocks.write).toHaveBeenCalledOnce();
  });

  it("also invalidates a snapshot whose storage read crossed cleanup", async () => {
    const reading = deferred();
    mocks.keys.mockImplementationOnce(async () => {
      await reading.promise;
      return [];
    });
    const preparing = createBackupSnapshot();
    await cleanupInternalBackupFiles();
    reading.resolve();
    await expect(createBackup(await preparing)).rejects.toThrow(
      "backup-snapshot-expired",
    );
    expect(mocks.write).not.toHaveBeenCalled();
  });

  it("prevents a new export from writing while cleanup is in progress", async () => {
    const reading = deferred();
    mocks.list.mockImplementation(async () => {
      await reading.promise;
      return [];
    });
    const cleanup = cleanupInternalBackupFiles();
    await expect(createBackup(snapshot)).rejects.toThrow(
      "backup-cleanup-in-progress",
    );
    expect(mocks.write).not.toHaveBeenCalled();
    reading.resolve();
    await cleanup;
    await createBackup(snapshot);
    expect(mocks.write).toHaveBeenCalledOnce();
  });

  it("only removes exact generated files from app roots, never unrelated or external files", async () => {
    const docs = mocks.documentDirectory!;
    const cache = mocks.cacheDirectory!;
    const removed = [
      `${docs}${legacy}`,
      `${docs}${temporary}`,
      `${cache}${temporary}`,
    ];
    const retained = [
      `${docs}important.json`,
      `${docs}zaymax-backup-2026-09-28-copy.json`,
      `${docs}zaymax-backup-2026-02-31.json`,
      `${docs}zaymax-backup-2026-09-28.json.bak`,
      `${docs}zaymax-backup-2026-09-28.json\n`,
      `${docs}nested/${legacy}`,
      `${cache}${legacy}`,
      `file:///user/iCloudDrive/${legacy}`,
    ];
    for (const uri of [...removed, ...retained]) files.set(uri, "backup");
    const directory = `${docs}zaymax-backup-2026-09-27.json`;
    directories.add(directory);
    await cleanupInternalBackupFiles();
    expect(mocks.remove.mock.calls.map((call) => call[0]).sort()).toEqual(
      removed.sort(),
    );
    expect([...files.keys()].sort()).toEqual(retained.sort());
    expect(directories.has(directory)).toBe(true);
    expect(mocks.list.mock.calls.map((call) => call[0]).sort()).toEqual(
      [docs, cache].sort(),
    );
  });

  it("rejects traversal, encoded basenames and URI-looking directory entries", async () => {
    mocks.list.mockResolvedValue([
      `../${legacy}`,
      `..\\${legacy}`,
      `%2e%2e%2f${legacy}`,
      `zaymax-backup-2026-09-28%2ejson`,
      `${legacy}%2f..%2fsecret.json`,
      `${legacy}?path=../secret`,
      `${legacy}#fragment`,
      `file:///user/${legacy}`,
      `/${legacy}`,
      `${legacy}/child`,
      `${legacy}\u0000`,
    ]);
    await cleanupInternalBackupFiles();
    expect(mocks.info.mock.calls.map((call) => call[0])).toEqual([
      `${mocks.cacheDirectory}DocumentPicker/`,
    ]);
    expect(mocks.remove).not.toHaveBeenCalled();
  });

  it("rejects a directory scan failure before deleting any files", async () => {
    files.set(`${mocks.documentDirectory}${legacy}`, "backup");
    mocks.list.mockRejectedValueOnce(new Error("scan-denied"));
    await expect(cleanupInternalBackupFiles()).rejects.toThrow("scan-denied");
    expect(mocks.remove).not.toHaveBeenCalled();
    expect(files.size).toBe(1);
  });

  it("attempts all known files but reports a failed removal", async () => {
    const first = `${mocks.documentDirectory}${legacy}`;
    const second = `${mocks.cacheDirectory}${temporary}`;
    files.set(first, "old backup");
    files.set(second, "temporary backup");
    mocks.remove.mockRejectedValueOnce(new Error("remove-denied"));
    await expect(cleanupInternalBackupFiles()).rejects.toThrow("remove-denied");
    expect(mocks.remove).toHaveBeenCalledTimes(2);
    expect(files.has(first)).toBe(true);
    expect(files.has(second)).toBe(false);
  });

  it.each([
    "file:///",
    "https://example.com/",
    "content://user-backups/",
    "file:///app/../",
    "file:///app/%2e%2e/",
    "file:///app/%2fuser/",
  ])("refuses an unsafe native directory constant: %s", async (directory) => {
    mocks.documentDirectory = directory;
    await expect(cleanupInternalBackupFiles()).rejects.toThrow(
      "invalid-backup-directory",
    );
    expect(mocks.list).not.toHaveBeenCalled();
    expect(mocks.remove).not.toHaveBeenCalled();
  });

  it("does nothing on web, where backups are downloaded outside the app", async () => {
    mocks.platform = "web";
    await cleanupInternalBackupFiles();
    expect(mocks.list).not.toHaveBeenCalled();
    expect(mocks.remove).not.toHaveBeenCalled();
  });
});

function preparePickerCopy(contents = JSON.stringify(snapshot)) {
  const folder = `${mocks.cacheDirectory}DocumentPicker/`;
  const uri = `${folder}${pickerFile}`;
  directories.add(folder);
  files.set(uri, contents);
  mocks.pick.mockResolvedValue({
    canceled: false,
    assets: [{ uri, name: "personal-backup.json" }],
  });
  return uri;
}

describe("backup import cache-copy lifecycle", () => {
  it("removes the exact picker cache copy after reading without touching the external original", async () => {
    const uri = preparePickerCopy();
    const original = "file:///user/iCloudDrive/personal-backup.json";
    files.set(original, JSON.stringify(snapshot));
    await expect(pickBackup()).resolves.toEqual(snapshot);
    expect(mocks.pick).toHaveBeenCalledWith({
      type: "application/json",
      copyToCacheDirectory: true,
      multiple: false,
    });
    expect(mocks.remove).toHaveBeenCalledOnce();
    expect(mocks.remove).toHaveBeenCalledWith(uri, { idempotent: true });
    expect(files.has(uri)).toBe(false);
    expect(files.has(original)).toBe(true);
  });

  it.each(["invalid-json", "read-failed"])(
    "cleans the owned cache copy after %s without changing app records",
    async (failure) => {
      const uri = preparePickerCopy(
        failure === "invalid-json" ? "{broken" : undefined,
      );
      if (failure === "read-failed") {
        mocks.readFile.mockRejectedValueOnce(new Error("read-failed"));
      }
      await expect(pickBackup()).rejects.toThrow();
      expect(files.has(uri)).toBe(false);
      expect(mocks.remove).toHaveBeenCalledOnce();
    },
  );

  it("does not touch files after the picker is cancelled", async () => {
    await expect(pickBackup()).resolves.toBeNull();
    expect(mocks.readFile).not.toHaveBeenCalled();
    expect(mocks.remove).not.toHaveBeenCalled();
    await cleanupInternalBackupFiles();
  });

  it.each([
    "content://user/backups/personal.json",
    "file:///user/iCloudDrive/personal.json",
    "file:///app/documents/personal.json",
    "file:///app/cache/personal.json",
    `file:///app/cache/DocumentPickerElse/${pickerFile}`,
    "file:///app/cache/DocumentPicker/personal.json",
    "file:///app/cache/DocumentPicker/12345678-1234-1abc-8def-123456789abc.json",
    `file:///app/cache/DocumentPicker/../${pickerFile}`,
    `file:///app/cache/DocumentPicker/%2e%2e%2f${pickerFile}`,
    `file:///app/cache/DocumentPicker/${pickerFile}%2f..%2fpersonal.json`,
    `file:///app/cache/DocumentPicker/${pickerFile}\n`,
  ])("never removes an unproven picker URI: %s", async (uri) => {
    files.set(uri, JSON.stringify(snapshot));
    mocks.pick.mockResolvedValue({ canceled: false, assets: [{ uri }] });
    await expect(pickBackup()).resolves.toEqual(snapshot);
    expect(mocks.remove).not.toHaveBeenCalled();
    expect(files.has(uri)).toBe(true);
  });

  it.each(["picker", "read"])(
    "blocks local-data cleanup while the import %s is pending",
    async (phase) => {
      const uri = preparePickerCopy();
      const pending = deferred();
      if (phase === "picker") {
        mocks.pick.mockImplementationOnce(async () => {
          await pending.promise;
          return { canceled: false, assets: [{ uri }] };
        });
      } else {
        mocks.readFile.mockImplementationOnce(async () => {
          await pending.promise;
          return JSON.stringify(snapshot);
        });
      }
      const importing = pickBackup();
      await settle();
      await expect(cleanupInternalBackupFiles()).rejects.toThrow(
        "backup-import-in-progress",
      );
      expect(mocks.remove).not.toHaveBeenCalled();
      pending.resolve();
      await importing;
      await cleanupInternalBackupFiles();
      expect(files.has(uri)).toBe(false);
    },
  );

  it("blocks a new picker while local-data cleanup is pending", async () => {
    const reading = deferred();
    mocks.list.mockImplementationOnce(async () => {
      await reading.promise;
      return [];
    });
    const cleanup = cleanupInternalBackupFiles();
    await expect(pickBackup()).rejects.toThrow("backup-cleanup-in-progress");
    expect(mocks.pick).not.toHaveBeenCalled();
    reading.resolve();
    await cleanup;
    await expect(pickBackup()).resolves.toBeNull();
  });

  it("reports final import cleanup failure and retries the known copy during local-data cleanup", async () => {
    const uri = preparePickerCopy();
    mocks.remove.mockRejectedValueOnce(new Error("cleanup-denied"));
    await expect(pickBackup()).rejects.toThrow("cleanup-denied");
    expect(files.has(uri)).toBe(true);
    await cleanupInternalBackupFiles();
    expect(files.has(uri)).toBe(false);
  });

  it("preserves the read failure when final cleanup also fails", async () => {
    const uri = preparePickerCopy();
    mocks.readFile.mockRejectedValueOnce(new Error("read-failed"));
    mocks.remove.mockRejectedValueOnce(new Error("cleanup-denied"));
    await expect(pickBackup()).rejects.toThrow("read-failed");
    await cleanupInternalBackupFiles();
    expect(files.has(uri)).toBe(false);
  });

  it("reads browser-picked files without trying to remove the user's source", async () => {
    mocks.platform = "web";
    mocks.pick.mockResolvedValue({
      canceled: false,
      assets: [
        {
          uri: "blob:chosen-backup",
          file: { text: async () => JSON.stringify(snapshot) },
        },
      ],
    });
    await expect(pickBackup()).resolves.toEqual(snapshot);
    expect(mocks.readFile).not.toHaveBeenCalled();
    expect(mocks.remove).not.toHaveBeenCalled();
  });
});

describe("cleanup of native picker copies left after an earlier app session", () => {
  it("removes only UUIDv4 files directly inside the app's picker cache", async () => {
    const folder = `${mocks.cacheDirectory}DocumentPicker/`;
    directories.add(folder);
    const removed = `${folder}${pickerFile}`;
    files.set(removed, "old imported backup");
    const retained = [
      `${folder}personal-backup.json`,
      `${folder}12345678-1234-1abc-8def-123456789abc.json`,
      `${folder}12345678-1234-4abc-1def-123456789abc.json`,
      `${folder}${pickerFile}.backup`,
      `${folder}${pickerFile}\n`,
      `${folder}nested/${pickerFile}`,
      `${mocks.cacheDirectory}${pickerFile}`,
      `${mocks.documentDirectory}DocumentPicker/${pickerFile}`,
      `file:///user/iCloudDrive/${pickerFile}`,
    ];
    for (const uri of retained) files.set(uri, "retain");
    const namedDirectory = `${folder}12345678-1234-4abc-8def-123456789abd.json`;
    directories.add(namedDirectory);
    await cleanupInternalBackupFiles();
    expect(mocks.remove).toHaveBeenCalledOnce();
    expect(mocks.remove).toHaveBeenCalledWith(removed, { idempotent: true });
    expect([...files.keys()].sort()).toEqual(retained.sort());
    expect(directories.has(namedDirectory)).toBe(true);
  });

  it("treats a missing picker folder as having no import copies", async () => {
    await cleanupInternalBackupFiles();
    expect(mocks.list.mock.calls.map((call) => call[0])).not.toContain(
      `${mocks.cacheDirectory}DocumentPicker/`,
    );
  });

  it("does not follow encoded or traversal names returned by the picker-folder listing", async () => {
    const folder = `${mocks.cacheDirectory}DocumentPicker/`;
    directories.add(folder);
    mocks.list.mockImplementation(async (directory: string) =>
      directory === folder
        ? [
            `../${pickerFile}`,
            `%2e%2e%2f${pickerFile}`,
            `${pickerFile}%2f..`,
            `${pickerFile}?x=1`,
          ]
        : [],
    );
    await cleanupInternalBackupFiles();
    expect(mocks.remove).not.toHaveBeenCalled();
  });

  it("reports a picker-folder scan error without deleting any backup copies", async () => {
    const folder = `${mocks.cacheDirectory}DocumentPicker/`;
    directories.add(folder);
    files.set(`${folder}${pickerFile}`, "backup");
    mocks.list.mockImplementation(async (directory: string) => {
      if (directory === folder) throw new Error("picker-scan-denied");
      return [];
    });
    await expect(cleanupInternalBackupFiles()).rejects.toThrow(
      "picker-scan-denied",
    );
    expect(mocks.remove).not.toHaveBeenCalled();
    expect(files.size).toBe(1);
  });

  it("reports a failed orphan-copy removal and permits a later retry", async () => {
    const folder = `${mocks.cacheDirectory}DocumentPicker/`;
    directories.add(folder);
    const uri = `${folder}${pickerFile}`;
    files.set(uri, "backup");
    mocks.remove.mockRejectedValueOnce(new Error("picker-delete-denied"));
    await expect(cleanupInternalBackupFiles()).rejects.toThrow(
      "picker-delete-denied",
    );
    expect(files.has(uri)).toBe(true);
    await cleanupInternalBackupFiles();
    expect(files.has(uri)).toBe(false);
  });
});
