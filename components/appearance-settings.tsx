"use client"

import * as React from "react"

import { SettingsGroup, SettingsPage } from "@/components/settings-layout"
import { ThemeOptions, themeLabels } from "@/components/theme-options"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  brandPresets,
  brandVariables,
  isThemeMode,
  normalizeBrandColor,
  type InstanceAppearance,
  type ThemeMode,
  type ThemePreference,
} from "@/lib/appearance"
import {
  saveInstanceAppearance,
  savePersonalAppearance,
} from "@/lib/server/appearance-actions"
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

export const PersonalAppearanceSettings = ({
  preference,
  defaultMode,
}: {
  preference: ThemePreference
  defaultMode: ThemeMode
}) => {
  const [draft, setDraft] = React.useState<ThemePreference | null>(null)
  const [feedback, setFeedback] = React.useState<Feedback>()
  const [pending, startTransition] = React.useTransition()
  const value = draft ?? preference

  return (
    <SettingsPage
      title="Appearance"
      description="Choose how WhackMD looks when you sign in."
    >
      <form
        className="space-y-5"
        onSubmit={(event) => {
          event.preventDefault()
          if (value === preference || pending) return
          startTransition(async () => {
            try {
              const result = await savePersonalAppearance(value)
              if (!result.ok) {
                setFeedback({ message: result.error, error: true })
                return
              }
              setDraft(null)
              setFeedback({ message: "Theme preference saved." })
            } catch {
              setFeedback({
                message: "Could not save your theme preference. Try again.",
                error: true,
              })
            }
          })
        }}
      >
        <SettingsGroup
          title="Interface theme"
          description="Your choice applies to your account on every device."
        >
          <ThemeOptions
            value={value}
            inheritedLabel={themeLabels[defaultMode]}
            disabled={pending}
            onChange={(next) => {
              setDraft(next)
              setFeedback(undefined)
            }}
          />
        </SettingsGroup>
        <AppearanceFooter
          pending={pending}
          dirty={value !== preference}
          feedback={feedback}
        />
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
