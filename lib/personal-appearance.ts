import { isMobileActions, type MobileActions } from "@/lib/mobile-actions"
import {
  isThemeMode,
  isThemePreference,
  type ThemeMode,
  type ThemePreference,
} from "@/lib/appearance"
import {
  isDefaultEditorView,
  type DefaultEditorView,
} from "@/lib/view-mode"

export const textSizes = ["small", "default", "large", "extra-large"] as const
export const mobileNavigationPositions = ["left", "right"] as const
export const editorThemes = ["app", "light", "dark", "sepia"] as const
export const editorFontSizes = ["app", ...textSizes] as const
export const editorIndentStyles = ["spaces", "tabs"] as const
export const editorTabSizes = [2, 4, 8] as const
export const editorKeymaps = ["sublime", "emacs", "vim", "kakoune"] as const

export type InterfacePreferences = {
  theme: ThemePreference
  textSize: (typeof textSizes)[number]
  mobileNavigation: (typeof mobileNavigationPositions)[number]
  mobileActions: MobileActions
  autoCollapseSidebar: boolean
  defaultDesktopEditorView: DefaultEditorView
  defaultMobileEditorView: DefaultEditorView
}

export type EditorPreferences = {
  editorTheme: (typeof editorThemes)[number]
  editorFontSize: (typeof editorFontSizes)[number]
  editorLineNumbers: boolean
  editorLineWrap: boolean
  editorHighlightActiveLine: boolean
  editorSpellcheck: boolean
  editorSmartPaste: boolean
  editorSmartTables: boolean
  editorShowToolbar: boolean
  editorRelativeLineNumbers: boolean
  editorIndentStyle: (typeof editorIndentStyles)[number]
  editorTabSize: (typeof editorTabSizes)[number]
  editorKeymap: (typeof editorKeymaps)[number]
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
  mobileActions: ["home", "newQuickNote", "search"],
  autoCollapseSidebar: true,
  defaultDesktopEditorView: "preview",
  defaultMobileEditorView: "preview",
}

export const editorDefaults: EditorPreferences = {
  editorTheme: "app",
  editorFontSize: "app",
  editorLineNumbers: true,
  editorLineWrap: true,
  editorHighlightActiveLine: true,
  editorSpellcheck: false,
  editorSmartPaste: true,
  editorSmartTables: true,
  editorShowToolbar: false,
  editorRelativeLineNumbers: false,
  editorIndentStyle: "spaces",
  editorTabSize: 4,
  editorKeymap: "sublime",
}

export const defaultPersonalAppearance: PersonalAppearance = {
  ...interfaceDefaults,
  ...editorDefaults,
}

export const appearanceStorageKey = (userId: string) =>
  `backtick:appearance:v1:${userId}`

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
  mobileActions: isMobileActions,
  autoCollapseSidebar: isBoolean,
  defaultDesktopEditorView: isDefaultEditorView,
  defaultMobileEditorView: isDefaultEditorView,
  editorTheme: (value): value is EditorPreferences["editorTheme"] =>
    isChoice(editorThemes, value),
  editorFontSize: (value): value is EditorPreferences["editorFontSize"] =>
    isChoice(editorFontSizes, value),
  editorLineNumbers: isBoolean,
  editorLineWrap: isBoolean,
  editorHighlightActiveLine: isBoolean,
  editorSpellcheck: isBoolean,
  editorSmartPaste: isBoolean,
  editorSmartTables: isBoolean,
  editorShowToolbar: isBoolean,
  editorRelativeLineNumbers: isBoolean,
  editorIndentStyle: (value): value is EditorPreferences["editorIndentStyle"] =>
    isChoice(editorIndentStyles, value),
  editorTabSize: (value): value is EditorPreferences["editorTabSize"] =>
    isChoice(editorTabSizes, value),
  editorKeymap: (value): value is EditorPreferences["editorKeymap"] =>
    isChoice(editorKeymaps, value),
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

const applyLegacyDefaultEditorView = (
  preferences: PersonalAppearance,
  appearance: Record<string, unknown> | undefined
) => {
  const legacy = appearance?.defaultEditorView
  if (!isDefaultEditorView(legacy)) return
  if (appearance?.defaultDesktopEditorView === undefined) {
    preferences.defaultDesktopEditorView = legacy
  }
  if (appearance?.defaultMobileEditorView === undefined) {
    preferences.defaultMobileEditorView = legacy
  }
}

export const resolvePersonalAppearance = (user: {
  themeMode?: ThemeMode
  appearance?: Partial<
    Record<Exclude<keyof PersonalAppearance, "theme"> | "defaultEditorView", unknown>
  >
  appearanceRevision?: number
}): AppearanceSnapshot => {
  const preferences = { ...defaultPersonalAppearance }
  for (const key of Object.keys(
    defaultPersonalAppearance
  ) as (keyof PersonalAppearance)[]) {
    if (key !== "theme") setValidated(preferences, key, user.appearance?.[key])
  }
  applyLegacyDefaultEditorView(preferences, user.appearance)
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
    // Migrate the former single default-view setting.
    if (key === "defaultEditorView") {
      if (isDefaultEditorView(value)) {
        if (!Object.hasOwn(input, "defaultDesktopEditorView")) {
          patch.defaultDesktopEditorView = value
        }
        if (!Object.hasOwn(input, "defaultMobileEditorView")) {
          patch.defaultMobileEditorView = value
        }
        continue
      }
      // Book/Slides were briefly allowed as the single default; drop them.
      if (value === "book" || value === "slide" || value === undefined) continue
      return null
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
        (key === "mobileActions" && Array.isArray(value)
          ? value.some((action, index) => action !== current.mobileActions[index])
          : value !== current[key as keyof PersonalAppearance])
    )
  )
