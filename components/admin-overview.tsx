"use client"

import * as React from "react"

import {
  SettingsGroup,
  SettingsPage,
  SettingsRow,
} from "@/components/settings-layout"
import { Button } from "@/components/ui/button"
import { Switch } from "@/components/ui/switch"
import { setRegistrationAllowed } from "@/lib/server/mutations"

export type AdminCounts = {
  users: number
  workspaces: number
  notes: number
  published: number
  sites: number
  comments: number
}

export const AdminOverview = ({
  counts,
  registrationAllowed,
}: {
  counts: AdminCounts
  registrationAllowed: boolean
}) => {
  const [draft, setDraft] = React.useState(registrationAllowed)
  const [feedback, setFeedback] = React.useState<{
    message: string
    error?: boolean
  }>()
  const [pending, startTransition] = React.useTransition()
  const cards = [
    ["Users", counts.users],
    ["Workspaces", counts.workspaces],
    ["Notes", counts.notes],
    ["Published pages", counts.published],
    ["Sites", counts.sites],
    ["Comments", counts.comments],
  ] as const

  return (
    <SettingsPage
      title="Overview"
      description="Monitor this instance and control public registration."
    >
      <SettingsGroup
        title="Activity"
        description="Usage across your WhackMD instance."
      >
        <dl className="grid grid-cols-2 gap-4 sm:grid-cols-3">
          {cards.map(([label, count]) => (
            <div key={label}>
              <dt className="text-sm text-muted-foreground">{label}</dt>
              <dd className="text-xl font-semibold tabular-nums">{count}</dd>
            </div>
          ))}
        </dl>
      </SettingsGroup>
      <SettingsGroup title="Registration">
        <form
          onSubmit={(event) => {
            event.preventDefault()
            if (pending) return
            startTransition(async () => {
              try {
                const result = await setRegistrationAllowed(draft)
                setFeedback(
                  result.ok
                    ? { message: "Registration setting saved." }
                    : { message: result.error, error: true }
                )
              } catch {
                setFeedback({
                  message:
                    "Could not save the registration setting. Try again.",
                  error: true,
                })
              }
            })
          }}
        >
          <SettingsRow
            title="Allow public registration"
            htmlFor="registration-allowed"
            description="Let people create accounts without an invitation."
            descriptionId="registration-description"
          >
            <div className="flex flex-wrap items-center gap-3">
              <Switch
                id="registration-allowed"
                aria-describedby="registration-description"
                checked={draft}
                disabled={pending}
                onCheckedChange={(checked) => {
                  setDraft(checked)
                  setFeedback(undefined)
                }}
              />
              <Button
                type="submit"
                variant="outline"
                className="ml-auto"
                disabled={pending}
              >
                {pending ? "Saving..." : "Save settings"}
              </Button>
            </div>
            {feedback ? (
              <p
                role={feedback.error ? "alert" : "status"}
                className="mt-2 text-sm"
              >
                {feedback.message}
              </p>
            ) : null}
          </SettingsRow>
        </form>
      </SettingsGroup>
    </SettingsPage>
  )
}
