"use client"
import * as React from "react"
import type { EditorView } from "@codemirror/view"
import { toast } from "sonner"
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
} from "./ui/dialog"
import { internalLinks } from "@/lib/server/sharing"
import { wikiTarget, wikiText } from "@/lib/note-links"

type Choice = Extract<
  Awaited<ReturnType<typeof internalLinks>>,
  { items: unknown }
>["items"][number]
export function useInternalLinks(noteId?: string, context?: string) {
  const [picker, setPicker] = React.useState<{
    items: Choice[]
    view?: EditorView
  } | null>(null)
  const [query, setQuery] = React.useState("")
  const open = React.useCallback(
    async (raw?: string, view?: EditorView) => {
      if (!noteId) return
      try {
        const result = await internalLinks(
          noteId,
          context,
          raw ? wikiTarget(raw) : undefined,
        )
        if ("error" in result) return toast.error(result.error)
        if ("href" in result) {
          location.assign(result.href)
          return
        }
        setQuery("")
        setPicker({ items: result.items, view })
      } catch {
        toast.error("Could not open this document. Try again.")
      }
    },
    [noteId, context],
  )
  const select = (choice: Choice) => {
    const view = picker?.view
    if (!view) {
      location.assign(choice.href)
      return
    }
    const { from, to } = view.state.selection.main
    const insert = wikiText(choice.title, choice.id)
    view.dispatch({
      changes: { from, to, insert },
      selection: { anchor: from + insert.length },
      userEvent: "input.complete",
    })
    setPicker(null)
    requestAnimationFrame(() => view.focus())
  }
  const choices = picker?.items.filter((c) =>
    [c.title, c.path, c.type]
      .join(" ")
      .toLowerCase()
      .includes(query.toLowerCase()),
  )
  const dialog = picker && (
    <Dialog
      open
      onOpenChange={(visible) => {
        if (!visible) setPicker(null)
      }}
    >
      <DialogContent>
        <DialogTitle>
          {picker.view ? "Link to a document" : "Choose a matching document"}
        </DialogTitle>
        <DialogDescription>
          Search by title, folder or document type.
        </DialogDescription>
        <input
          aria-label="Find a document"
          className="w-full rounded-lg border px-3 py-2 text-sm"
          placeholder="Find a document…"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && choices?.length === 1) select(choices[0])
          }}
        />
        <div className="grid max-h-[45vh] overflow-y-auto">
          {choices?.length ? (
            choices.map((c) => (
              <button
                type="button"
                className="grid min-w-0 gap-1 rounded-lg px-3 py-2 text-left text-sm hover:bg-muted focus-visible:bg-muted"
                key={c.id}
                onClick={() => select(c)}
              >
                <span className="truncate font-medium">{c.title}</span>
                <span className="truncate text-xs text-muted-foreground">
                  {c.path} · {c.type}
                </span>
              </button>
            ))
          ) : (
            <p className="p-3 text-sm text-muted-foreground">
              No matching documents.
            </p>
          )}
        </div>
      </DialogContent>
    </Dialog>
  )
  return { open, dialog }
}
