import type { NoteDocument, NoteRecord } from "../types"
import type { ReactNode } from "react"

type Awaitable<T> = T | Promise<T>
type Actor = { id: string } | null
type Context = { id: string; workspaceId: string; actor: Actor; type: string }
type Body = Context & { data: unknown }
export type DocumentProvider = {
  create?: (ctx: Body) => unknown
  patch?: (ctx: Body & { previous: unknown }) => unknown
  serialize?: (ctx: Body) => Awaitable<string>
  deserialize?: (ctx: Context & { content: string }) => unknown
  search?: (ctx: Body) => Awaitable<string>
  resolve?: (
    ctx: Context & { note: NoteDocument },
  ) => Awaitable<Partial<NoteDocument>>
  summary?: (
    ctx: Context & { note: NoteRecord },
  ) => Awaitable<Partial<NoteRecord>>
  renderPublic?: (
    ctx: Context & { note: NoteDocument; surface: string },
  ) => ReactNode
  export?: (ctx: Context & { note: NoteDocument }) => Awaitable<Response>
}
type Stage = "resolve" | "patch" | "search" | "public"
type Filter = (
  value: unknown,
  ctx: Context & { query?: string; surface?: string; note?: NoteDocument },
) => unknown
type Registry = Map<string, DocumentProvider>
const root = globalThis as typeof globalThis & {
  backtickDocuments?: Registry
  backtickDocumentFilters?: Map<Stage, Set<Filter>>
}
const registry = (root.backtickDocuments ??= new Map())
const filters = (root.backtickDocumentFilters ??= new Map<Stage, Set<Filter>>())
export function onDocument(stage: Stage, handler: Filter) {
  const chain = filters.get(stage) ?? new Set<Filter>()
  filters.set(stage, chain)
  chain.add(handler)
  return () => {
    chain.delete(handler)
  }
}
export async function filterDocument<T>(
  stage: Stage,
  value: T,
  ctx: Context & { query?: string; surface?: string; note?: NoteDocument },
): Promise<T> {
  if (process.env.BACKTICK_SAFE_MODE === "true") return value
  for (const handler of filters.get(stage) ?? []) {
    const next = await handler(value, ctx)
    if (next !== undefined) value = next as T
  }
  return value
}
export function registerDocument(type: string, provider: DocumentProvider) {
  if (registry.has(type)) throw Error("Duplicate document provider")
  registry.set(type, provider)
  return () => {
    if (registry.get(type) === provider) registry.delete(type)
  }
}
function provider(type?: string) {
  if (process.env.BACKTICK_SAFE_MODE !== "true" && type)
    return registry.get(type)
}
export function documentContext(note: NoteRecord, actor: Actor): Context {
  return {
    id: note.id,
    workspaceId: note.workspaceId,
    type: note.documentType ?? "markdown",
    actor,
  }
}

export async function encodeDocument(
  ctx: Context,
  input: unknown,
  mode: "create" | "patch" | "import",
  previous?: unknown,
) {
  const handler = provider(ctx.type)
  if (!handler) throw Error("Document provider unavailable")
  let data = input
  if (mode === "import") {
    if (typeof input !== "string") throw Error("Invalid document source")
    data = handler.deserialize
      ? await handler.deserialize({ ...ctx, content: input })
      : JSON.parse(input)
  }
  if (mode === "create" && handler.create)
    data = await handler.create({ ...ctx, data })
  if (mode !== "create" && handler.patch)
    data = await handler.patch({ ...ctx, data, previous })
  // Store only portable JSON values. Keep a separate text projection for Git and exports.
  const documentData = JSON.parse(JSON.stringify(data ?? null))
  const body = { ...ctx, data: documentData }
  const content = handler.serialize
    ? await handler.serialize(body)
    : JSON.stringify(documentData)
  const documentSearch = handler.search ? await handler.search(body) : content
  if (typeof content !== "string" || typeof documentSearch !== "string")
    throw Error("Invalid document projection")
  return { documentData, content, documentSearch }
}
export async function resolveDocument(
  note: NoteDocument,
  actor: Actor,
): Promise<NoteDocument> {
  const ctx = documentContext(note, actor)
  const own = await provider(ctx.type)?.resolve?.({ ...ctx, note })
  const fields = await filterDocument("resolve", { ...note, ...own }, ctx)
  return fields
    ? {
        ...note,
        title: fields.title ?? note.title,
        content: fields.content ?? note.content,
        documentData: Object.hasOwn(fields, "documentData")
          ? fields.documentData
          : note.documentData,
      }
    : note
}
export async function summarizeDocument(
  note: NoteRecord,
  actor: Actor,
): Promise<NoteRecord> {
  const ctx = documentContext(note, actor)
  const fields = await provider(ctx.type)?.summary?.({ ...ctx, note })
  return fields ? { ...note, title: fields.title ?? note.title } : note
}
export async function renderPublic(
  note: NoteDocument,
  actor: Actor,
  surface: string,
) {
  const ctx = documentContext(note, actor)
  const render = provider(ctx.type)?.renderPublic
  const value = render
    ? await render({ ...ctx, note, surface })
    : note.documentType
      ? "This document has no public renderer."
      : undefined
  return filterDocument<ReactNode>("public", value, { ...ctx, surface, note })
}
export async function exportDocument(note: NoteDocument, actor: Actor) {
  const ctx = documentContext(note, actor)
  const custom = provider(ctx.type)?.export
  if (custom) return custom({ ...ctx, note })
  return new Response(note.content, {
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Content-Disposition":
        'attachment; filename="' +
        note.id +
        (note.documentType ? ".txt" : ".md") +
        '"',
    },
  })
}
