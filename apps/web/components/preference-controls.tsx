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
export * from "./ui/preferences"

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
