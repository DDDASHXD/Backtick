"use client"

import {
  ArrowDown01Icon,
  File01Icon,
  Folder01Icon,
  Home01Icon,
} from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import * as React from "react"

import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import type { FolderRecord } from "@/lib/types"
import { cn } from "@/lib/utils"

export type NoteLocation = {
  folderId: string | null
  quick: boolean
}

const locationKey = (location: NoteLocation) =>
  location.quick ? "quick" : location.folderId ? `folder:${location.folderId}` : "root"

const sameLocation = (a: NoteLocation, b: NoteLocation) => locationKey(a) === locationKey(b)

const foldersByParent = (folders: FolderRecord[]) => {
  const map = new Map<string | null, FolderRecord[]>()
  for (const folder of folders) {
    if (folder.deletedAt) continue
    const key = folder.parentId
    const list = map.get(key)
    if (list) list.push(folder)
    else map.set(key, [folder])
  }
  for (const list of map.values()) {
    list.sort((left, right) => left.name.localeCompare(right.name))
  }
  return map
}

const LocationOption = ({
  label,
  icon,
  selected,
  depth = 0,
  hasChildren,
  expanded,
  onToggle,
  onSelect,
  childrenId,
}: {
  label: string
  icon: typeof Folder01Icon
  selected: boolean
  depth?: number
  hasChildren?: boolean
  expanded?: boolean
  onToggle?: () => void
  onSelect: () => void
  childrenId?: string
}) => (
  <div className="relative">
    <button
      type="button"
      aria-pressed={selected}
      onClick={onSelect}
      className={cn(
        "flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-start text-sm outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring",
        selected && "bg-muted font-medium",
        hasChildren && "pe-10"
      )}
      style={{ paddingInlineStart: `calc(0.5rem + ${depth * 0.875}rem)` }}
    >
      <HugeiconsIcon icon={icon} aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
      <span className="truncate">{label}</span>
    </button>
    {hasChildren ? (
      <button
        type="button"
        aria-label={`${expanded ? "Collapse" : "Expand"} ${label}`}
        aria-expanded={expanded}
        aria-controls={childrenId}
        onClick={onToggle}
        className="absolute inset-y-0 end-1 grid w-8 place-items-center rounded-full text-muted-foreground outline-none hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
      >
        <HugeiconsIcon
          icon={ArrowDown01Icon}
          aria-hidden="true"
          className={cn("size-3.5", !expanded && "-rotate-90 rtl:rotate-90")}
        />
      </button>
    ) : null}
  </div>
)

const FolderOptions = ({
  byParent,
  parentId,
  depth,
  selected,
  expanded,
  toggle,
  onSelect,
}: {
  byParent: ReadonlyMap<string | null, FolderRecord[]>
  parentId: string | null
  depth: number
  selected: NoteLocation
  expanded: ReadonlySet<string>
  toggle: (id: string) => void
  onSelect: (location: NoteLocation) => void
}) => {
  const children = byParent.get(parentId) ?? []
  return (
    <>
      {children.map((folder) => {
        const hasChildren = byParent.has(folder.id)
        const isExpanded = expanded.has(folder.id)
        const childrenId = `move-note-folder-${folder.id}`
        const location = { folderId: folder.id, quick: false }
        return (
          <li key={folder.id}>
            <LocationOption
              label={folder.name}
              icon={Folder01Icon}
              selected={sameLocation(selected, location)}
              depth={depth}
              hasChildren={hasChildren}
              expanded={isExpanded}
              childrenId={childrenId}
              onToggle={() => toggle(folder.id)}
              onSelect={() => onSelect(location)}
            />
            {hasChildren && isExpanded ? (
              <ul id={childrenId}>
                <FolderOptions
                  byParent={byParent}
                  parentId={folder.id}
                  depth={depth + 1}
                  selected={selected}
                  expanded={expanded}
                  toggle={toggle}
                  onSelect={onSelect}
                />
              </ul>
            ) : null}
          </li>
        )
      })}
    </>
  )
}

export const MoveNoteDialog = ({
  open,
  title = "Move note",
  folders,
  current,
  onOpenChange,
  onPick,
}: {
  open: boolean
  title?: string
  folders: FolderRecord[]
  current: NoteLocation
  onOpenChange: (open: boolean) => void
  onPick: (location: NoteLocation) => void
}) => {
  const byParent = React.useMemo(() => foldersByParent(folders), [folders])
  const [selected, setSelected] = React.useState(current)
  const [expanded, setExpanded] = React.useState(() => {
    const ids = new Set<string>()
    let parentId = current.quick ? null : current.folderId
    const seen = new Set<string>()
    while (parentId && !seen.has(parentId)) {
      seen.add(parentId)
      ids.add(parentId)
      parentId = folders.find((folder) => folder.id === parentId)?.parentId ?? null
    }
    return ids
  })

  React.useEffect(() => {
    if (!open) return
    setSelected(current)
    const ids = new Set<string>()
    let parentId = current.quick ? null : current.folderId
    const seen = new Set<string>()
    while (parentId && !seen.has(parentId)) {
      seen.add(parentId)
      ids.add(parentId)
      parentId = folders.find((folder) => folder.id === parentId)?.parentId ?? null
    }
    setExpanded(ids)
  }, [current, folders, open])

  const toggle = (id: string) => {
    setExpanded((previous) => {
      const next = new Set(previous)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  const unchanged = sameLocation(selected, current)
  const root = { folderId: null, quick: false }
  const quick = { folderId: null, quick: true }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[min(36rem,85dvh)] flex-col gap-0 overflow-hidden p-0 sm:max-w-md">
        <DialogHeader className="shrink-0 border-b px-4 py-4 sm:px-6">
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>
            Choose a folder, the workspace root, or Quick notes.
          </DialogDescription>
        </DialogHeader>
        <div className="min-h-0 flex-1 overflow-auto px-2 py-2 sm:px-3">
          <ul className="grid gap-0.5">
            <li>
              <LocationOption
                label="Workspace"
                icon={Home01Icon}
                selected={sameLocation(selected, root)}
                onSelect={() => setSelected(root)}
              />
            </li>
            <li>
              <LocationOption
                label="Quick notes"
                icon={File01Icon}
                selected={sameLocation(selected, quick)}
                onSelect={() => setSelected(quick)}
              />
            </li>
            <FolderOptions
              byParent={byParent}
              parentId={null}
              depth={0}
              selected={selected}
              expanded={expanded}
              toggle={toggle}
              onSelect={setSelected}
            />
          </ul>
        </div>
        <DialogFooter className="m-0 shrink-0 rounded-none bg-transparent px-4 py-3 sm:px-6">
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button
            type="button"
            disabled={unchanged}
            onClick={() => {
              if (unchanged) return
              onPick(selected)
            }}
          >
            Move
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
