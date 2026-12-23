"use client"
import { useComments } from "./note-comments"
import { Suspense, useEffect, useRef, useState, useCallback } from "react"
import { toast } from "sonner"
import { createContext, useContext, useSyncExternalStore } from "react"
import { useRouter } from "next/navigation"
import { subscribeNoteActions } from "@/lib/editor-bridge"
import { noteView, viewPath } from "./plugin-ui"
import { transport } from "@/lib/plugins/transport"
import type { NoteRecord, ShellData } from "@/lib/types"
import { getActionHost, registerPluginAction } from "@/lib/actions/registry"
import { getEditorBridge } from "@/lib/editor-bridge"
import { updateSyntax } from "@/lib/plugins/syntax"
import { Lifetime } from "@/lib/plugins/runtime"
import type { Choice } from "@/lib/plugins/choices"
import { createNote } from "@/lib/server/mutations"
import { loadHostView, type HostViewFactory } from "@/lib/plugins/client-module"
import { Boundary, ExtensionHost, clientHooks } from "./extension-slots"
import { call } from "@/lib/plugins/client"
import type { Active, SettingScope } from "@/lib/plugins/manifest"
import { z } from "zod"
type Scope = { workspace: string; noteId: string | null }
type List = { local?:boolean; choices: Choice[]; manager: boolean; items: Active[] }
const fail = (e: Error) => toast.error(e.message)
export const context = (workspace: string, p: Package) => ({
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
async function editor(scope: Scope, p: Package, write = false) {
  const id = scope.noteId
  if (!id) throw Error("Open a saved note first")
  await call("authorize", { ...context(scope.workspace, p), id, write })
  const bridge = getEditorBridge(id)
  if (!bridge) throw Error("Open the editor first")
  return bridge
}
type Package = Pick<Active, "hash" | "m">
export function PluginFrame({
  p,
  workspace,
  noteId,
  scope,
}: { p: Package; scope?: SettingScope } & Scope) {
  const comments = useComments()
  const [error, setError] = useState("")
  const [View, setView] = useState<React.ComponentType | null>(null)
  const ref = useRef<HTMLDivElement>(null)
  const hash = p.hash,
    plugin = p.m.id
  useEffect(() => {
    const element = ref.current
    if (!element) return
    const shadow = element.shadowRoot ?? element.attachShadow({ mode: "open" })
    const life = new Lifetime(plugin)
    const ctx = workspace ? { workspace, plugin, hash } : { id: plugin, hash }
    async function request(op: string, args: Record<string, unknown> = {}) {
      if (op === "readSettings")
        return call(op, { ...ctx, scope: scope ?? args.scope })
      if (scope && op === "writeSettings")
        return call(op, { ...ctx, scope, data: args.data })
      if (op === "read") return (await editor({ workspace, noteId }, p)).read()
      if (op === "edit") {
        const { base, changes } = edit.parse(args)
        ;(await editor({ workspace, noteId }, p, true)).edit(base, changes)
        return true
      }
      if (op === "server") {
        const res = await fetch("/api/extensions/" + plugin, {
          method: "POST",
          headers: {
            "X-Backtick": "plugins",
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ workspace, payload: args }),
        })
        if (!res.ok) throw Error("Extension request failed")
        return res.json()
      }
      return call(op, { ...args, ...ctx })
    }
    void call<{ code: string; css: string }>(scope ? "settingsView" : "view", {
      ...ctx,
      scope,
    })
      .then(({ code, css }) => {
        if (life.controller.signal.aborted) return
        const style = document.createElement("style"),
          root = document.createElement("div")
        root.id = "root"
        style.textContent =
          ":host,#root{display:block;height:100%;overflow:auto}" +
          css.replace(/\bbody\s*\{/g, ":host{")
        shadow.replaceChildren(style, root)
        function renderHost(load: HostViewFactory) {
          if (life.controller.signal.aborted) return
          const component = loadHostView(load)
          setView(() => component)
        }
        Function(
          "__backtick",
          code,
        )({ renderHost, root, workspace, noteId, comments: noteId ? comments ?? undefined : undefined, scope, request, fetch: transport(plugin), onUnload: life.add })
      })
      .catch((e) => {
        console.error(plugin, e)
        setError("Unable to load " + p.m.name)
      })
    return () => {
      void life.close()
      setView(null)
      shadow.replaceChildren()
    }
  }, [workspace, hash, plugin, noteId, scope, comments])
  return error ? (
    <p role="alert">{error}</p>
  ) : (
    <>
      <div ref={ref} className={View ? "hidden" : scope ? "h-64 w-full" : "h-full w-full"} />
      {View && (
        <Boundary id={plugin} fallback={<p role="alert">Unable to load {p.m.name}</p>}>
          <Suspense fallback={<p role="status">Loading {p.m.name}…</p>}>
            <View />
          </Suspense>
        </Boundary>
      )}
    </>
  )
}
export function PluginView({ p, workspace, noteId }: { p: Active } & Scope) {
  const ready = useSyncExternalStore(
    subscribeNoteActions,
    () => !noteId || !!getEditorBridge(noteId),
    () => false,
  )
  return ready ? (
    <PluginFrame
      key={workspace + p.hash + noteId}
      p={p}
      workspace={workspace}
      noteId={noteId}
    />
  ) : null
}
export function switchPlugin(id?: string) {
  const url = new URL(location.href)
  if (id) url.searchParams.set("plugin", id)
  else if (url.searchParams.has("plugin")) url.searchParams.delete("plugin")
  else return
  window.history.pushState(null, "", url)
}
type Shell = {
  shellData: ShellData
  pathname: string
  workspace: string
  slug: string
  name: string
  notes: NoteRecord[]
  noteId: string | null
}
const empty = { choices: [] as Choice[], manager: false, items: [] as Active[] }
const Plugins = createContext<
  List &
    Omit<Shell, "shellData" | "pathname"> & { loaded: boolean; failed: boolean; reload: () => Promise<void> }
>({
  ...empty,
  workspace: "",
  slug: "",
  name: "",
  notes: [],
  noteId: null,
  loaded: false,
  failed: false,
  reload: async () => {},
})
export const usePlugins = () => useContext(Plugins)
export function PluginHost({
  children,
  ...shell
}: Shell & { children: React.ReactNode }) {
  const { workspace, slug } = shell
  const router = useRouter()
  const [data, set] = useState<List & { workspace: string }>()
  const [failed, setFailed] = useState(false)
  const state = !failed && data?.workspace === workspace ? data : empty
  const generation = useRef(0)
  const reload = useCallback(async () => {
    const n = ++generation.current
    if (!workspace) return
    const result = await call<List>("list", { workspace }).catch((error) => {
      if (n === generation.current) setFailed(true)
      throw error
    })
    if (n === generation.current) {
      setFailed(false)
      set((old) =>
        old?.workspace === workspace && old.local===result.local &&
        JSON.stringify(old.items) === JSON.stringify(result.items) &&
        JSON.stringify(old.choices) === JSON.stringify(result.choices) &&
        old.manager === result.manager
          ? old
          : { ...result, workspace },
      )
    }
  }, [workspace])
  useEffect(() => {
    const refresh = () => void reload().catch(() => {})
    refresh()
    const timer = setInterval(refresh, data?.local ? 1500 : 20000)
    window.addEventListener("focus", refresh)
    window.addEventListener("extensions-changed", refresh)
    return () => {
      clearInterval(timer)
      window.removeEventListener("focus", refresh)
      window.removeEventListener("extensions-changed", refresh)
    }
  }, [reload,data?.local])
  useEffect(() => {
    const active = state.items.filter((p) => p.active)
    updateSyntax(active.flatMap((p) => p.m.syntax))
    const unregister = [
      registerPluginAction({
        id: "plugin.manage",
        name: "Workspace plugins",
        category: "Workspace",
        run: () => router.push("/settings/plugins"),
      }),
    ]
    for (const p of active) {
      for(const doc of p.m.documents ?? []) {
        const label = "New "+doc.label
        const run = async () => {
          const result = await createNote(slug, getActionHost()?.folderId ?? null, null, p.m.id+":"+doc.id)
          if (result.ok) router.push("/w/"+slug+"/note/"+result.id)
          else toast.error(result.error)
        }
        unregister.push(clientHooks.register("new.items",items=>[...(items as unknown[]),{label,onSelect:run}]))
        unregister.push(registerPluginAction({id:"plugin."+p.m.id+".new."+doc.id,name:label,category:"File",run}))
      }
      if (p.m.view)
        unregister.push(
          registerPluginAction({
            id: "plugin." + p.m.id,
            name: p.m.view,
            category: "View",
            run: (ctx) => {
              if (noteView(p.m) && ctx.noteId && !ctx.noteIsDraft)
                switchPlugin(p.m.id)
              else router.push(viewPath(slug, p.m))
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
  }, [state, workspace, slug, router])
  const theme = state.items.find((p) => p.active && p.theme)?.m.theme
  const palette = theme && {
    ...theme,
    ...(theme.background && {
      "workspace-paper": theme.background,
      "settings-navigation": theme.background,
    }),
    ...(theme.card && { "settings-field": theme.card }),
    ...(theme.border && {
      input: theme.border,
      "settings-field-border": theme.border,
    }),
    ...(theme.foreground && {
      "card-foreground": theme.foreground,
      "popover-foreground": theme.foreground,
      "muted-foreground":
        "color-mix(in srgb,var(--foreground) 78%,var(--background))",
      "accent-foreground": theme.foreground,
      "secondary-foreground": theme.foreground,
    }),
    ...(theme.primary && {
      "brand-accent": theme.primary,
      "primary-foreground": theme.background ?? "var(--background)",
    }),
    ...(theme.muted && {
      accent: theme.muted,
      secondary: theme.muted,
      "workspace-tile": theme.muted,
    }),
  }
  return (
    <Plugins.Provider
      value={{
        ...shell,
        ...state,
        failed,
        loaded: failed || (!!data && data.workspace === workspace),
        reload,
      }}
    >
      {palette && theme && (
        <style>
          {":root,html body{" +
            Object.entries(palette)
              .map(([k, v]) => "--" + k + ":" + v + " !important;")
              .join("") +
            "} .cm-editor .cm-content{" +
            (theme.text ? "color:" + theme.text + "!important;" : "") +
            "} .cm-editor{" +
            (theme.editor ? "background:" + theme.editor + "!important;" : "") +
            "}"}
        </style>
      )}
      <ExtensionHost data={{ ...shell, ...state }}>{children}</ExtensionHost>
    </Plugins.Provider>
  )
}
export function useCommands() {
  const { workspace, noteId, items } = usePlugins()
  return items
    .filter((p) => p.active)
    .flatMap((p) =>
      p.m.commands.map((c) => ({
        name: c.name,
        run: () =>
          editor({ workspace, noteId }, p, true)
            .then((b) => b.insert(c.insert))
            .catch(fail),
      })),
    )
}
