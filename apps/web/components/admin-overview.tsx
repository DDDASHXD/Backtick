"use client"

import * as React from "react"
import { toast } from "sonner"

import {
  SettingsGroup,
  SettingsPage,
  SettingsSwitch,
} from "@/components/settings-layout"
import { setRegistrationAllowed, setTelemetryAllowed } from "@/lib/server/mutations"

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
  telemetryAllowed,
  telemetryLocked,
}: {
  counts: AdminCounts
  registrationAllowed: boolean
  telemetryAllowed: boolean
  telemetryLocked: boolean
}) => {
  const [allowed, setAllowed] = React.useState(registrationAllowed)
  const [telemetry, setTelemetry] = React.useState(telemetryAllowed)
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
        description="Usage across your Backtick instance."
      >
        <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {cards.map(([label, count]) => (
            <div key={label}>
              <dt className="text-sm text-muted-foreground">{label}</dt>
              <dd className="text-xl font-semibold tabular-nums">{count}</dd>
            </div>
          ))}
        </dl>
      </SettingsGroup>
      <SettingsGroup title="Registration">
        <SettingsSwitch
          title="Allow public registration"
          description="Let people create accounts without an invitation."
          id="registration-allowed"
          checked={allowed}
          disabled={pending}
          onCheckedChange={(checked) => {
            const previous = allowed
            setAllowed(checked)
            startTransition(async () => {
              try {
                const result = await setRegistrationAllowed(checked)
                if (!result.ok) {
                  setAllowed(previous)
                  toast.error(result.error)
                  return
                }
              } catch {
                setAllowed(previous)
                toast.error(
                  "Could not save the registration setting. Try again."
                )
              }
            })
          }}
        />
      </SettingsGroup>
      <SettingsGroup title="Anonymous statistics">
        <SettingsSwitch
          title="Share anonymous instance statistics"
          description="Send a random instance ID and Backtick version so active installations can be counted. Notes, accounts, and URLs are never sent."
          id="telemetry-allowed"
          checked={telemetryLocked ? false : telemetry}
          disabled={pending || telemetryLocked}
          onCheckedChange={(checked) => {
            const previous = telemetry
            setTelemetry(checked)
            startTransition(async () => {
              try {
                const result = await setTelemetryAllowed(checked)
                if (!result.ok) {
                  setTelemetry(previous)
                  toast.error(result.error)
                  return
                }
              } catch {
                setTelemetry(previous)
                toast.error(
                  "Could not save the statistics setting. Try again."
                )
              }
            })
          }}
        />
      </SettingsGroup>
    </SettingsPage>
  )
}
