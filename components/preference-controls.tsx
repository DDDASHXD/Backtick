"use client"

import * as React from "react"
import { toast } from "sonner"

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
  label = "Save changes",
}: {
  pending: boolean
  dirty: boolean
  feedback?: PreferenceFeedback
  label?: string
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
    <Button type="submit" disabled={pending || !dirty}>
      {pending ? "Saving..." : label}
    </Button>
  </div>
)

export const PreferenceOptions = <T extends string | number>({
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
    <fieldset disabled={disabled} className="flex flex-wrap gap-1.5">
      <legend className="sr-only">{label}</legend>
      {options.map((option) => {
        const { label: optionLabel, preview } = renderPreview(option)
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
            <span className="flex h-full w-[5rem] flex-col items-center gap-1 rounded-lg border p-1 text-center text-xs peer-checked:border-brand-accent peer-checked:bg-accent peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-ring">
              <span
                aria-hidden="true"
                className="grid h-9 w-full place-items-center overflow-hidden rounded-sm bg-background"
              >
                {preview}
              </span>
              <span>{optionLabel}</span>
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
  reset: () => void
  canReset: boolean
}

export const AccountPreferenceForm = ({
  defaults,
  children,
}: {
  defaults: Partial<PersonalAppearance>
  children: (state: PreferenceFormState) => React.ReactNode
}) => {
  const { preferences, defaultMode, save } = usePersonalAppearance()
  const [pending, startTransition] = React.useTransition()
  const canReset =
    Object.keys(getAppearanceChanges(preferences, defaults)).length > 0

  const change: PreferenceFormState["change"] = (key, next) => {
    if (next === preferences[key] || pending) return
    startTransition(async () => {
      try {
        await save({ [key]: next } as Partial<PersonalAppearance>)
      } catch (error) {
        toast.error(
          error instanceof Error
            ? error.message
            : "Could not save your settings. Try again."
        )
      }
    })
  }

  const reset = () => {
    const changes = getAppearanceChanges(preferences, defaults)
    if (Object.keys(changes).length === 0 || pending) return
    startTransition(async () => {
      try {
        await save(changes)
        toast.success("Settings reset to defaults.")
      } catch (error) {
        toast.error(
          error instanceof Error
            ? error.message
            : "Could not reset your settings. Try again."
        )
      }
    })
  }

  return (
    <div className="space-y-5">
      {children({
        value: preferences,
        defaultMode,
        pending,
        change,
        reset,
        canReset,
      })}
      <div className="flex flex-wrap items-center gap-3">
        <Button
          type="button"
          variant="ghost"
          disabled={pending || !canReset}
          onClick={reset}
        >
          Reset to defaults
        </Button>
      </div>
    </div>
  )
}
