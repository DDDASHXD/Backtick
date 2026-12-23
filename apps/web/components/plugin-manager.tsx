"use client"
import { PluginConfiguration } from "./plugin-configuration"
import { useEffect, useState } from "react"
import { SettingsPage, SettingsGroup, SettingsRow } from "./settings-layout"
import { Button } from "./ui/button"
import { Input } from "./ui/input"
import { call, encode } from "@/lib/plugins/client"
import { newer, type Manifest, type Plugin } from "@/lib/plugins/manifest"
import { toast } from "sonner"
import Link from "next/link"
import { HugeiconsIcon } from "@hugeicons/react"
import {
  Add01Icon,
  MoreHorizontalIcon,
  RefreshIcon,
} from "@hugeicons/core-free-icons"
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
  DialogHeader,
  DialogFooter,
} from "./ui/dialog"
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
} from "./ui/dropdown-menu"
import { Switch } from "./ui/switch"
import { Tabs, TabsList, TabsTrigger } from "./ui/tabs"
import { PluginMark, PluginRow, Details, Search } from "./plugin-ui"
import { usePlugins } from "./plugin-host"
type State = {
  config: { url: string; connected: boolean }
  installed: Plugin[]
  safe: boolean
}
type Release = {
  m: Manifest
  hash: string
  category: string
  repository: string
  changes?: string
}
type Source = {
  repository?: string
  source: string
  hash?: string
  zip?: string
}
const tabs = ["Installed", "Community", "Updates", "Settings"] as const
const fail = (e: Error) => toast.error(e.message)
export function PluginManager() {
  const [state, set] = useState<State>(),
    [tab, select] = useState<(typeof tabs)[number]>("Installed"),
    [search, query] = useState(""),
    [catalog, setCatalog] = useState<Release[]>(),
    [review, preview] = useState<{
      m: Manifest
      hash: string
      from?: string
      source: Source
    }>(),
    [busy, pending] = useState(false)
  const [trusted, trust] = useState("")
  const [dialog, open] = useState<
    "install" | "details" | "remove" | "purge" | "disable" | "rollback"
  >()
  const [selected, pick] = useState<Plugin>()
  const [category, filter] = useState("")
  const { reload: refresh } = usePlugins()
  const [error, setError] = useState("")
  const reload = () => call<State>("admin").then(set)
  useEffect(() => {
    void reload().catch((e) => setError(e.message))
  }, [])
  async function run(fn: () => Promise<unknown>) {
    pending(true)
    try {
      await fn()
      await reload()
      await refresh()
    } catch (e) {
      fail(e as Error)
    } finally {
      pending(false)
    }
  }
  async function inspect(source: Source) {
    const result = await call<{ m: Manifest; hash: string; from?: string }>(
      "review",
      source,
    )
    preview({ ...result, source })
    open(undefined)
  }
  if (error)
    return (
      <p className="p-6" role="alert">
        {error}
      </p>
    )
  if (!state) return <p className="p-6">Loading plugins…</p>
  const { installed, config } = state
  const matches = (m: Manifest, extra = "") =>
    [m.name, m.description, m.author, extra]
      .join(" ")
      .toLowerCase()
      .includes(search.toLowerCase())
  const releases = catalog?.filter(
    (r) =>
      matches(r.m, r.category) &&
      (!category || r.category === category) &&
      (tab !== "Updates" ||
        installed.some(
          (p) =>
            p.source === "registry" &&
            (p.catalogRepository ?? p.m.repository) === r.repository &&
            p.m.id === r.m.id &&
            newer(r.m.version, p.m.version),
        )),
  )
  const filtered = installed.filter((p) => matches(p.m))
  const browse = () =>
    run(async () => {
      const list = await call<Release[]>("catalog")
      setCatalog(list)
    })
  const change = (p: Plugin, op: string, purge = false) =>
    run(async () => {
      await call(op, { id: p.m.id, hash: p.hash, purge })
      open(undefined)
    })
  const close = () => {
    open(undefined)
    preview(undefined)
    trust("")
  }
  const same = review?.from === review?.m.version
  return (
    <SettingsPage
      title="Plugin store"
      description="Install and manage plugins for this instance. Only enable trusted code. All extensions have unrestricted access."
    >
      <Tabs
        value={tab}
        onValueChange={(v) => {
          const next = v as typeof tab
          select(next)
          query("")
          filter("")
          if (
            config.connected &&
            (next === "Community" || next === "Updates") &&
            !catalog
          )
            void browse()
        }}
      >
        <TabsList className="h-10 w-full sm:w-fit">
          {tabs.map((t) => (
            <TabsTrigger
              className="px-1 text-xs sm:px-4 sm:text-sm"
              key={t}
              value={t}
              disabled={busy}
            >
              {t}
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>
      <a className="text-sm underline" href="/api/extension-recovery">
        Open extension recovery
      </a>
      {state.safe && (
        <p role="status" className="rounded-lg bg-muted p-3 text-sm">
          Safe mode is on. Plugin code is inactive.
        </p>
      )}
      {tab === "Installed" ? (
        <>
          <div className="flex items-center gap-2">
            <Search
              label="Search installed plugins"
              value={search}
              onChange={query}
            />
            <Button onClick={() => open("install")}>
              <HugeiconsIcon icon={Add01Icon} />
              Install
            </Button>
          </div>
          <SettingsGroup
            title={"Installed · " + installed.length}
            description={
              <>
                Enabled plugins are available in{" "}
                <Link className="underline" href="/settings/plugins">
                  workspace plugin settings
                </Link>
                .
              </>
            }
          >
            {!filtered.length && (
              <p className="py-4 text-center text-sm text-muted-foreground">
                {installed.length
                  ? "No matching plugins."
                  : "Find your first plugin in Community or install from GitHub or ZIP."}
              </p>
            )}
            {filtered.map((p) => (
              <PluginRow
                key={p.hash}
                m={p.m}
                summary={
                  p.m.author +
                  " · " +
                  (p.enabled ? "Enabled" : "Disabled") +
                  (p.pending || p.pendingHash
                    ? " · Restart to " + (p.pending ?? "update")
                    : "")
                }
              >
                <Switch
                  aria-label={p.m.name}
                  checked={p.enabled}
                  disabled={busy}
                  onCheckedChange={() => {
                    if (!p.enabled) void change(p, "enable")
                    else {
                      pick(p)
                      open("disable")
                    }
                  }}
                />
                <DropdownMenu>
                  <DropdownMenuTrigger
                    render={
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        aria-label={p.m.name + " actions"}
                      />
                    }
                  >
                    <HugeiconsIcon icon={MoreHorizontalIcon} />
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end">
                    <DropdownMenuItem
                      onClick={() => {
                        pick(p)
                        open("details")
                      }}
                    >
                      Details and activity
                    </DropdownMenuItem>
                    {p.source.startsWith("https:") && (
                      <DropdownMenuItem
                        onClick={() => run(() => inspect({ source: p.source }))}
                      >
                        Check release
                      </DropdownMenuItem>
                    )}
                    {p.previous && (
                      <DropdownMenuItem
                        onClick={() => {
                          pick(p)
                          open("rollback")
                        }}
                      >
                        Roll back
                      </DropdownMenuItem>
                    )}
                    <DropdownMenuSeparator />
                    <DropdownMenuItem
                      className="text-destructive"
                      onClick={() => {
                        pick(p)
                        open("remove")
                      }}
                    >
                      Remove
                    </DropdownMenuItem>
                    <DropdownMenuItem
                      className="text-destructive"
                      onClick={() => {
                        pick(p)
                        open("purge")
                      }}
                    >
                      Remove and erase data
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </PluginRow>
            ))}
          </SettingsGroup>
        </>
      ) : tab === "Settings" || !config.connected ? (
        <SettingsGroup
          title={
            config.connected
              ? "Community connected"
              : "Connect to Backtick Community?"
          }
          description="Browsing and checking for updates shares your server IP and requested releases with GitHub. Catalog requests exclude notes and account details. Installed extensions control their own network requests."
        >
          <form
            onSubmit={(e) => {
              e.preventDefault()
              const fields = Object.fromEntries(new FormData(e.currentTarget))
              void run(async () => {
                await call("connect", {
                  ...fields,
                  connected: !config.connected,
                })
                setCatalog(undefined)
                filter("")
                select("Settings")
              })
            }}
          >
            <SettingsRow title="GitHub catalog repository" htmlFor="source">
              <Input
                id="source"
                name="source"
                type="url"
                required
                readOnly={config.connected}
                defaultValue={config.url}
              />
            </SettingsRow>
            <div className="flex justify-end pt-3">
              <Button
                type="submit"
                disabled={busy}
                variant={config.connected ? "outline" : "default"}
              >
                {config.connected ? "Disconnect" : "Connect to Community"}
              </Button>
            </div>
          </form>
        </SettingsGroup>
      ) : (
        <>
          <div className="flex items-center gap-2">
            <Search
              label="Search plugins, categories or publishers"
              value={search}
              onChange={query}
            />
            <Button
              variant="outline"
              aria-label={
                tab === "Updates" ? "Check for updates" : "Refresh catalog"
              }
              disabled={busy}
              onClick={browse}
            >
              <HugeiconsIcon icon={RefreshIcon} />
              <span className="hidden sm:inline">
                {tab === "Updates" ? "Check for updates" : "Refresh"}
              </span>
            </Button>
          </div>
          {tab === "Community" && catalog && (
            <div className="flex flex-wrap gap-1">
              {["", ...new Set(catalog.map((r) => r.category))].map((c) => (
                <Button
                  key={c}
                  variant={category === c ? "secondary" : "ghost"}
                  className="rounded-full"
                  size="sm"
                  aria-pressed={category === c}
                  onClick={() => filter(c)}
                >
                  {c || "All"}
                </Button>
              ))}
            </div>
          )}
          <div className="grid gap-3 @xl/settings:grid-cols-2">
            {releases?.map((r) => {
              const local = installed.find((p) => p.m.id === r.m.id)
              const current = local && !newer(r.m.version, local.m.version)
              return (
                <article
                  className="flex min-w-0 flex-col gap-3 rounded-2xl border bg-card p-4 text-sm shadow-xs"
                  key={r.hash}
                >
                  <div className="flex items-center gap-3">
                    <PluginMark m={r.m} />
                    <div className="min-w-0 flex-1">
                      <h3 className="truncate font-semibold">{r.m.name}</h3>
                      <span className="text-xs text-muted-foreground">
                        {r.category} · {r.m.author}
                      </span>
                    </div>
                    <a
                      href={r.repository}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-xs underline underline-offset-4"
                    >
                      GitHub
                    </a>
                  </div>
                  <p className="line-clamp-3 text-muted-foreground wrap-anywhere">
                    {tab === "Updates" && r.changes
                      ? r.changes
                      : r.m.description}
                  </p>
                  <div className="mt-auto flex items-center justify-between gap-2 pt-1">
                    <span className="text-xs text-muted-foreground">
                      v{r.m.version}
                    </span>
                    <Button
                      disabled={busy || !!current}
                      size="sm"
                      variant={current ? "outline" : "default"}
                      onClick={() =>
                        run(() =>
                          inspect({
                            source: "registry",
                            repository: r.repository,
                            hash: r.hash,
                          }),
                        )
                      }
                    >
                      {current
                        ? "Installed"
                        : local
                          ? "Review update"
                          : "Review release"}
                    </Button>
                  </div>
                </article>
              )
            })}
          </div>
          {!releases?.length && (
            <p className="py-6 text-center text-sm text-muted-foreground">
              {busy
                ? "Checking catalog…"
                : !catalog
                  ? "Refresh to retry."
                  : tab === "Updates" && !search
                    ? "All plugins are up to date."
                    : "No matching releases."}
            </p>
          )}
        </>
      )}
      <Dialog
        open={!!dialog || !!review}
        onOpenChange={(v) => {
          if (!v && !busy) close()
        }}
      >
        <DialogContent className="max-h-[90dvh] overflow-auto sm:max-w-lg">
          {review ? (
            <>
              <DialogHeader>
                <DialogTitle>
                  {same
                    ? "Installed release"
                    : review.from
                      ? "Update from " + review.from
                      : "Review installation"}
                </DialogTitle>
                <DialogDescription>
                  {same
                    ? "This version is already installed."
                    : "Only install code you trust. This extension has full control of the instance."}
                </DialogDescription>
              </DialogHeader>
              <Details m={review.m} />
              {!!review.m.mounts?.length && (
                <p className="break-all text-sm">Public routes can override built-in pages at {review.m.mounts.join(", ")} and all paths below them.</p>
              )}
              {!same && (
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={trusted === review.hash}
                    onChange={(e) => trust(e.target.checked ? review.hash : "")}
                  />
                  I understand the risks and trust this version.
                </label>
              )}
              <p className="break-all font-mono text-xs text-muted-foreground">
                {review.source.repository ?? review.source.source} · SHA-256{" "}
                {review.hash}
              </p>
              <DialogFooter>
                <Button variant="outline" onClick={close}>
                  Cancel
                </Button>
                {!same && (
                  <Button
                    disabled={busy || trusted !== review.hash}
                    onClick={() =>
                      run(async () => {
                        trust("")
                        await call("install", {
                          acknowledged: true,
                          ...review.source,
                          hash: review.hash,
                        })
                        close()
                        select("Installed")
                        query("")
                      })
                    }
                  >
                    Approve and install
                  </Button>
                )}
              </DialogFooter>
            </>
          ) : dialog === "install" ? (
            <>
              <DialogHeader>
                <DialogTitle>Install a plugin</DialogTitle>
                <DialogDescription>
                  Review a package before adding it to this instance.
                </DialogDescription>
              </DialogHeader>
              <form
                className="flex gap-2"
                onSubmit={(e) => {
                  e.preventDefault()
                  const source = String(
                    new FormData(e.currentTarget).get("url"),
                  )
                  void run(() => inspect({ source }))
                }}
              >
                <Input
                  name="url"
                  type="url"
                  required
                  placeholder="GitHub repository or HTTPS release ZIP"
                />
                <Button disabled={busy} type="submit">
                  Review
                </Button>
              </form>
              <label className="grid cursor-pointer justify-items-center gap-2 rounded-xl border border-dashed bg-muted/40 p-6 text-muted-foreground hover:bg-muted focus-within:ring-2">
                <HugeiconsIcon icon={Add01Icon} />
                <span>Choose a ZIP file · up to 32 MiB</span>
                <Input
                  className="sr-only"
                  type="file"
                  accept=".zip"
                  disabled={busy}
                  onChange={(e) => {
                    const f = e.target.files?.[0]
                    if (f)
                      void run(async () =>
                        inspect({ source: "zip", zip: await encode(f, 32 * 1024 * 1024) }),
                      )
                  }}
                />
              </label>
            </>
          ) : selected && dialog === "details" ? (
            <>
              <DialogHeader>
                <DialogTitle>Details and activity</DialogTitle>
                <DialogDescription>{selected.m.id}</DialogDescription>
              </DialogHeader>
              <Details m={selected.m} />
              {selected.enabled && (
                <PluginConfiguration p={selected} scope="instance" />
              )}
              <div className="grid gap-1 break-all text-xs text-muted-foreground">
                <strong>Source and versions</strong>
                {selected.catalogRepository ?? selected.source}
                {selected.history.map((h) => (
                  <p key={h}>{h}</p>
                ))}
                <strong className="mt-2">Recent activity</strong>
                {selected.logs
                  .slice()
                  .reverse()
                  .map((l, i) => (
                    <p key={i}>{l}</p>
                  ))}
              </div>
            </>
          ) : selected && dialog && dialog !== "details" ? (
            <>
              <DialogHeader>
                <DialogTitle>
                  {
                    {
                      remove: "Remove",
                      purge: "Permanently erase",
                      disable: "Disable",
                      rollback: "Roll back",
                    }[dialog]
                  }{" "}
                  {selected.m.name}?
                </DialogTitle>
                <DialogDescription>
                  {
                    {
                      remove:
                        "Uninstall for all workspaces and keep plugin data. Activations and connections will be removed.",
                      purge:
                        "Permanently delete the plugin and its data across every workspace. This cannot be undone.",
                      disable:
                        "Disable this plugin across all workspaces and remove its automation connections.",
                      rollback:
                        "Restore the previous release. It will start disabled.",
                    }[dialog]
                  }
                </DialogDescription>
              </DialogHeader>
              <DialogFooter>
                <Button variant="outline" onClick={close}>
                  Cancel
                </Button>
                <Button
                  disabled={busy}
                  variant="destructive"
                  onClick={() =>
                    change(
                      selected,
                      dialog === "purge" ? "remove" : dialog,
                      dialog === "purge",
                    )
                  }
                >
                  {
                    {
                      remove: "Remove",
                      purge: "Erase all data",
                      disable: "Disable",
                      rollback: "Roll back",
                    }[dialog]
                  }
                </Button>
              </DialogFooter>
            </>
          ) : null}
        </DialogContent>
      </Dialog>
    </SettingsPage>
  )
}
