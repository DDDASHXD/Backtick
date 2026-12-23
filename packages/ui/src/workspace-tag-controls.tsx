"use client"

import { cn } from "cn"
import { Input } from "./input"
import {
  ArrowDown01Icon,
  Cancel01Icon,
  PlusSignIcon,
  Search01Icon,
  Tag01Icon,
  TickDouble01Icon,
} from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import * as React from "react"

import { maxNoteTags, normalizeNoteTag } from "@backtick/shared/note-tags"
import { Button } from "./button"
import { Checkbox } from "./checkbox"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "./dialog"
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
} from "./input-group"
import { Label } from "./label"
import {
  Popover,
  PopoverContent,
  PopoverTitle,
  PopoverTrigger,
} from "./popover"
import { Tabs, TabsList, TabsTrigger } from "./tabs"
import {
  tagLabel,
  type TagKey,
  type TagMatch,
  type TagOption,
} from "./workspace-tags"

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
    <InputGroupInput
      ref={inputRef}
      aria-label="Search tags"
      placeholder="Search tags"
      {...props}
    />
  </InputGroup>
)

export const TagCheckbox = ({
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
        <span
          id={`${id}-count`}
          className="text-xs text-muted-foreground tabular-nums"
        >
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
  const visible = tags.filter(({ tag }) =>
    tagLabel(tag).toLowerCase().includes(search),
  )

  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        setOpen(next)
        if (!next) setQuery("")
      }}
    >
      <PopoverTrigger
        render={
          <Button
            type="button"
            variant="outline"
            className="shrink-0 bg-transparent"
          />
        }
      >
        <HugeiconsIcon icon={Tag01Icon} aria-hidden="true" />
        Tags
        {selected.length ? (
          <span className="rounded-full bg-workspace-chip px-1.5 text-xs tabular-nums">
            {selected.length}
          </span>
        ) : null}
        <HugeiconsIcon
          icon={ArrowDown01Icon}
          className="hidden size-3 @sm/toolbar:block"
          aria-hidden="true"
        />
      </PopoverTrigger>
      <PopoverContent
        align="start"
        sideOffset={8}
        initialFocus={(interaction) =>
          interaction === "touch" ? true : searchRef.current
        }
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
                onSelected([
                  ...new Set([...selected, ...visible.map(({ tag }) => tag)]),
                ])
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
                    : [...selected, tag],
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

export const TagEditor = ({
  title,
  initialTags,
  tags,
  onSave,
  onClose,
}: {
  title: string
  initialTags: string[]
  tags: string[]
  onSave: (
    tags: string[],
  ) => void | Promise<void | { error: string; conflict?: boolean }>
  onClose: () => void
}) => {
  const searchRef = React.useRef<HTMLInputElement>(null)
  const [selected, setSelected] = React.useState(() => [
    ...new Set(initialTags),
  ])
  const [query, setQuery] = React.useState("")
  const [pending, setPending] = React.useState(false)
  const [conflict, setConflict] = React.useState(false)
  const [error, setError] = React.useState("")
  const search = query.trim().toLowerCase()
  const matches = (tag: string) => tag.toLowerCase().includes(search)
  const selectedMatches = selected.filter(matches)
  const available = tags.filter(
    (tag) => !selected.includes(tag) && matches(tag),
  )
  const existing = available.find((tag) => tag.toLowerCase() === search)
  const newTag = normalizeNoteTag(query)
  const canAdd = !pending && selected.length < maxNoteTags
  const canCreate =
    canAdd &&
    Boolean(newTag) &&
    !existing &&
    ![...tags, ...selected].some(
      (tag) => tag.toLowerCase() === search || tag.toLowerCase() === newTag,
    )
  const changed =
    selected.length !== initialTags.length ||
    selected.some((tag, index) => tag !== initialTags[index])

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
      const result = await onSave(selected)
      if (result) {
        setConflict(Boolean(result.conflict))
        setError(result.error)
        return
      }
      onClose()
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
          <DialogDescription className="line-clamp-2 wrap-anywhere">
            {title}
          </DialogDescription>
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
              <p className="text-sm text-muted-foreground">
                No selected tags match your search.
              </p>
            ) : null}
          </div>
          {available.length ? (
            <div role="group" aria-label="Available tags">
              <p className="mb-1 text-xs font-medium text-muted-foreground">
                Available tags
              </p>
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
            <Button
              type="button"
              variant="outline"
              disabled={pending}
              onClick={onClose}
            >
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

export const NoteTags = ({
  tags,
  availableTags,
  draft,
  onDraft,
  onAdd,
  onRemove,
  inWorkspaceHeader,
}: {
  tags: string[]
  availableTags: string[]
  draft: string
  onDraft: (value: string) => void
  onAdd: (tag?: string) => void
  onRemove: (tag: string) => void
  inWorkspaceHeader: boolean
}) => {
  const search = draft.trim().toLowerCase()
  const available = availableTags.filter(
    (tag) =>
      !tags.includes(tag) && (!search || tag.toLowerCase().includes(search)),
  )
  const canAddMore = tags.length < maxNoteTags
  const existingMatch = available.find((tag) => tag.toLowerCase() === search)
  const newTag = normalizeNoteTag(draft)
  const canCreate =
    canAddMore &&
    Boolean(newTag) &&
    !existingMatch &&
    !tags.some(
      (tag) => tag.toLowerCase() === search || tag.toLowerCase() === newTag,
    ) &&
    !availableTags.some(
      (tag) => tag.toLowerCase() === search || tag.toLowerCase() === newTag,
    )

  return (
    <Popover>
      <PopoverTrigger
        render={
          <Button
            variant="ghost"
            size="sm"
            className={cn(
              "min-w-0 shrink-0 gap-1.5 rounded-full px-2.5",
              inWorkspaceHeader
                ? cn(
                    "bg-sidebar-accent px-2",
                    tags.length ? "text-foreground" : "text-muted-foreground",
                  )
                : tags.length
                  ? "bg-workspace-chip text-foreground"
                  : "bg-workspace-tile text-muted-foreground",
            )}
          />
        }
        aria-label={tags.length ? `Tags (${tags.length})` : "Tags"}
        title="Tags"
      >
        <HugeiconsIcon icon={Tag01Icon} />
        {tags.length > 0 && inWorkspaceHeader ? (
          <span className="text-xs tabular-nums">{tags.length}</span>
        ) : tags.length > 0 ? (
          <>
            <span className="text-xs tabular-nums @sm:hidden">
              {tags.length}
            </span>
            <span className="hidden max-w-24 truncate text-xs @sm:inline">
              {tags[0]}
            </span>
            {tags.length > 1 ? (
              <span className="hidden text-[11px] tabular-nums text-muted-foreground @sm:inline">
                +{tags.length - 1}
              </span>
            ) : null}
          </>
        ) : null}
      </PopoverTrigger>
      <PopoverContent
        align="end"
        className="flex max-h-[min(24rem,var(--available-height))] w-72 max-w-[calc(100vw-2rem)] flex-col gap-3 p-3"
      >
        <PopoverTitle>Tags</PopoverTitle>
        <form
          className="flex shrink-0 gap-2"
          onSubmit={(event) => {
            event.preventDefault()
            if (existingMatch) onAdd(existingMatch)
            else if (canCreate) onAdd(newTag)
          }}
        >
          <Input
            value={draft}
            onChange={(event) => onDraft(event.target.value)}
            placeholder="Search or create a tag"
            aria-label="Search or create a tag"
            className="h-7 min-w-0"
          />
          <Button
            type="submit"
            size="sm"
            disabled={!existingMatch && !canCreate}
          >
            {existingMatch ? "Add" : "Create"}
          </Button>
        </form>
        <div className="min-h-0 space-y-3 overflow-y-auto overscroll-contain">
          {tags.length ? (
            <div role="group" aria-label="Selected tags">
              <p className="mb-1.5 text-xs font-medium text-muted-foreground">
                Selected ({tags.length})
              </p>
              <ul className="flex flex-wrap gap-1.5">
                {tags.map((tag) => (
                  <li key={tag} className="min-w-0">
                    <button
                      type="button"
                      aria-label={`Remove tag ${tag}`}
                      title={`Remove tag ${tag}`}
                      onClick={() => onRemove(tag)}
                      className="flex max-w-full items-center gap-1 rounded-full bg-workspace-chip px-2 py-1 text-xs hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      <span className="truncate">{tag}</span>
                      <HugeiconsIcon
                        icon={Cancel01Icon}
                        className="size-3 shrink-0"
                      />
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">No tags selected.</p>
          )}
          {available.length ? (
            <div role="group" aria-label="Available tags">
              <p className="mb-1.5 text-xs font-medium text-muted-foreground">
                Available tags
              </p>
              <ul className="space-y-0.5">
                {available.map((tag) => (
                  <li key={tag}>
                    <button
                      type="button"
                      disabled={!canAddMore}
                      onClick={() => onAdd(tag)}
                      className="flex w-full min-w-0 rounded-md px-2 py-1.5 text-left text-sm hover:bg-muted focus-visible:bg-muted focus-visible:outline-none disabled:opacity-50"
                    >
                      <span className="truncate">{tag}</span>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
          {!canAddMore ? (
            <p className="text-xs text-muted-foreground">
              Remove a tag before adding another. The limit is {maxNoteTags}.
            </p>
          ) : null}
        </div>
      </PopoverContent>
    </Popover>
  )
}
