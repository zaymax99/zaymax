import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  Alert,
  dismissWebAlert,
  enterWebAlertButton,
  getWebAlertSnapshot,
  initialWebAlertButton,
  pressWebAlertButton,
  subscribeWebAlerts,
} from "../lib/app-alert";

const runtime = vi.hoisted(() => ({
  platform: { OS: "web" },
  nativeAlert: vi.fn(),
}));
vi.mock("react-native", () => ({
  Platform: runtime.platform,
  Alert: { alert: runtime.nativeAlert },
}));
let unsubscribe: () => void;
beforeEach(() => {
  vi.clearAllMocks();
  runtime.platform.OS = "web";
  unsubscribe = subscribeWebAlerts(() => undefined);
});
afterEach(async () => {
  unsubscribe();
  await Promise.resolve();
});

describe("shared platform alerts", () => {
  it.each(["ios", "android"])(
    "delegates all original native arguments without adding undefined values on %s",
    (platform) => {
      runtime.platform.OS = platform;
      const buttons = [
        { text: "Cancel", style: "cancel" as const, onPress: vi.fn() },
      ];
      const options = { cancelable: true, onDismiss: vi.fn() };
      Alert.alert("Title");
      Alert.alert("Title", "Message");
      Alert.alert("Title", "Message", buttons);
      Alert.alert("Title", "Message", buttons, options);
      expect(runtime.nativeAlert.mock.calls).toEqual([
        ["Title"],
        ["Title", "Message"],
        ["Title", "Message", buttons],
        ["Title", "Message", buttons, options],
      ]);
      expect(runtime.nativeAlert.mock.calls[3][2]).toBe(buttons);
      expect(runtime.nativeAlert.mock.calls[3][3]).toBe(options);
      expect(getWebAlertSnapshot()).toBeNull();
    },
  );

  it("keeps a FIFO queue and copies caller-owned button/options objects", () => {
    const buttons = [{ text: "Keep training", style: "cancel" as const }];
    const options = { cancelable: true };
    Alert.alert("First", "Original message", buttons, options);
    Alert.alert("Second");
    buttons[0].text = "Changed later";
    options.cancelable = false;
    const first = getWebAlertSnapshot()!;
    expect(first).toMatchObject({
      title: "First",
      message: "Original message",
      buttons: [{ text: "Keep training", style: "cancel" }],
      options: { cancelable: true },
    });
    pressWebAlertButton(first.id, 0);
    expect(getWebAlertSnapshot()?.title).toBe("Second");
    expect(runtime.nativeAlert).not.toHaveBeenCalled();
  });

  it("provides one working OK action for a simple informational alert", () => {
    Alert.alert("Saved", "The workout is saved.");
    const current = getWebAlertSnapshot()!;
    expect(current.buttons).toEqual([{ text: "OK" }]);
    expect(pressWebAlertButton(current.id, 0)).toBe(true);
    expect(getWebAlertSnapshot()).toBeNull();
  });

  it("consumes a button once and ignores duplicate or stale events even with another alert queued", () => {
    const firstAction = vi.fn();
    const secondAction = vi.fn();
    Alert.alert("First", "", [{ text: "Finish", onPress: firstAction }]);
    Alert.alert("Second", "", [{ text: "Delete", onPress: secondAction }]);
    const first = getWebAlertSnapshot()!;
    expect(pressWebAlertButton(first.id, 0)).toBe(true);
    expect(pressWebAlertButton(first.id, 0)).toBe(false);
    expect(dismissWebAlert(first.id)).toBe(false);
    expect(firstAction).toHaveBeenCalledOnce();
    expect(secondAction).not.toHaveBeenCalled();
    expect(getWebAlertSnapshot()?.title).toBe("Second");
  });

  it("consumes before a callback opens a follow-up dialog and preserves pending queue order", () => {
    Alert.alert("First", "", [
      { text: "Next", onPress: () => Alert.alert("Follow-up") },
    ]);
    Alert.alert("Already waiting");
    pressWebAlertButton(getWebAlertSnapshot()!.id, 0);
    expect(getWebAlertSnapshot()?.title).toBe("Already waiting");
    pressWebAlertButton(getWebAlertSnapshot()!.id, 0);
    expect(getWebAlertSnapshot()?.title).toBe("Follow-up");
  });

  it("keeps the next alert usable if an action throws", () => {
    Alert.alert("First", "", [
      {
        onPress: () => {
          throw new Error("action failed");
        },
      },
    ]);
    Alert.alert("Next");
    expect(() => pressWebAlertButton(getWebAlertSnapshot()!.id, 0)).toThrow(
      "action failed",
    );
    expect(getWebAlertSnapshot()?.title).toBe("Next");
  });

  it("uses Escape only for the cancel action and keeps destructive work untouched", () => {
    const cancel = vi.fn();
    const remove = vi.fn();
    const dismiss = vi.fn();
    Alert.alert(
      "Delete?",
      "",
      [
        { text: "Delete", style: "destructive", onPress: remove },
        { text: "Keep", style: "cancel", onPress: cancel },
      ],
      { cancelable: true, onDismiss: dismiss },
    );
    const current = getWebAlertSnapshot()!;
    expect(initialWebAlertButton(current)).toBe(1);
    expect(dismissWebAlert(current.id)).toBe(true);
    expect(cancel).toHaveBeenCalledOnce();
    expect(remove).not.toHaveBeenCalled();
    expect(dismiss).not.toHaveBeenCalled();
  });

  it("does not turn Escape into a single destructive action", () => {
    const remove = vi.fn();
    Alert.alert("Delete?", "", [
      { text: "Delete", style: "destructive", onPress: remove },
    ]);
    const current = getWebAlertSnapshot()!;
    expect(dismissWebAlert(current.id)).toBe(false);
    expect(remove).not.toHaveBeenCalled();
    expect(getWebAlertSnapshot()?.id).toBe(current.id);
    pressWebAlertButton(current.id, 0);
    expect(remove).toHaveBeenCalledOnce();
  });

  it("honors cancelable and onDismiss for a backdrop without running a button action", () => {
    const dismiss = vi.fn();
    const action = vi.fn();
    Alert.alert("Question", "", [{ text: "Act", onPress: action }], {
      cancelable: true,
      onDismiss: dismiss,
    });
    const current = getWebAlertSnapshot()!;
    expect(dismissWebAlert(current.id, "backdrop")).toBe(true);
    expect(dismissWebAlert(current.id, "backdrop")).toBe(false);
    expect(dismiss).toHaveBeenCalledOnce();
    expect(action).not.toHaveBeenCalled();
  });

  it("never dismisses a noncancelable informational alert through Escape or backdrop", () => {
    Alert.alert("Important", "", undefined, { cancelable: false });
    const current = getWebAlertSnapshot()!;
    expect(dismissWebAlert(current.id)).toBe(false);
    expect(dismissWebAlert(current.id, "backdrop")).toBe(false);
    expect(pressWebAlertButton(current.id, 0)).toBe(true);
  });

  it("lets Escape close ordinary informational alerts", () => {
    Alert.alert("Information");
    expect(dismissWebAlert(getWebAlertSnapshot()!.id)).toBe(true);
    expect(getWebAlertSnapshot()).toBeNull();
  });

  it("Enter uses the focused button once and ignores held-key repetitions and invalid indices", () => {
    const cancel = vi.fn();
    const finish = vi.fn();
    Alert.alert("Finish?", "", [
      { text: "Continue", style: "cancel", onPress: cancel },
      { text: "Finish", onPress: finish },
    ]);
    const current = getWebAlertSnapshot()!;
    expect(enterWebAlertButton(current.id, 1, true)).toBe(false);
    expect(enterWebAlertButton(current.id, -1)).toBe(false);
    expect(enterWebAlertButton(current.id, 0.5)).toBe(false);
    expect(enterWebAlertButton(current.id, 1)).toBe(true);
    expect(enterWebAlertButton(current.id, 1)).toBe(false);
    expect(finish).toHaveBeenCalledOnce();
    expect(cancel).not.toHaveBeenCalled();
  });

  it("drops queued callbacks on host cleanup and rejects actions immediately after unsubscribe", async () => {
    const action = vi.fn();
    const dismiss = vi.fn();
    Alert.alert("Waiting", "", [{ onPress: action }], { onDismiss: dismiss });
    Alert.alert("Also waiting");
    const current = getWebAlertSnapshot()!;
    unsubscribe();
    expect(pressWebAlertButton(current.id, 0)).toBe(false);
    await Promise.resolve();
    expect(getWebAlertSnapshot()).toBeNull();
    expect(action).not.toHaveBeenCalled();
    expect(dismiss).not.toHaveBeenCalled();
  });

  it("preserves alerts through Strict Mode's immediate cleanup/remount", async () => {
    Alert.alert("Visible");
    const current = getWebAlertSnapshot()!;
    unsubscribe();
    unsubscribe = subscribeWebAlerts(() => undefined);
    await Promise.resolve();
    expect(getWebAlertSnapshot()?.id).toBe(current.id);
    expect(pressWebAlertButton(current.id, 0)).toBe(true);
  });
});
