import {
  isThemeMode,
  isThemePreference,
  type ThemeMode,
  type ThemePreference,
} from "@/lib/appearance"

export const textSizes = ["small", "default", "large", "extra-large"] as const
export const mobileNavigationPositions = ["left", "right"] as const

export type PersonalAppearance = {
  theme: ThemePreference
  textSize: (typeof textSizes)[number]
  mobileNavigation: (typeof mobileNavigationPositions)[number]
  editorLineNumbers: boolean
}

export type AppearanceSnapshot = {
  revision: number
  preferences: PersonalAppearance
}

export const defaultPersonalAppearance: PersonalAppearance = {
  theme: "inherit",
  textSize: "default",
  mobileNavigation: "right",
  editorLineNumbers: true,
}

export const appearanceStorageKey = (userId: string) =>
  `whackmd:appearance:v1:${userId}`

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value)

const isTextSize = (value: unknown): value is PersonalAppearance["textSize"] =>
  textSizes.some((size) => size === value)

const isMobileNavigation = (
  value: unknown
): value is PersonalAppearance["mobileNavigation"] =>
  mobileNavigationPositions.some((position) => position === value)

const isRevision = (value: unknown): value is number =>
  typeof value === "number" && Number.isSafeInteger(value) && value >= 0

export const resolvePersonalAppearance = (user: {
  themeMode?: ThemeMode
  appearance?: {
    textSize?: unknown
    mobileNavigation?: unknown
    editorLineNumbers?: unknown
  }
  appearanceRevision?: number
}): AppearanceSnapshot => {
  const saved = user.appearance
  return {
    revision: isRevision(user.appearanceRevision) ? user.appearanceRevision : 0,
    preferences: {
      theme: isThemeMode(user.themeMode) ? user.themeMode : "inherit",
      textSize: isTextSize(saved?.textSize)
        ? saved.textSize
        : defaultPersonalAppearance.textSize,
      mobileNavigation: isMobileNavigation(saved?.mobileNavigation)
        ? saved.mobileNavigation
        : defaultPersonalAppearance.mobileNavigation,
      editorLineNumbers: saved?.editorLineNumbers !== false,
    },
  }
}

export const parseAppearancePatch = (
  input: unknown
): Partial<PersonalAppearance> | null => {
  if (!isRecord(input)) return null
  const patch: Partial<PersonalAppearance> = {}
  for (const [key, value] of Object.entries(input)) {
    if (key === "theme" && isThemePreference(value)) patch.theme = value
    else if (key === "textSize" && isTextSize(value)) patch.textSize = value
    else if (key === "mobileNavigation" && isMobileNavigation(value))
      patch.mobileNavigation = value
    // Older tabs and cached settings may still use the "Automatic" option.
    else if (key === "mobileNavigation" && value === "auto")
      patch.mobileNavigation = defaultPersonalAppearance.mobileNavigation
    else if (key === "editorLineNumbers" && typeof value === "boolean")
      patch.editorLineNumbers = value
    else return null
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
    preferences: {
      theme: preferences.theme,
      textSize: preferences.textSize,
      mobileNavigation: preferences.mobileNavigation,
      editorLineNumbers: preferences.editorLineNumbers,
    },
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
): Partial<PersonalAppearance> => ({
  ...(draft.theme !== undefined && draft.theme !== current.theme
    ? { theme: draft.theme }
    : {}),
  ...(draft.textSize !== undefined && draft.textSize !== current.textSize
    ? { textSize: draft.textSize }
    : {}),
  ...(draft.mobileNavigation !== undefined &&
  draft.mobileNavigation !== current.mobileNavigation
    ? { mobileNavigation: draft.mobileNavigation }
    : {}),
  ...(draft.editorLineNumbers !== undefined &&
  draft.editorLineNumbers !== current.editorLineNumbers
    ? { editorLineNumbers: draft.editorLineNumbers }
    : {}),
})
