"use client"

import * as React from "react"
import { toast } from "sonner"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import {
  emptyInviteRecipient,
  WorkspaceInviteRecipient,
  type InviteRecipient,
} from "@/components/workspace-invite-recipient"
import {
  maxWorkspaceInvites,
  suggestWorkspaceSlug,
  type WorkspaceInviteDraft,
  type WorkspaceSetup,
} from "@/lib/workspace-setup"

type InviteRow = { key: number; role: WorkspaceInviteDraft["role"]; recipient: InviteRecipient }
const inviteRoles: { value: WorkspaceInviteDraft["role"]; label: string }[] = [
  { value: "member", label: "Member" },
  { value: "admin", label: "Admin" },
]

export type WorkspaceSetupDraft = Omit<WorkspaceSetup, "invites"> & {
  invites: InviteRow[]
}
export const initialWorkspaceSetup: WorkspaceSetupDraft = {
  name: "",
  slug: "",
  invites: [],
}

export const workspaceSetupInput = ({
  name,
  slug,
  invites,
}: WorkspaceSetupDraft): WorkspaceSetup => ({
  name,
  slug,
  invites: invites
    .filter(({ recipient }) => recipient.text.trim())
    .map(({ recipient, role }) => ({
      email: recipient.text,
      role,
      ...(recipient.person ? { selectedUserId: recipient.person.id } : {}),
    })),
})

export const notifyWorkspaceInvites = (feedback?: {
  failed: { email: string; error: string }[]
  linkOnly: number
}) => {
  if (!feedback) return
  for (const { email, error } of feedback.failed)
    toast.error(`Could not invite ${email}`, { description: error })
  if (feedback.linkOnly) {
    toast(
      `${feedback.linkOnly} ${feedback.linkOnly === 1 ? "invite needs" : "invites need"} a link shared manually.`,
      {
        description: "Copy the links from Pending invitations on the Members page.",
      },
    )
  }
}

export const WorkspaceSetupFields = ({
  value,
  onChange,
  disabled,
}: {
  value: WorkspaceSetupDraft
  onChange: React.Dispatch<React.SetStateAction<WorkspaceSetupDraft>>
  disabled: boolean
}) => {
  const id = React.useId()
  const updateInvite = (key: number, update: (invite: InviteRow) => InviteRow) =>
    onChange((previous) => ({
      ...previous,
      invites: previous.invites.map((invite) => (invite.key === key ? update(invite) : invite)),
    }))

  return (
    <fieldset disabled={disabled} className="grid min-w-0 gap-4">
      <div className="grid gap-2">
        <Label htmlFor={`${id}-name`}>Workspace name</Label>
        <Input
          id={`${id}-name`}
          value={value.name}
          onChange={(event) => {
            const name = event.target.value
            onChange((previous) => ({ ...previous, name }))
          }}
          placeholder="e.g. Product team"
          required
          maxLength={80}
        />
      </div>
      <div className="grid gap-2">
        <Label htmlFor={`${id}-address`}>Workspace address</Label>
        <div className="flex items-center gap-2">
          <span className="font-mono text-muted-foreground" aria-hidden="true">
            /w/
          </span>
          <Input
            id={`${id}-address`}
            value={value.slug}
            onChange={(event) => {
              const slug = event.target.value
              onChange((previous) => ({ ...previous, slug }))
            }}
            placeholder={value.name.trim() ? suggestWorkspaceSlug(value.name) : "product-team"}
            pattern="[a-z0-9]+(-[a-z0-9]+)*"
            title="Lowercase letters, numbers, and single hyphens"
            maxLength={60}
            autoCapitalize="none"
            autoComplete="off"
            spellCheck={false}
            aria-describedby={`${id}-address-hint`}
          />
        </div>
        <p id={`${id}-address-hint`} className="text-xs text-muted-foreground">
          Leave blank to generate an available address from the name.
        </p>
      </div>
      <div className="grid gap-2 border-t pt-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="font-medium">
            Invite members <span className="font-normal text-muted-foreground">(optional)</span>
          </p>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={value.invites.length >= maxWorkspaceInvites}
            onClick={() =>
              onChange((previous) => ({
                ...previous,
                invites: [
                  ...previous.invites,
                  {
                    key: (previous.invites.at(-1)?.key ?? 0) + 1,
                    recipient: emptyInviteRecipient,
                    role: "member",
                  },
                ],
              }))
            }
          >
            Add invite
          </Button>
        </div>
        <p id={`${id}-invite-hint`} className="text-xs text-muted-foreground">
          Search for existing users or enter an email to invite by link. Invitations are sent after
          the workspace is created.
        </p>
        {value.invites.map((invite, index) => (
          <div
            className="grid grid-cols-[minmax(0,1fr)_auto] items-end gap-2 sm:grid-cols-[minmax(0,1fr)_7rem_auto]"
            key={invite.key}
          >
            <div className="col-span-2 min-w-0 sm:col-span-1">
              <WorkspaceInviteRecipient
                id={`${id}-invite-${invite.key}`}
                label={`Recipient for invite ${index + 1}`}
                descriptionId={`${id}-invite-hint`}
                slug={null}
                value={invite.recipient}
                disabled={disabled}
                onChange={(next) =>
                  updateInvite(invite.key, (current) => ({
                    ...current,
                    recipient: typeof next === "function" ? next(current.recipient) : next,
                  }))
                }
              />
            </div>
            <Select<WorkspaceInviteDraft["role"]>
              items={inviteRoles}
              value={invite.role}
              disabled={disabled}
              onValueChange={(role) => {
                if (role) updateInvite(invite.key, (current) => ({ ...current, role }))
              }}
            >
              <SelectTrigger className="w-full" aria-label={`Role for invite ${index + 1}`}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent alignItemWithTrigger={false}>
                {inviteRoles.map(({ value, label }) => (
                  <SelectItem key={value} value={value}>
                    {label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              aria-label={`Remove invite ${index + 1}`}
              onClick={() =>
                onChange((previous) => ({
                  ...previous,
                  invites: previous.invites.filter(({ key }) => key !== invite.key),
                }))
              }
            >
              Remove
            </Button>
          </div>
        ))}
      </div>
    </fieldset>
  )
}
