"use client"

import { useRouter } from "next/navigation"
import * as React from "react"

import {
  createInstanceInvite,
  createManagedUser,
  setUserDisabled,
  setUserRole,
} from "@/lib/server/mutations"
import type { AppRole, InviteRecord } from "@/lib/types"
import {
  ActionContextMenu,
  copyAction,
  type MenuAction,
} from "@/components/action-context-menu"
import { PendingInvites } from "@/components/pending-invites"
import { SettingsGroup, SettingsPage } from "@/components/settings-layout"
import { SettingsRoleSelect } from "@/components/settings-role-select"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"

type Person = {
  id: string
  name: string
  email: string
  role: AppRole
  disabled: boolean
}

export const AdminPanel = ({
  people,
  invites,
  currentUserId,
}: {
  people: Person[]
  invites: InviteRecord[]
  currentUserId: string
}) => {
  const router = useRouter()
  const [feedback, setFeedback] = React.useState<{
    message: string
    error?: boolean
  }>()
  const [pending, startTransition] = React.useTransition()
  const updateUser = async (
    update: () => Promise<{ ok: boolean; error?: string }>
  ) => {
    setFeedback(undefined)
    try {
      const result = await update()
      if (result.ok) router.refresh()
      else
        setFeedback({
          message: result.error ?? "Could not update the user.",
          error: true,
        })
    } catch {
      setFeedback({ message: "Could not update the user.", error: true })
    }
  }

  return (
    <SettingsPage
      title="Users"
      description="Manage accounts and invitations for this instance."
    >
      {feedback ? (
        <p
          role={feedback.error ? "alert" : "status"}
          className={
            feedback.error
              ? "text-sm text-destructive"
              : "text-sm text-muted-foreground"
          }
        >
          {feedback.message}
        </p>
      ) : null}
      <form
        onSubmit={(event) => {
          event.preventDefault()
          const form = event.currentTarget
          const data = new FormData(form)
          setFeedback(undefined)
          startTransition(async () => {
            try {
              const result = await createManagedUser(data)
              if (!result.ok) {
                setFeedback({ message: result.error, error: true })
                return
              }
              form.reset()
              setFeedback({ message: "User created." })
              router.refresh()
            } catch {
              setFeedback({
                message: "Could not create the user. Try again.",
                error: true,
              })
            }
          })
        }}
      >
        <SettingsGroup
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
              <SettingsRoleSelect
                id="admin-create-role"
                name="role"
                className="w-full"
              />
            </div>
          </div>
          <Button type="submit" size="lg" className="mt-3" disabled={pending}>
            Create user
          </Button>
        </SettingsGroup>
      </form>
      <form
        onSubmit={(event) => {
          event.preventDefault()
          const form = event.currentTarget
          const data = new FormData(form)
          setFeedback(undefined)
          startTransition(async () => {
            try {
              const result = await createInstanceInvite(data)
              if (!result.ok) {
                setFeedback({ message: result.error, error: true })
                return
              }
              form.reset()
              setFeedback({
                message: result.inApp
                  ? "Invitation sent to the recipient’s notifications."
                  : result.emailed
                    ? "Invitation emailed."
                    : "Invitation created. Copy the link from Pending invitations.",
              })
              router.refresh()
            } catch {
              setFeedback({
                message: "Could not create the invitation. Try again.",
                error: true,
              })
            }
          })
        }}
      >
        <SettingsGroup
          title="Invite someone"
          description="Create an invitation so the recipient can set up their own account."
        >
          <div className="grid gap-3 @2xl/settings:grid-cols-[minmax(0,1fr)_8rem]">
            <div className="grid min-w-0 gap-2">
              <Label htmlFor="admin-invite-email">Email</Label>
              <Input
                id="admin-invite-email"
                name="email"
                type="email"
                required
              />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="admin-invite-role">Role</Label>
              <SettingsRoleSelect
                id="admin-invite-role"
                name="role"
                className="w-full"
              />
            </div>
          </div>
          <Button
            type="submit"
            variant="outline"
            size="lg"
            className="mt-3"
            disabled={pending}
          >
            Create invite
          </Button>
        </SettingsGroup>
      </form>
      <PendingInvites invites={invites} />
      <SettingsGroup
        title="User directory"
        description="Change instance roles or disable accounts."
      >
        <ul className="divide-y divide-border/75">
          {people.map((person) => {
            const canManage = person.id !== currentUserId
            const updateRole = (role: AppRole) =>
              void updateUser(() => setUserRole(person.id, role))
            const toggleDisabled = () =>
              void updateUser(() =>
                setUserDisabled(person.id, !person.disabled)
              )
            const menu: MenuAction[] = [
              copyAction("Copy email address", () => person.email),
            ]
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
                  <p className="truncate text-sm text-muted-foreground">
                    {person.email}
                  </p>
                </ActionContextMenu>
                <div className="flex items-center gap-2">
                  <SettingsRoleSelect
                    label={`Role for ${person.name}`}
                    value={person.role}
                    disabled={!canManage}
                    onValueChange={(role) => {
                      if (role && role !== person.role) updateRole(role)
                    }}
                  />
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={!canManage}
                    onClick={toggleDisabled}
                  >
                    {person.disabled ? "Enable" : "Disable"}
                  </Button>
                </div>
              </li>
            )
          })}
        </ul>
      </SettingsGroup>
    </SettingsPage>
  )
}
