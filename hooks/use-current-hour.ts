import { useEffect, useState } from "react";
import { AppState } from "react-native";

function currentLocalHour(now = Date.now()) {
  return new Date(now).getHours();
}

function millisecondsUntilNextLocalHour(now = Date.now()) {
  const current = new Date(now);
  const next = new Date(now);
  next.setHours(current.getHours() + 1, 0, 0, 0);
  return Math.max(1, next.getTime() - now);
}

/**
 * Returns the current local hour without polling the whole screen every minute.
 * The value is realigned on foreground entry, covering suspended timers and
 * clock/time-zone changes while the app was inactive.
 */
export function useCurrentHour() {
  const [hour, setHour] = useState(() => currentLocalHour());

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | null = null;

    const clearTimer = () => {
      if (timer !== null) clearTimeout(timer);
      timer = null;
    };

    const scheduleNextHour = () => {
      clearTimer();
      if (AppState.currentState !== "active") return;
      const now = Date.now();
      const nextHour = currentLocalHour(now);
      setHour((currentHour) =>
        currentHour === nextHour ? currentHour : nextHour,
      );
      timer = setTimeout(scheduleNextHour, millisecondsUntilNextLocalHour(now));
    };

    const subscription = AppState.addEventListener("change", (state) => {
      if (state === "active") scheduleNextHour();
      else clearTimer();
    });
    scheduleNextHour();

    return () => {
      clearTimer();
      subscription.remove();
    };
  }, []);

  return hour;
}
