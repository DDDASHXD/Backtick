"use client"

import { useState, useTransition } from "react"
import { useExperimentals } from "@/components/experimentals"
import { SettingsGroup, SettingsPage, SettingsSwitch } from "@/components/settings-layout"
import type { Experimentals } from "@/lib/experimentals"
import { setExperimental } from "@/lib/server/experimental-actions"

const features = [
  {
    key: "todos",
    title: "To-do cards",
    description: "Turn - [{} ] Task into an editable card with workspace assignees and scheduled reminders. Turning this off pauses reminders.",
  },
  {
    key: "github",
    title: "GitHub integration",
    description: "Show GitHub in admin settings and allow users to sync notes and folders with GitHub repositories.",
  },
  {
    key: "workspaceBanner",
    title: "Workspace banners",
    description: "Show banners on workspace home pages and let workspace admins manage them in settings. Turning this off keeps uploaded images.",
  },
] as const

export default function ExperimentalsPage() {
  const settings = useExperimentals()
  const [pending, startTransition] = useTransition()
  const [error, setError] = useState<string | null>(null)

  function update(feature: keyof Experimentals, enabled: boolean) {
    setError(null)
    startTransition(async () => {
      try {
        setError(await setExperimental(feature, enabled))
      } catch {
        setError("Could not save this setting. Try again.")
      }
    })
  }

  return (
    <SettingsPage title="Experimentals" description="These settings apply to all workspaces on this instance.">
      <SettingsGroup title="Experimental features">
        {features.map(({ key, title, description }) => (
          <SettingsSwitch
            key={key}
            title={title}
            description={description}
            checked={settings[key]}
            disabled={pending}
            onCheckedChange={(enabled) => update(key, enabled)}
          />
        ))}
      </SettingsGroup>
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
    </SettingsPage>
  )
}
