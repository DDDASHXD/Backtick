import type {
  EditorPreferences,
  InterfacePreferences,
} from "@/lib/personal-appearance"

export const editorPalettes = {
  light: {
    paper: "#f8fafc",
    ink: "#1e293b",
    muted: "#52647b",
    accent: "#214ea1",
    selection: "#cbdfff",
  },
  dark: {
    paper: "#282c34",
    ink: "#e1e5ed",
    muted: "#a5afc0",
    accent: "#91bcff",
    selection: "#414f6b",
  },
  sepia: {
    paper: "#f6eedf",
    ink: "#392b23",
    muted: "#73584a",
    accent: "#854023",
    selection: "#ead4af",
  },
} as const

// Keep fixed choices independent of the app scale, with a touch-friendly floor.
export const editorFontMetrics = {
  small: { desktop: 12, touch: 16 },
  default: { desktop: 14, touch: 17 },
  large: { desktop: 16, touch: 19 },
  "extra-large": { desktop: 18, touch: 21 },
} as const

const appTextScales = {
  small: 0.875,
  default: 1,
  large: 1.125,
  "extra-large": 1.25,
} satisfies Record<InterfacePreferences["textSize"], number>

export const editorSourceStyle = (
  theme: EditorPreferences["editorTheme"],
  size: EditorPreferences["editorFontSize"],
  sharedTextSize?: InterfacePreferences["textSize"]
) => {
  const palette = theme === "app" ? null : editorPalettes[theme]
  const metrics = size === "app" ? null : editorFontMetrics[size]
  return {
    ...(palette
      ? {
          "--editor-paper": palette.paper,
          "--editor-ink": palette.ink,
          "--editor-muted": palette.muted,
          "--editor-accent": palette.accent,
          "--editor-selection": palette.selection,
          colorScheme:
            theme === "dark" ? ("dark" as const) : ("light" as const),
        }
      : {}),
    ...(metrics
      ? {
          "--editor-fixed-font-size": `${metrics.desktop}px`,
          "--editor-fixed-touch-font-size": `${metrics.touch}px`,
        }
      : sharedTextSize
        ? { "--editor-app-scale": appTextScales[sharedTextSize] }
        : {}),
  }
}
