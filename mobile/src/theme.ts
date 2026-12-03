/**
 * Manera design tokens, same as the web (src/app/globals.css): bouton's world.
 * Always deep green, cream text, butter-yellow accent. Pills for buttons and chips,
 * 16 px corners for cards and photos, 14 px for inputs.
 */
export const color = {
  bg: "#1f4a38",
  bgDeep: "#183d2e",
  surface: "#2f6b52",
  line: "rgba(245,236,220,0.16)",
  ink: "#f5ecdc",
  muted: "#a9c7b8",
  accent: "#f2c14e",
  accentSoft: "rgba(242,193,78,0.16)",
  onAccent: "#141615",
  paper: "#f5ecdc",
  paperInk: "#141615",
  warn: "#ffb38f",
  warnSoft: "rgba(255,107,74,0.14)",
  danger: "#ff9a8a",
  scrim: "rgba(24,61,46,0.45)",
} as const;

export const font = {
  display: "BricolageGrotesque_700Bold",
  displaySemi: "BricolageGrotesque_600SemiBold",
  body: "Geist_400Regular",
  medium: "Geist_500Medium",
  semi: "Geist_600SemiBold",
  bold: "Geist_700Bold",
} as const;

export const radius = { card: 16, field: 14, pill: 999 } as const;

/** Height of the custom tab bar, so screens can leave room for it. */
export const TAB_BAR_HEIGHT = 64;
