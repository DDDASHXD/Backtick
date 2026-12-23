"use client"
import { useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import {
  Setting07Icon,
  Add01Icon,
  File01Icon,
  ArrowRight01Icon,
} from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { toast } from "sonner"
import { createNote } from "@/lib/server/mutations"
import { PluginView, usePlugins } from "./plugin-host"
import {
  PluginMark,
  Search,
  noteView,
  settingsPath,
  viewTitle,
} from "./plugin-ui"
import { Button, buttonVariants } from "./ui/button"
export function WorkspaceView({ id, slug }: { id: string; slug: string }) {
  const { items, loaded, notes, workspace, slug: current, name } = usePlugins()
  const [search, query] = useState("")
  const [busy, setBusy] = useState(false)
  const router = useRouter()
  const p = items.find((p) => p.m.id === id && p.active && p.m.view)
  if (!loaded || current !== slug)
    return <p className="p-6 text-sm">Loading view…</p>
  if (!p)
    return (
      <p className="p-6 text-sm">
        View unavailable.{" "}
        <Link className="underline" href="/settings/plugins">
          Manage plugins
        </Link>
      </p>
    )
  const path = (note: string) => `/w/${slug}/note/${note}?plugin=${id}`
  const list = notes
    .filter(
      (n) =>
        !n.deletedAt && n.title.toLowerCase().includes(search.toLowerCase()),
    )
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
  return (
    <main className="flex h-full flex-col bg-workspace-paper">
      <header className="flex items-center gap-3 border-b px-4 py-3 sm:px-6">
        <PluginMark m={p.m} />
        <div className="min-w-0 flex-1">
          <p className="truncate text-xs text-muted-foreground">{name}</p>
          <h1 className="truncate font-semibold">{viewTitle(p.m)}</h1>
        </div>
        <Link
          className={buttonVariants({ variant: "ghost", size: "icon" })}
          href={settingsPath(p.m)}
          aria-label={p.m.name + " settings"}
        >
          <HugeiconsIcon icon={Setting07Icon} />
        </Link>
      </header>
      <div className="min-h-0 flex-1 overflow-auto">
        {noteView(p.m) ? (
          <div className="workspace-page-inner max-w-3xl space-y-5">
            <div>
              <h2 className="text-2xl font-semibold">Choose a note</h2>
              <p className="mt-1 text-sm text-muted-foreground">
                Open a note in {viewTitle(p.m)}. Changes sync to its Markdown.
              </p>
            </div>
            <div className="flex gap-2">
              <Search label="Search notes" value={search} onChange={query} />
              <Button
                disabled={busy}
                onClick={async () => {
                  setBusy(true)
                  try {
                    const result = await createNote(slug, null)
                    if (result.ok) router.push(path(result.id))
                    else toast.error(result.error)
                  } finally {
                    setBusy(false)
                  }
                }}
              >
                <HugeiconsIcon icon={Add01Icon} />
                New note
              </Button>
            </div>
            <div className="divide-y rounded-2xl border bg-card px-3 shadow-xs">
              {list.map((n) => (
                <Link
                  className="flex items-center gap-3 py-3 text-sm hover:text-brand-accent"
                  href={path(n.id)}
                  prefetch={false}
                  key={n.id}
                >
                  <HugeiconsIcon icon={File01Icon} size={16} />
                  <span className="flex-1 truncate">{n.title}</span>
                  <span className="text-xs text-muted-foreground">
                    {new Date(n.updatedAt).toLocaleDateString()}
                  </span>
                  <HugeiconsIcon icon={ArrowRight01Icon} size={14} />
                </Link>
              ))}
              {!list.length && (
                <p className="p-5 text-center text-sm text-muted-foreground">
                  No notes found
                </p>
              )}
            </div>
          </div>
        ) : (
          <PluginView p={p} workspace={workspace} noteId={null} />
        )}
      </div>
    </main>
  )
}
