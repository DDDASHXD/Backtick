"use client"

import { Cancel01Icon, Loading03Icon, Tick02Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import * as React from "react"

import { InputGroup, InputGroupAddon, InputGroupInput } from "@/components/ui/input-group"
import { Label } from "@/components/ui/label"
import { isShareSlug, slugify } from "@/lib/slug"

export type AddressType = "share" | "publication"
type Result = "available" | "taken" | "unknown"

const subscribeOrigin = () => () => {}
export const useAuthorOrigin = () =>
  React.useSyncExternalStore(subscribeOrigin, () => window.location.origin, () => "")

export const suggestedNoteSlug = (title: string) => slugify(title).replace(/-+$/, "")
export const normalizeAddress = (value: string) => value.trim().toLowerCase()

export const useNoteAddressStatus = (noteId: string, type: AddressType, slug: string, active: boolean) => {
  const query = new URLSearchParams({ addressType: type, slug })
  return useAddressStatus(`/api/notes/${encodeURIComponent(noteId)}?${query}`, slug, active)
}

export const useAddressStatus = (url: string, slug: string, active: boolean) => {
  const [checked, setChecked] = React.useState<{ key: string; result: Result }>()
  const valid = isShareSlug(slug)

  React.useEffect(() => {
    if (!active || !valid) return
    const request = new AbortController()
    const timer = window.setTimeout(async () => {
      try {
        const response = await fetch(url, {
          cache: "no-store",
          signal: request.signal,
        })
        if (!response.ok) throw new Error("Address check failed.")
        const data = (await response.json()) as { available: boolean }
        if (!request.signal.aborted) {
          setChecked({ key: url, result: data.available === true ? "available" : data.available === false ? "taken" : "unknown" })
        }
      } catch {
        if (!request.signal.aborted) setChecked({ key: url, result: "unknown" })
      }
    }, 350)
    return () => {
      window.clearTimeout(timer)
      request.abort()
    }
  }, [active, url, valid])

  if (!slug) return "idle"
  if (!valid) return "invalid"
  if (!active) return "idle"
  return checked?.key === url ? checked.result : "checking"
}

const statusMessage = {
  idle: "",
  invalid: "Enter a valid address.",
  checking: "Checking availability…",
  available: "Address available.",
  taken: "This address is already in use.",
  unknown: "Availability couldn’t be checked. It will be verified when you save.",
}

export const NoteAddressField = ({
  id,
  title,
  value,
  onChange,
  prefix,
  status,
  label = "Address",
  placeholder = "note-address",
  suggestionLabel = "Use note title",
}: {
  id: string
  title: string
  value: string
  onChange: (value: string) => void
  prefix: string
  status: keyof typeof statusMessage
  label?: string
  placeholder?: string
  suggestionLabel?: string
}) => {
  const origin = useAuthorOrigin()
  const fullPrefix = `${origin}${prefix}`
  const invalid = status === "taken" || status === "invalid"
  const icon = status === "checking" ? Loading03Icon
    : status === "available" ? Tick02Icon : invalid ? Cancel01Icon : null
  return (
    <div className="grid min-w-0 gap-1.5">
      <Label htmlFor={id}>{label}</Label>
      <InputGroup className="h-10 overflow-hidden rounded-xl bg-background">
        <InputGroupAddon
          title={fullPrefix}
          className={`h-full max-w-[57%] min-w-0 shrink-0 justify-start border-e bg-muted/50 px-2.5 text-xs font-normal sm:px-3 sm:text-sm${invalid ? " border-destructive" : ""}`}
        >
          <span className="truncate" dir="ltr">{fullPrefix}</span>
        </InputGroupAddon>
        <InputGroupInput
          id={id}
          value={value}
          className="h-full min-w-0 px-3!"
          dir="ltr"
          placeholder={placeholder}
          maxLength={80}
          autoCapitalize="none"
          autoComplete="off"
          spellCheck={false}
          aria-invalid={invalid || undefined}
          aria-describedby={`${id}-help ${id}-status`}
          onBlur={() => {
            const normalized = normalizeAddress(value)
            if (normalized !== value) onChange(normalized)
          }}
          onChange={(event) => onChange(event.target.value)}
        />
        {icon ? (
          <InputGroupAddon align="inline-end" className="text-foreground">
            <HugeiconsIcon icon={icon} className={status === "checking" ? "motion-safe:animate-spin" : undefined} aria-hidden="true" />
          </InputGroupAddon>
        ) : null}
      </InputGroup>
      <p className="text-xs leading-relaxed text-muted-foreground" id={`${id}-help`}>
        Letters, numbers, hyphens, and underscores.{" "}
        <button type="button" className="underline underline-offset-3 hover:text-foreground disabled:opacity-50" onClick={() => onChange(suggestedNoteSlug(title))}>
          {suggestionLabel}
        </button>
      </p>
      <p id={`${id}-status`} aria-live="polite" className={invalid ? "text-xs text-destructive" : status === "unknown" ? "text-xs text-muted-foreground" : "sr-only"}>
        {statusMessage[status]}
      </p>
    </div>
  )
}
