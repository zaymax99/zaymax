import * as React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import JournalScreen from "../app/(tabs)/reminders";
import type { Reminder, Weekday } from "../lib/reminders";
import { runJournalTask } from "../lib/journal-tasks";

vi.mock("@/lib/app-alert", async () => ({
  Alert: (await import("react-native")).Alert,
}));

const mocks = vi.hoisted(() => ({
  useState: vi.fn(),
  useRef: vi.fn(),
  useEffect: vi.fn(),
  focus: vi.fn(),
  load: vi.fn(),
  save: vi.fn(),
  loadDays: vi.fn(),
  saveDays: vi.fn(),
  widget: vi.fn(),
  dismiss: vi.fn(),
  alert: vi.fn(),
}));
vi.mock("react", async (original) => ({
  ...(await original<typeof import("react")>()),
  useState: mocks.useState,
  useRef: mocks.useRef,
  useEffect: mocks.useEffect,
  useCallback: (callback: unknown) => callback,
}));
vi.mock("react-native", () => ({
  Alert: { alert: mocks.alert },
  FlatList: "FlatList",
  Keyboard: { dismiss: vi.fn() },
  Modal: "Modal",
  Platform: { OS: "ios" },
  ScrollView: "ScrollView",
  StyleSheet: { absoluteFill: {} },
  Text: "Text",
  TextInput: "TextInput",
  View: "View",
}));
vi.mock("expo-router", () => ({ useFocusEffect: mocks.focus }));
vi.mock("react-native-safe-area-context", () => ({
  useSafeAreaInsets: () => ({ top: 44, bottom: 34 }),
}));
vi.mock("react-native-reanimated", () => ({
  default: { View: "AnimatedView" },
}));
vi.mock("@react-native-async-storage/async-storage", () => ({ default: {} }));
vi.mock("@/lib/reminders", async () => ({
  ...(await import("../lib/reminders")),
  loadReminders: mocks.load,
  saveReminders: mocks.save,
  loadTrainingDays: mocks.loadDays,
  saveTrainingDays: mocks.saveDays,
}));
vi.mock("@/lib/journal-tasks", async () => import("../lib/journal-tasks"));
vi.mock(
  "@/lib/serial-task-queue",
  async () => import("../lib/serial-task-queue"),
);
vi.mock("@/lib/lock-screen-widget", () => ({
  updatePinnedNoteWidget: mocks.widget,
}));
vi.mock("@/lib/lock-screen-reminders", () => ({
  dismissLockScreenReminder: mocks.dismiss,
}));
vi.mock("@/lib/i18n", () => ({
  useLanguage: () => ({ locale: "de-DE", t: (de: string) => de }),
}));
vi.mock("@/hooks/use-colors", () => ({
  useColors: () => ({
    foreground: "#fff",
    primary: "#fff",
    background: "#000",
  }),
}));
vi.mock("@/lib/glass-preferences", () => ({
  useGlassPreferences: () => ({ reduceMotion: true }),
}));
vi.mock("@/lib/haptics", () => ({
  hapticTap: vi.fn(),
  hapticSuccess: vi.fn(),
  hapticWarning: vi.fn(),
  hapticSelection: vi.fn(),
}));
vi.mock("@/components/glass-material", () => ({
  GlassMaterial: "GlassMaterial",
}));
vi.mock("@/components/gold-accent", () => ({ GoldAccent: "GoldAccent" }));
vi.mock("@/components/screen-container", () => ({
  ScreenContainer: "ScreenContainer",
}));
vi.mock("@/components/ui/icon-symbol", () => ({ IconSymbol: "IconSymbol" }));
vi.mock("@/components/profile-bmi-card", () => ({
  ProfileBmiCard: "ProfileBmiCard",
}));
vi.mock("@/components/zaymax-wordmark", () => ({
  ZaymaxWordmark: "ZaymaxWordmark",
}));
vi.mock("@/components/motion-pressable", () => ({
  MotionPressable: "MotionPressable",
}));
vi.mock(
  "@/constants/zaymax-design",
  async () => import("../constants/zaymax-design"),
);

type Props = {
  children?: React.ReactNode;
  ListHeaderComponent?: React.ReactNode;
  accessibilityRole?: string;
  accessibilityLabel?: string;
  accessibilityHint?: string;
  onPress?: () => void;
  onChangeText?: (value: string) => void;
  onRequestClose?: () => void;
  data?: Reminder[];
  renderItem?: (item: { item: Reminder; index: number }) => React.ReactNode;
};
function nodes(value: React.ReactNode): React.ReactElement<Props>[] {
  return React.Children.toArray(value).flatMap((child) =>
    React.isValidElement<Props>(child)
      ? [
          child,
          ...nodes(child.props.children),
          ...nodes(child.props.ListHeaderComponent),
        ]
      : [],
  );
}

const hosts: JournalHost[] = [];
class JournalHost {
  private stateIndex = 0;
  private refIndex = 0;
  private state: { value: unknown; setter: (next: unknown) => void }[] = [];
  private refs: { current: unknown }[] = [];
  private effect?: () => void | (() => void);
  private cleanup?: () => void;
  private unmountCleanup?: () => void;
  writes = 0;

  constructor() {
    hosts.push(this);
    mocks.useState.mockImplementation((initial: unknown) => {
      const i = this.stateIndex++;
      this.state[i] ??= {
        value: typeof initial === "function" ? initial() : initial,
        setter: (next) => {
          this.writes += 1;
          this.state[i].value =
            typeof next === "function" ? next(this.state[i].value) : next;
        },
      };
      return [this.state[i].value, this.state[i].setter];
    });
    mocks.useRef.mockImplementation((initial: unknown) => {
      const i = this.refIndex++;
      this.refs[i] ??= { current: initial };
      return this.refs[i];
    });
    mocks.focus.mockImplementation((effect: () => void | (() => void)) => {
      this.effect = effect;
    });
    mocks.useEffect.mockImplementation((effect: () => () => void) => {
      this.unmountCleanup ??= effect();
    });
    this.render();
  }
  render() {
    this.stateIndex = 0;
    this.refIndex = 0;
    return JournalScreen();
  }
  focus() {
    this.cleanup = this.effect?.() || undefined;
  }
  blur() {
    this.cleanup?.();
    this.cleanup = undefined;
  }
  dispose() {
    this.blur();
    this.unmountCleanup?.();
  }
  private all() {
    return nodes(this.render());
  }
  private noteNodes(id: string) {
    const list = this.all().find((node) => node.type === "FlatList")!;
    const item = list.props.data!.find((note) => note.id === id)!;
    return nodes(list.props.renderItem!({ item, index: 0 }));
  }
  type(text: string) {
    this.all().find((node) => node.type === "TextInput")!.props.onChangeText!(
      text,
    );
  }
  save() {
    this.all().find((node) =>
      /^Tagebucheintrag (hinzufügen|speichern)$/.test(
        node.props.accessibilityLabel ?? "",
      ),
    )!.props.onPress!();
  }
  edit(id: string) {
    this.noteNodes(id).find((node) => node.props.accessibilityHint)!.props
      .onPress!();
  }
  pin(id: string) {
    this.noteNodes(id).find(
      (node) => node.props.accessibilityRole === "switch",
    )!.props.onPress!();
  }
  delete(id: string) {
    this.noteNodes(id).find(
      (node) => node.props.accessibilityLabel === "Tagebucheintrag löschen",
    )!.props.onPress!();
    const buttons = mocks.alert.mock.calls.at(-1)![2] as {
      style: string;
      onPress?: () => void;
    }[];
    buttons.find((button) => button.style === "destructive")!.onPress!();
  }
  chooseMonday() {
    this.openDays();
    this.toggleDay("Montag");
    this.confirmDays();
  }
  openDays() {
    this.all().find(
      (node) => node.props.accessibilityLabel === "Trainingstage auswählen",
    )!.props.onPress!();
  }
  toggleDay(label: string) {
    this.all().find(
      (node) =>
        node.props.accessibilityRole === "checkbox" &&
        node.props.accessibilityLabel === label,
    )!.props.onPress!();
  }
  confirmDays() {
    this.all().find(
      (node) => node.props.accessibilityLabel === "Trainingstage bestätigen",
    )!.props.onPress!();
  }
  closeDays() {
    this.all().find((node) => node.type === "Modal")!.props.onRequestClose!();
  }
  get notes() {
    return this.state[0].value as Reminder[];
  }
  get days() {
    return this.state[1].value as Weekday[];
  }
  get draft() {
    return this.state[5].value;
  }
  get pendingDays() {
    return this.state[2].value;
  }
  get dayModalVisible() {
    return this.state[3].value;
  }
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((yes) => {
    resolve = yes;
  });
  return { promise, resolve };
}
async function flush() {
  for (let i = 0; i < 80; i += 1) await Promise.resolve();
}
const note: Reminder = {
  id: "a",
  text: "Original",
  createdAt: "2026-09-23T12:00:00Z",
  updatedAt: "2026-09-23T12:00:00Z",
};
let stored: Reminder[];
let storedDays: Weekday[];
beforeEach(() => {
  vi.resetAllMocks();
  vi.stubGlobal("React", React);
  stored = [{ ...note }];
  storedDays = [];
  mocks.load.mockImplementation(async () =>
    stored.map((item) => ({ ...item })),
  );
  mocks.save.mockImplementation(async (next: Reminder[]) => {
    stored = next.map((item) => ({ ...item }));
  });
  mocks.loadDays.mockImplementation(async () => [...storedDays]);
  mocks.saveDays.mockImplementation(async (next: Weekday[]) => {
    storedDays = [...next];
  });
  mocks.widget.mockResolvedValue("updated");
  mocks.dismiss.mockResolvedValue(undefined);
});
afterEach(async () => {
  for (const host of hosts.splice(0)) host.dispose();
  await flush();
  vi.unstubAllGlobals();
});

describe("journal serialized persistence and focus lifecycle", () => {
  it("uses protected reads for migration, save, pin and delete", async () => {
    const host = new JournalHost();
    host.focus();
    await flush();
    host.type("New note");
    host.save();
    await flush();
    host.pin("a");
    await flush();
    host.delete("a");
    await flush();
    expect(mocks.load).toHaveBeenCalledTimes(4);
    expect(mocks.load.mock.calls).toEqual([
      [{ forUpdate: true }],
      [{ forUpdate: true }],
      [{ forUpdate: true }],
      [{ forUpdate: true }],
    ]);
  });

  it("preserves the draft and existing notes when a protected read fails", async () => {
    const host = new JournalHost();
    host.focus();
    await flush();
    host.type("Keep this draft");
    mocks.load.mockRejectedValueOnce(
      new Error("Journal storage could not be read safely"),
    );
    host.save();
    await flush();
    expect(mocks.save).not.toHaveBeenCalled();
    expect(host.notes).toEqual([note]);
    expect(host.draft).toBe("Keep this draft");
    expect(mocks.alert).toHaveBeenCalled();
  });

  it("does not show pre-reset notes or training days while its replacement refresh waits for the widget", async () => {
    storedDays = ["monday"];
    const host = new JournalHost();
    host.focus();
    await flush();
    host.blur();
    await runJournalTask(
      async () => {
        stored = [];
        storedDays = [];
      },
      { replaceData: true },
    );
    const widget = deferred<string>();
    mocks.widget.mockReturnValueOnce(widget.promise);
    host.focus();
    const visibleNotes = host.notes;
    const visibleDays = host.days;
    await flush();
    widget.resolve("updated");
    await flush();
    expect(visibleNotes).toEqual([]);
    expect(visibleDays).toEqual([]);
  });
  it("does not let a delayed refresh overwrite a queued note save or training days", async () => {
    const widget = deferred<string>();
    mocks.widget.mockReturnValueOnce(widget.promise);
    const host = new JournalHost();
    host.focus();
    await flush();
    host.type("New note");
    host.save();
    host.chooseMonday();
    await flush();
    expect(mocks.save).not.toHaveBeenCalled();
    expect(mocks.saveDays).not.toHaveBeenCalled();
    widget.resolve("updated");
    await flush();
    expect(stored.map((item) => item.text)).toEqual(["New note", "Original"]);
    expect(host.notes).toEqual(stored);
    expect(host.days).toEqual(["monday"]);
    expect(storedDays).toEqual(host.days);
  });

  it("finishes legacy notification migration before saving a new note", async () => {
    stored = [{ ...note, lockScreenNotificationId: "legacy-id" }];
    const dismiss = deferred<void>();
    mocks.dismiss.mockReturnValueOnce(dismiss.promise);
    const host = new JournalHost();
    host.focus();
    await flush();
    host.type("After migration");
    host.save();
    await flush();
    expect(mocks.save).not.toHaveBeenCalled();
    dismiss.resolve();
    await flush();
    expect(stored.map((item) => item.text)).toEqual([
      "After migration",
      "Original",
    ]);
    expect(stored[1]).toMatchObject({ lockScreenPinned: true });
    expect(stored[1]).not.toHaveProperty("lockScreenNotificationId");
    expect(host.notes).toEqual(stored);
  });

  it.each(["pin then save", "save then pin"])(
    "preserves both actions when %s waits for a widget reply",
    async (order) => {
      const host = new JournalHost();
      host.focus();
      await flush();
      const widget = deferred<string>();
      mocks.widget.mockReturnValueOnce(widget.promise);
      if (order === "pin then save") {
        host.pin("a");
        await flush();
        host.edit("a");
        host.type("Edited");
        host.save();
      } else {
        host.edit("a");
        host.type("Edited");
        host.save();
        await flush();
        host.pin("a");
      }
      await flush();
      widget.resolve("updated");
      await flush();
      expect(stored).toHaveLength(1);
      expect(stored[0]).toMatchObject({
        id: "a",
        text: "Edited",
        lockScreenPinned: true,
      });
      expect(host.notes).toEqual(stored);
      expect(mocks.widget).toHaveBeenLastCalledWith(
        "Edited",
        expect.any(String),
      );
    },
  );

  it("ignores a late refresh after blur and loads fresh state on returning", async () => {
    const widget = deferred<string>();
    mocks.widget.mockReturnValueOnce(widget.promise);
    const host = new JournalHost();
    host.focus();
    await flush();
    host.blur();
    const writes = host.writes;
    widget.resolve("updated");
    await flush();
    expect(host.writes).toBe(writes);
    stored = [{ ...note, text: "Current storage" }];
    host.focus();
    await flush();
    expect(host.notes).toEqual(stored);
  });

  it("continues an intentional save after blur without mutating the old UI", async () => {
    const host = new JournalHost();
    host.focus();
    await flush();
    const widget = deferred<string>();
    mocks.widget.mockReturnValueOnce(widget.promise);
    host.type("Save across blur");
    host.save();
    await flush();
    host.blur();
    const writes = host.writes;
    widget.resolve("updated");
    await flush();
    expect(host.writes).toBe(writes);
    expect(stored[0].text).toBe("Save across blur");
    host.focus();
    await flush();
    expect(host.notes).toEqual(stored);
    expect(host.draft).toBe("");
    host.save();
    await flush();
    expect(
      stored.filter((item) => item.text === "Save across blur"),
    ).toHaveLength(1);
  });

  it("keeps newer composer text when an earlier save settles", async () => {
    const host = new JournalHost();
    host.focus();
    await flush();
    const widget = deferred<string>();
    mocks.widget.mockReturnValueOnce(widget.promise);
    host.type("First draft");
    host.save();
    await flush();
    host.type("Next draft");
    widget.resolve("updated");
    await flush();
    expect(stored[0].text).toBe("First draft");
    expect(host.draft).toBe("Next draft");
  });

  it("serializes pin rollback before a queued edit, and recovers from the failed task", async () => {
    const host = new JournalHost();
    host.focus();
    await flush();
    const widget = deferred<string>();
    mocks.widget.mockReturnValueOnce(widget.promise);
    mocks.save.mockRejectedValueOnce(new Error("write failed"));
    host.pin("a");
    await flush();
    host.edit("a");
    host.type("Recovered edit");
    host.save();
    widget.resolve("updated");
    await flush();
    expect(stored[0]).toMatchObject({ id: "a", text: "Recovered edit" });
    expect(stored[0].lockScreenPinned).not.toBe(true);
    expect(host.notes).toEqual(stored);
    expect(mocks.widget.mock.calls.map((call) => call[0])).toEqual([
      undefined,
      "Original",
      undefined,
      undefined,
    ]);
  });

  it("does not double-toggle on two taps before the next render", async () => {
    const host = new JournalHost();
    host.focus();
    await flush();
    const widget = deferred<string>();
    mocks.widget.mockReturnValueOnce(widget.promise);
    host.pin("a");
    host.pin("a");
    await flush();
    widget.resolve("updated");
    await flush();
    expect(stored[0].lockScreenPinned).toBe(true);
    expect(mocks.save).toHaveBeenCalledOnce();
  });

  it("does not unpin another note when a queued target was deleted", async () => {
    stored.push({
      ...note,
      id: "b",
      text: "Pinned other note",
      lockScreenPinned: true,
    });
    const host = new JournalHost();
    host.focus();
    await flush();
    const widget = deferred<string>();
    mocks.widget.mockReturnValueOnce(widget.promise);
    host.delete("a");
    await flush();
    host.pin("a");
    await flush();
    widget.resolve("updated");
    await flush();
    expect(stored).toHaveLength(1);
    expect(stored[0]).toMatchObject({ id: "b", lockScreenPinned: true });
    expect(host.notes).toEqual(stored);
  });

  it("acknowledges a save that commits only after returning to the journal", async () => {
    const host = new JournalHost();
    host.focus();
    await flush();
    const write = deferred<void>();
    mocks.save.mockImplementationOnce(async (next: Reminder[]) => {
      await write.promise;
      stored = next;
    });
    host.type("One saved note");
    host.save();
    await flush();
    host.blur();
    host.focus();
    await flush();
    write.resolve();
    await flush();
    expect(host.draft).toBe("");
    expect(host.notes).toEqual(stored);
    host.save();
    await flush();
    expect(
      stored.filter((item) => item.text === "One saved note"),
    ).toHaveLength(1);
  });

  it.each(["change selection", "close and reopen"])(
    "does not close a newer day selection after a slow save: %s",
    async (change) => {
      const host = new JournalHost();
      host.focus();
      await flush();
      const write = deferred<void>();
      mocks.saveDays.mockImplementationOnce(async (next: Weekday[]) => {
        await write.promise;
        storedDays = next;
      });
      host.chooseMonday();
      await flush();
      if (change === "close and reopen") {
        host.closeDays();
        host.openDays();
      }
      host.toggleDay("Dienstag");
      const pending = host.pendingDays;
      write.resolve();
      await flush();
      expect(storedDays).toEqual(["monday"]);
      expect(host.days).toEqual(storedDays);
      expect(host.pendingDays).toEqual(pending);
      expect(host.dayModalVisible).toBe(true);
      host.confirmDays();
      await flush();
      expect(storedDays).toEqual(pending);
      expect(host.dayModalVisible).toBe(false);
    },
  );

  it.each(["edit", "delete"])(
    "keeps a committed %s and reports only a widget sync failure",
    async (action) => {
      stored[0].lockScreenPinned = true;
      const host = new JournalHost();
      host.focus();
      await flush();
      mocks.widget.mockResolvedValueOnce("storage-unavailable");
      if (action === "edit") {
        host.edit("a");
        host.type("Saved locally");
        host.save();
      } else host.delete("a");
      await flush();
      expect(host.notes).toEqual(stored);
      expect(host.draft).toBe("");
      expect(stored).toHaveLength(action === "edit" ? 1 : 0);
      if (action === "edit") expect(stored[0].text).toBe("Saved locally");
      expect(mocks.alert).toHaveBeenLastCalledWith(
        "Gespeichert · Widget nicht aktualisiert",
        expect.stringContaining("Deine Änderung ist in Zaymax gespeichert"),
      );
      host.blur();
      host.focus();
      await flush();
      expect(mocks.widget).toHaveBeenLastCalledWith(
        action === "edit" ? "Saved locally" : undefined,
        expect.any(String),
      );
    },
  );

  it("shares its transaction with external journal replacement without restoring stale notes", async () => {
    const host = new JournalHost();
    host.focus();
    await flush();
    const write = deferred<void>();
    mocks.save.mockImplementationOnce(async (next: Reminder[]) => {
      await write.promise;
      stored = next;
    });
    host.type("Before replacement");
    host.save();
    await flush();
    let replaced = false;
    const replacement = runJournalTask(async () => {
      stored = [{ ...note, text: "Imported journal" }];
      replaced = true;
      return "replacement done";
    });
    await flush();
    expect(replaced).toBe(false);
    write.resolve();
    await expect(replacement).resolves.toBe("replacement done");
    host.blur();
    host.focus();
    await flush();
    expect(stored.map((item) => item.text)).toEqual(["Imported journal"]);
    expect(host.notes).toEqual(stored);
  });

  it("preserves an edit draft when an external replacement removed the edited entry", async () => {
    const host = new JournalHost();
    host.focus();
    await flush();
    host.edit("a");
    host.type("Do not silently discard");
    await runJournalTask(async () => {
      stored = [];
    });
    host.save();
    await flush();
    expect(stored).toEqual([]);
    expect(mocks.save).not.toHaveBeenCalled();
    expect(host.draft).toBe("Do not silently discard");
    expect(mocks.alert).toHaveBeenLastCalledWith(
      "Tagebuch nicht gespeichert",
      expect.any(String),
    );
  });

  it("discards an obsolete draft and day modal only after an external data replacement", async () => {
    const host = new JournalHost();
    host.focus();
    await flush();
    host.type("Old unsaved text");
    host.openDays();
    host.toggleDay("Montag");
    host.blur();
    host.focus();
    await flush();
    expect(host.draft).toBe("Old unsaved text");
    host.blur();
    await runJournalTask(
      async () => {
        stored = [];
        storedDays = [];
      },
      { replaceData: true },
    );
    host.focus();
    await flush();
    expect(host.draft).toBe("");
    expect(host.dayModalVisible).toBe(false);
    expect(host.notes).toEqual([]);
    expect(host.pendingDays).toEqual([]);
  });
});
