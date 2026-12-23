import { localPlugin } from "./local"
import { configFields, configOps, configure, values, invoke } from "./config"
import { ObjectId } from "mongodb"
import { z } from "zod"
import { getDb, notes, type UserDoc } from "../db"
import { canReadNote, canWriteNote } from "../permissions"
import { core } from "./choices"
import { manifest } from "./manifest"
import { check, load, viewBundle } from "./packages"
import { plugins, safe, table } from "./store"
import { connect } from "./jobs"
export const input = z.object({
  ...configFields,
  op: z.enum([
    ...configOps,
    "list",
    "grant",
    "client",
    "choose",
    "preferences",
    "connectJob",
    "view",
    "http",
    "notes",
    "authorize",
    "find",
    "insert",
    "update",
    "delete",
    "files",
    "saveFile",
  ]),
  workspace: z.string().regex(/^[a-f0-9]{24}$/),
  plugin: manifest.shape.id.optional(),
  hash: z.string().optional(),
  active: z.boolean().default(false),
  shared: z.boolean().default(false),
  body: z.unknown().optional(),
  name: z.string().max(128).default(""),
  id: z
    .string()
    .regex(/^[a-f0-9]{24}$/)
    .optional(),
  write: z.boolean().default(false),
  data: values.default({}),
  content: z.string().max(1400000).default(""),
})
export async function workspaceApi(user: UserDoc, q: z.infer<typeof input>) {
  const db = await getDb(),
    workspace = q.workspace,
    workspaceId = new ObjectId(workspace),
    owner = user._id.toString()
  const member = await db
    .collection("memberships")
    .findOne({ workspaceId, userId: user._id })
  check(member)
  const manager = member.role === "owner"
  const choices = db.collection("extensionChoices")
  const keys = { personal: owner, workspace, instance: "global" }
  const targets = Object.entries(keys).map(([scope, target]) => ({
    scope,
    target,
  }))
  const choiceKey = { scope: q.scope, target: keys[q.scope], name: q.name }
  const canManage =
    q.scope === "personal" ||
    (q.scope === "workspace" ? manager : user.role === "admin")
  if (q.op === "choose") {
    check(!safe() && canManage && /^[a-z][a-z0-9-]*$/.test(q.name))
    check(!core(q.name) || q.scope === "instance")
    if (q.plugin) {
      const item = await (
        await plugins()
      ).findOne({
        _id: q.plugin,
        enabled: true,
        "m.replaces": q.name,
        "m.scopes": q.scope,
      })
      check(item)
      if (q.scope !== "instance")
        check(
          await db.collection("pluginGrants").findOne({
            plugin: q.plugin,
            hash: item.hash,
            active: true,
            ...(q.scope === "personal" ? { personal: owner } : { workspace }),
          }),
        )
    }
    const field = core(q.name) ? "pending" : "plugin"
    await choices.updateOne(
      choiceKey,
      { $set: { [field]: q.plugin ?? "" } },
      { upsert: true },
    )
    return true
  }
  const grants = db.collection("pluginGrants"),
    prefs = db.collection("pluginPrefs"),
    connections = db.collection("pluginConnections")
  const col = await plugins()
  const candidate = await localPlugin()
  const local =
    candidate && !(await col.findOne({ _id: candidate._id }))
      ? candidate
      : undefined
  if (q.op === "list") {
    const list = safe()
      ? []
      : await col.find({ enabled: true, "m.apiVersion": 3 }).toArray()
    if (local) list.push(local)
    const g = await grants
        .find({ $or: [{ workspace }, { personal: owner }], active: true })
        .toArray(),
      s = await prefs.find({ workspace, owner }).toArray(),
      jobs = await connections
        .find(
          { workspace, owner: { $in: [owner, "workspace"] }, paused: false },
          { projection: { plugin: 1, hash: 1, owner: 1 } },
        )
        .toArray()
    const items = list
      .map(({ m, hash }) => {
        const enabledScopes = m.scopes.filter(
          (scope) =>
            scope === "instance" ||
            g.some(
              (a) =>
                a.plugin === m.id &&
                a.hash === hash &&
                (scope === "personal"
                  ? a.personal === owner
                  : a.workspace === workspace),
            ),
        )
        const active = enabledScopes.length > 0
        const pref = s.find((a) => a.plugin === m.id)
        const running = (id: string) =>
          active &&
          jobs.some(
            (a) => a.plugin === m.id && a.hash === hash && a.owner === id,
          )
        return {
          m,
          hash,
          active,
          enabledScopes,
          theme: !!pref?.theme,

          personal: running(owner),
          shared: running("workspace"),
        }
      })
      .filter((p) => manager || p.active || p.m.scopes.includes("personal"))
    return {
      manager,
      items,
      local: !!process.env.BACKTICK_EXTENSION_DIR,
      choices: safe() ? [] : await choices.find({ $or: targets }).toArray(),
    }
  }
  const { plugin, hash, op } = q
  check(plugin && hash && !safe())
  const p =
    local && local._id === plugin && local.hash === hash
      ? local
      : await col.findOne({ _id: plugin, hash, enabled: true })
  check(p)
  const filter = { workspace, plugin }
  if (op === "grant") {
    check(canManage && q.scope !== "instance" && p.m.scopes.includes(q.scope))
    await grants.updateOne(
      q.scope === "personal" ? { personal: owner, plugin } : filter,
      { $set: { hash, active: q.active } },
      { upsert: true },
    )
    if (!q.active && q.scope === "workspace") {
      await connections.deleteMany(filter)
      await db.collection("pluginApprovals").deleteMany(filter)
    }
    return true
  }
  check(
    p.m.scopes.includes("instance") ||
      (await grants.findOne({
        plugin,
        hash,
        active: true,
        $or: [{ workspace }, { personal: owner }],
      })),
  )
  if (op === "client") {
    const { client, clientCss } = await load(hash)
    return clientCss ? { client, clientCss } : client
  }
  const { m } = p
  if (configOps.some((x) => x === op))
    return configure(p, q, workspace, owner, manager)
  if (op === "http") {
    check(q.action)
    return invoke(p, workspace, owner, q.action, q.body)
  }
  if (op === "preferences") {
    check(m.theme)
    if (q.active)
      await prefs.updateMany({ owner, workspace }, { $set: { theme: false } })
    await prefs.updateOne(
      { ...filter, owner },
      { $set: { theme: q.active } },
      { upsert: true },
    )
    return true
  }
  if (op === "connectJob") {
    check(m.jobs && (!q.shared || manager))
    if (q.shared && !m.scopes.includes("instance"))
      check(await grants.findOne({ workspace, plugin, hash, active: true }))
    await connect(
      plugin,
      hash,
      workspace,
      q.shared ? "workspace" : owner,
      q.active,
    )
    return true
  }
  if (op === "view") return viewBundle(hash)
  if (op === "notes" || op === "authorize") {
    const list = await (
      await notes()
    )
      .find(
        {
          workspaceId,
          deletedAt: null,
          ...(q.id ? { _id: new ObjectId(q.id) } : {}),
        },
        {
          projection: {
            title: 1,
            documentType: 1,
            updatedAt: 1,
            createdBy: 1,
            readPermission: 1,
            writePermission: 1,
            deletedAt: 1,
          },
        },
      )
      .limit(2000)
      .toArray()
    const visible = list.filter((n) =>
      (q.write ? canWriteNote : canReadNote)(
        { id: owner },
        { ...n, createdBy: n.createdBy.toString(), deletedAt: null },
        { role: member.role },
      ),
    )
    if (op === "authorize") {
      check(q.id && visible.length)
      return true
    }
    return visible.map((n) => ({
      id: n._id,
      documentType: n.documentType,
      title: n.title,
      updated: n.updatedAt,
    }))
  }
  if (op === "files" || op === "saveFile") {
    const files = db.collection("pluginFiles")
    if (op === "files")
      return files
        .find(filter)
        .project({ name: 1, content: 1 })
        .limit(25)
        .toArray()
    check(
      /^[\w .-]{1,120}$/.test(q.name) &&
        m.extensions.includes(q.name.split(".").pop()!) &&
        /^[a-zA-Z0-9+/]*={0,2}$/.test(q.content),
    )
    await files.updateOne(
      { ...filter, name: q.name, author: owner },
      { $set: { content: q.content } },
      { upsert: true },
    )
    return true
  }
  check(
    m.collections.some((c) => c.name === q.name) &&
      JSON.stringify(q.data).length <= 16000,
  )
  const records = db.collection(table(plugin, q.name))
  if (op === "find") {
    const query = Object.fromEntries(
      Object.entries(q.data).map(([field, v]) => ["data." + field, v]),
    )
    return records
      .find({
        workspace,
        ...query,
        $or: [
          { _id: { $type: "objectId" } },
          { author: { $in: [owner, "workspace"] } },
        ],
      })
      .sort({ created: -1 })
      .limit(100)
      .toArray()
  }
  if (op === "insert")
    return (
      await records.insertOne({
        workspace,
        author: owner,
        created: new Date(),
        data: q.data,
      })
    ).insertedId
  check(q.id)
  const target = { workspace, author: owner, _id: new ObjectId(q.id) }
  if (op === "update")
    return !!(await records.updateOne(target, { $set: { data: q.data } }))
      .matchedCount
  check(op === "delete")
  return !!(await records.deleteOne(target)).deletedCount
}
