import AsyncStorage from "@react-native-async-storage/async-storage";
import * as DocumentPicker from "expo-document-picker";
import * as FileSystem from "expo-file-system/legacy";
import * as Sharing from "expo-sharing";
import { Platform } from "react-native";

import { isRetiredHealthPreference } from "./retired-health-preferences";
import { isValidBackupValue } from "./backup-validation";
import {
  REMINDERS_STORAGE_KEY,
  stripLockScreenStateFromRemindersValue,
} from "./reminders";

export type ZaymaxBackup = {
  app: "Zaymax";
  version: 1;
  exportedAt: string;
  data: Record<string, string>;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

let exportSequence = 0;
const activeExportFiles = new Set<string>();
let activeNativeExports = 0;
let activeNativeImports = 0;
let backupCleanupRunning = false;
let backupCleanupGeneration = 0;
const preparedSnapshots = new WeakMap<ZaymaxBackup, number>();
const verifiedImportCopies = new Set<string>();
const legacyBackupName = /^zaymax-backup-(\d{4}-\d{2}-\d{2})\.json$/;
const temporaryBackupName =
  /^zaymax-backup-(\d{4}-\d{2}-\d{2})-export-[0-9a-z]+-[0-9a-z]+-[0-9a-f]{8}\.json$/;
const pickerCopyName =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}(?:\.[a-z0-9]{0,16})?$/i;

function internalDirectory(uri: string | null) {
  if (!uri) return null;
  // Only the native app-owned directories are accepted, never picker/share URIs.
  // React Native's built-in URL parser does not parse file: pathnames reliably.
  let path: string;
  try {
    path = decodeURIComponent(uri.slice("file://".length));
  } catch {
    throw new Error("invalid-backup-directory");
  }
  const segments = path.split("/").filter(Boolean);
  if (
    !uri.startsWith("file:///") ||
    /[?#\\\u0000-\u001f]/.test(path) ||
    /%(?:2f|5c)/i.test(uri) ||
    !segments.length ||
    segments.some((segment) => segment === "." || segment === "..")
  ) {
    throw new Error("invalid-backup-directory");
  }
  return uri.endsWith("/") ? uri : `${uri}/`;
}

function isGeneratedBackupName(name: string, includeLegacy: boolean) {
  const match =
    temporaryBackupName.exec(name) ??
    (includeLegacy ? legacyBackupName.exec(name) : null);
  // Comparing the whole match also excludes a trailing newline accepted by $.
  if (!match || match[0] !== name) return false;
  const date = new Date(`${match[1]}T00:00:00.000Z`);
  return (
    Number.isFinite(date.getTime()) &&
    date.toISOString().slice(0, 10) === match[1]
  );
}

async function removeInternalBackupFile(uri: string) {
  const info = await FileSystem.getInfoAsync(uri);
  if (!info.exists) return;
  // deleteAsync also accepts directories. Never recursively remove a path.
  if (info.isDirectory) throw new Error("backup-file-is-directory");
  await FileSystem.deleteAsync(uri, { idempotent: true });
}

/**
 * Deletes app-generated export/import copies; external backups are never visited.
 * Call before deleting app records. Any scan/delete failure rejects so callers
 * must not claim that all local data was removed. Active file operations block it.
 */
export async function cleanupInternalBackupFiles(): Promise<void> {
  if (Platform.OS === "web") return;
  if (activeNativeExports > 0) throw new Error("backup-export-in-progress");
  if (activeNativeImports > 0) throw new Error("backup-import-in-progress");
  if (backupCleanupRunning) throw new Error("backup-cleanup-in-progress");
  backupCleanupRunning = true;
  backupCleanupGeneration += 1;
  try {
    await cleanupInternalBackupFilesUnlocked();
  } finally {
    backupCleanupRunning = false;
  }
}

async function cleanupInternalBackupFilesUnlocked() {
  const documentDirectory = internalDirectory(FileSystem.documentDirectory);
  const cacheDirectory = internalDirectory(FileSystem.cacheDirectory);
  const directories = [...new Set([documentDirectory, cacheDirectory])].filter(
    (directory): directory is string => directory !== null,
  );
  if (!directories.length) throw new Error("backup-directory-unavailable");
  // Finish discovery before deleting anything, including when a directory read
  // fails. File names must be exact ASCII basenames, never decoded paths.
  const candidates = (
    await Promise.all([
      ...directories.map(async (directory) => {
        const names = await FileSystem.readDirectoryAsync(directory);
        return names
          .filter((name) =>
            isGeneratedBackupName(name, directory === documentDirectory),
          )
          .map((name) => `${directory}${name}`);
      }),
      (async () => {
        if (!cacheDirectory) return [];
        const directory = `${cacheDirectory}DocumentPicker/`;
        const info = await FileSystem.getInfoAsync(directory);
        if (!info.exists || !info.isDirectory) return [];
        // Backup import is the app's only picker consumer. Expo generates
        // UUIDv4 cache copies here; source documents live outside this folder.
        const names = await FileSystem.readDirectoryAsync(directory);
        return names
          .filter((name) => pickerCopyName.exec(name)?.[0] === name)
          .map((name) => `${directory}${name}`);
      })(),
    ])
  ).flat();
  const results = await Promise.allSettled(
    [...new Set([...candidates, ...verifiedImportCopies])].map(async (uri) => {
      const info = await FileSystem.getInfoAsync(uri);
      if (!info.exists) {
        verifiedImportCopies.delete(uri);
        return;
      }
      if (info.isDirectory) {
        if (verifiedImportCopies.has(uri))
          throw new Error("backup-file-is-directory");
        return;
      }
      await FileSystem.deleteAsync(uri, { idempotent: true });
      verifiedImportCopies.delete(uri);
    }),
  );
  const failure = results.find((result) => result.status === "rejected");
  if (failure?.status === "rejected") throw failure.reason;
}

export function parseBackupContents(contents: string): ZaymaxBackup {
  const parsed = JSON.parse(contents) as unknown;
  if (
    !isRecord(parsed) ||
    parsed.app !== "Zaymax" ||
    parsed.version !== 1 ||
    typeof parsed.exportedAt !== "string" ||
    !Number.isFinite(Date.parse(parsed.exportedAt)) ||
    !isRecord(parsed.data) ||
    Object.entries(parsed.data).some(
      ([key, value]) =>
        typeof value !== "string" ||
        (isRetiredHealthPreference(key)
          ? !["0", "1"].includes(value)
          : !isValidBackupValue(key, value)),
    )
  ) {
    throw new Error("invalid-backup");
  }
  return parsed as ZaymaxBackup;
}

export async function createBackupSnapshot(): Promise<ZaymaxBackup> {
  const preparedGeneration = backupCleanupGeneration;
  const allKeys = await AsyncStorage.getAllKeys();
  const keys = allKeys.filter(
    (key) => key.startsWith("zaymax.") && !isRetiredHealthPreference(key),
  );
  const entries = (await AsyncStorage.multiGet(keys)).map(
    ([key, value]) =>
      [
        key,
        key === REMINDERS_STORAGE_KEY && value !== null
          ? stripLockScreenStateFromRemindersValue(value)
          : value,
      ] as [string, string | null],
  );
  const backup: ZaymaxBackup = {
    app: "Zaymax",
    version: 1,
    exportedAt: new Date().toISOString(),
    data: Object.fromEntries(
      entries.filter((entry): entry is [string, string] => entry[1] !== null),
    ),
  };
  preparedSnapshots.set(backup, preparedGeneration);
  return backup;
}

// Sharing may stay open indefinitely. Callers can capture a consistent snapshot
// under the data locks, then release them before file I/O and the share sheet.
export async function createBackup(snapshot?: ZaymaxBackup) {
  const nativeExport = Platform.OS !== "web";
  if (nativeExport) {
    if (backupCleanupRunning) throw new Error("backup-cleanup-in-progress");
    if (
      snapshot &&
      preparedSnapshots.has(snapshot) &&
      preparedSnapshots.get(snapshot) !== backupCleanupGeneration
    )
      throw new Error("backup-snapshot-expired");
    // Register before snapshot reads, path allocation or writing can yield.
    activeNativeExports += 1;
  }
  try {
    return await createBackupFile(snapshot);
  } finally {
    if (nativeExport) activeNativeExports -= 1;
  }
}

async function createBackupFile(snapshot?: ZaymaxBackup) {
  const backup = snapshot ?? (await createBackupSnapshot());
  const contents = JSON.stringify(backup, null, 2);
  // Never report success for an export that this app cannot restore. Keep the
  // original data untouched and surface a storage problem instead of silently
  // omitting damaged or unsupported records from a supposedly complete backup.
  parseBackupContents(contents);
  const date = new Date(backup.exportedAt).toISOString().slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new Error("invalid-backup");
  const fileName = `zaymax-backup-${date}.json`;

  if (Platform.OS === "web") {
    const blob = new Blob([contents], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = fileName;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    return fileName;
  }

  const directory = internalDirectory(
    FileSystem.cacheDirectory ?? FileSystem.documentDirectory,
  );
  if (!directory) throw new Error("backup-directory-unavailable");
  let uri: string;
  let temporaryName: string;
  let attempts = 0;
  do {
    if (attempts++ >= 16) throw new Error("backup-export-path-unavailable");
    exportSequence += 1;
    const random = Math.floor(Math.random() * 0x1_0000_0000)
      .toString(16)
      .padStart(8, "0");
    temporaryName = `zaymax-backup-${date}-export-${Math.max(0, Date.now()).toString(36)}-${exportSequence.toString(36)}-${random}.json`;
    uri = `${directory}${temporaryName}`;
  } while (
    activeExportFiles.has(uri) ||
    (await FileSystem.getInfoAsync(uri)).exists
  );

  activeExportFiles.add(uri);
  let exportFailed = false;
  try {
    await FileSystem.writeAsStringAsync(uri, contents);
    if (!(await Sharing.isAvailableAsync())) {
      throw new Error("sharing-unavailable");
    }
    await Sharing.shareAsync(uri, {
      mimeType: "application/json",
      dialogTitle: "Zaymax Backup speichern",
      UTI: "public.json",
    });
    return temporaryName;
  } catch (error) {
    exportFailed = true;
    throw error;
  } finally {
    try {
      await removeInternalBackupFile(uri);
    } catch (error) {
      // A successful share with failed cleanup must not be reported as a fully
      // successful export. Preserve the original error if sharing also failed.
      if (!exportFailed) throw error;
    } finally {
      activeExportFiles.delete(uri);
    }
  }
}

function ownedPickerCopy(uri: string) {
  let directory: string | null;
  try {
    directory = internalDirectory(FileSystem.cacheDirectory);
  } catch {
    return null;
  }
  if (!directory) return null;
  const prefix = `${directory}DocumentPicker/`;
  if (!uri.startsWith(prefix)) return null;
  const name = uri.slice(prefix.length);
  // The installed native picker creates UUIDv4-named copies in this directory.
  const match = pickerCopyName.exec(name);
  return match?.[0] === name ? uri : null;
}

export async function pickBackup() {
  const nativeImport = Platform.OS !== "web";
  if (nativeImport) {
    if (backupCleanupRunning) throw new Error("backup-cleanup-in-progress");
    activeNativeImports += 1;
  }
  try {
    return await pickBackupFile();
  } finally {
    if (nativeImport) activeNativeImports -= 1;
  }
}

async function pickBackupFile() {
  const result = await DocumentPicker.getDocumentAsync({
    type: "application/json",
    copyToCacheDirectory: true,
    multiple: false,
  });
  if (result.canceled) return null;
  const asset = result.assets[0];
  const copyUri = Platform.OS === "web" ? null : ownedPickerCopy(asset.uri);
  if (copyUri) verifiedImportCopies.add(copyUri);
  let importFailed = false;
  try {
    const contents =
      Platform.OS === "web" && asset.file
        ? await asset.file.text()
        : await FileSystem.readAsStringAsync(asset.uri);
    return parseBackupContents(contents);
  } catch (error) {
    importFailed = true;
    throw error;
  } finally {
    if (copyUri) {
      try {
        await removeInternalBackupFile(copyUri);
        verifiedImportCopies.delete(copyUri);
      } catch (error) {
        // Retain known ownership for an explicit cleanup retry. Do not return a
        // successful import while its sensitive cache copy could not be removed.
        if (!importFailed) throw error;
      }
    }
  }
}

export async function restoreBackup(backup: ZaymaxBackup) {
  // Validate here too: callers must not be able to bypass the file-picker check.
  const validated = parseBackupContents(JSON.stringify(backup));
  const currentKeys = (await AsyncStorage.getAllKeys()).filter((key) =>
    key.startsWith("zaymax."),
  );
  const currentEntries = currentKeys.length
    ? await AsyncStorage.multiGet(currentKeys)
    : [];
  const entries = Object.entries(validated.data)
    .filter(([key]) => !isRetiredHealthPreference(key))
    .map(
      ([key, value]) =>
        [
          key,
          key === REMINDERS_STORAGE_KEY
            ? stripLockScreenStateFromRemindersValue(value)
            : value,
        ] as [string, string],
    );
  const incomingKeys = new Set(entries.map(([key]) => key));
  // A restore is a full local-data replacement. Retired connection markers from
  // older releases are accepted for compatibility but are never reintroduced.
  const obsoleteKeys = currentKeys.filter((key) => !incomingKeys.has(key));
  const previousKeys = new Set(currentKeys);
  const newKeys = entries
    .map(([key]) => key)
    .filter((key) => !previousKeys.has(key));

  try {
    // Never erase the current data before a replacement has been written.
    if (entries.length) await AsyncStorage.multiSet(entries);
    if (obsoleteKeys.length) await AsyncStorage.multiRemove(obsoleteKeys);
  } catch (error) {
    try {
      const rollbackEntries = currentEntries.filter(
        (entry): entry is [string, string] => entry[1] !== null,
      );
      if (rollbackEntries.length) await AsyncStorage.multiSet(rollbackEntries);
      // Only remove keys introduced by this attempt, after restoring originals.
      if (newKeys.length) await AsyncStorage.multiRemove(newKeys);
    } catch {
      // The original storage error remains the useful failure for the UI.
    }
    throw error;
  }
}
