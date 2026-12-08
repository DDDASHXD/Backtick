"use client"

import * as React from "react"

import { Avatar, AvatarFallback } from "@/components/ui/avatar"
import {
  Combobox,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxInput,
  ComboboxItem,
  ComboboxList,
} from "@/components/ui/combobox"
import { searchUsers } from "@/lib/server/mutations"
import { isEmail } from "@/lib/slug"

type PersonMatch = Awaited<ReturnType<typeof searchUsers>>[number]
type Lookup = { query: string; slug: string | null; people: PersonMatch[] | null }

export type InviteRecipient = { text: string; person: PersonMatch | null }
export const emptyInviteRecipient: InviteRecipient = { text: "", person: null }

const noMatches: PersonMatch[] = []
const getInitials = (name: string) =>
  name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => Array.from(part)[0] ?? "")
    .join("")
    .toUpperCase()

export const WorkspaceInviteRecipient = ({
  id,
  label,
  descriptionId,
  slug,
  value,
  onChange,
  open,
  onOpenChange,
  disabled,
  alreadyMember = false,
}: {
  id: string
  label?: string
  descriptionId?: string
  slug: string | null
  value: InviteRecipient
  onChange: React.Dispatch<React.SetStateAction<InviteRecipient>>
  open?: boolean
  onOpenChange?: (open: boolean) => void
  disabled: boolean
  alreadyMember?: boolean
}) => {
  const anchor = React.useRef<HTMLDivElement>(null)
  const [uncontrolledOpen, setUncontrolledOpen] = React.useState(false)
  const [lookup, setLookup] = React.useState<Lookup | null>(null)
  const popupOpen = (open ?? uncontrolledOpen) && !disabled
  const query = value.text.trim()
  const shouldSearch = popupOpen && !value.person && !alreadyMember && query.length >= 2
  const currentLookup =
    shouldSearch && lookup?.query === query && lookup.slug === slug ? lookup : null
  const people = currentLookup?.people ?? noMatches

  React.useEffect(() => {
    if (!shouldSearch) return
    let active = true
    const timer = window.setTimeout(async () => {
      try {
        const people = await searchUsers(slug, query)
        if (active) setLookup({ query, slug, people })
      } catch {
        if (active) setLookup({ query, slug, people: null })
      }
    }, 200)
    return () => {
      active = false
      window.clearTimeout(timer)
    }
  }, [query, shouldSearch, slug])

  let emptyMessage = "Type at least 2 characters to search."
  if (alreadyMember) emptyMessage = "This person is already a workspace member."
  else if (value.person) emptyMessage = "Recipient selected."
  else if (shouldSearch) {
    if (!currentLookup) emptyMessage = "Searching for people..."
    else if (currentLookup.people === null) {
      emptyMessage = "Search is unavailable. You can still invite by email."
    } else {
      emptyMessage = isEmail(query)
        ? "No matching users. You can invite this email address."
        : "No matching users. Try another name or enter a full email address."
    }
  }

  return (
    <Combobox<PersonMatch>
      items={people}
      filter={null}
      inputValue={value.text}
      value={value.person}
      open={popupOpen}
      disabled={disabled}
      itemToStringLabel={(person) => person.email}
      isItemEqualToValue={(person, selected) => person.id === selected.id}
      onOpenChange={onOpenChange ?? setUncontrolledOpen}
      onInputValueChange={(text, details) => {
        // Keep a typed email when the popup closes without a selection.
        if (details.reason !== "input-change" && details.reason !== "clear-press") return
        onChange({ text, person: null })
        setLookup(null)
      }}
      onValueChange={(person) => {
        if (person) onChange({ text: person.email, person })
        else onChange((previous) => ({ ...previous, person: null }))
      }}
    >
      <div ref={anchor}>
        <ComboboxInput
          id={id}
          aria-label={label}
          aria-describedby={descriptionId}
          placeholder="Search by name or email"
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
          maxLength={254}
          pattern={slug === null ? String.raw`\s*[^\s@]+@[^\s@]+\.[^\s@]+\s*` : undefined}
          title={slug === null ? "Select an account or enter a full email address." : undefined}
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
  )
}
