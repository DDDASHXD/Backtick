"use client"

import * as React from "react"

import { saveAccount } from "@/lib/server/mutations"
import { SettingsPage, SettingsRow } from "@/components/settings-layout"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"

export const AccountForm = ({ name, email }: { name: string; email: string }) => {
  const [error, setError] = React.useState<string | null>(null)
  const [saved, setSaved] = React.useState(false)
  const [pending, setPending] = React.useState(false)

  return (
    <SettingsPage title="Account" description="Manage your profile and password.">
      <form
        onSubmit={(event) => {
          event.preventDefault()
          setPending(true)
          setSaved(false)
          void saveAccount(new FormData(event.currentTarget)).then((result) => {
            setPending(false)
            if (!result.ok) {
              setError(result.error)
              return
            }
            setError(null)
            setSaved(true)
          })
        }}
      >
        <SettingsRow title="Name" htmlFor="name" description="Your display name across workspaces.">
          <Input id="name" name="name" defaultValue={name} autoComplete="name" />
        </SettingsRow>
        <SettingsRow title="Email" htmlFor="email" description="The address you use to sign in.">
          <Input id="email" value={email} disabled />
        </SettingsRow>
        <SettingsRow title="Password" description="Leave both fields blank to keep your current password.">
          <div className="grid gap-3">
            <div className="grid gap-2">
              <Label htmlFor="currentPassword">Current password</Label>
              <Input
                id="currentPassword"
                name="currentPassword"
                type="password"
                autoComplete="current-password"
              />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="nextPassword">New password</Label>
              <Input id="nextPassword" name="nextPassword" type="password" autoComplete="new-password" />
            </div>
          </div>
        </SettingsRow>
        <div className="flex flex-wrap items-center justify-end gap-3 pt-5">
          {error ? (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          ) : null}
          {saved ? (
            <p role="status" className="text-sm text-muted-foreground">
              Saved.
            </p>
          ) : null}
          <Button type="submit" size="lg" disabled={pending}>
            {pending ? "Saving..." : "Save changes"}
          </Button>
        </div>
      </form>
    </SettingsPage>
  )
}
