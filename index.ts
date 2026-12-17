import type { Manifest } from "./manifest.js"
import type {
  ShellData,
  NoteRecord,
  Action,
  ActionContext,
  HostModules,
} from "./host.js"
export type * from "./host.js"

type Transport = (
  init?: RequestInit,
  query?: string | URLSearchParams,
) => Promise<Response>
export type Core = Omit<HostModules, "mutations" | "editor" | "actions"> & {
  ObjectId: any
}
export type { Manifest } from "./manifest.js"
type Fields = Record<string, string | number | boolean>
export type Row<T = Fields> = {
  _id: string
  author: string
  created: string
  workspace: string
  data: T
}
export type Job = (input: {
  id: string
  event: string
  response: unknown
}) => { collection: string; data: Fields }[]
import type { SettingScope } from "./manifest.js"
import type { ComponentType } from "react"
export type Lifecycle = {
  id: string
  signal: AbortSignal
  onUnload: (callback: () => void | Promise<void>) => void
}
type Bridge = {
  fetch: Transport
  root: HTMLElement
  workspace: string
  noteId: string | null
  scope?: SettingScope
  onUnload: Lifecycle["onUnload"]
  request: <T>(op: string, args: unknown) => Promise<T>
}
declare const __backtick: Bridge
const bridge = () => __backtick
function request<T>(op: string, args: unknown = {}): Promise<T> {
  return bridge().request<T>(op, args)
}
export type Context = {
  workspace: string
  slug: string
  noteId: string | null
  notes: NoteRecord[]
  name: string
  pathname: string
  shellData: ShellData
  manager: boolean
  items: import("./manifest.js").Active[]
  choices: { name: string; scope: SettingScope; plugin: string }[]
}
type Events = {
  intercept: <T = unknown>(name: string, handler: (value: T) => unknown) => void
  emit: (name: string, value: unknown) => unknown
}
export type Client = Lifecycle &
  Events & {
    manifest: Manifest
    fetch: Transport
    invalidate: () => void
    router: {
      push(href: string): void
      replace(href: string): void
      refresh(): void
      back(): void
      forward(): void
      prefetch(href: string): void
    }
    mutations: HostModules["mutations"]
    editor: HostModules["editor"]
    actions: Omit<HostModules["actions"], "listActions" | "getActionHost"> & {
      listActions(): Action[]
      getActionHost(): ActionContext | null
    }
    React: typeof import("react")
    register: (
      name: string,
      component: ComponentType<any>,
      replace?: boolean,
    ) => void
    command: (name: string, run: () => void) => void
    context: () => Context
    request: typeof request
    server: <T>(payload: unknown) => Promise<T>
    getEditorBridge: (id: string) => unknown
  }
export type Server = Lifecycle &
  Events & {
    manifest: Manifest
    publicRoute: (
      handler: (
        request: Request,
        user: null,
        core: Core,
      ) => Promise<Response> | Response,
    ) => void
    role: "web" | "collaboration"
    db: any
    process: any
    route: (
      handler: (
        request: Request,
        user: any,
        core: Core,
      ) => Promise<Response> | Response,
    ) => void
    provide: (name: string, service: (...args: any[]) => any) => void
  }
export function mount(render: (root: HTMLElement) => { unmount: () => void }) {
  const instance = render(bridge().root)
  bridge().onUnload(() => queueMicrotask(() => instance.unmount()))
}
function collection<T extends Fields = Fields>(name: string) {
  return {
    find: (data: Partial<T> = {}) => request<Row<T>[]>("find", { name, data }),
    insert: (data: T) => request<string>("insert", { name, data }),
    update: (id: string, data: T) =>
      request<boolean>("update", { name, id, data }),
    delete: (id: string) => request<boolean>("delete", { name, id }),
  }
}
export const app = {
  fetch: ((init, query) => bridge().fetch(init, query)) as Transport,
  db: { collection },
  get workspace() {
    return bridge().workspace
  },
  get noteId() {
    return bridge().noteId
  },
  server: <T>(payload: unknown = {}) => request<T>("server", payload),
  settings: {
    get scope() {
      return bridge().scope
    },
    read: <T extends Fields = Fields>(
      scope: SettingScope = bridge().scope ?? "personal",
    ) => request<Partial<T>>("readSettings", { scope }),
    save: (data: Fields) => request<boolean>("writeSettings", { data }),
  },
  http: {
    request: <T = unknown>(action: string, body?: unknown) =>
      request<T>("http", { action, body }),
  },
  notes: () =>
    request<{ id: string; title: string; updated: string }[]>("notes"),
  editor: {
    read: () => request<string>("read"),
    edit: (
      base: string,
      changes: { from: number; to: number; insert: string }[],
    ) => request<boolean>("edit", { base, changes }),
  },
  files: {
    list: () => request<{ name: string; content: string }[]>("files"),
    save: (name: string, content: string) =>
      request<boolean>("saveFile", { name, content }),
  },
}
