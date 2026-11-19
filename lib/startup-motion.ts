/** Loading time consumes the intro budget; never add another second after it. */
export const COLD_START_BUDGET_MS = 900;

export function isReturningToApp(
  previous: string | null,
  next: string,
  hasBeenActive: boolean,
  hasBeenBackground: boolean,
) {
  return (
    next === "active" &&
    previous !== "active" &&
    (hasBeenActive || hasBeenBackground)
  );
}

export function getStartupMotion(elapsedMs: number, reduceMotion: boolean) {
  const elapsed = Number.isFinite(elapsedMs)
    ? Math.max(0, elapsedMs)
    : COLD_START_BUDGET_MS;
  const duration = Math.max(0, COLD_START_BUDGET_MS - elapsed);
  if (reduceMotion || duration < 240) return null;

  const fadeDelay = Math.round(duration * 0.76);
  return {
    logoDelay: Math.round(duration * 0.03),
    logoDuration: Math.round(duration * 0.36),
    accentDelay: Math.round(duration * 0.42),
    accentInDuration: Math.round(duration * 0.12),
    accentOutDuration: Math.round(duration * 0.18),
    fadeDelay,
    fadeDuration: duration - fadeDelay,
  };
}
