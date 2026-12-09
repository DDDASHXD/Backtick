"use client"

import * as React from "react"

import { IdentityImageSettings } from "@/components/identity-image-settings"
import { saveAccount } from "@/lib/server/mutations"
import {
  SettingsGroup,
  SettingsPage,
  SettingsRow,
} from "@/components/settings-layout"
import { useRouter } from "next/navigation"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"

export const AccountForm = ({
  id,
  name,
  email,
  avatarUrl,
  uploadsEnabled,
  imageUploadLimitMb,
}: {
  id: string
  name: string
  email: string
  avatarUrl?: string
  uploadsEnabled: boolean
  imageUploadLimitMb: number
}) => {
  const router = useRouter()
  const [error, setError] = React.useState<string | null>(null)
  const [saved, setSaved] = React.useState(false)
  const [pending, setPending] = React.useState(false)

  return (
    <SettingsPage
      title="Account"
      description="Manage your profile and password."
    >
      <IdentityImageSettings name={name} kind="account" ownerId={id} imageUrl={avatarUrl}
        uploadsEnabled={uploadsEnabled} imageUploadLimitMb={imageUploadLimitMb} />
      <form
        onSubmit={(event) => {
          event.preventDefault()
          const form = event.currentTarget
          setPending(true)
          setSaved(false)
          setError(null)
          void saveAccount(new FormData(form))
            .then((result) => {
              if (!result.ok) {
                setError(result.error)
                return
              }
              for (const input of form.querySelectorAll<HTMLInputElement>(
                'input[type="password"]'
              )) {
                input.value = ""
              }
              setSaved(true)
              router.refresh()
            })
            .catch(() =>
              setError("Could not save your account settings. Try again.")
            )
            .finally(() => setPending(false))
        }}
        className="space-y-5"
      >
        <SettingsGroup
          title="Profile"
          description="Your identity across workspaces."
        >
          <SettingsRow
            title="Name"
            htmlFor="name"
            description="Your display name across workspaces."
          >
            <Input
              id="name"
              name="name"
              defaultValue={name}
              autoComplete="name"
              required
              maxLength={80}
            />
          </SettingsRow>
          <SettingsRow
            title="Email"
            htmlFor="email"
            description="The address you use to sign in."
          >
            <Input id="email" type="email" value={email} readOnly />
          </SettingsRow>
        </SettingsGroup>
        <SettingsGroup
          title="Password"
          description="Leave both fields blank to keep your current password."
        >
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
              <Input
                id="nextPassword"
                name="nextPassword"
                type="password"
                autoComplete="new-password"
              />
            </div>
          </div>
        </SettingsGroup>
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
