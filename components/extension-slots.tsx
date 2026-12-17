"use client"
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
type Render = React.ComponentType<Record<string, unknown>>
type Slot = { id: string; component: Render; name: string; replace: boolean }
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
  const group = slots.filter((s) => s.name === name)
  const primary = group.find((s) => s.replace && s.id === id)
  function render(slot: Slot, i: number, fallback: React.ReactNode = null) {
    const View = slot.component
    return (
      <Boundary key={slot.id + name + i} id={slot.id} fallback={fallback}>
        <View {...data} {...props}>
          {children}
        </View>
      </Boundary>
    )
  }
  return (
    <>
      {primary ? render(primary, -1, children) : children}
      {group.filter((s) => !s.replace).map((s, i) => render(s, i))}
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
      const register = (name: string, component: Render, replace = false) => {
        if (replace && !p.m.replaces.includes(name))
          throw Error("Undeclared replacement")
        const slot = { name, component, id, replace }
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
