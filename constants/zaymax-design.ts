/**
 * Zaymax "Fokus" design system.
 *
 * Principles: one focus per screen, flat opaque surfaces (no glass, no
 * gradients, no nested cards), one accent colour (radiant gold) that means
 * "go / done", and quiet sentence-case labels instead of spaced capitals.
 */
const ACCENT = "#E8C46C";
const ACCENT_BRIGHT = "#F3DA9A";

export const ZAYMAX_DESIGN = {
  colors: {
    background: "#111214",
    // The backdrop is flat now; top/middle are kept as aliases for callers.
    backgroundTop: "#111214",
    backgroundMiddle: "#111214",
    backgroundRaised: "#16181B",
    surface: "#1B1D20",
    surfaceRaised: "#23262A",
    surfaceSoft: "#16181B",
    glassNavigation: "#1B1D20",
    // SVG gradient alpha must be supplied via stopOpacity on native platforms.
    glassReflection: "#FFFFFF",
    /** Primary action fill. Text on it uses `onAction`. */
    action: ACCENT,
    onAction: "#241A02",
    border: "rgba(255, 255, 255, 0.06)",
    borderStrong: "rgba(255, 255, 255, 0.11)",
    muted: "#8D9096",
    accent: ACCENT,
    accentSoft: "rgba(232, 196, 108, 0.12)",
    // Gold and the former emerald aliases resolve to the single accent.
    gold: ACCENT,
    goldBright: ACCENT_BRIGHT,
    emerald: ACCENT,
    emeraldBright: ACCENT_BRIGHT,
    emeraldSoft: "rgba(232, 196, 108, 0.07)",
    emeraldLine: "rgba(232, 196, 108, 0.28)",
    success: ACCENT,
    successSoft: "rgba(232, 196, 108, 0.08)",
    danger: "#F06B72",
    dangerSoft: "rgba(240, 107, 114, 0.08)",
    overlay: "rgba(8, 9, 10, 0.86)",
  },
  glass: {
    // Glass reflections are retired in the flat Fokus look.
    reflectionOpacity: 0,
    contentReflectionOpacity: 0,
    raisedReflectionOpacity: 0,
  },
  radius: {
    input: 14,
    nested: 16,
    card: 20,
    hero: 24,
    round: 999,
  },
  spacing: {
    screen: 20,
    card: 18,
    compact: 12,
  },
  typography: {
    pageTitle: {
      fontSize: 28,
      lineHeight: 34,
      fontWeight: "700",
      letterSpacing: -0.5,
    },
    sectionTitle: {
      fontSize: 18,
      lineHeight: 24,
      fontWeight: "600",
      letterSpacing: -0.2,
    },
    /** Small context label above a title. Sentence case, no tracking. */
    eyebrow: {
      fontSize: 13,
      lineHeight: 18,
      fontWeight: "500",
      letterSpacing: 0,
    },
    body: { fontSize: 15, lineHeight: 22, fontWeight: "400" },
    caption: { fontSize: 13, lineHeight: 18, fontWeight: "500" },
    button: { fontSize: 16, lineHeight: 20, fontWeight: "600" },
    metric: {
      fontSize: 34,
      lineHeight: 40,
      fontWeight: "600",
      letterSpacing: -0.8,
    },
    /** The one big number a focus screen is about. */
    focusNumber: {
      fontSize: 64,
      lineHeight: 70,
      fontWeight: "600",
      letterSpacing: -2,
    },
  },
  shadow: {
    shadowColor: "#000000",
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0,
    shadowRadius: 0,
    elevation: 0,
  },
  motion: {
    quick: 95,
    standard: 165,
    /** Content swaps (next set, next exercise, expanding rows). */
    emphasis: 240,
    /** Fills and bars that should glide rather than snap. */
    slow: 420,
    /** Soft, critically-damped spring: settles fast, no visible bounce. */
    spring: { damping: 20, stiffness: 260, mass: 0.7 },
    /** Primary buttons compress a touch more than ordinary controls. */
    pressScaleEmphasis: 0.97,
  },
} as const;
