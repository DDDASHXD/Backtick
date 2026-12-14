"use client"

import * as React from "react"

import { DefaultEditorViewSettings } from "@/components/default-editor-view-settings"
import {
  AccountPreferenceForm,
  PreferenceFooter,
  PreferenceOptions,
  type PreferenceFeedback,
} from "@/components/preference-controls"
import {
  SettingsGroup,
  SettingsPage,
  SettingsSwitch,
} from "@/components/settings-layout"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { mobileActionLabels, orderedMobileActions, replaceMobileAction, type MobileAction } from "@/lib/mobile-actions"
import { ThemeOptions } from "@/components/theme-options"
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
} from "@/lib/appearance"
import {
  interfaceDefaults,
  mobileNavigationPositions,
  textSizes,
} from "@/lib/personal-appearance"
import { saveInstanceAppearance } from "@/lib/server/appearance-actions"
import { cn } from "@/lib/utils"

const mobileActionOptions = (Object.keys(mobileActionLabels) as MobileAction[]).map(
  (value) => ({ value, label: mobileActionLabels[value] })
)

const textPreviews = {
  small: { label: "Small", className: "text-base" },
  default: { label: "Default", className: "text-xl" },
  large: { label: "Large", className: "text-2xl" },
  "extra-large": { label: "Extra large", className: "text-3xl" },
}

export const PersonalAppearanceSettings = () => (
  <SettingsPage
    title="Appearance"
    description="Choose how Backtick looks on your devices. These settings follow your account."
  >
    <AccountPreferenceForm defaults={interfaceDefaults}>
      {({ value, defaultMode, pending, change }) => (
        <>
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
            description="Adjust interface and preview text. The editor follows this size when set to Match app."
          >
            <PreferenceOptions
              label="Text size"
              options={textSizes}
              value={value.textSize}
              disabled={pending}
              onChange={(next) => change("textSize", next)}
              renderPreview={(size) => ({
                label: textPreviews[size].label,
                preview: (
                  <span
                    className={cn(
                      "font-semibold leading-none",
                      textPreviews[size].className
                    )}
                  >
                    Aa
                  </span>
                ),
              })}
            />
          </SettingsGroup>
          <SettingsGroup
            title="Mobile navigation button"
            description="Moving Navigation to the other side also reverses your quick actions."
          >
            <PreferenceOptions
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
                      <span className="size-1.5 rounded-full bg-muted-foreground" />
                    </span>
                    <span
                      className={cn(
                        "h-2 w-4 rounded-full bg-brand-accent",
                        position === "left" && "order-first"
                      )}
                    />
                  </span>
                ),
              })}
            />
          </SettingsGroup>
          <SettingsGroup
            title="Mobile quick actions"
            description="Choose the three buttons beside Navigation. Selecting a button already on the bar swaps their positions."
          >
            <div className="grid gap-3 @xl/settings:grid-cols-3">
              {orderedMobileActions(value).map((action, index) => {
                const position = ["Left", "Middle", "Right"][index]
                const id = `mobile-action-${position}`
                return (
                  <div key={position} className="grid gap-2">
                    <Label htmlFor={id}>{position}</Label>
                    <Select<MobileAction>
                      items={mobileActionOptions}
                      value={action}
                      disabled={pending}
                      onValueChange={(next) => {
                        if (next && next !== action) {
                          change("mobileActions", replaceMobileAction(value.mobileActions, action, next))
                        }
                      }}
                    >
                      <SelectTrigger id={id} className="w-full">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent alignItemWithTrigger={false}>
                        {mobileActionOptions.map(({ value, label }) => (
                          <SelectItem key={value} value={value}>{label}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                )
              })}
            </div>
          </SettingsGroup>
          <SettingsGroup title="Sidebar">
            <SettingsSwitch
              title="Automatically collapse sidebar"
              description="Collapse the desktop sidebar when you open a note, Settings, or Workspace settings."
              checked={value.autoCollapseSidebar}
              disabled={pending}
              onCheckedChange={(next) => change("autoCollapseSidebar", next)}
            />
          </SettingsGroup>
          <DefaultEditorViewSettings
            value={value}
            pending={pending}
            change={change}
          />
        </>
      )}
    </AccountPreferenceForm>
  </SettingsPage>
)

export const AdminAppearanceSettings = ({
  appearance,
}: {
  appearance: InstanceAppearance
}) => {
  const [modeDraft, setModeDraft] = React.useState<ThemeMode | null>(null)
  const [colorDraft, setColorDraft] = React.useState<{
    color: string | null
  } | null>(null)
  const [feedback, setFeedback] = React.useState<PreferenceFeedback>()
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
          footer={
            <PreferenceFooter
              pending={pending}
              dirty={dirty}
              feedback={feedback}
            />
          }
          footerClassName="justify-end"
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
      </form>
    </SettingsPage>
  )
}
