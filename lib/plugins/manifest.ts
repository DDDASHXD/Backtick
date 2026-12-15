import { z } from "zod"
export const key = z.string().regex(/^[a-z][a-z0-9-]{0,40}$/)
const label = z.string().trim().min(1).max(80)
const color = z.string().regex(/^#[0-9a-f]{6}$/i)
const permission = z.enum([
  "editor.read",
  "editor.write",
  "notes.read",
  "storage",
  "automation",
  "network",
  "files",
])
const collection = z.strictObject({
  name: key,
  indexes: z.array(key).max(5).default([]),
})
export const manifest = z
  .strictObject({
    apiVersion: z.literal(1),
    id: z.string().regex(/^[a-z][a-z0-9-]{0,25}\.[a-z][a-z0-9-]{0,32}$/),
    name: label,
    version: z.string().regex(/^\d{1,5}\.\d{1,5}\.\d{1,5}$/),
    author: label,
    description: z.string().max(500),
    license: label,
    repository: z
      .url()
      .regex(/^https:\/\//)
      .optional(),
    permissions: z.array(permission).default([]),
    collections: z.array(collection).max(12).default([]),
    theme: z
      .strictObject({
        background: color.optional(),
        foreground: color.optional(),
        primary: color.optional(),
        sidebar: color.optional(),
        border: color.optional(),
        card: color.optional(),
        muted: color.optional(),
        popover: color.optional(),
        editor: color.optional(),
        text: color.optional(),
      })
      .optional(),
    commands: z
      .array(
        z.strictObject({
          name: label,
          insert: z.string().max(2048),
          shortcut: z
            .string()
            .regex(/^[a-z]$/)
            .optional(),
        }),
      )
      .max(20)
      .default([]),
    syntax: z
      .array(z.strictObject({ prefix: label, color }))
      .max(10)
      .default([]),
    view: label.optional(),
    extensions: z.array(key).max(10).default([]),
    jobs: z
      .strictObject({
        minutes: z.number().int().min(1).max(10080).optional(),
        events: z
          .array(
            z.enum([
              "note.created",
              "note.updated",
              "note.trashed",
              "note.restored",
              "folder.created",
              "folder.updated",
              "folder.trashed",
              "folder.restored",
            ]),
          )
          .default([]),
        endpoint: z.url().max(300).optional(),
      })
      .optional(),
  })
  .superRefine((m, c) => {
    const check = (needed: boolean, p: z.infer<typeof permission>) => {
      if (needed && !m.permissions.includes(p))
        c.addIssue({ code: "custom", message: "Missing permission " + p })
    }
    check(!!m.commands.length, "editor.write")
    check(!!m.collections.length, "storage")
    check(!!m.jobs, "automation")
    check(!!m.jobs?.endpoint, "network")
    check(!!m.extensions.length, "files")
    if (m.extensions.length && !m.view)
      c.addIssue({ code: "custom", message: "Files need a view" })
  })
export type Manifest = z.infer<typeof manifest>
export type Plugin = {
  m: Manifest
  hash: string
  source: string
  enabled: boolean
  previous?: string
  history: string[]
  logs: string[]
}
export type Active = {
  m: Manifest
  hash: string
  active: boolean
  personal: boolean
  shared: boolean
  settings: string
  theme: boolean
}
export const newer = (a: string, b: string) =>
  a.localeCompare(b, "en", { numeric: true }) > 0
