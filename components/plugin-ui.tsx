import {
  BubbleChatIcon,
  Calendar03Icon,
  CheckListIcon,
  KanbanIcon,
  PaintBoardIcon,
  PuzzleIcon,
  Search01Icon,
} from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import type { Manifest } from "@/lib/plugins/manifest"
import { Input } from "./ui/input"
import { cn } from "@/lib/utils"

export const presentation = (m:Manifest)=>m.presentation??{}
export const noteView = (m: Manifest) => {
  const scope = presentation(m).scope
  return scope
    ? scope === "note"
    : m.permissions.includes("editor.read") ||
        m.permissions.includes("editor.write")
}
export const viewTitle = (m: Manifest) => presentation(m).title ?? m.name
export const viewPath = (slug: string, m: Manifest) =>
  `/w/${slug}/plugins/${m.id}`
export const settingsPath = (m: Manifest) => "/settings/plugins/" + m.id
function appearance(m: Manifest) {
  if (m.theme || presentation(m).icon === "theme")
    return [
      PaintBoardIcon,
      "bg-sky-500/10 text-sky-600 dark:text-sky-300",
    ] as const
  switch (presentation(m).icon) {
    case "calendar":
      return [
        Calendar03Icon,
        "bg-orange-500/10 text-orange-600 dark:text-orange-300",
      ] as const
    case "chat":
      return [
        BubbleChatIcon,
        "bg-violet-500/10 text-violet-600 dark:text-violet-300",
      ] as const
    case "board":
      return [
        KanbanIcon,
        "bg-blue-500/10 text-blue-600 dark:text-blue-300",
      ] as const
    case "tasks":
      return [
        CheckListIcon,
        "bg-emerald-500/10 text-emerald-600 dark:text-emerald-300",
      ] as const
    default:
      return [PuzzleIcon, "bg-muted text-muted-foreground"] as const
  }
}
export const pluginIcon = (m: Manifest) => appearance(m)[0]
export function PluginMark({ m }: { m: Manifest }) {
  const [icon, color] = appearance(m)
  return (
    <span
      className={cn(
        "grid size-10 shrink-0 place-items-center rounded-xl",
        color,
      )}
    >
      <HugeiconsIcon icon={icon} size={21} />
    </span>
  )
}
export function Search({
  label,
  value,
  onChange,
}: {
  label: string
  value: string
  onChange: (s: string) => void
}) {
  return (
    <div className="relative min-w-0 flex-1">
      <HugeiconsIcon
        icon={Search01Icon}
        className="pointer-events-none absolute start-3 top-1/2 z-10 size-4 -translate-y-1/2 text-muted-foreground"
      />
      <Input
        type="search"
        className="ps-9"
        placeholder={label}
        aria-label={label}
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
    </div>
  )
}
export function PluginRow({
  m,
  children,
  summary,
}: {
  m: Manifest
  children: React.ReactNode
  summary?: string
}) {
  return (
    <section className="flex items-center gap-3 border-b py-4 first:pt-0 last:border-b-0 last:pb-0">
      <PluginMark m={m} />
      <div className="min-w-0 flex-1">
        <h3 className="text-sm font-semibold wrap-anywhere">
          {m.name}{" "}
          <span className="ms-1 text-xs font-normal text-muted-foreground">
            v{m.version}
          </span>
        </h3>
        <p className="mt-0.5 line-clamp-2 text-xs leading-5 text-muted-foreground wrap-anywhere">
          {summary ?? m.description}
        </p>
      </div>
      <div className="flex shrink-0 items-center gap-2">{children}</div>
    </section>
  )
}
const access = {
  "editor.read": "Read the current note",
  "editor.write": "Edit the current note",
  "notes.read": "Read note titles and metadata",
  storage: "Store plugin data",
  automation: "Run background jobs",
  network: "Connect to an external service",
  files: "Import and save plugin files",
}
export function Details({ m }: { m: Manifest }) {
  return (
    <div className="grid gap-4 text-sm wrap-anywhere">
      <div className="flex items-center gap-3">
        <PluginMark m={m} />
        <div>
          <h3 className="font-semibold">
            {m.name} · v{m.version}
          </h3>
          <span className="text-xs text-muted-foreground">
            {m.author} · {m.license}{" "}
            {m.repository && (
              <a
                href={m.repository}
                target="_blank"
                rel="noreferrer"
                className="ms-2 underline"
              >
                Source
              </a>
            )}
          </span>
        </div>
      </div>
      <p>{m.description}</p>
      <div className="rounded-xl bg-muted/60 p-3">
        <h4 className="mb-1 font-medium">Permissions</h4>
        {m.permissions.length ? (
          <ul className="list-inside list-disc text-muted-foreground">
            {m.permissions.map((a) => (
              <li key={a}>{access[a]}</li>
            ))}
          </ul>
        ) : (
          "No permissions requested"
        )}
        {m.actions.map(a=><p key={a.id} className="mt-1 text-xs">{a.label} · {a.scope} · {a.method} {a.url}</p>)}
        {m.settings.map(s=><p key={s.scope} className="mt-1 text-xs">{s.scope} settings · {s.custom?"Custom interface":"Form"}</p>)}
      </div>
    </div>
  )
}
