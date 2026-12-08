"use client"

import * as React from "react"

import {
  createInstanceInvite,
  createManagedUser,
  setRegistrationAllowed,
  setUserDisabled,
  setUserRole,
} from "@/lib/server/mutations"
import type { AppRole, InviteRecord } from "@/lib/types"
import { ActionContextMenu, copyAction, type MenuAction } from "@/components/action-context-menu"
import { PendingInvites } from "@/components/pending-invites"
import { SettingsPage, SettingsRow } from "@/components/settings-layout"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Switch } from "@/components/ui/switch"

type Person = {
  id: string
  name: string
  email: string
  role: AppRole
  disabled: boolean
  createdAt: string
}

export const AdminPanel = ({
  counts,
  people,
  invites,
  currentUserId,
  registrationAllowed,
}: {
  counts: {
    users: number
    workspaces: number
    notes: number
    published: number
    sites: number
    comments: number
  }
  people: Person[]
  invites: InviteRecord[]
  currentUserId: string
  registrationAllowed: boolean
}) => {
  const [message, setMessage] = React.useState<string | null>(null)
  const [registrationDraft, setRegistrationDraft] = React.useState(registrationAllowed)
  const [registrationMessage, setRegistrationMessage] = React.useState<string | null>(null)
  const [savingRegistration, startSavingRegistration] = React.useTransition()
  const cards = [
    ["Users", counts.users],
    ["Workspaces", counts.workspaces],
    ["Notes", counts.notes],
    ["Published pages", counts.published],
    ["Sites", counts.sites],
    ["Comments", counts.comments],
  ] as const
  const updateUser = async (update: Promise<{ ok: boolean; error?: string }>) => {
    try {
      const result = await update
      if (result.ok) window.location.reload()
      else setMessage(result.error ?? "Could not update the user.")
    } catch {
      setMessage("Could not update the user.")
    }
  }

  return (
    <SettingsPage title="Admin" description="Manage registration, invitations, and user accounts.">
      <SettingsRow title="Overview" description="Activity across this instance.">
        <dl className="grid grid-cols-2 gap-4 sm:grid-cols-3">
          {cards.map(([label, value]) => (
            <div key={label}>
              <dt className="text-sm text-muted-foreground">{label}</dt>
              <dd className="text-xl font-semibold tabular-nums">{value}</dd>
            </div>
          ))}
        </dl>
      </SettingsRow>
      <form
        onSubmit={(event) => {
          event.preventDefault()
          if (savingRegistration) return
          setRegistrationMessage(null)
          startSavingRegistration(async () => {
            try {
              const result = await setRegistrationAllowed(registrationDraft)
              setRegistrationMessage(result.ok ? "Registration setting saved." : result.error)
            } catch {
              setRegistrationMessage("Could not save the registration setting. Try again.")
            }
          })
        }}
      >
        <SettingsRow
          title="Registration allowed"
          htmlFor="registration-allowed"
          description="Let people create accounts without an invitation."
          descriptionId="registration-description"
        >
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
            <Switch
              id="registration-allowed"
              aria-describedby="registration-description"
              checked={registrationDraft}
              disabled={savingRegistration}
              onCheckedChange={(checked) => {
                setRegistrationDraft(checked)
                setRegistrationMessage(null)
              }}
            />
            <span aria-hidden="true" className="text-sm text-muted-foreground">
              {registrationDraft ? "Enabled" : "Disabled"}
            </span>
            <Button type="submit" variant="outline" className="ml-auto" disabled={savingRegistration}>
              {savingRegistration ? "Saving..." : "Save settings"}
            </Button>
          </div>
          {registrationMessage ? (
            <p role="status" className="mt-2 text-sm text-muted-foreground">
              {registrationMessage}
            </p>
          ) : null}
        </SettingsRow>
      </form>
      <form
        onSubmit={(event) => {
          event.preventDefault()
          const form = event.currentTarget
          void createManagedUser(new FormData(form)).then((result) => {
            if (!result.ok) {
              setMessage(result.error)
              return
            }
            window.location.reload()
          })
        }}
      >
        <SettingsRow
          title="Create user"
          description="Create an account directly with a password and an instance role."
        >
          <div className="grid gap-3 @2xl/settings:grid-cols-2">
            <div className="grid gap-2">
              <Label htmlFor="admin-name">Name</Label>
              <Input id="admin-name" name="name" required />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="admin-email">Email</Label>
              <Input id="admin-email" name="email" type="email" required />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="admin-password">Password</Label>
              <Input
                id="admin-password"
                name="password"
                type="password"
                autoComplete="new-password"
                required
              />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="admin-create-role">Role</Label>
              <select
                id="admin-create-role"
                name="role"
                data-slot="native-select"
                className="w-full rounded-lg border px-2.5 text-sm"
              >
                <option value="member">Member</option>
                <option value="admin">Admin</option>
              </select>
            </div>
          </div>
          <Button type="submit" size="lg" className="mt-3">
            Create user
          </Button>
        </SettingsRow>
      </form>
      <form
        onSubmit={(event) => {
          event.preventDefault()
          const form = event.currentTarget
          void createInstanceInvite(new FormData(form)).then((result) => {
            if (!result.ok) {
              setMessage(result.error)
              return
            }
            form.reset()
            setMessage(
              result.inApp
                ? "Invitation sent to the recipient’s notifications."
                : result.emailed
                  ? "Invitation emailed."
                  : "Invitation created. Copy the link from Pending invitations."
            )
          })
        }}
      >
        <SettingsRow
          title="Invite someone"
          description="Create an invitation so the recipient can set up their own account."
        >
          <div className="grid gap-3 @2xl/settings:grid-cols-[minmax(0,1fr)_8rem]">
            <div className="grid min-w-0 gap-2">
              <Label htmlFor="admin-invite-email">Email</Label>
              <Input id="admin-invite-email" name="email" type="email" required />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="admin-invite-role">Role</Label>
              <select
                id="admin-invite-role"
                name="role"
                data-slot="native-select"
                className="w-full rounded-lg border px-2.5 text-sm"
              >
                <option value="member">Member</option>
                <option value="admin">Admin</option>
              </select>
            </div>
          </div>
          <Button type="submit" variant="outline" size="lg" className="mt-3">
            Create invite
          </Button>
        </SettingsRow>
      </form>
      {message ? (
        <p role="status" className="py-3 text-sm text-muted-foreground">
          {message}
        </p>
      ) : null}
      <PendingInvites invites={invites} />
      <SettingsRow title="Users" description="Change instance roles or disable accounts.">
        <ul className="divide-y divide-border/75">
          {people.map((person) => {
            const canManage = person.id !== currentUserId
            const updateRole = (role: AppRole) => void updateUser(setUserRole(person.id, role))
            const toggleDisabled = () => void updateUser(setUserDisabled(person.id, !person.disabled))
            const menu: MenuAction[] = [copyAction("Copy email address", () => person.email)]
            if (canManage) {
              const next = person.role === "admin" ? "member" : "admin"
              menu.push(
                { label: `Make ${next}`, onSelect: () => updateRole(next) },
                {
                  label: person.disabled ? "Enable account" : "Disable account",
                  destructive: !person.disabled,
                  separatorBefore: true,
                  onSelect: toggleDisabled,
                }
              )
            }
            return (
              <li
                key={person.id}
                className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 py-3 first:pt-0 last:pb-0"
              >
                <ActionContextMenu
                  trigger={
                    <div
                      tabIndex={0}
                      className="min-w-0 flex-auto rounded-sm text-sm focus-visible:outline-ring"
                    />
                  }
                  actions={menu}
                >
                  <p className="font-medium">{person.name}</p>
                  <p className="truncate text-sm text-muted-foreground">{person.email}</p>
                </ActionContextMenu>
                <div className="flex items-center gap-2">
                  <select
                    aria-label={`Role for ${person.name}`}
                    data-slot="native-select"
                    className="rounded-lg border px-2.5 text-sm"
                    value={person.role}
                    disabled={!canManage}
                    onChange={(event) => updateRole(event.target.value === "admin" ? "admin" : "member")}
                  >
                    <option value="member">Member</option>
                    <option value="admin">Admin</option>
                  </select>
                  <Button variant="outline" size="sm" disabled={!canManage} onClick={toggleDisabled}>
                    {person.disabled ? "Enable" : "Disable"}
                  </Button>
                </div>
              </li>
            )
          })}
        </ul>
      </SettingsRow>
    </SettingsPage>
  )
}
