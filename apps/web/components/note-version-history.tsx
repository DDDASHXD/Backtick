"use client"

import { HistoryIcon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import * as React from "react"
import { toast } from "sonner"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet"
import { diffLines } from "@/lib/collab/diff"
import type { VersionSummary } from "@/lib/collab/version-types"
import { cn } from "@/lib/utils"

type VersionDetail = VersionSummary & { content: string }

export const NoteVersionHistory = ({
  noteId,
  open,
  onOpenChange,
  onRestored,
}: {
  noteId: string
  open: boolean
  onOpenChange: (open: boolean) => void
  onRestored: (payload: { content: string; revision: number; title: string; autoTitle: boolean }) => void
}) => {
  const [versions, setVersions] = React.useState<VersionSummary[]>([])
  const [selected, setSelected] = React.useState<VersionDetail | null>(null)
  const [compare, setCompare] = React.useState<VersionDetail | null>(null)
  const [label, setLabel] = React.useState("")
  const [pending, setPending] = React.useState(false)

  const load = React.useEffectEvent(async () => {
    const response = await fetch(`/api/notes/${noteId}/versions`)
    if (!response.ok) {
      toast.error("Could not load version history.")
      return
    }
    const data = (await response.json()) as { versions: VersionSummary[] }
    setVersions(data.versions)
  })

  React.useEffect(() => {
    if (!open) return
    void load()
  }, [open, noteId])

  const loadDetail = async (id: string) => {
    const response = await fetch(`/api/notes/${noteId}/versions/${id}`)
    if (!response.ok) {
      toast.error("Could not open that version.")
      return null
    }
    return (await response.json()) as VersionDetail
  }

  const saveNamed = async () => {
    setPending(true)
    try {
      const response = await fetch(`/api/notes/${noteId}/versions`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ label: label.trim() || "Named version" }),
      })
      if (!response.ok) {
        toast.error("Could not save a named version.")
        return
      }
      setLabel("")
      toast.success("Version saved.")
      await load()
    } finally {
      setPending(false)
    }
  }

  const restore = async (versionId: string) => {
    if (!window.confirm("Restore this version? Current content will be replaced for everyone editing.")) {
      return
    }
    setPending(true)
    try {
      const response = await fetch(`/api/notes/${noteId}/versions/${versionId}/restore`, {
        method: "POST",
      })
      if (!response.ok) {
        toast.error("Could not restore that version.")
        return
      }
      const data = (await response.json()) as {
        content: string
        revision: number
        title: string
        autoTitle: boolean
      }
      onRestored(data)
      toast.success("Version restored.")
      onOpenChange(false)
    } finally {
      setPending(false)
    }
  }

  const diff = selected && compare ? diffLines(compare.content, selected.content) : null

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="flex w-full flex-col gap-0 sm:max-w-xl">
        <SheetHeader className="border-b border-border pb-4">
          <SheetTitle className="flex items-center gap-2">
            <HugeiconsIcon icon={HistoryIcon} />
            Version history
          </SheetTitle>
          <SheetDescription>
            Automatic snapshots and named versions. Restoring keeps earlier history.
          </SheetDescription>
        </SheetHeader>
        <div className="flex gap-2 border-b border-border p-4">
          <Input
            value={label}
            onChange={(event) => setLabel(event.target.value)}
            placeholder="Name this version"
            disabled={pending}
          />
          <Button disabled={pending} onClick={() => void saveNamed()}>
            Save
          </Button>
        </div>
        <div className="grid min-h-0 flex-1 grid-cols-1 gap-0 overflow-hidden md:grid-cols-[14rem_1fr]">
          <ul className="min-h-0 overflow-auto border-b border-border md:border-e md:border-b-0">
            {versions.length === 0 ? (
              <li className="p-4 text-sm text-muted-foreground">No versions yet.</li>
            ) : (
              versions.map((version) => (
                <li key={version.id}>
                  <button
                    type="button"
                    className={cn(
                      "flex w-full flex-col items-start gap-0.5 px-3 py-2 text-start text-sm hover:bg-muted/60",
                      selected?.id === version.id && "bg-muted"
                    )}
                    onClick={() => {
                      void loadDetail(version.id).then((detail) => {
                        if (detail) setSelected(detail)
                      })
                    }}
                  >
                    <span className="font-medium">
                      {version.label || (version.kind === "named" ? "Named version" : "Autosave")}
                    </span>
                    <span className="text-xs text-muted-foreground">
                      {new Date(version.createdAt).toLocaleString()}
                    </span>
                  </button>
                </li>
              ))
            )}
          </ul>
          <div className="flex min-h-0 flex-col overflow-hidden p-4">
            {!selected ? (
              <p className="text-sm text-muted-foreground">Select a version to preview.</p>
            ) : (
              <>
                <div className="mb-3 flex flex-wrap gap-2">
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={pending}
                    onClick={() => void restore(selected.id)}
                  >
                    Restore
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    disabled={pending}
                    onClick={() => {
                      void loadDetail(selected.id).then((detail) => {
                        if (detail) setCompare(detail)
                      })
                    }}
                  >
                    Use as compare base
                  </Button>
                  {compare ? (
                    <Button size="sm" variant="ghost" onClick={() => setCompare(null)}>
                      Clear compare
                    </Button>
                  ) : null}
                </div>
                <pre className="min-h-0 flex-1 overflow-auto rounded-lg bg-muted/40 p-3 font-mono text-xs leading-relaxed">
                  {diff
                    ? diff.map((line, index) => (
                        <div
                          key={`${index}:${line.type}`}
                          className={cn(
                            line.type === "add" && "bg-emerald-500/15 text-emerald-800 dark:text-emerald-200",
                            line.type === "remove" && "bg-rose-500/15 text-rose-800 dark:text-rose-200"
                          )}
                        >
                          <span className="inline-block w-4 select-none opacity-60">
                            {line.type === "add" ? "+" : line.type === "remove" ? "-" : " "}
                          </span>
                          {line.text}
                        </div>
                      ))
                    : selected.content}
                </pre>
              </>
            )}
          </div>
        </div>
      </SheetContent>
    </Sheet>
  )
}
