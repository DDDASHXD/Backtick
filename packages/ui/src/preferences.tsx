"use client"
import * as React from "react"
import { Button } from "./button"
import { cn } from "@backtick/shared/cn"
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
          feedback.error ? "text-destructive" : "text-muted-foreground",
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
