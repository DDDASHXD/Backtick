"use client"

import * as React from "react"

import { usePersonalAppearance } from "@/components/app-appearance"
import { Button } from "@/components/ui/button"
import type { ThemeMode } from "@/lib/appearance"
import {
  getAppearanceChanges,
  type PersonalAppearance,
} from "@/lib/personal-appearance"
import { cn } from "@/lib/utils"

export type PreferenceFeedback = { message: string; error?: boolean }

export const PreferenceFooter = ({
  pending,
  dirty,
  feedback,
}: {
  pending: boolean
  dirty: boolean
  feedback?: PreferenceFeedback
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

export const PreferenceOptions = <T extends string>({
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
          <label
            key={option}
            className="cursor-pointer has-[:disabled]:cursor-not-allowed has-[:disabled]:opacity-60"
          >
            <input
              type="radio"
              name={name}
              value={option}
              checked={value === option}
              onChange={() => onChange(option)}
              className="peer sr-only"
            />
            <span className="flex h-full w-[5.5rem] flex-col items-center gap-1 rounded-lg border p-1.5 text-center text-xs peer-checked:border-brand-accent peer-checked:bg-accent peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-ring">
              <span
                aria-hidden="true"
                className="grid h-11 w-full place-items-center overflow-hidden rounded-sm bg-background"
              >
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

type PreferenceFormState = {
  value: PersonalAppearance
  defaultMode: ThemeMode
  pending: boolean
  change: <K extends keyof PersonalAppearance>(
    key: K,
    value: PersonalAppearance[K]
  ) => void
}

export const AccountPreferenceForm = ({
  defaults,
  children,
}: {
  defaults: Partial<PersonalAppearance>
  children: (state: PreferenceFormState) => React.ReactNode
}) => {
  const { preferences, defaultMode, save } = usePersonalAppearance()
  const [draft, setDraft] = React.useState<Partial<PersonalAppearance>>({})
  const [feedback, setFeedback] = React.useState<PreferenceFeedback>()
  const [pending, startTransition] = React.useTransition()
  const value = { ...preferences, ...draft }
  const changes = getAppearanceChanges(preferences, draft)
  const dirty = Object.keys(changes).length > 0
  const canReset = Object.keys(getAppearanceChanges(value, defaults)).length > 0
  const change: PreferenceFormState["change"] = (key, next) => {
    setDraft((current) => {
      const updated = { ...current, [key]: next }
      if (next === preferences[key]) delete updated[key]
      return updated
    })
    setFeedback(undefined)
  }

  return (
    <form
      className="space-y-5"
      onSubmit={(event) => {
        event.preventDefault()
        if (!dirty || pending) return
        startTransition(async () => {
          try {
            await save(changes)
            setDraft({})
            setFeedback({ message: "Settings saved." })
          } catch (error) {
            setFeedback({
              message:
                error instanceof Error
                  ? error.message
                  : "Could not save your settings. Try again.",
              error: true,
            })
          }
        })
      }}
    >
      {children({ value, defaultMode, pending, change })}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Button
          type="button"
          variant="ghost"
          disabled={pending || !canReset}
          onClick={() => {
            setDraft(getAppearanceChanges(preferences, defaults))
            setFeedback(undefined)
          }}
        >
          Reset to defaults
        </Button>
        <PreferenceFooter pending={pending} dirty={dirty} feedback={feedback} />
      </div>
    </form>
  )
}
