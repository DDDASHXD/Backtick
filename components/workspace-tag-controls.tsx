import {
  ArrowDown01Icon,
  Cancel01Icon,
  PlusSignIcon,
  Search01Icon,
  Tag01Icon,
  TickDouble01Icon,
} from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { useRouter } from "next/navigation"
import * as React from "react"

import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { InputGroup, InputGroupAddon, InputGroupInput } from "@/components/ui/input-group"
import { Label } from "@/components/ui/label"
import { Popover, PopoverContent, PopoverTitle, PopoverTrigger } from "@/components/ui/popover"
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { maxNoteTags, normalizeNoteTag } from "@/lib/note-tags"
import type { NoteRecord } from "@/lib/types"
import { tagLabel, type TagKey, type TagMatch, type TagOption } from "@/lib/workspace-notes"

const TagSearchInput = ({
  inputRef,
  ...props
}: React.ComponentProps<typeof InputGroupInput> & {
  inputRef: React.RefObject<HTMLInputElement | null>
}) => (
  <InputGroup className="h-9 shrink-0">
    <InputGroupAddon>
      <HugeiconsIcon icon={Search01Icon} aria-hidden="true" />
    </InputGroupAddon>
    <InputGroupInput ref={inputRef} aria-label="Search tags" placeholder="Search tags" {...props} />
  </InputGroup>
)

const TagCheckbox = ({
  tag,
  count,
  checked,
  disabled,
  onChange,
}: {
  tag: TagKey
  count?: number
  checked: boolean
  disabled?: boolean
  onChange: () => void
}) => {
  const id = React.useId()
  return (
    <Label
      htmlFor={id}
      data-disabled={disabled || undefined}
      className="min-w-0 rounded-md px-2 py-1.5 leading-5 font-normal hover:bg-muted data-disabled:opacity-50"
    >
      <Checkbox
        id={id}
        aria-labelledby={`${id}-label`}
        aria-describedby={count === undefined ? undefined : `${id}-count`}
        checked={checked}
        disabled={disabled}
        onCheckedChange={onChange}
      />
      <span id={`${id}-label`} className="min-w-0 flex-1 wrap-anywhere">
        {tagLabel(tag)}
      </span>
      {count !== undefined ? (
        <span id={`${id}-count`} className="text-xs text-muted-foreground tabular-nums">
          {count}
          <span className="sr-only"> {count === 1 ? "note" : "notes"}</span>
        </span>
      ) : null}
    </Label>
  )
}

export const WorkspaceTagFilter = ({
  tags,
  selected,
  match,
  onSelected,
  onMatch,
}: {
  tags: TagOption[]
  selected: TagKey[]
  match: TagMatch
  onSelected: (tags: TagKey[]) => void
  onMatch: (match: TagMatch) => void
}) => {
  const [open, setOpen] = React.useState(false)
  const [query, setQuery] = React.useState("")
  const searchRef = React.useRef<HTMLInputElement>(null)
  const search = query.trim().toLowerCase()
  const visible = tags.filter(({ tag }) => tagLabel(tag).toLowerCase().includes(search))

  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        setOpen(next)
        if (!next) setQuery("")
      }}
    >
      <PopoverTrigger
        render={<Button type="button" variant="outline" className="shrink-0 bg-transparent" />}
      >
        <HugeiconsIcon icon={Tag01Icon} aria-hidden="true" />
        Tags
        {selected.length ? (
          <span className="rounded-full bg-workspace-chip px-1.5 text-xs tabular-nums">
            {selected.length}
          </span>
        ) : null}
        <HugeiconsIcon icon={ArrowDown01Icon} className="hidden size-3 @sm/toolbar:block" aria-hidden="true" />
      </PopoverTrigger>
      <PopoverContent
        align="start"
        sideOffset={8}
        initialFocus={(interaction) => interaction === "touch" ? true : searchRef.current}
        className="max-h-[min(29rem,var(--available-height))] w-88 max-w-(--available-width) gap-3 p-3"
      >
        <div className="flex shrink-0 items-center justify-between border-b pb-2">
          <PopoverTitle>Tags</PopoverTitle>
          <Button
            type="button"
            variant="ghost"
            size="icon-xs"
            aria-label="Close tag filters"
            onClick={() => {
              setOpen(false)
              setQuery("")
            }}
          >
            <HugeiconsIcon icon={Cancel01Icon} />
          </Button>
        </div>
        <TagSearchInput
          inputRef={searchRef}
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2">
          <div className="flex gap-1">
            <Button
              type="button"
              size="sm"
              variant="outline"
              title={search ? "Select all matching tags" : undefined}
              disabled={!visible.some(({ tag }) => !selected.includes(tag))}
              onClick={() =>
                onSelected([...new Set([...selected, ...visible.map(({ tag }) => tag)])])
              }
            >
              <HugeiconsIcon icon={TickDouble01Icon} />
              Select all
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={!selected.length}
              onClick={() => onSelected([])}
            >
              <HugeiconsIcon icon={Cancel01Icon} />
              Clear all
            </Button>
          </div>
          <Tabs
            value={match}
            onValueChange={(value) => {
              if (value === "and" || value === "or") onMatch(value)
            }}
          >
            <TabsList aria-label="Match selected tags" activateOnFocus>
              <TabsTrigger value="and" className="px-2 text-xs">
                AND
              </TabsTrigger>
              <TabsTrigger value="or" className="px-2 text-xs">
                OR
              </TabsTrigger>
            </TabsList>
          </Tabs>
        </div>
        <div className="min-h-0 overflow-y-auto overscroll-contain">
          {visible.map(({ tag, count }) => (
            <TagCheckbox
              key={tag === null ? "untagged" : `tag:${tag}`}
              tag={tag}
              count={count}
              checked={selected.includes(tag)}
              onChange={() =>
                onSelected(
                  selected.includes(tag)
                    ? selected.filter((item) => item !== tag)
                    : [...selected, tag]
                )
              }
            />
          ))}
          {!visible.length ? (
            <p className="px-2 py-1 text-muted-foreground">
              {search ? "No matching tags." : "No tags in this view."}
            </p>
          ) : null}
        </div>
      </PopoverContent>
    </Popover>
  )
}

export const WorkspaceNoteTagEditor = ({
  note,
  tags,
  onClose,
}: {
  note: NoteRecord
  tags: string[]
  onClose: () => void
}) => {
  const router = useRouter()
  const searchRef = React.useRef<HTMLInputElement>(null)
  const [selected, setSelected] = React.useState(() => [...new Set(note.tags)])
  const [query, setQuery] = React.useState("")
  const [pending, setPending] = React.useState(false)
  const [conflict, setConflict] = React.useState(false)
  const [error, setError] = React.useState("")
  const search = query.trim().toLowerCase()
  const matches = (tag: string) => tag.toLowerCase().includes(search)
  const selectedMatches = selected.filter(matches)
  const available = tags.filter((tag) => !selected.includes(tag) && matches(tag))
  const existing = available.find((tag) => tag.toLowerCase() === search)
  const newTag = normalizeNoteTag(query)
  const canAdd = !pending && selected.length < maxNoteTags
  const canCreate =
    canAdd &&
    Boolean(newTag) &&
    !existing &&
    ![...tags, ...selected].some(
      (tag) => tag.toLowerCase() === search || tag.toLowerCase() === newTag
    )
  const changed =
    selected.length !== note.tags.length || selected.some((tag, index) => tag !== note.tags[index])

  const addTag = (tag: string) => {
    setSelected((current) => [...current, tag])
    setQuery("")
    searchRef.current?.focus()
  }

  const removeTag = (tag: string) => {
    setSelected((current) => current.filter((item) => item !== tag))
    searchRef.current?.focus()
  }

  const save = async () => {
    setPending(true)
    setError("")
    try {
      const response = await fetch(`/api/notes/${note.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ revision: note.revision, tags: selected }),
      })
      if (response.status === 409) {
        setConflict(true)
        setError(
          "This note changed elsewhere. Cancel and reopen Edit tags to use the latest version."
        )
        router.refresh()
        return
      }
      if (!response.ok) {
        const result = await response.json().catch(() => null)
        setError(result?.error ?? "Could not save tags. Try again.")
        return
      }
      onClose()
      router.refresh()
    } catch {
      setError("Could not save tags. Check your connection and try again.")
    } finally {
      setPending(false)
    }
  }

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !pending) onClose()
      }}
    >
      <DialogContent
        initialFocus={searchRef}
        className="max-h-[min(36rem,calc(100dvh-2rem))] grid-rows-[auto_auto_minmax(0,1fr)_auto] sm:max-w-md"
      >
        <DialogHeader className="pe-8">
          <DialogTitle>Edit tags</DialogTitle>
          <DialogDescription className="line-clamp-2 wrap-anywhere">{note.title}</DialogDescription>
        </DialogHeader>
        <TagSearchInput
          inputRef={searchRef}
          value={query}
          disabled={pending}
          placeholder="Search or create a tag"
          aria-label="Search or create a tag"
          onChange={(event) => setQuery(event.target.value)}
          onKeyDown={(event) => {
            if (event.key !== "Enter" || event.nativeEvent.isComposing) return
            if (canAdd && existing) addTag(existing)
            else if (canCreate) addTag(newTag)
          }}
        />
        <div className="min-h-0 space-y-3 overflow-y-auto overscroll-contain">
          <div role="group" aria-label="Selected tags">
            <p className="mb-1 text-xs font-medium text-muted-foreground">
              Selected ({selected.length})
            </p>
            {selectedMatches.map((tag) => (
              <TagCheckbox
                key={tag}
                tag={tag}
                checked
                disabled={pending}
                onChange={() => removeTag(tag)}
              />
            ))}
            {!selected.length ? (
              <p className="text-sm text-muted-foreground">No tags selected.</p>
            ) : null}
            {selected.length > 0 && !selectedMatches.length ? (
              <p className="text-sm text-muted-foreground">No selected tags match your search.</p>
            ) : null}
          </div>
          {available.length ? (
            <div role="group" aria-label="Available tags">
              <p className="mb-1 text-xs font-medium text-muted-foreground">Available tags</p>
              {available.map((tag) => (
                <TagCheckbox
                  key={tag}
                  tag={tag}
                  checked={false}
                  disabled={!canAdd}
                  onChange={() => addTag(tag)}
                />
              ))}
            </div>
          ) : null}
          {canCreate ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="max-w-full"
              onClick={() => addTag(newTag)}
            >
              <HugeiconsIcon icon={PlusSignIcon} />
              <span className="truncate">Create “{newTag}”</span>
            </Button>
          ) : null}
          {selected.length >= maxNoteTags ? (
            <p className="text-xs text-muted-foreground">
              Remove a tag before adding another. The limit is {maxNoteTags}.
            </p>
          ) : null}
        </div>
        <DialogFooter className="flex-col sm:flex-col">
          {error ? (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          ) : null}
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" disabled={pending} onClick={onClose}>
              Cancel
            </Button>
            <Button
              type="button"
              disabled={pending || conflict || !changed}
              onClick={() => void save()}
            >
              {pending ? "Saving…" : "Save"}
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
