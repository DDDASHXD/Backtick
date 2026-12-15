"use client"
import { useEffect, useRef, useState, useCallback } from "react"
import { toast } from "sonner"
import { Button } from "./ui/button"
import { Input } from "./ui/input"
import { Dialog, DialogContent, DialogTitle } from "./ui/dialog"
import { registerPluginAction } from "@/lib/actions/registry"
import { getEditorBridge } from "@/lib/editor-bridge"
import { updateSyntax } from "@/lib/plugins/syntax"
import { frame } from "@/lib/plugins/frame"
import { call, encode } from "@/lib/plugins/client"
import type { Active } from "@/lib/plugins/manifest"
import { z } from "zod"
type Scope = { workspace: string; noteId: string | null }
type List = { manager: boolean; items: Active[] }
type FileRow = { name: string; content: string; _id: string }
const fail = (e: Error) => toast.error(e.message)
const context = (workspace: string, p: Active) => ({
  plugin: p.m.id,
  hash: p.hash,
  workspace,
})
const edit = z.object({
  base: z.string(),
  changes: z
    .array(
      z.object({
        from: z.number().int().nonnegative(),
        to: z.number().int().nonnegative(),
        insert: z.string(),
      }),
    )
    .max(1000),
})
async function editor(scope: Scope, p: Active, write = false) {
  const id = scope.noteId
  if (!id) throw Error("Open a saved note first")
  await call("authorize", { ...context(scope.workspace, p), id, write })
  const bridge = getEditorBridge(id)
  if (!bridge) throw Error("Open the editor first")
  return bridge
}
function View({ p, workspace, noteId }: { p: Active } & Scope) {
  const ref = useRef<HTMLIFrameElement>(null)
  useEffect(() => {
    const target = ref.current?.contentWindow
    let count = 0
    const reset = setInterval(() => {
      count = 0
    }, 1000)
    async function receive(event: MessageEvent) {
      if (!target || event.source !== target || ++count > 30) return
      const { op, seq, args } = event.data
      const ctx = context(workspace, p)
      try {
        let value: unknown
        if (op === "read")
          value = (await editor({ workspace, noteId }, p)).read()
        else if (op === "edit") {
          const { base, changes } = edit.parse(args)
          ;(await editor({ workspace, noteId }, p, true)).edit(base, changes)
          value = true
        } else if (op === "settings") value = p.settings
        else if (
          [
            "find",
            "insert",
            "update",
            "delete",
            "files",
            "saveFile",
            "notes",
          ].includes(op)
        ) {
          value = await call(op, { ...args, ...ctx })
        } else throw Error("Unknown operation")
        target.postMessage({ seq, value }, "*")
      } catch (e) {
        target.postMessage({ seq, error: (e as Error).message }, "*")
      }
    }
    window.addEventListener("message", receive)
    return () => {
      clearInterval(reset)
      window.removeEventListener("message", receive)
    }
  }, [p, workspace, noteId])
  return (
    <iframe
      ref={ref}
      title={p.m.name}
      sandbox="allow-scripts"
      className="h-[65dvh] w-full rounded-lg border"
      srcDoc={frame}
      onLoad={async (e) => {
        const target = e.currentTarget.contentWindow
        try {
          const code = await call<string>("view", context(workspace, p))
          target?.postMessage({ code }, "*")
        } catch (e) {
          fail(e as Error)
        }
      }}
    />
  )
}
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
    <div className="space-y-2">
      <label>
        Import {p.m.extensions.join(", ")}
        <Input
          type="file"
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
          className="block underline"
          download={row.name}
          href={"data:application/octet-stream;base64," + row.content}
        >
          Download {row.name}
        </a>
      ))}
    </div>
  )
}
export function PluginHost({ workspace, noteId }: Scope) {
  const [state, set] = useState<List>({ manager: false, items: [] }),
    [open, show] = useState(false),
    [selected, select] = useState("")
  const reload = useCallback(async () => {
    const data = await call<List>("list", { workspace })
    set((old) => (JSON.stringify(old) === JSON.stringify(data) ? old : data))
  }, [workspace])
  useEffect(() => {
    const refresh = () =>
      void reload().catch(() => set({ manager: false, items: [] }))
    const launch = () => {
      refresh()
      select("")
      show(true)
    }
    refresh()
    const timer = setInterval(refresh, 20000)
    window.addEventListener("focus", refresh)
    window.addEventListener("backtick-plugins", launch)
    return () => {
      clearInterval(timer)
      window.removeEventListener("focus", refresh)
      window.removeEventListener("backtick-plugins", launch)
    }
  }, [reload])
  useEffect(() => {
    const active = state.items.filter((p) => p.active)
    updateSyntax(active.flatMap((p) => p.m.syntax))
    const unregister = [
      registerPluginAction({
        id: "plugin.manage",
        name: "Workspace plugins",
        category: "Workspace",
        run: () => {
          select("")
          show(true)
        },
      }),
    ]
    for (const p of active) {
      if (p.m.view)
        unregister.push(
          registerPluginAction({
            id: "plugin." + p.m.id,
            name: p.m.view,
            category: "View",
            run: () => {
              select(p.m.id)
              show(true)
            },
          }),
        )
      p.m.commands.forEach((c, i) =>
        unregister.push(
          registerPluginAction({
            id: "plugin." + p.m.id + "." + i,
            name: c.name,
            category: "Edit",
            enabled: (ctx) => !!ctx.noteId,
            shortcut: c.shortcut
              ? [{ key: c.shortcut, primary: true, shift: true }]
              : undefined,
            run: (ctx) =>
              editor({ workspace, noteId: ctx.noteId }, p, true)
                .then((b) => b.insert(c.insert))
                .catch(fail),
          }),
        ),
      )
    }
    return () => {
      unregister.forEach((f) => f())
      updateSyntax([])
    }
  }, [state, workspace])
  const theme = state.items.find((p) => p.active && p.theme)?.m.theme
  const selectedPlugin = state.items.find(
    (p) => p.m.id === selected && p.active,
  )
  async function action(p: Active, op: string, args: object) {
    try {
      await call(op, { ...context(workspace, p), ...args })
      await reload()
      toast.success("Plugin preferences saved")
    } catch (e) {
      fail(e as Error)
    }
  }
  return (
    <>
      {theme && (
        <style>
          {":root,html body{" +
            Object.entries(theme)
              .map(([k, v]) => "--" + k + ":" + v + " !important;")
              .join("") +
            "} .cm-editor .cm-content{" +
            (theme.text ? "color:" + theme.text + "!important;" : "") +
            "} .cm-editor{" +
            (theme.editor ? "background:" + theme.editor + "!important;" : "") +
            "}"}
        </style>
      )}
      <Dialog open={open} onOpenChange={show}>
        <DialogContent className="max-h-[90dvh] overflow-auto sm:max-w-3xl">
          <DialogTitle>
            {selectedPlugin?.m.name ?? "Workspace plugins"}
          </DialogTitle>
          {selectedPlugin ? (
            <>
              <Button
                variant="outline"
                className="w-fit"
                onClick={() => select("")}
              >
                All plugins
              </Button>
              <View
                key={selectedPlugin.hash + noteId}
                p={selectedPlugin}
                workspace={workspace}
                noteId={noteId}
              />
            </>
          ) : (
            <>
              {!state.items.length && (
                <p>
                  No plugins available. An administrator can enable them in
                  Admin → Plugins.
                </p>
              )}
              {state.items.map((p) => (
                <section
                  key={p.hash}
                  className="space-y-3 rounded-xl border p-4"
                >
                  <h3 className="font-semibold">
                    {p.m.name} · {p.m.version}
                  </h3>
                  <p>{p.m.description}</p>
                  <p className="text-xs text-muted-foreground break-all">
                    {p.m.permissions.join(", ")} {p.m.jobs?.endpoint}
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {state.manager && (
                      <Button
                        variant="outline"
                        onClick={() =>
                          action(p, "grant", { active: !p.active })
                        }
                      >
                        {p.active
                          ? "Disable in workspace"
                          : "Enable in workspace"}
                      </Button>
                    )}
                    {p.active && p.m.theme && (
                      <Button
                        onClick={() =>
                          action(p, "preferences", {
                            active: !p.theme,
                            value: p.settings,
                          })
                        }
                      >
                        {p.theme ? "Use default theme" : "Use theme"}
                      </Button>
                    )}
                    {p.active && p.m.view && (
                      <Button onClick={() => select(p.m.id)}>{p.m.view}</Button>
                    )}
                    {p.active &&
                      p.m.commands.map((c, i) => (
                        <Button
                          key={i}
                          disabled={!noteId}
                          onClick={() =>
                            editor({ workspace, noteId }, p, true)
                              .then((b) => {
                                show(false)
                                b.insert(c.insert)
                              })
                              .catch(fail)
                          }
                        >
                          {c.name}
                        </Button>
                      ))}
                  </div>
                  {p.active && (
                    <details>
                      <summary>My settings</summary>
                      <form
                        className="mt-2 flex gap-2"
                        onSubmit={(e) => {
                          e.preventDefault()
                          void action(p, "preferences", {
                            value: new FormData(e.currentTarget).get("value"),
                            active: p.theme,
                          })
                        }}
                      >
                        <Input
                          name="value"
                          aria-label="Settings"
                          defaultValue={p.settings}
                        />
                        <Button type="submit">Save</Button>
                      </form>
                    </details>
                  )}
                  {p.active && !!p.m.extensions.length && (
                    <Files workspace={workspace} p={p} />
                  )}
                  {p.active &&
                    p.m.jobs &&
                    (["personal", "shared"] as const).map((kind) =>
                      kind === "shared" && !state.manager ? null : (
                        <form
                          key={kind}
                          className="flex gap-2"
                          onSubmit={(e) => {
                            e.preventDefault()
                            void action(p, "connectJob", {
                              shared: kind === "shared",
                              active: !p[kind],
                              value:
                                new FormData(e.currentTarget).get("token") ??
                                "",
                            })
                            e.currentTarget.reset()
                          }}
                        >
                          {!p[kind] && p.m.jobs?.endpoint && (
                            <Input
                              type="password"
                              autoComplete="off"
                              name="token"
                              placeholder="Optional bearer token"
                            />
                          )}
                          <Button type="submit" variant="outline">
                            {p[kind] ? "Stop" : "Start"} {kind} automation
                          </Button>
                        </form>
                      ),
                    )}
                </section>
              ))}
            </>
          )}
        </DialogContent>
      </Dialog>
    </>
  )
}
