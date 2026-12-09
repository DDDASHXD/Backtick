"use client"

import * as React from "react"

import { usePersonalAppearance } from "@/components/app-appearance"
import { SettingsGroup, SettingsPage, SettingsRow } from "@/components/settings-layout"
import { ThemeOptions } from "@/components/theme-options"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Switch } from "@/components/ui/switch"
import {
  brandPresets,
  brandVariables,
  isThemeMode,
  normalizeBrandColor,
  type InstanceAppearance,
  type ThemeMode,
} from "@/lib/appearance"
import {
  defaultPersonalAppearance,
  getAppearanceChanges,
  mobileNavigationPositions,
  textSizes,
  type PersonalAppearance,
} from "@/lib/personal-appearance"
import { saveInstanceAppearance } from "@/lib/server/appearance-actions"
import { cn } from "@/lib/utils"

type Feedback = { message: string; error?: boolean }

const AppearanceFooter = ({
  pending,
  dirty,
  feedback,
}: {
  pending: boolean
  dirty: boolean
  feedback?: Feedback
}) => (
  <div className="flex flex-wrap items-center justify-end gap-3">
    {feedback ? (
      <p
        role={feedback.error ? "alert" : "status"}
        className={cn(
          "text-sm",
          feedback.error ? "text-destructive" : "text-muted-foreground"
        )}
      >
        {feedback.message}
      </p>
    ) : null}
    <Button size="lg" type="submit" disabled={pending || !dirty}>
      {pending ? "Saving..." : "Save changes"}
    </Button>
  </div>
)

const AppearanceOptions = <T extends string,>({
  label,
  options,
  value,
  onChange,
  disabled,
  renderPreview,
}: {
  label: string
  options: readonly T[]
  value: T
  onChange: (value: T) => void
  disabled: boolean
  renderPreview: (value: T) => { label: string; preview: React.ReactNode }
}) => {
  const name = React.useId()
  return (
    <fieldset disabled={disabled} className="flex flex-wrap gap-2">
      <legend className="sr-only">{label}</legend>
      {options.map((option) => {
        const { label, preview } = renderPreview(option)
        return (
          <label key={option} className="cursor-pointer has-[:disabled]:cursor-not-allowed has-[:disabled]:opacity-60">
            <input
              type="radio"
              name={name}
              value={option}
              checked={value === option}
              onChange={() => onChange(option)}
              className="peer sr-only"
            />
            <span className="flex h-full w-[5.5rem] flex-col items-center gap-1 rounded-lg border p-1.5 text-center text-xs peer-checked:border-brand-accent peer-checked:bg-accent peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-ring">
              <span aria-hidden="true" className="grid h-11 w-full place-items-center rounded-sm bg-background">
                {preview}
              </span>
              <span>{label}</span>
            </span>
          </label>
        )
      })}
    </fieldset>
  )
}

const textPreviews = {
  small: { label: "Small", className: "text-base" },
  default: { label: "Default", className: "text-xl" },
  large: { label: "Large", className: "text-2xl" },
  "extra-large": { label: "Extra large", className: "text-3xl" },
}

export const PersonalAppearanceSettings = () => {
  const { preferences, defaultMode, save } = usePersonalAppearance()
  const [draft, setDraft] = React.useState<Partial<PersonalAppearance>>({})
  const [feedback, setFeedback] = React.useState<Feedback>()
  const [pending, startTransition] = React.useTransition()
  const lineNumbersId = React.useId()
  const lineNumbersDescriptionId = React.useId()
  const value = { ...preferences, ...draft }
  const changes = getAppearanceChanges(preferences, draft)
  const dirty = Object.keys(changes).length > 0
  const canReset = Object.keys(getAppearanceChanges(value, defaultPersonalAppearance)).length > 0
  const change = <K extends keyof PersonalAppearance,>(key: K, next: PersonalAppearance[K]) => {
    setDraft((current) => {
      const updated = { ...current, [key]: next }
      if (next === preferences[key]) delete updated[key]
      return updated
    })
    setFeedback(undefined)
  }

  return (
    <SettingsPage
      title="Appearance"
      description="Choose how WhackMD looks on your devices. These settings follow your account."
    >
      <form
        className="space-y-5"
        onSubmit={(event) => {
          event.preventDefault()
          if (!dirty || pending) return
          startTransition(async () => {
            try {
              await save(changes)
              setDraft({})
              setFeedback({ message: "Appearance settings saved." })
            } catch (error) {
              setFeedback({
                message: error instanceof Error ? error.message : "Could not save your appearance settings. Try again.",
                error: true,
              })
            }
          })
        }}
      >
        <SettingsGroup
          title="Interface theme"
          description="Choose a light or dark interface, or follow your device or app default."
        >
          <ThemeOptions
            value={value.theme}
            inheritedMode={defaultMode}
            disabled={pending}
            onChange={(next) => change("theme", next)}
          />
        </SettingsGroup>
        <SettingsGroup
          title="Text size"
          description="Adjust the size of text in the app, including the Markdown editor and preview."
        >
          <AppearanceOptions
            label="Text size"
            options={textSizes}
            value={value.textSize}
            disabled={pending}
            onChange={(next) => change("textSize", next)}
            renderPreview={(size) => ({
              label: textPreviews[size].label,
              preview: <span className={cn("font-semibold leading-none", textPreviews[size].className)}>Aa</span>,
            })}
          />
        </SettingsGroup>
        <SettingsGroup
          title="Mobile navigation button"
          description="Choose which side the Navigation button sits on. Search and notifications move to the opposite side."
        >
          <AppearanceOptions
            label="Mobile navigation button"
            options={mobileNavigationPositions}
            value={value.mobileNavigation}
            disabled={pending}
            onChange={(next) => change("mobileNavigation", next)}
            renderPreview={(position) => ({
              label: position === "left" ? "Left" : "Right",
              preview: (
                <span className="flex h-6 w-[3.75rem] items-center justify-between rounded-sm border px-1">
                  <span className="flex gap-0.5">
                    <span className="size-1.5 rounded-full bg-muted-foreground" />
                    <span className="size-1.5 rounded-full bg-muted-foreground" />
                  </span>
                  <span className={cn("h-2 w-4 rounded-full bg-brand-accent", position === "left" && "order-first")} />
                </span>
              ),
            })}
          />
        </SettingsGroup>
        <SettingsGroup title="Markdown editor">
          <SettingsRow
            title="Show line numbers"
            description="Display line numbers beside your Markdown source."
            descriptionId={lineNumbersDescriptionId}
            htmlFor={lineNumbersId}
          >
            <Switch
              id={lineNumbersId}
              aria-describedby={lineNumbersDescriptionId}
              checked={value.editorLineNumbers}
              onCheckedChange={(next) => change("editorLineNumbers", next)}
              disabled={pending}
            />
          </SettingsRow>
        </SettingsGroup>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Button
            type="button"
            variant="ghost"
            disabled={pending || !canReset}
            onClick={() => {
              setDraft(getAppearanceChanges(preferences, defaultPersonalAppearance))
              setFeedback(undefined)
            }}
          >
            Reset to defaults
          </Button>
          <AppearanceFooter pending={pending} dirty={dirty} feedback={feedback} />
        </div>
      </form>
    </SettingsPage>
  )
}

export const AdminAppearanceSettings = ({
  appearance,
}: {
  appearance: InstanceAppearance
}) => {
  const [modeDraft, setModeDraft] = React.useState<ThemeMode | null>(null)
  const [colorDraft, setColorDraft] = React.useState<{
    color: string | null
  } | null>(null)
  const [feedback, setFeedback] = React.useState<Feedback>()
  const [pending, startTransition] = React.useTransition()
  const mode = modeDraft ?? appearance.defaultMode
  const color = colorDraft ? colorDraft.color : appearance.brandColor
  const normalizedColor = normalizeBrandColor(color)
  const invalidColor = color !== null && !normalizedColor
  const dirty =
    mode !== appearance.defaultMode ||
    invalidColor ||
    normalizedColor !== appearance.brandColor
  const setColor = (next: string | null) => {
    setColorDraft({ color: next })
    setFeedback(undefined)
  }

  return (
    <SettingsPage
      title="Appearance"
      description="Set the brand color and default theme for this instance."
    >
      <form
        className="space-y-5"
        onSubmit={(event) => {
          event.preventDefault()
          if (!dirty || pending) return
          if (invalidColor) {
            setFeedback({
              message: "Enter a six-digit hex color, such as #7D52F4.",
              error: true,
            })
            return
          }
          startTransition(async () => {
            try {
              const result = await saveInstanceAppearance(mode, normalizedColor)
              if (!result.ok) {
                setFeedback({ message: result.error, error: true })
                return
              }
              setModeDraft(null)
              setColorDraft(null)
              setFeedback({ message: "App appearance saved." })
            } catch {
              setFeedback({
                message: "Could not save app appearance. Try again.",
                error: true,
              })
            }
          })
        }}
      >
        <SettingsGroup
          title="Brand color"
          description="Choose a preset or enter a custom color for buttons and accents."
        >
          <div className="space-y-4">
            <div
              className="flex flex-wrap items-center gap-2"
              role="group"
              aria-label="Preset brand colors"
            >
              <Button
                type="button"
                variant={color === null ? "secondary" : "outline"}
                aria-pressed={color === null}
                disabled={pending}
                onClick={() => setColor(null)}
              >
                Built-in
              </Button>
              {brandPresets.map((preset) => (
                <Button
                  key={preset.color}
                  type="button"
                  variant="outline"
                  size="icon"
                  className="rounded-full aria-pressed:ring-2 aria-pressed:ring-brand-accent aria-pressed:ring-offset-2 aria-pressed:ring-offset-card"
                  title={preset.label}
                  aria-label={preset.label}
                  aria-pressed={normalizedColor === preset.color}
                  disabled={pending}
                  onClick={() => setColor(preset.color)}
                >
                  <span
                    className="size-4 rounded-full"
                    style={{ backgroundColor: preset.color }}
                  />
                </Button>
              ))}
            </div>
            <div className="grid max-w-56 gap-2">
              <Label htmlFor="custom-brand-color">Custom hex color</Label>
              <Input
                id="custom-brand-color"
                placeholder="#7D52F4"
                autoComplete="off"
                spellCheck={false}
                maxLength={7}
                value={color ?? ""}
                disabled={pending}
                aria-invalid={
                  invalidColor && feedback?.error ? true : undefined
                }
                onChange={(event) => setColor(event.target.value || null)}
              />
            </div>
            <div className="flex flex-wrap items-center gap-3 border-t pt-4">
              <span className="text-sm text-muted-foreground">Preview</span>
              <Badge
                style={
                  normalizedColor
                    ? (brandVariables(normalizedColor) as React.CSSProperties)
                    : undefined
                }
                className={cn(
                  "px-3",
                  normalizedColor
                    ? "bg-(--instance-brand) text-(color:--instance-brand-foreground)"
                    : "bg-[#171717] text-[#fafafa] dark:bg-[#f2f2ef] dark:text-[#161616]"
                )}
              >
                Brand color
              </Badge>
            </div>
          </div>
        </SettingsGroup>
        <SettingsGroup
          title="Default interface theme"
          description="Used by anyone who has not chosen their own theme."
        >
          <ThemeOptions
            value={mode}
            disabled={pending}
            onChange={(next) => {
              if (isThemeMode(next)) setModeDraft(next)
              setFeedback(undefined)
            }}
          />
        </SettingsGroup>
        <AppearanceFooter pending={pending} dirty={dirty} feedback={feedback} />
      </form>
    </SettingsPage>
  )
}
