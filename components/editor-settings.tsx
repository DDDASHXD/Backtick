"use client"

import * as React from "react"

import {
  AccountPreferenceForm,
  PreferenceOptions,
} from "@/components/preference-controls"
import {
  SettingsGroup,
  SettingsPage,
  SettingsRow,
} from "@/components/settings-layout"
import { Switch } from "@/components/ui/switch"
import { editorFontMetrics, editorPalettes } from "@/lib/editor-appearance"
import {
  editorDefaults,
  editorFontSizes,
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

const editorToggles = [
  {
    key: "editorLineNumbers",
    title: "Line numbers",
    description: "Show line numbers next to your Markdown source.",
  },
  {
    key: "editorLineWrap",
    title: "Wrap long lines",
    description:
      "Keep long lines in view without scrolling sideways or changing the Markdown.",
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

const EditorToggle = ({
  title,
  description,
  checked,
  pending,
  onChange,
}: {
  title: string
  description: string
  checked: boolean
  pending: boolean
  onChange: (value: boolean) => void
}) => {
  const id = React.useId()
  const descriptionId = `${id}-description`
  return (
    <SettingsRow
      title={title}
      description={description}
      htmlFor={id}
      descriptionId={descriptionId}
    >
      <Switch
        id={id}
        aria-describedby={descriptionId}
        checked={checked}
        onCheckedChange={onChange}
        disabled={pending}
      />
    </SettingsRow>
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
            description="Choose a theme for the Markdown source without changing the app or the rendered preview."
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
            description="Choose a fixed size for the Markdown source, or use Match app to follow the text size in Appearance."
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
          <SettingsGroup title="Writing">
            {editorToggles.map(({ key, title, description }) => (
              <EditorToggle
                key={key}
                title={title}
                description={description}
                checked={value[key]}
                pending={pending}
                onChange={(next) => change(key, next)}
              />
            ))}
          </SettingsGroup>
        </>
      )}
    </AccountPreferenceForm>
  </SettingsPage>
)
