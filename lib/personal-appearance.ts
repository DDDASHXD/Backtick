import {
  isThemeMode,
  isThemePreference,
  type ThemeMode,
  type ThemePreference,
} from "@/lib/appearance"

export const textSizes = ["small", "default", "large", "extra-large"] as const
export const mobileNavigationPositions = ["left", "right"] as const
export const editorThemes = ["app", "light", "dark", "sepia"] as const
export const editorFontSizes = ["app", ...textSizes] as const

export type InterfacePreferences = {
  theme: ThemePreference
  textSize: (typeof textSizes)[number]
  mobileNavigation: (typeof mobileNavigationPositions)[number]
}

export type EditorPreferences = {
  editorTheme: (typeof editorThemes)[number]
  editorFontSize: (typeof editorFontSizes)[number]
  editorLineNumbers: boolean
  editorLineWrap: boolean
  editorHighlightActiveLine: boolean
  editorSpellcheck: boolean
}

export type PersonalAppearance = InterfacePreferences & EditorPreferences

export type AppearanceSnapshot = {
  revision: number
  preferences: PersonalAppearance
}

export const interfaceDefaults: InterfacePreferences = {
  theme: "inherit",
  textSize: "default",
  mobileNavigation: "right",
}

export const editorDefaults: EditorPreferences = {
  editorTheme: "app",
  editorFontSize: "app",
  editorLineNumbers: true,
  editorLineWrap: true,
  editorHighlightActiveLine: true,
  editorSpellcheck: false,
}

export const defaultPersonalAppearance: PersonalAppearance = {
  ...interfaceDefaults,
  ...editorDefaults,
}

export const appearanceStorageKey = (userId: string) =>
  `whackmd:appearance:v1:${userId}`

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value)

const isChoice = <T>(choices: readonly T[], value: unknown): value is T =>
  choices.some((choice) => choice === value)

const isBoolean = (value: unknown): value is boolean =>
  typeof value === "boolean"

const validators: {
  [K in keyof PersonalAppearance]: (
    value: unknown
  ) => value is PersonalAppearance[K]
} = {
  theme: isThemePreference,
  textSize: (value): value is PersonalAppearance["textSize"] =>
    isChoice(textSizes, value),
  mobileNavigation: (value): value is PersonalAppearance["mobileNavigation"] =>
    isChoice(mobileNavigationPositions, value),
  editorTheme: (value): value is EditorPreferences["editorTheme"] =>
    isChoice(editorThemes, value),
  editorFontSize: (value): value is EditorPreferences["editorFontSize"] =>
    isChoice(editorFontSizes, value),
  editorLineNumbers: isBoolean,
  editorLineWrap: isBoolean,
  editorHighlightActiveLine: isBoolean,
  editorSpellcheck: isBoolean,
}

const setValidated = <K extends keyof PersonalAppearance>(
  preferences: Partial<PersonalAppearance>,
  key: K,
  value: unknown
) => {
  if (!validators[key](value)) return false
  preferences[key] = value
  return true
}

const isRevision = (value: unknown): value is number =>
  typeof value === "number" && Number.isSafeInteger(value) && value >= 0

export const resolvePersonalAppearance = (user: {
  themeMode?: ThemeMode
  appearance?: Partial<
    Record<Exclude<keyof PersonalAppearance, "theme">, unknown>
  >
  appearanceRevision?: number
}): AppearanceSnapshot => {
  const preferences = { ...defaultPersonalAppearance }
  for (const key of Object.keys(
    defaultPersonalAppearance
  ) as (keyof PersonalAppearance)[]) {
    if (key !== "theme") setValidated(preferences, key, user.appearance?.[key])
  }
  if (isThemeMode(user.themeMode)) preferences.theme = user.themeMode
  return {
    revision: isRevision(user.appearanceRevision) ? user.appearanceRevision : 0,
    preferences,
  }
}

export const parseAppearancePatch = (
  input: unknown
): Partial<PersonalAppearance> | null => {
  if (!isRecord(input)) return null
  const patch: Partial<PersonalAppearance> = {}
  for (const [key, value] of Object.entries(input)) {
    // Older tabs and cached settings may still use the "Automatic" option.
    if (key === "mobileNavigation" && value === "auto") {
      patch.mobileNavigation = defaultPersonalAppearance.mobileNavigation
      continue
    }
    if (
      !Object.hasOwn(validators, key) ||
      !setValidated(patch, key as keyof PersonalAppearance, value)
    )
      return null
  }
  return Object.keys(patch).length ? patch : null
}

export const parseAppearanceSnapshot = (
  input: unknown
): AppearanceSnapshot | null => {
  if (!isRecord(input) || !isRevision(input.revision)) return null
  const preferences = parseAppearancePatch(input.preferences)
  if (
    !preferences?.theme ||
    !preferences.textSize ||
    !preferences.mobileNavigation ||
    preferences.editorLineNumbers === undefined
  )
    return null
  return {
    revision: input.revision,
    preferences: { ...defaultPersonalAppearance, ...preferences },
  }
}

export const readCachedAppearance = (raw: string | null) => {
  try {
    return parseAppearanceSnapshot(JSON.parse(raw ?? "null"))
  } catch {
    return null
  }
}

export const getAppearanceChanges = (
  current: PersonalAppearance,
  draft: Partial<PersonalAppearance>
): Partial<PersonalAppearance> =>
  Object.fromEntries(
    Object.entries(draft).filter(
      ([key, value]) =>
        value !== undefined &&
        value !== current[key as keyof PersonalAppearance]
    )
  )
