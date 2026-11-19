import { Alert as NativeAlert, Platform, type AlertButton } from "react-native";

type AlertArguments = Parameters<typeof NativeAlert.alert>;
type AlertOptions = NonNullable<AlertArguments[3]>;

export type WebAlertRequest = Readonly<{
  id: number;
  title: string;
  message?: string;
  buttons: readonly AlertButton[];
  options: AlertOptions;
}>;

let nextId = 0;
let queue: WebAlertRequest[] = [];
const listeners = new Set<() => void>();
let subscriptionGeneration = 0;

const notify = () => listeners.forEach((listener) => listener());
export const getWebAlertSnapshot = () => queue[0] ?? null;
export const getWebAlertServerSnapshot = () => null;

/** One root host owns the queue. Strict Mode's immediate remount retains it. */
export function subscribeWebAlerts(listener: () => void) {
  subscriptionGeneration += 1;
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
    const generation = ++subscriptionGeneration;
    queueMicrotask(() => {
      if (!listeners.size && generation === subscriptionGeneration) queue = [];
    });
  };
}

export const Alert: Pick<typeof NativeAlert, "alert"> = {
  alert(...args: AlertArguments) {
    if (Platform?.OS !== "web") {
      NativeAlert.alert(...args);
      return;
    }
    const [title, message, buttons, options] = args;
    queue.push({
      id: ++nextId,
      title,
      message,
      buttons: buttons?.length
        ? buttons.map((button) => ({ ...button }))
        : [{ text: "OK" }],
      options: { ...options },
    });
    notify();
  },
};

function settle(id: number, action?: () => void) {
  // Consume before running a callback: stale events, double clicks and a
  // callback opening another alert must never act on the next queued dialog.
  if (!listeners.size || queue[0]?.id !== id) return false;
  queue.shift();
  notify();
  action?.();
  return true;
}

export function pressWebAlertButton(id: number, index: number) {
  const current = queue[0];
  if (current?.id !== id || !Number.isInteger(index)) return false;
  const button = current.buttons[index];
  if (!button) return false;
  return settle(id, () => button.onPress?.());
}

export function dismissWebAlert(
  id: number,
  reason: "escape" | "backdrop" = "escape",
) {
  const current = queue[0];
  if (current?.id !== id) return false;
  const cancel = current.buttons.findIndex(
    (button) => button.style === "cancel",
  );
  if (reason === "escape" && cancel >= 0)
    return pressWebAlertButton(id, cancel);
  if (current.options.cancelable === true)
    return settle(id, current.options.onDismiss);
  const informationOnly =
    current.buttons.length === 1 &&
    !current.buttons[0].onPress &&
    current.buttons[0].style !== "destructive";
  if (
    reason === "escape" &&
    informationOnly &&
    current.options.cancelable !== false
  )
    return settle(id, current.options.onDismiss);
  return false;
}

/** A confirmation never receives accidental default destructive focus. */
export function initialWebAlertButton(request: WebAlertRequest) {
  const cancel = request.buttons.findIndex(
    (button) => button.style === "cancel",
  );
  if (cancel >= 0) return cancel;
  const preferred = request.buttons.findIndex(
    (button) => button.isPreferred && button.style !== "destructive",
  );
  if (preferred >= 0) return preferred;
  const ordinary = request.buttons.findIndex(
    (button) => button.style !== "destructive",
  );
  return ordinary >= 0 ? ordinary : 0;
}

export function enterWebAlertButton(id: number, index: number, repeat = false) {
  return !repeat && pressWebAlertButton(id, index);
}
