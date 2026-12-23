import type { NoteDocument, NotePatch } from "./host.js"
import type { ReactNode } from "react"
import type { Doc } from "yjs"
import type { Awareness } from "y-protocols/awareness"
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
export type CommentAnchor = {
  quote: string
  /** UTF-16 offset in the Markdown source, when applicable. */
  from?: number
  before?: string
  after?: string
  /** Stable document-specific location, such as a sheet and cell ID. */
  key?: string
}
export type CommentThread = {
  id: string
  anchor: CommentAnchor
  resolved: boolean
  messages: {
    id: string
    body: string
    userId: string
    name: string
    avatarUrl?: string
    time: number
  }[]
}
export type Comments = {
  open(threadId?: string): void
  close(): void
  offer(anchor: CommentAnchor, rect: Pick<DOMRect, "left" | "right" | "bottom" | "top">): void
  compose(anchor: CommentAnchor): void
  subscribe(listener: (threads: readonly CommentThread[], activeId: string | null) => void): () => void
  onNavigate(listener: (anchor: CommentAnchor) => void): () => void
}
type Bridge = {
  comments?: Comments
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
type Awaitable<T> = T | Promise<T>
export type DocumentContext = {
  id: string
  workspaceId: string
  type: string
  actor: { id: string } | null
}
export type DocumentProvider<T = unknown> = {
  create?(ctx: DocumentContext & { data: unknown }): Awaitable<T>
  patch?(ctx: DocumentContext & { data: unknown; previous: T }): Awaitable<T>
  serialize?(ctx: DocumentContext & { data: T }): Awaitable<string>
  deserialize?(ctx: DocumentContext & { content: string }): Awaitable<T>
  search?(ctx: DocumentContext & { data: T }): Awaitable<string>
  resolve?(
    ctx: DocumentContext & { note: NoteDocument },
  ): Awaitable<
    Partial<Pick<NoteDocument, "title" | "content" | "documentData">>
  >
  summary?(
    ctx: DocumentContext & { note: NoteRecord },
  ): Awaitable<{ title?: string }>
  renderPublic?(
    ctx: DocumentContext & { note: NoteDocument; surface: "share" | "publish" },
  ): Awaitable<ReactNode>
  export?(ctx: DocumentContext & { note: NoteDocument }): Awaitable<Response>
}
export type DocumentStages = {
  resolve: NoteDocument
  patch: Pick<
    NotePatch,
    "title" | "content" | "documentData" | "tags" | "customCss"
  >
  search: NoteRecord
  public: ReactNode
}
export type Peer = { id: string; name: string; color: string; avatarUrl?: string }
export type Room = {
  doc: Doc
  awareness: Awareness
  canWrite: boolean
  local: Peer
  whenSynced: Promise<void>
}
export type DocumentProps = Context & {
  note: NoteDocument
  writable: boolean
  manageable: boolean
  children?: ReactNode
}
export type HostUI = typeof import("@backticknotes/plugin-sdk/host-ui") & {
  CollabPresence: ComponentType<{ local: Peer | null; peers: Peer[]; className?: string }>
  ItemSharing: ComponentType<{ id: string; kind: "note" | "folder"; replaceLegacy?: () => Promise<void> }>
  NoteCard: ComponentType<any>
  ActionMenuItems: ComponentType<any>
  ActionContextMenu: ComponentType<any>
  copyAction: (label: string, value: () => string) => unknown
  linkActions: (href: string, onNavigate?: () => void) => unknown[]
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
    useComments?: () => Comments | null
    editor: HostModules["editor"]
    actions: Omit<HostModules["actions"], "listActions" | "getActionHost"> & {
      listActions(): Action[]
      getActionHost(): ActionContext | null
    }
    React: typeof import("react")
    ui: HostUI
    wrap(
      name: string,
      component: ComponentType<any>,
      match?: (props: Record<string, unknown>) => boolean,
    ): void
    route(
      segment: string,
      component: ComponentType<
        Context & { segments: string[]; children?: ReactNode }
      >,
    ): void
    newItem(label: string, run: () => void): void
    dropTarget(
      selector: string,
      accept: (event: DragEvent) => boolean,
      drop: (event: DragEvent) => void,
    ): void
    document(
      name: string,
      views: {
        editor: ComponentType<DocumentProps>
        row?: ComponentType<
          Context & { note: NoteRecord; isList: boolean; children?: ReactNode }
        >
      },
    ): void
    documents: {
      read(id: string): Promise<NoteDocument>
      patch(
        id: string,
        patch: NotePatch,
      ): Promise<{ revision: number; title: string; updatedAt: string }>
      create(
        type: string,
        data?: unknown,
        folderId?: string | null,
        tag?: string | null,
      ): ReturnType<HostModules["mutations"]["createNote"]>
    }
    room(id: string, listener: (session: Room | null) => void): () => void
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
    /** Account readers of this extension's document, including inherited grants. */
    documentReaders(id: string): Promise<{ id: string; name: string; write: boolean }[]>
    /** Returns false for stale revisions or lost access. Reuse key on retries. */
    notifyDocument(input: {
      id: string
      revision: number
      recipient: string
      key: string
      title: string
      body: string
      topic: "reminder" | "mention"
    }): Promise<boolean>
    onDocument<S extends keyof DocumentStages>(
      stage: S,
      handler: (
        value: DocumentStages[S],
        ctx: DocumentContext & {
          query?: string
          surface?: string
          note?: NoteDocument
        },
      ) => Awaitable<DocumentStages[S] | undefined>,
    ): void
    document<T = unknown>(name: string, provider: DocumentProvider<T>): void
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
  get comments(): Comments | undefined {
    return bridge().comments
  },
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
    request<
      { id: string; title: string; updated: string; documentType?: string }[]
    >("notes"),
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
