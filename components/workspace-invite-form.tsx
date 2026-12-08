"use client"

import * as React from "react"

import { CopyInviteButton } from "@/components/copy-invite-button"
import { SettingsRow } from "@/components/settings-layout"
import { Avatar, AvatarFallback } from "@/components/ui/avatar"
import { Button } from "@/components/ui/button"
import {
  Combobox,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxInput,
  ComboboxItem,
  ComboboxList,
} from "@/components/ui/combobox"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { inviteToWorkspace, searchUsers } from "@/lib/server/mutations"
import { isEmail, normalizeEmail } from "@/lib/slug"

type PersonMatch = Awaited<ReturnType<typeof searchUsers>>[number]
type InviteRole = "member" | "admin"
type Lookup = { query: string; people: PersonMatch[] | null }
type Feedback = { message: string; error?: boolean; link?: string | null }

const inviteRoles: { value: InviteRole; label: string }[] = [
  { value: "member", label: "Member" },
  { value: "admin", label: "Admin" },
]
const noMatches: PersonMatch[] = []

const getInitials = (name: string) =>
  name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => Array.from(part)[0] ?? "")
    .join("")
    .toUpperCase()

export const WorkspaceInviteForm = ({
  slug,
  members,
}: {
  slug: string
  members: readonly { email: string }[]
}) => {
  const fieldId = React.useId()
  const anchor = React.useRef<HTMLDivElement>(null)
  const [recipient, setRecipient] = React.useState("")
  const [selected, setSelected] = React.useState<PersonMatch | null>(null)
  const [open, setOpen] = React.useState(false)
  const [lookup, setLookup] = React.useState<Lookup | null>(null)
  const [role, setRole] = React.useState<InviteRole>("member")
  const [feedback, setFeedback] = React.useState<Feedback | null>(null)
  const [pending, startInvite] = React.useTransition()

  const query = recipient.trim()
  const email = normalizeEmail(query)
  const validEmail = isEmail(email)
  const alreadyMember = validEmail && members.some((member) => member.email === email)
  const shouldSearch = open && !selected && !alreadyMember && query.length >= 2
  const currentLookup = shouldSearch && lookup?.query === query ? lookup : null
  const people = currentLookup?.people ?? noMatches

  React.useEffect(() => {
    if (!shouldSearch) return
    let active = true
    const timer = window.setTimeout(async () => {
      try {
        const people = await searchUsers(slug, query)
        if (active) setLookup({ query, people })
      } catch {
        if (active) setLookup({ query, people: null })
      }
    }, 200)
    return () => {
      active = false
      window.clearTimeout(timer)
    }
  }, [query, shouldSearch, slug])

  let emptyMessage = "Type at least 2 characters to search."
  if (alreadyMember) emptyMessage = "This person is already a workspace member."
  else if (selected) emptyMessage = "Recipient selected."
  else if (shouldSearch) {
    if (!currentLookup) emptyMessage = "Searching for people..."
    else if (currentLookup.people === null) {
      emptyMessage = "Search is unavailable. You can still invite by email."
    } else {
      emptyMessage = validEmail
        ? "No matching users. You can invite this email address."
        : "No matching users. Try another name or enter a full email address."
    }
  }

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault()
        if (!validEmail || alreadyMember || pending) return
        setFeedback(null)
        setOpen(false)
        startInvite(async () => {
          try {
            const result = await inviteToWorkspace(slug, email, role, selected?.id)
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
            setRecipient("")
            setSelected(null)
            setLookup(null)
          } catch {
            setFeedback({
              message: "Could not send the invite. Try again.",
              error: true,
            })
          }
        })
      }}
    >
      <SettingsRow
        title="Invite people"
        description="Send an invite through notifications, or enter an email to invite by link."
        descriptionId={`${fieldId}-hint`}
      >
        <div className="grid items-end gap-3 @3xl/settings:grid-cols-[minmax(0,1fr)_7rem_auto]">
          <div className="grid min-w-0 gap-2">
            <Label htmlFor={`${fieldId}-recipient`}>Recipient</Label>
            <Combobox<PersonMatch>
              items={people}
              filter={null}
              inputValue={recipient}
              value={selected}
              open={open}
              disabled={pending}
              itemToStringLabel={(person) => person.email}
              isItemEqualToValue={(person, value) => person.id === value.id}
              onOpenChange={setOpen}
              onInputValueChange={(value, details) => {
                // Keep free-form email addresses when the popup closes without a selection.
                if (details.reason !== "input-change" && details.reason !== "clear-press") return
                setRecipient(value)
                setSelected(null)
                setLookup(null)
                setFeedback(null)
              }}
              onValueChange={(person) => {
                setSelected(person)
                if (person) setRecipient(person.email)
                setFeedback(null)
              }}
            >
              <div ref={anchor}>
                <ComboboxInput
                  id={`${fieldId}-recipient`}
                  aria-describedby={`${fieldId}-hint`}
                  placeholder="Search by name or email"
                  autoComplete="off"
                  autoCapitalize="none"
                  spellCheck={false}
                  maxLength={254}
                />
              </div>
              <ComboboxContent anchor={anchor}>
                <ComboboxEmpty className="text-sm text-muted-foreground">
                  {people.length === 0 ? <p className="px-3 py-3">{emptyMessage}</p> : null}
                </ComboboxEmpty>
                <ComboboxList>
                  {(person: PersonMatch) => (
                    <ComboboxItem key={person.id} value={person}>
                      <Avatar aria-hidden="true">
                        <AvatarFallback className="bg-primary/10 text-xs font-medium text-foreground">
                          {getInitials(person.name)}
                        </AvatarFallback>
                      </Avatar>
                      <span className="grid min-w-0 flex-1">
                        <span className="truncate font-medium">{person.name}</span>
                        <span className="truncate text-xs text-muted-foreground">{person.email}</span>
                      </span>
                    </ComboboxItem>
                  )}
                </ComboboxList>
              </ComboboxContent>
            </Combobox>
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
      </SettingsRow>
    </form>
  )
}
