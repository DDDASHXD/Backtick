"use client"

import {
  AccountPreferenceForm,
  PreferenceOptions,
} from "@/components/preference-controls"
import {
  SettingsGroup,
  SettingsPage,
  SettingsSwitch,
} from "@/components/settings-layout"
import { editorFontMetrics, editorPalettes } from "@/lib/editor-appearance"
import { editorKeymapLabels } from "@/lib/editor-keymaps"
import {
  editorDefaults,
  editorFontSizes,
  editorIndentStyles,
  editorKeymaps,
  editorTabSizes,
  editorThemes,
  type EditorPreferences,
} from "@/lib/personal-appearance"

const themeLabels = {
  app: "Match app",
  light: "Light",
  dark: "Dark",
  sepia: "Sepia",
}
const fontLabels = {
  app: "Match app",
  small: "Small",
  default: "Default",
  large: "Large",
  "extra-large": "Extra large",
}
const indentStyleLabels = {
  spaces: "Spaces",
  tabs: "Tabs",
}

const editorToggles = [
  {
    key: "editorLineNumbers",
    title: "Line numbers",
    description: "Show line numbers next to your Markdown source.",
  },
  {
    key: "editorRelativeLineNumbers",
    title: "Relative line numbers",
    description:
      "Shows line numbers relative to the cursor, useful for Vim-style navigation.",
  },
  {
    key: "editorLineWrap",
    title: "Wrap long lines",
    description: "Wrap long lines in the Markdown source without changing the note.",
  },
  {
    key: "editorShowToolbar",
    title: "Editor toolbar",
    description: "Show Markdown formatting controls above the editor.",
  },
  {
    key: "editorHighlightActiveLine",
    title: "Highlight active line",
    description: "Highlight the line with the cursor.",
  },
  {
    key: "editorSpellcheck",
    title: "Spellcheck",
    description: "Use your browser’s spellchecker while writing Markdown.",
  },
  {
    key: "editorSmartTables",
    title: "Smart table editor",
    description: "Edit cells and calculate formulas in the visual editor.",
  },
  {
    key: "editorSmartPaste",
    title: "Smart paste",
    description:
      "Automatically converts pasted HTML or rich text into Markdown, including spreadsheet tables.",
  },
] as const

const EditorThemePreview = ({
  theme,
}: {
  theme: EditorPreferences["editorTheme"]
}) => {
  const palette = theme === "app" ? null : editorPalettes[theme]
  return (
    <span
      className="flex h-full w-full flex-col items-start justify-center gap-0.5 bg-editor-surface px-2 font-mono text-[0.65rem] leading-tight text-foreground"
      style={
        palette
          ? { backgroundColor: palette.paper, color: palette.ink }
          : undefined
      }
    >
      <span
        className="font-semibold text-workspace-accent"
        style={{ color: palette?.accent }}
      >
        # Note
      </span>
      <span>**Text**</span>
    </span>
  )
}

export const EditorSettings = () => (
  <SettingsPage
    title="Editor"
    description="Customize how you write Markdown. These settings follow your account."
  >
    <AccountPreferenceForm defaults={editorDefaults}>
      {({ value, pending, change }) => (
        <>
          <SettingsGroup
            title="Editor theme"
            description="Choose a theme for both the source and visual editors without changing the rest of the app."
          >
            <PreferenceOptions
              label="Editor theme"
              options={editorThemes}
              value={value.editorTheme}
              onChange={(next) => change("editorTheme", next)}
              disabled={pending}
              renderPreview={(theme) => ({
                label: themeLabels[theme],
                preview: <EditorThemePreview theme={theme} />,
              })}
            />
          </SettingsGroup>
          <SettingsGroup
            title="Editor font size"
            description="Choose a fixed size for both editors, or use Match app to follow the text size in Appearance."
          >
            <PreferenceOptions
              label="Editor font size"
              options={editorFontSizes}
              value={value.editorFontSize}
              onChange={(next) => change("editorFontSize", next)}
              disabled={pending}
              renderPreview={(size) => ({
                label: fontLabels[size],
                preview: (
                  <span
                    className="font-mono text-sm leading-none"
                    style={{
                      fontSize:
                        size === "app"
                          ? undefined
                          : editorFontMetrics[size].desktop,
                    }}
                  >
                    Aa
                  </span>
                ),
              })}
            />
          </SettingsGroup>
          <SettingsGroup
            title="Keymap"
            description="Keyboard shortcuts for the Markdown source editor. The visual editor keeps the standard shortcuts."
          >
            <PreferenceOptions
              label="Keymap"
              options={editorKeymaps}
              value={value.editorKeymap}
              onChange={(next) => change("editorKeymap", next)}
              disabled={pending}
              renderPreview={(keymap) => ({
                label: editorKeymapLabels[keymap],
                preview: (
                  <span className="font-mono text-[0.65rem]">
                    {editorKeymapLabels[keymap].slice(0, 3)}
                  </span>
                ),
              })}
            />
          </SettingsGroup>
          <SettingsGroup
            title="Indentation"
            description="Used when you press Tab in the editor. You can also cycle this from Spaces/Tabs in the editor status bar."
          >
            <div className="space-y-3">
              <PreferenceOptions
                label="Indent with"
                options={editorIndentStyles}
                value={value.editorIndentStyle}
                onChange={(next) => change("editorIndentStyle", next)}
                disabled={pending}
                renderPreview={(style) => ({
                  label: indentStyleLabels[style],
                  preview: (
                    <span className="font-mono text-sm">
                      {style === "tabs" ? "\\t" : "····"}
                    </span>
                  ),
                })}
              />
              <PreferenceOptions
                label="Indent size"
                options={editorTabSizes}
                value={value.editorTabSize}
                onChange={(next) => change("editorTabSize", next)}
                disabled={pending}
                renderPreview={(size) => ({
                  label: String(size),
                  preview: (
                    <span className="font-mono text-sm tabular-nums">{size}</span>
                  ),
                })}
              />
            </div>
          </SettingsGroup>
          <SettingsGroup title="Writing">
            {editorToggles.map(({ key, title, description }) => (
              <SettingsSwitch
                key={key}
                title={title}
                description={description}
                checked={value[key]}
                disabled={pending}
                onCheckedChange={(next) => change(key, next)}
              />
            ))}
          </SettingsGroup>
        </>
      )}
    </AccountPreferenceForm>
  </SettingsPage>
)
