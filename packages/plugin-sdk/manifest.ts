// Generated from @backtick/shared. Do not edit by hand.
import { z } from "zod"
export const key = z.string().regex(/^[a-z][a-z0-9-]{0,40}$/)
const label = z.string().trim().min(1).max(80)
const color = z.string().regex(/^#[0-9a-f]{6}$/i)
const collection = z.strictObject({
  name: key,
  indexes: z.array(key).max(5).default([]),
})
export const settingScope = z.enum(["personal", "workspace", "instance"])
export type SettingScope = z.infer<typeof settingScope>
const field = z.strictObject({
  name: key,
  label,
  type: z.enum(["text", "number", "boolean"]),
  maxLength: z.number().int().min(1).max(4096).optional(),
})
const settings = z
  .strictObject({
    scope: settingScope,
    custom: z.boolean().default(false),
    fields: z.array(field).min(1).max(32),
  })
  .refine(
    (s) => new Set(s.fields.map((f) => f.name)).size === s.fields.length,
    "Duplicate setting",
  )
const action = z.strictObject({
  id: key,
  label,
  scope: settingScope,
  method: z.enum(["GET", "POST", "PUT", "PATCH", "DELETE"]),
  url: z
    .string()
    .max(512)
    .refine((raw) => {
      // The operator may explicitly allow an exact HTTP endpoint for local fixtures.
      try {
        const resolved = raw.replace("{resource}", "example")
        const u = new URL(resolved)
        return (
          /^https?:$/.test(u.protocol) &&
          !u.username &&
          !u.password &&
          !u.hash &&
          u.href === resolved &&
          !/[{}]/.test(resolved) &&
          (!raw.includes("{resource}") ||
            (raw.startsWith(u.origin + "/") &&
              raw.split("?")[0].split("/").includes("{resource}")))
        )
      } catch {
        return false
      }
    }, "Invalid action URL"),
})
export const manifest = z
  .strictObject({
    apiVersion: z.literal(3),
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
    scopes: z.array(settingScope).min(1).max(3).default(["workspace"]),
    client: z.boolean().default(false),
    documents: z.array(z.strictObject({ id: key, label })).optional(),
    passThrough: z.array(z.string().startsWith("/")).optional(),
    mounts: z
      .array(z.string().regex(/^\/(?:[A-Za-z0-9_~-]+(?:\/[A-Za-z0-9_~-]+)*)?$/))
      .optional(),
    server: z.boolean().default(false),
    restart: z.boolean().default(false),
    replaces: z.array(key).default([]),
    settings: z.array(settings).max(3).default([]),
    actions: z.array(action).max(24).default([]),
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
    presentation: z
      .strictObject({
        title: label.optional(),
        scope: z.enum(["note", "workspace"]).optional(),
        icon: z
          .enum(["board", "chat", "calendar", "tasks", "theme", "plugin"])
          .optional(),
      })
      .optional(),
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
        action: key.optional(),
      })
      .optional(),
  })
  .superRefine((m, c) => {
    if (
      m.documents?.length &&
      (!m.server ||
        !m.client ||
        !m.scopes.includes("instance") ||
        new Set(m.documents.map((d) => d.id)).size !== m.documents.length)
    )
      c.addIssue({
        code: "custom",
        message:
          "Document types need unique IDs and instance client and server entries",
      })
    if (m.mounts?.length && (!m.server || !m.scopes.includes("instance")))
      c.addIssue({
        code: "custom",
        message: "Public mounts require an instance server",
      })
    if (new Set(m.scopes).size !== m.scopes.length)
      c.addIssue({ code: "custom", message: "Duplicate activation scope" })
    if (
      m.replaces.some((x) => ["authentication", "collaboration"].includes(x)) &&
      (!m.server ||
        !m.restart ||
        !m.scopes.includes("instance") ||
        (m.replaces.includes("collaboration") && !m.client))
    )
      c.addIssue({
        code: "custom",
        message:
          "Core providers require instance scope, restart and matching entries",
      })
    if (
      new Set(m.settings.map((x) => x.scope)).size !== m.settings.length ||
      new Set(m.actions.map((x) => x.id)).size !== m.actions.length
    )
      c.addIssue({
        code: "custom",
        message: "Duplicate setting scope or action",
      })
    if (
      m.jobs?.action &&
      !m.actions.some((a) => a.id === m.jobs?.action && a.method === "GET")
    )
      c.addIssue({
        code: "custom",
        message: "Jobs require a declared GET action",
      })

    if (m.extensions.length && !m.view)
      c.addIssue({ code: "custom", message: "Files need a view" })
  })
export type Manifest = z.infer<typeof manifest>
export type Plugin = {
  m: Manifest
  hash: string
  source: string
  catalogRepository?: string
  enabled: boolean
  pending?: "enable" | "disable" | "remove" | "rollback"
  pendingHash?: string
  previous?: string
  history: string[]
  logs: string[]
}
export type Active = {
  m: Manifest
  hash: string
  enabledScopes: SettingScope[]
  active: boolean
  personal: boolean
  shared: boolean
  theme: boolean
}
export const newer = (a: string, b: string) =>
  a.localeCompare(b, "en", { numeric: true }) > 0
