"use client"
import { core } from "@/lib/plugins/choices"
import { PluginConfiguration } from "./plugin-configuration"

import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "./ui/dialog"
import { useCallback, useEffect, useState } from "react"
import Link from "next/link"
import { HugeiconsIcon } from "@hugeicons/react"
import {
  Setting07Icon,
  Download01Icon,
  Store01Icon,
} from "@hugeicons/core-free-icons"
import { toast } from "sonner"
import { call, encode } from "@/lib/plugins/client"
import type { Active } from "@/lib/plugins/manifest"
import { context, usePlugins } from "./plugin-host"
import {
  PluginRow,
  Details,
  settingsPath,
  viewPath,
  viewTitle,
} from "./plugin-ui"
import {
  SettingsGroup,
  SettingsPage,
  SettingsRow,
  SettingsSwitch,
} from "./settings-layout"
import { Button, buttonVariants } from "./ui/button"
import { Input } from "./ui/input"
import { Switch } from "./ui/switch"
type FileRow = { name: string; content: string; _id: string }
const fail = (e: Error) => toast.error(e.message)
function Files({ workspace, p }: { workspace: string; p: Active }) {
  const [rows, set] = useState<FileRow[]>([])
  const refresh = useCallback(
    () => call<FileRow[]>("files", context(workspace, p)).then(set),
    [workspace, p],
  )
  useEffect(() => {
    void refresh().catch(fail)
  }, [refresh])
  return (
    <div className="space-y-2 text-sm">
      <label className={buttonVariants({ variant: "outline" })}>
        Import .{p.m.extensions.join(", .")}
        <Input
          type="file"
          className="sr-only"
          accept={p.m.extensions.map((x) => "." + x).join(",")}
          onChange={async (e) => {
            const file = e.target.files?.[0]
            if (file)
              try {
                await call("saveFile", {
                  ...context(workspace, p),
                  name: file.name,
                  content: await encode(file),
                })
                await refresh()
              } catch (e) {
                fail(e as Error)
              }
          }}
        />
      </label>
      {rows.map((row) => (
        <a
          key={row._id}
          className="flex items-center gap-2 rounded-lg bg-muted/50 px-3 py-2 hover:bg-muted"
          download={row.name}
          href={"data:application/octet-stream;base64," + row.content}
        >
          <HugeiconsIcon icon={Download01Icon} size={16} />
          Download {row.name}
        </a>
      ))}
    </div>
  )
}
export function PluginSettings({
  admin,
  id,
}: {
  admin?: boolean
  id?: string
}) {
  const {
    manager,
    items,
    choices,
    workspace,
    name,
    slug,
    loaded,
    reload,
    failed,
  } = usePlugins()
  const [busy, setBusy] = useState(false)
  const [activation, setActivation] = useState<"personal" | "workspace">(
    "personal",
  )
  const [confirm, setConfirm] = useState<Active>()
  async function action(p: Active, op: string, args: object) {
    setBusy(true)
    try {
      await call(op, { ...context(workspace, p), ...args })
      await reload()
      setConfirm(undefined)
      toast.success("Plugin settings saved")
    } catch (e) {
      fail(e as Error)
    } finally {
      setBusy(false)
    }
  }
  const p = items.find((p) => p.m.id === id && p.active)
  if (failed)
    return (
      <p className="p-6 text-sm" role="alert">
        Couldn’t load workspace plugins.{" "}
        <Button variant="link" onClick={() => reload().catch(fail)}>
          Retry
        </Button>
      </p>
    )
  if (!loaded) return <p className="p-6 text-sm">Loading plugins…</p>
  if (!p)
    return (
      <SettingsPage
        title="Plugins"
        description={"Manage views, editor tools and themes in " + name + "."}
      >
        {admin && (
          <SettingsGroup
            title="Community plugins"
            description="Install plugins for this instance, review risks and check for updates."
          >
            <Link
              className={buttonVariants({ variant: "outline" })}
              href="/admin/plugins"
            >
              <HugeiconsIcon icon={Store01Icon} />
              Open plugin store
            </Link>
          </SettingsGroup>
        )}
        {(["personal", "workspace", "instance"] as const).map((scope) => {
          if (
            (scope === "workspace" && !manager) ||
            (scope === "instance" && !admin)
          )
            return null
          const options = items.filter((item) =>
            item.enabledScopes.includes(scope),
          )
          const names = [
            ...new Set(options.flatMap((p) => p.m.replaces)),
          ].filter((name) => scope === "instance" || !core(name))
          if (!names.length) return null
          return (
            <SettingsGroup
              key={scope}
              title={"Replacements · " + scope}
              description="Choose one implementation per feature. Changes to authentication and collaboration require a restart."
            >
              {names.map((name) => {
                const choice = choices.find(
                  (c) => c.name === name && c.scope === scope,
                )
                const available = options.filter((p) =>
                  p.m.replaces.includes(name),
                )
                return (
                  <label
                    key={name}
                    className="flex items-center justify-between gap-4 py-2 text-sm"
                  >
                    <span>
                      {name.replaceAll("-", " ")}{" "}
                      {choice?.pending !== undefined && " · Restart pending"}
                    </span>
                    <select
                      disabled={busy}
                      className="rounded-md border bg-background p-2"
                      value={choice?.pending ?? choice?.plugin ?? ""}
                      onChange={async (e) => {
                        const plugin = e.target.value
                        setBusy(true)
                        try {
                          await call("choose", {
                            workspace,
                            scope,
                            name,
                            plugin: plugin || undefined,
                          })
                          await reload()
                        } catch (error) {
                          fail(error as Error)
                        } finally {
                          setBusy(false)
                        }
                      }}
                    >
                      <option value="">Backtick default</option>
                      {available.map((p) => (
                        <option key={p.hash} value={p.m.id}>
                          {p.m.name}
                        </option>
                      ))}
                    </select>
                  </label>
                )
              })}
            </SettingsGroup>
          )
        })}
        <SettingsGroup
          title="Extensions"
          description={
            manager
              ? "Personal switches affect your account. Workspace switches affect all members."
              : "Choose a plugin to customize your preferences."
          }
        >
          {!items.length && (
            <p className="text-sm text-muted-foreground">
              No plugins available in this workspace.
            </p>
          )}
          {items.map((item) => (
            <PluginRow
              key={item.hash}
              m={item.m}
              summary={item.m.description.split(/(?<=\.) /)[0]}
            >
              {item.active && (
                <Link
                  href={settingsPath(item.m)}
                  aria-label={item.m.name + " settings"}
                  className={buttonVariants({
                    variant: "ghost",
                    size: "icon-sm",
                  })}
                >
                  <HugeiconsIcon icon={Setting07Icon} />
                </Link>
              )}
              {(["personal", "workspace"] as const).map((scope) =>
                item.m.scopes.includes(scope) &&
                (scope === "personal" || manager) ? (
                  <label
                    key={scope}
                    className="flex items-center gap-2 text-sm"
                  >
                    {scope}
                    <Switch
                      aria-label={item.m.name + " " + scope}
                      checked={item.enabledScopes.includes(scope)}
                      disabled={busy}
                      onCheckedChange={() => {
                        setActivation(scope)
                        setConfirm(item)
                      }}
                    />
                  </label>
                ) : null,
              )}
            </PluginRow>
          ))}
        </SettingsGroup>
        <Dialog
          open={!!confirm}
          onOpenChange={(open) => {
            if (!open) setConfirm(undefined)
          }}
        >
          {confirm && (
            <DialogContent className="max-h-[90dvh] overflow-auto">
              <DialogHeader>
                <DialogTitle>
                  {confirm.enabledScopes.includes(activation)
                    ? "Disable"
                    : "Enable"}{" "}
                  {confirm.m.name}?
                </DialogTitle>
                <DialogDescription>
                  {activation === "workspace"
                    ? "This affects everyone in " + name + "."
                    : "This affects your account."}
                </DialogDescription>
              </DialogHeader>
              <Details m={confirm.m} />
              <DialogFooter>
                <Button variant="outline" onClick={() => setConfirm(undefined)}>
                  Cancel
                </Button>
                <Button
                  disabled={busy}
                  onClick={() =>
                    action(confirm, "grant", {
                      scope: activation,
                      active: !confirm.enabledScopes.includes(activation),
                    })
                  }
                >
                  {confirm.enabledScopes.includes(activation)
                    ? "Disable"
                    : "Enable"}{" "}
                  · {activation}
                </Button>
              </DialogFooter>
            </DialogContent>
          )}
        </Dialog>
      </SettingsPage>
    )
  const { m } = p

  return (
    <SettingsPage
      title={m.name}
      description={"Your preferences in " + name + "."}
    >
      <SettingsGroup title="Preferences">
        {m.theme && (
          <SettingsSwitch
            title="Use this theme"
            description={
              <span className="mt-2 flex gap-1">
                {Object.values(m.theme).map((v, i) => (
                  <span
                    className="size-5 rounded-full border"
                    style={{ backgroundColor: v }}
                    key={i}
                  />
                ))}
              </span>
            }
            checked={p.theme}
            disabled={busy}
            onCheckedChange={(active) => action(p, "preferences", { active })}
          />
        )}
        {m.view && (
          <SettingsRow title="View">
            <Link
              className={buttonVariants({ variant: "outline" })}
              href={viewPath(slug, m)}
            >
              Open {viewTitle(m)}
            </Link>
          </SettingsRow>
        )}
        {!!m.extensions.length && (
          <SettingsRow title="Files">
            <Files workspace={workspace} p={p} />
          </SettingsRow>
        )}
      </SettingsGroup>
      <PluginConfiguration p={p} workspace={workspace} scope="personal" />
      {manager && (
        <PluginConfiguration p={p} workspace={workspace} scope="workspace" />
      )}
      {m.jobs && (
        <SettingsGroup
          title="Automations"
          description={
            m.jobs.action
              ? "Approve the " + m.jobs.action + " action before starting."
              : undefined
          }
        >
          {(["personal", "shared"] as const).map((kind) =>
            kind === "shared" && !manager ? null : (
              <SettingsRow
                key={kind}
                title={kind === "shared" ? "Workspace" : "Personal"}
                description={p[kind] ? "Running" : "Stopped"}
              >
                <form
                  className="flex flex-wrap gap-2"
                  onSubmit={(e) => {
                    e.preventDefault()
                    void action(p, "connectJob", {
                      shared: kind === "shared",
                      active: !p[kind],
                    })
                    e.currentTarget.reset()
                  }}
                >
                  <Button disabled={busy} variant="outline" type="submit">
                    {p[kind] ? "Stop" : "Start"} {kind} automation
                  </Button>
                </form>
              </SettingsRow>
            ),
          )}
        </SettingsGroup>
      )}
      {!!m.commands.length && (
        <SettingsGroup
          title="Editor commands"
          description="Available from the command palette and formatting menu."
        >
          {m.commands.map((c, i) => (
            <div key={i} className="flex justify-between py-1 text-sm">
              {c.name}
              {c.shortcut && <kbd>Ctrl / ⌘ ⇧ {c.shortcut.toUpperCase()}</kbd>}
            </div>
          ))}
        </SettingsGroup>
      )}
      <SettingsGroup title="About">
        <Details m={m} />
      </SettingsGroup>
    </SettingsPage>
  )
}
