"use client"

import { toast } from "sonner"

import { changeWorkspaceRole, removeWorkspaceMember } from "@/lib/server/mutations"
import type { InviteRecord, WorkspaceRole } from "@/lib/types"
import { ActionContextMenu, copyAction, type MenuAction } from "@/components/action-context-menu"
import { PendingInvites } from "@/components/pending-invites"
import { SettingsPage, SettingsRow } from "@/components/settings-layout"
import { Button } from "@/components/ui/button"
import { WorkspaceInviteForm } from "@/components/workspace-invite-form"

type Member = { id: string; name: string; email: string; role: WorkspaceRole }

export const MembersPanel = ({
  slug,
  name,
  role,
  members,
  invites,
}: {
  slug: string
  name: string
  role: WorkspaceRole
  members: Member[]
  invites: InviteRecord[]
}) => {
  const canManage = role === "owner" || role === "admin"
  const updateMember = async (update: Promise<{ ok: boolean; error?: string }>) => {
    try {
      const result = await update
      if (result.ok) window.location.reload()
      else toast.error(result.error ?? "Could not update the member.")
    } catch {
      toast.error("Could not update the member.")
    }
  }

  return (
    <SettingsPage title="Members" description={`Manage who has access to ${name}.`}>
      <SettingsRow
        title="Workspace members"
        description={`${members.length} ${members.length === 1 ? "person has" : "people have"} access to this workspace.`}
      >
        <ul className="divide-y divide-border/75">
          {members.map((member) => {
            const canChangeRole = role === "owner" && member.role !== "owner"
            const canRemove = canManage && member.role !== "owner"
            const changeRole = (next: "member" | "admin") =>
              void updateMember(changeWorkspaceRole(slug, member.id, next))
            const remove = () => void updateMember(removeWorkspaceMember(slug, member.id))
            const menu: MenuAction[] = [copyAction("Copy email address", () => member.email)]
            if (canChangeRole) {
              const next = member.role === "admin" ? "member" : "admin"
              menu.push({ label: `Make ${next}`, onSelect: () => changeRole(next) })
            }
            if (canRemove) {
              menu.push({
                label: "Remove from workspace",
                onSelect: remove,
                destructive: true,
                separatorBefore: true,
              })
            }
            return (
              <li
                key={member.id}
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
                  <p className="font-medium">{member.name}</p>
                  <p className="truncate text-sm text-muted-foreground">{member.email}</p>
                </ActionContextMenu>
                <div className="flex shrink-0 items-center gap-2">
                  {canChangeRole ? (
                    <select
                      aria-label={`Role for ${member.name}`}
                      data-slot="native-select"
                      className="rounded-lg border px-2.5 text-sm"
                      value={member.role}
                      onChange={(event) => changeRole(event.target.value === "admin" ? "admin" : "member")}
                    >
                      <option value="admin">Admin</option>
                      <option value="member">Member</option>
                    </select>
                  ) : (
                    <span className="text-sm text-muted-foreground capitalize">{member.role}</span>
                  )}
                  {canRemove ? (
                    <Button variant="ghost" size="sm" onClick={remove}>
                      Remove
                    </Button>
                  ) : null}
                </div>
              </li>
            )
          })}
        </ul>
      </SettingsRow>
      {canManage ? <WorkspaceInviteForm key={slug} slug={slug} members={members} /> : null}
      {canManage ? <PendingInvites invites={invites} /> : null}
    </SettingsPage>
  )
}
