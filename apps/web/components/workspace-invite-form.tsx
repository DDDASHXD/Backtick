"use client"

import * as React from "react"

import { CopyInviteButton } from "@/components/copy-invite-button"
import { SettingsGroup } from "@/components/settings-layout"
import { Button } from "@/components/ui/button"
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
} from "@/components/workspace-invite-recipient"
import { inviteToWorkspace } from "@/lib/server/mutations"
import { isEmail, normalizeEmail } from "@/lib/slug"

type InviteRole = "member" | "admin"
type Feedback = { message: string; error?: boolean; link?: string | null }

const inviteRoles: { value: InviteRole; label: string }[] = [
  { value: "member", label: "Member" },
  { value: "admin", label: "Admin" },
]
export const WorkspaceInviteForm = ({
  slug,
  members,
}: {
  slug: string
  members: readonly { email: string }[]
}) => {
  const fieldId = React.useId()
  const [recipient, setRecipient] = React.useState(emptyInviteRecipient)
  const [open, setOpen] = React.useState(false)
  const [role, setRole] = React.useState<InviteRole>("member")
  const [feedback, setFeedback] = React.useState<Feedback | null>(null)
  const [pending, startInvite] = React.useTransition()

  const email = normalizeEmail(recipient.text)
  const validEmail = isEmail(email)
  const alreadyMember = validEmail && members.some((member) => member.email === email)

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault()
        if (!validEmail || alreadyMember || pending) return
        setFeedback(null)
        setOpen(false)
        startInvite(async () => {
          try {
            const result = await inviteToWorkspace(slug, email, role, recipient.person?.id)
            if (!result.ok) {
              setFeedback({ message: result.error, error: true })
              return
            }
            setFeedback({
              message: result.inApp
                ? "Invitation sent to the recipient’s notifications."
                : result.emailed
                  ? "Invitation emailed."
                  : "Invitation created. Copy the link to share it.",
              link: result.link,
            })
            setRecipient(emptyInviteRecipient)
          } catch {
            setFeedback({
              message: "Could not send the invite. Try again.",
              error: true,
            })
          }
        })
      }}
    >
      <SettingsGroup
        title="Invite people"
        description="Send an invite through notifications, or enter an email to invite by link."
        descriptionId={`${fieldId}-hint`}
      >
        <div className="grid items-end gap-3 @3xl/settings:grid-cols-[minmax(0,1fr)_7rem_auto]">
          <div className="grid min-w-0 gap-2">
            <Label htmlFor={`${fieldId}-recipient`}>Recipient</Label>
            <WorkspaceInviteRecipient
              id={`${fieldId}-recipient`}
              descriptionId={`${fieldId}-hint`}
              slug={slug}
              value={recipient}
              open={open}
              disabled={pending}
              alreadyMember={alreadyMember}
              onOpenChange={setOpen}
              onChange={(next) => {
                setRecipient(next)
                setFeedback(null)
              }}
            />
          </div>
          <div className="grid gap-2">
            <Label htmlFor={`${fieldId}-role`}>Role</Label>
            <Select<InviteRole>
              items={inviteRoles}
              value={role}
              disabled={pending}
              onValueChange={(value) => {
                if (value) setRole(value)
              }}
            >
              <SelectTrigger id={`${fieldId}-role`} className="w-full">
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
          </div>
          <Button
            type="submit"
            size="lg"
            className="h-10 justify-self-start"
            disabled={!validEmail || alreadyMember || pending}
          >
            {pending ? "Inviting..." : "Invite"}
          </Button>
        </div>
        {alreadyMember && !open ? (
          <p role="status" className="mt-3 text-sm text-muted-foreground">
            This email is already a workspace member.
          </p>
        ) : null}
        {feedback ? (
          <div
            className={
              feedback.error
                ? "mt-3 text-sm text-destructive"
                : "mt-3 flex items-center justify-between gap-3 text-sm"
            }
          >
            <p role={feedback.error ? "alert" : "status"}>{feedback.message}</p>
            {feedback.link ? <CopyInviteButton link={feedback.link} /> : null}
          </div>
        ) : null}
      </SettingsGroup>
    </form>
  )
}
