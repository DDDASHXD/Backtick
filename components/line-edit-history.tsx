"use client"

import { ArrowLeft01Icon, ArrowRight01Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import * as React from "react"
import { toast } from "sonner"

import { IdentityAvatar } from "@/components/identity-avatar"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"

export type LineEdit = {
  versionId: string | null
  createdAt: string
  createdBy: string | null
  text: string
  previousText: string | null
  author: { id: string; name: string; avatarUrl?: string } | null
}

export const LineEditHistory = ({
  noteId,
  line,
  anchor,
  onClose,
  onOpenFullHistory,
}: {
  noteId: string
  line: number
  anchor: HTMLElement
  onClose: () => void
  onOpenFullHistory: (versionId: string | null) => void
}) => {
  const [edits, setEdits] = React.useState<LineEdit[] | null>(null)
  const [index, setIndex] = React.useState(0)
  const panel = React.useRef<HTMLDivElement>(null)

  const close = React.useEffectEvent(() => onClose())

  React.useEffect(() => {
    let active = true
    void (async () => {
      const response = await fetch(
        `/api/notes/${noteId}/line-history?line=${encodeURIComponent(String(line))}`
      )
      if (!active) return
      if (!response.ok) {
        toast.error("Could not load edit history for this line.")
        close()
        return
      }
      const data = (await response.json()) as { edits: LineEdit[] }
      setEdits(data.edits)
      setIndex(0)
    })()
    return () => {
      active = false
    }
  }, [noteId, line])

  React.useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose()
      if (event.key === "ArrowLeft") {
        event.preventDefault()
        setIndex((value) => Math.min(value + 1, Math.max(0, (edits?.length ?? 1) - 1)))
      }
      if (event.key === "ArrowRight") {
        event.preventDefault()
        setIndex((value) => Math.max(0, value - 1))
      }
    }
    const onPointer = (event: MouseEvent) => {
      const target = event.target as Node | null
      if (!target) return
      if (panel.current?.contains(target) || anchor.contains(target)) return
      onClose()
    }
    window.addEventListener("keydown", onKey)
    window.addEventListener("mousedown", onPointer)
    return () => {
      window.removeEventListener("keydown", onKey)
      window.removeEventListener("mousedown", onPointer)
    }
  }, [anchor, edits, onClose])

  const rect = anchor.getBoundingClientRect()
  const edit = edits?.[index] ?? null
  const canOlder = Boolean(edits && index < edits.length - 1)
  const canNewer = index > 0
  const when = edit
    ? new Date(edit.createdAt).toLocaleString(undefined, {
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
      })
    : ""

  return (
    <div
      ref={panel}
      role="dialog"
      aria-label={`Edit history for line ${line}`}
      className="fixed z-50 w-[min(22rem,calc(100vw-1.5rem))] overflow-hidden rounded-xl border bg-popover text-popover-foreground shadow-lg"
      style={{
        left: Math.min(rect.right + 8, window.innerWidth - 24 - 352),
        top: Math.min(Math.max(8, rect.top - 8), window.innerHeight - 240),
      }}
    >
      {!edit || !edits ? (
        <p className="px-3 py-4 text-sm text-muted-foreground">Loading…</p>
      ) : edits.length === 0 ? (
        <p className="px-3 py-4 text-sm text-muted-foreground">No edit history for this line yet.</p>
      ) : (
        <>
          <div className="flex items-center gap-2.5 border-b px-3 py-2.5">
            <IdentityAvatar
              name={edit.author?.name ?? "Unknown"}
              kind="account"
              imageUrl={edit.author?.avatarUrl}
              className="size-8"
            />
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold">
                {edit.author?.name ?? "Unknown editor"}
              </p>
              <p className="truncate text-xs text-muted-foreground">{when}</p>
            </div>
          </div>
          <div className="max-h-40 overflow-auto px-3 py-2.5 font-mono text-xs leading-relaxed">
            {edit.previousText !== null && edit.previousText !== edit.text ? (
              <div className="grid gap-1">
                <p className="rounded-md bg-destructive/15 px-2 py-1 text-destructive">
                  <span className="whitespace-pre-wrap break-all">{edit.previousText || " "}</span>
                  <span className="text-muted-foreground">↵</span>
                </p>
                <p className="rounded-md bg-emerald-500/15 px-2 py-1 text-emerald-700 dark:text-emerald-300">
                  <span className="whitespace-pre-wrap break-all">{edit.text || " "}</span>
                  <span className="text-muted-foreground">↵</span>
                </p>
              </div>
            ) : (
              <p className="rounded-md bg-muted/60 px-2 py-1">
                <span className="whitespace-pre-wrap break-all">{edit.text || " "}</span>
                <span className="text-muted-foreground">↵</span>
              </p>
            )}
          </div>
          <div className="flex items-center justify-between gap-2 border-t px-2 py-2">
            <Button
              variant="outline"
              size="sm"
              className="h-8"
              onClick={() => onOpenFullHistory(edit.versionId)}
            >
              Full history
            </Button>
            <div className="flex items-center gap-1">
              <Button
                variant="default"
                size="icon-sm"
                className={cn("size-8", !canOlder && "opacity-40")}
                disabled={!canOlder}
                aria-label="Older edit"
                onClick={() => setIndex((value) => value + 1)}
              >
                <HugeiconsIcon icon={ArrowLeft01Icon} className="size-4" />
              </Button>
              <Button
                variant="default"
                size="icon-sm"
                className={cn("size-8", !canNewer && "opacity-40")}
                disabled={!canNewer}
                aria-label="Newer edit"
                onClick={() => setIndex((value) => value - 1)}
              >
                <HugeiconsIcon icon={ArrowRight01Icon} className="size-4" />
              </Button>
            </div>
          </div>
        </>
      )}
    </div>
  )
}
