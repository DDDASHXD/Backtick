"use client"

import * as React from "react"
import { toast } from "sonner"

import { ActionContextMenu, copyAction } from "@/components/action-context-menu"
import { CopyInviteButton } from "@/components/copy-invite-button"
import { SettingsGroup } from "@/components/settings-layout"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { revokeInvite } from "@/lib/server/mutations"
import type { InviteRecord } from "@/lib/types"

const date = new Intl.DateTimeFormat("en", {
  dateStyle: "medium",
  timeZone: "UTC",
})

const PendingInviteRow = ({ invite }: { invite: InviteRecord }) => {
  const [revoking, startRevoke] = React.useTransition()
  const revoke = () =>
    startRevoke(async () => {
      try {
        const result = await revokeInvite(invite.id)
        if (!result.ok) toast.error(result.error)
      } catch {
        toast.error("Could not revoke the invitation. Try again.")
      }
    })

  return (
    <ActionContextMenu
      trigger={<li className="flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0" />}
      actions={[
        copyAction("Copy invite link", () => invite.link),
        {
          label: "Revoke invitation",
          destructive: true,
          separatorBefore: true,
          disabled: revoking,
          onSelect: revoke,
        },
      ]}
    >
      <div className="min-w-0">
        <p className="truncate text-sm font-medium">{invite.email}</p>
        <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
          <Badge variant="secondary">{invite.inApp ? "In-app" : "Email / link"}</Badge>
          <span className="capitalize">{invite.role}</span>
          <time dateTime={invite.expiresAt}>Expires {date.format(new Date(invite.expiresAt))}</time>
        </div>
      </div>
      <div className="flex shrink-0 items-center gap-1">
        <CopyInviteButton link={invite.link} />
        <Button
          variant="ghost"
          size="sm"
          disabled={revoking}
          aria-label={`Revoke invitation for ${invite.email}`}
          onClick={revoke}
        >
          {revoking ? "Revoking..." : "Revoke"}
        </Button>
      </div>
    </ActionContextMenu>
  )
}

export const PendingInvites = ({ invites }: { invites: InviteRecord[] }) => (
  <SettingsGroup
    title="Pending invitations"
    description={
      invites.length
        ? `${invites.length} ${invites.length === 1 ? "active invitation" : "active invitations"}.`
        : undefined
    }
  >
    {invites.length ? (
      <ul className="divide-y divide-border/75">
        {invites.map((invite) => (
          <PendingInviteRow key={invite.id} invite={invite} />
        ))}
      </ul>
    ) : (
      <p className="text-sm text-muted-foreground">No pending invitations.</p>
    )}
  </SettingsGroup>
)
