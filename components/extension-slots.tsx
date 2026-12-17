"use client"
import { watchRoom } from "@/lib/plugins/rooms"
import { readDocument, patchDocument } from "@/lib/plugins/document-client"
import * as dialog from "./ui/dialog"
import * as dropdown from "./ui/dropdown-menu"
import * as card from "./ui/card"
import * as menu from "./action-context-menu"
import { Button } from "./ui/button"
import { Input } from "./ui/input"
import * as React from "react"
import { useRouter } from "next/navigation"
import * as actions from "@/lib/actions/registry"
import * as mutations from "@/lib/server/mutations"
import * as editor from "@/lib/editor-bridge"
import { transport } from "@/lib/plugins/transport"
import type { ShellData } from "@/lib/types"
import { toast } from "sonner"
import { clientModule } from "@/lib/plugins/client-module"
import { Hooks, Lifetime, type Hook } from "@/lib/plugins/runtime"
import { call } from "@/lib/plugins/client"
import { selected, type Choice } from "@/lib/plugins/choices"
import type { Active } from "@/lib/plugins/manifest"
import { getEditorBridge } from "@/lib/editor-bridge"
import { registerPluginAction } from "@/lib/actions/registry"
const NoteCard = React.lazy(async () => ({
  default: (await import("./folder-browser")).NoteCard,
}))
type Render = React.ComponentType<Record<string, unknown>>
type Slot = {
  id: string
  component: Render
  name: string
  replace: boolean
  wrap?: boolean
  match?: (props: Record<string, unknown>) => boolean
}
type Data = {
  shellData: ShellData
  pathname: string
  workspace: string
  slug: string
  noteId: string | null
  items: Active[]
  choices: Choice[]
  notes: unknown[]
}
const Slots = React.createContext<{ slots: Slot[]; data: Data } | null>(null)
export const clientHooks = new Hooks()
class Boundary extends React.Component<{
  fallback: React.ReactNode
  children: React.ReactNode
  id: string
}> {
  state = { failed: false }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  componentDidCatch(error: Error) {
    console.error(this.props.id, error)
    toast.error(this.props.id + " failed to render")
  }
  render() {
    return this.state.failed ? this.props.fallback : this.props.children
  }
}
function matchesSlot(
  match: NonNullable<Slot["match"]>,
  props: Record<string, unknown>,
) {
  try {
    return match(props)
  } catch (error) {
    console.error("Extension match failed", error)
    return false
  }
}
export function ExtensionSlot({
  name,
  children,
  ...props
}: {
  name: string
  children?: React.ReactNode
  [key: string]: unknown
}) {
  React.useSyncExternalStore(
    clientHooks.subscribe,
    clientHooks.snapshot,
    () => 0,
  )
  const context = React.useContext(Slots)
  if (!context) return children
  const { slots, data } = context
  children = clientHooks.run("slot." + name, children) as React.ReactNode
  const id = selected(data.items, data.choices, name)?.m.id
  const group = slots
    .filter((s) => s.name === name && (!s.match || matchesSlot(s.match, props)))
    .sort((a, b) => a.id.localeCompare(b.id))
  const primary = group.find((s) => s.replace && s.id === id)
  function render(
    slot: Slot,
    i: number,
    fallback: React.ReactNode = null,
    inner = children,
  ) {
    const View = slot.component
    return (
      <Boundary
        key={slot.id + name + String(slot.wrap) + i}
        id={slot.id}
        fallback={fallback}
      >
        <View {...data} {...props}>
          {inner}
        </View>
      </Boundary>
    )
  }
  const base = primary ? render(primary, -1, children) : children
  const composed = group
    .filter((s) => s.wrap)
    .reduceRight<React.ReactNode>(
      (inner, slot, i) => render(slot, i, inner, inner),
      base,
    )
  return (
    <>
      {composed}
      {group.filter((s) => !s.replace && !s.wrap).map((s, i) => render(s, i))}
    </>
  )
}
export function ExtensionHost({
  data,
  children,
}: {
  data: Data
  children: React.ReactNode
}) {
  const router = useRouter()
  const [slots, set] = React.useState<Slot[]>([])
  const [settingsRevision, bumpSettings] = React.useReducer((n) => n + 1, 0)
  React.useEffect(() => {
    window.addEventListener("extension-preferences", bumpSettings)
    return () =>
      window.removeEventListener("extension-preferences", bumpSettings)
  }, [])
  const current = React.useRef(data)
  current.current = data
  const { workspace, items, choices } = data
  React.useEffect(() => {
    const lives: Lifetime[] = []
    for (const p of items) {
      if (!p.active || !p.m.client) continue
      const id = p.m.id,
        life = new Lifetime(id)
      lives.push(life)
      const register = (
        name: string,
        component: Render,
        replace = false,
        wrap = false,
        match?: Slot["match"],
      ) => {
        if (replace && !p.m.replaces.includes(name))
          throw Error("Undeclared replacement")
        const slot = { name, component, id, replace, wrap, match }
        set((old) => [...old, slot])
        life.add(() => set((old) => old.filter((x) => x !== slot)))
      }
      const ctx = { workspace, plugin: id, hash: p.hash }
      void call<string | { client: string; clientCss: string }>("client", ctx)
        .then(async (source) => {
          if (life.controller.signal.aborted) return
          if (typeof source !== "string") {
            const style = document.createElement("style")
            style.textContent = source.clientCss
            document.head.append(style)
            life.add(() => style.remove())
          }
          const start = clientModule(
            typeof source === "string" ? source : source.client,
          ).default
          if (!start) return
          await life.start(start, {
            React,
            ui: {
              ...dialog,
              ...dropdown,
              ...card,
              ...menu,
              Button,
              Input,
              NoteCard,
            },
            wrap: (name: string, view: Render, match?: Slot["match"]) =>
              register(name, view, false, true, match),
            route: (path: string, view: Render) =>
              register("route:" + path, view, false, true),
            document: (
              name: string,
              views: { editor: Render; row?: Render },
            ) => {
              if (!p.m.documents?.some((d) => d.id === name))
                throw Error("Undeclared document type")
              const type = id + ":" + name
              register("document:" + type, views.editor, false, true)
              if (views.row)
                register(
                  "note-row",
                  views.row,
                  false,
                  true,
                  (props) =>
                    (props.note as { documentType?: string })?.documentType ===
                    type,
                )
            },
            documents: {
              read: readDocument,
              patch: patchDocument,
              create: (
                type: string,
                data?: unknown,
                folderId: string | null = null,
                tag: string | null = null,
              ) =>
                mutations.createNote(
                  current.current.slug,
                  folderId,
                  tag,
                  type,
                  data,
                ),
            },
            room: (
              noteId: string,
              listener: Parameters<typeof watchRoom>[1],
            ) => {
              const stop = watchRoom(noteId, listener)
              life.add(stop)
              return stop
            },
            newItem: (label: string, run: () => void) =>
              life.add(
                clientHooks.register("new.items", (items) => [
                  ...(items as menu.MenuAction[]),
                  { label, onSelect: run },
                ]),
              ),
            dropTarget: (
              selector: string,
              accept: (event: DragEvent) => boolean,
              drop: (event: DragEvent) => void,
            ) => {
              const handle = (event: DragEvent) => {
                if (
                  event.defaultPrevented ||
                  !(event.target instanceof Element) ||
                  !event.target.closest(selector) ||
                  !accept(event)
                )
                  return
                event.preventDefault()
                if (event.type === "drop") drop(event)
              }
              for (const event of ["dragover", "drop"] as const)
                document.addEventListener(event, handle, {
                  signal: life.controller.signal,
                })
            },
            router,
            actions,
            mutations,
            editor,
            manifest: p.m,
            fetch: transport(id),
            invalidate: clientHooks.invalidate,
            register,
            context: () => current.current,
            getEditorBridge,
            command: (name: string, run: () => void) =>
              life.add(
                registerPluginAction({
                  id: "plugin." + id + "." + name,
                  name,
                  category: "Workspace",
                  run,
                }),
              ),
            request: (op: string, args: object = {}) =>
              call(op, { ...args, ...ctx }),
            server: (payload: unknown) =>
              fetch("/api/extensions/" + id, {
                method: "POST",
                headers: {
                  "X-Backtick": "plugins",
                  "Content-Type": "application/json",
                },
                body: JSON.stringify({ workspace, payload }),
              }).then((r) => {
                if (!r.ok) throw Error("Extension request failed")
                return r.json()
              }),
            intercept: (name: string, fn: Hook) =>
              life.add(clientHooks.register(name, fn)),
            emit: (name: string, value: unknown) =>
              clientHooks.run(name, value),
          })
        })
        .catch((e) => {
          void life.close()
          console.error(id, e)
          toast.error(p.m.name + " could not start")
        })
    }
    return () => {
      for (const life of lives) void life.close()
    }
  }, [workspace, items, choices, settingsRevision, router])
  return (
    <Slots.Provider value={{ data, slots }}>
      <ExtensionSlot name="shell">{children}</ExtensionSlot>
    </Slots.Provider>
  )
}
