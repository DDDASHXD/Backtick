export type { Manifest } from "./manifest.js"
type Fields = Record<string, string | number | boolean>
type NodeTag =
  | "main"
  | "section"
  | "article"
  | "form"
  | "button"
  | "input"
  | "textarea"
  | "select"
  | "option"
  | "label"
  | "strong"
  | "small"
  | "p"
  | "h2"
  | "h3"
export type Element = {
  tag: NodeTag
  text?: string
  action?: string
  name?: string
  placeholder?: string
  value?: string
  children?: (Element | string)[]
}
export type Row<T = Fields> = {
  _id: string
  author: string
  created: string
  workspace: string
  data: T
}
export type Event = { action: string; values?: Record<string, string> }
export type Job = (input: {
  id: string
  event: string
  response: unknown
}) => { collection: string; data: Fields }[]
const jobs = new Map<
  number,
  { resolve: (value: unknown) => void; reject: (err: Error) => void }
>()
let seq = 0
function request<T>(op: string, args: unknown = {}): Promise<T> {
  const n = ++seq
  return new Promise<T>((resolve, reject) => {
    jobs.set(n, { resolve: (v) => resolve(v as T), reject })
    postMessage({ seq: n, op, args })
    setTimeout(() => {
      if (jobs.delete(n)) reject(Error("Request timed out"))
    }, 15000)
  })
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
  render: (render: Element, reset = false) => postMessage({ render, reset }),
  db: { collection },
  settings: () => request<string>("settings"),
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
export const el = (
  tag: NodeTag,
  text?: string,
  options: Omit<Element, "tag" | "text"> = {},
): Element => ({ tag, text, ...options })
export function definePlugin(handle: (event: Event) => void | Promise<void>) {
  const run = async (e: Event) => {
    try {
      await handle(e)
    } catch (error) {
      app.render(el("p", String(error)))
    }
  }
  globalThis.onmessage = ({ data }) => {
    if (data.seq) {
      const task = jobs.get(data.seq)
      jobs.delete(data.seq)
      if (data.error) task?.reject(Error(data.error))
      else task?.resolve(data.value)
    } else void run(data)
  }
  void run({ action: "open" })
}
