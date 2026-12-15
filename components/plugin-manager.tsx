"use client"
import { useEffect, useState } from "react"
import { SettingsPage } from "./settings-layout"
import { Button } from "./ui/button"
import { Input } from "./ui/input"
import { call, encode } from "@/lib/plugins/client"
import { newer, type Manifest, type Plugin } from "@/lib/plugins/manifest"
import { toast } from "sonner"
type State = {
  config: { url: string; key: string; connected: boolean }
  installed: Plugin[]
  safe: boolean
}
type Release = { m: Manifest; hash: string; category: string; changes: string }
type Source = { source: string; hash?: string; zip?: string }
const tabs = ["Installed", "Community", "Updates", "Settings"] as const
const fail = (e: Error) => toast.error(e.message)
const card = "rounded-xl border bg-card p-4 space-y-3 text-sm"
function Details({ m }: { m: Manifest }) {
  return (
    <div className="space-y-1">
      <h3 className="font-medium">
        {m.name}{" "}
        <span className="text-xs text-muted-foreground">
          v{m.version} · {m.author}
        </span>
      </h3>
      <p className="text-muted-foreground">{m.description}</p>
      <p className="text-xs break-all">
        {m.id} · {m.license}{" "}
        {m.repository && (
          <a
            href={m.repository}
            rel="noreferrer"
            target="_blank"
            className="underline"
          >
            Source
          </a>
        )}
      </p>
      <p className="text-xs break-all">
        Permissions · {m.permissions.join(", ") || "None"} {m.jobs?.endpoint}
      </p>
    </div>
  )
}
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
  const reload = () => call<State>("admin").then(set)
  useEffect(() => {
    void reload().catch(fail)
  }, [])
  async function run(fn: () => Promise<unknown>) {
    pending(true)
    try {
      await fn()
      await reload()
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
    window.document.getElementById("plugins-top")?.scrollIntoView()
  }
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
      (tab !== "Updates" ||
        installed.some(
          (p) => p.m.id === r.m.id && newer(r.m.version, p.m.version),
        )),
  )
  return (
    <SettingsPage
      title="Plugins"
      description="Install extensions for this instance. Workspace administrators choose which ones to activate."
    >
      <nav id="plugins-top" className="flex flex-wrap gap-1">
        {tabs.map((t) => (
          <Button
            key={t}
            variant={tab === t ? "secondary" : "ghost"}
            onClick={() => {
              select(t)
              preview(undefined)
              query("")
            }}
          >
            {t}
          </Button>
        ))}
      </nav>
      {state.safe && <p>Safe mode is on. Plugin code is inactive.</p>}
      <fieldset disabled={busy} className="min-w-0 space-y-4">
        {review ? (
          <section className={card}>
            <h2 className="font-semibold">
              {review.from
                ? "Update from " + review.from
                : "Review installation"}
            </h2>
            <Details m={review.m} />
            <p className="text-xs break-all">
              {review.source.source} · SHA-256 {review.hash}
            </p>
            <p>
              Only install code you trust. Installation leaves the plugin
              disabled until you enable it and approve workspace access.
            </p>
            <div className="flex gap-2">
              <Button
                onClick={() =>
                  run(async () => {
                    await call("install", {
                      ...review.source,
                      hash: review.hash,
                    })
                    preview(undefined)
                    select("Installed")
                    query("")
                  })
                }
              >
                Approve and install
              </Button>
              <Button variant="outline" onClick={() => preview(undefined)}>
                Cancel
              </Button>
            </div>
          </section>
        ) : (
          <>
            {tab === "Installed" ? (
              <>
                <form
                  className={card}
                  onSubmit={(e) => {
                    e.preventDefault()
                    const source = String(
                      new FormData(e.currentTarget).get("url"),
                    )
                    void run(() => inspect({ source }))
                  }}
                >
                  <h2 className="font-medium">Install a plugin</h2>
                  <div className="flex gap-2">
                    <Input
                      name="url"
                      type="url"
                      required
                      placeholder="GitHub repository or HTTPS release ZIP"
                    />
                    <Button type="submit">Review</Button>
                  </div>
                  <label className="block text-xs">
                    Or upload a ZIP up to 2 MiB
                    <Input
                      type="file"
                      accept=".zip"
                      className="mt-2"
                      onChange={(e) => {
                        const f = e.target.files?.[0]
                        if (f)
                          void run(async () =>
                            inspect({ source: "zip", zip: await encode(f) }),
                          )
                      }}
                    />
                  </label>
                </form>
                {installed.length > 0 ? (
                  <Input
                    placeholder="Search installed plugins"
                    value={search}
                    onChange={(e) => query(e.target.value)}
                  />
                ) : (
                  <p className="text-sm text-muted-foreground">
                    No plugins installed yet.
                  </p>
                )}
                {installed
                  .filter((p) => matches(p.m))
                  .map((p) => {
                    const action = (op: string, purge = false) =>
                      run(() => call(op, { id: p.m.id, hash: p.hash, purge }))
                    return (
                      <section key={p.m.id} className={card}>
                        <Details m={p.m} />
                        <div className="flex flex-wrap gap-2">
                          <Button
                            variant={p.enabled ? "secondary" : "default"}
                            onClick={() =>
                              action(p.enabled ? "disable" : "enable")
                            }
                          >
                            {p.enabled ? "Disable" : "Enable"}
                          </Button>
                          {p.source.startsWith("https:") && (
                            <Button
                              variant="outline"
                              onClick={() =>
                                run(() => inspect({ source: p.source }))
                              }
                            >
                              Check release
                            </Button>
                          )}
                          {p.previous && (
                            <Button
                              variant="outline"
                              onClick={() => action("rollback")}
                            >
                              Roll back
                            </Button>
                          )}
                          <Button
                            variant="ghost"
                            onClick={() => {
                              if (
                                confirm(
                                  "Uninstall " +
                                    p.m.name +
                                    " and keep its data?",
                                )
                              )
                                void action("remove")
                            }}
                          >
                            Remove
                          </Button>
                          <Button
                            variant="ghost"
                            className="text-destructive"
                            onClick={() => {
                              if (
                                confirm(
                                  "Permanently remove this plugin and delete all its data across every workspace?",
                                )
                              )
                                void action("remove", true)
                            }}
                          >
                            Remove and erase data
                          </Button>
                        </div>
                        <details>
                          <summary>Source, versions and activity</summary>
                          <p className="break-all">{p.source}</p>
                          {p.history.map((h) => (
                            <p key={h} className="text-xs break-all">
                              {h}
                            </p>
                          ))}
                          {p.logs
                            .slice()
                            .reverse()
                            .map((l, i) => (
                              <p key={i}>{l}</p>
                            ))}
                        </details>
                      </section>
                    )
                  })}
              </>
            ) : tab === "Settings" || !config.connected ? (
              <form
                className={card}
                onSubmit={(e) => {
                  e.preventDefault()
                  const fields = Object.fromEntries(
                    new FormData(e.currentTarget),
                  )
                  void run(async () => {
                    await call("connect", {
                      ...fields,
                      connected: !config.connected,
                    })
                    setCatalog(undefined)
                    select(config.connected ? "Settings" : "Community")
                  })
                }}
              >
                <h2 className="font-medium">
                  {config.connected
                    ? "Community connected"
                    : "Connect to Backtick Community?"}
                </h2>
                <p>
                  The registry can see your server IP and requested releases.
                  Browsing and update checks happen only on request. Installed
                  plugins work offline. Connecting does not send notes or
                  account details.
                </p>
                <label className="block">
                  Registry URL
                  <Input
                    name="source"
                    type="url"
                    required
                    readOnly={config.connected}
                    defaultValue={config.url}
                  />
                </label>
                <label className="block">
                  Trusted Ed25519 public key
                  <Input
                    name="key"
                    required
                    readOnly={config.connected}
                    defaultValue={config.key}
                  />
                </label>
                <Button type="submit">
                  {config.connected ? "Disconnect" : "Connect to Community"}
                </Button>
              </form>
            ) : (
              <>
                <div className="flex gap-2">
                  <Input
                    value={search}
                    placeholder="Search plugins, categories or publishers"
                    onChange={(e) => query(e.target.value)}
                  />
                  <Button
                    onClick={() =>
                      run(async () =>
                        setCatalog(await call<Release[]>("catalog")),
                      )
                    }
                  >
                    {tab === "Updates"
                      ? "Check for updates"
                      : "Browse registry"}
                  </Button>
                </div>
                {releases?.length === 0 && <p>No matching releases.</p>}
                {releases?.map((r) => (
                  <section className={card} key={r.hash}>
                    <Details m={r.m} />
                    <p>
                      {r.category} · {r.changes}
                    </p>
                    <Button
                      onClick={() =>
                        run(() => inspect({ source: "registry", hash: r.hash }))
                      }
                    >
                      Review release
                    </Button>{" "}
                    <Button
                      variant="ghost"
                      onClick={() =>
                        run(async () => {
                          await call("report", { hash: r.hash })
                          toast.success("Release reported")
                        })
                      }
                    >
                      Report
                    </Button>
                  </section>
                ))}
              </>
            )}
          </>
        )}
      </fieldset>
    </SettingsPage>
  )
}
