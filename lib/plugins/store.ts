import { configFields, configOps, configure, values } from "./config"
import { repository, readCatalog, downloadRelease } from "./catalog"
import { getDb } from "../db"
import type { Manifest, Plugin } from "./manifest"
import {
  check,
  digest,
  gitURL,
  load,
  remove,
  request,
  save,
  unpack,
} from "./packages"
import { manifest } from "./manifest"
import { z } from "zod"
export const safe = () => process.env.BACKTICK_SAFE_MODE === "true"
export const plugins = async () =>
  (await getDb()).collection<Plugin & { _id: string }>("plugins")
export const table = (id: string, name: string) =>
  "plugin_" + digest(id).slice(0, 32) + "_" + name
export const registry = async () => {
  const config = await (
    await getDb()
  )
    .collection("pluginConfig")
    .findOne({ type: "store" })
  // Old HTTP registry consent does not authorize requests to GitHub.
  const saved = repository.safeParse(config?.repository)
  const fallback = repository.safeParse(process.env.PLUGIN_REGISTRY)
  return {
    url:
      saved.data ??
      fallback.data ??
      "https://github.com/DDDASHXD/backtick-plugin-registry",
    connected:
      saved.success &&
      !!config?.connected &&
      process.env.PLUGIN_OFFLINE !== "true",
  }
}
async function community() {
  const config = await registry()
  check(config.connected, "Community is disconnected")
  return readCatalog(config.url)
}
export async function provision(m: Manifest) {
  const db = await getDb()
  for (const c of m.collections) {
    const col = db.collection(table(m.id, c.name))
    await col.createIndex({ workspace: 1, _id: -1 })
    for (const field of c.indexes)
      await col.createIndex({ workspace: 1, ["data." + field]: 1 })
  }
}
export async function cleanup(workspace?: string, id?: string) {
  const db = await getDb()
  const filter = {
    ...(workspace ? { workspace } : {}),
    ...(id ? { plugin: id } : {}),
  }
  for (const name of [
    "pluginGrants",
    "pluginJobs",
    "pluginPrefs",
    "pluginApprovals",
    "pluginSettings",
    "pluginFiles",
    "pluginConnections",
  ])
    await db.collection(name).deleteMany(filter)
  for (const { name } of await db
    .listCollections({}, { nameOnly: true })
    .toArray()) {
    if (
      !/^plugin_[a-f0-9]{32}_[a-z][a-z0-9-]*$/.test(name) ||
      (id && !name.startsWith(table(id, "")))
    )
      continue
    if (workspace) await db.collection(name).deleteMany({ workspace })
    else if (id) await db.dropCollection(name)
  }
}
export const adminInput = z.object({
  ...configFields,
  op: z.enum([
    ...configOps,
    "admin",
    "connect",
    "catalog",
    "review",
    "install",
    "enable",
    "disable",
    "remove",
    "rollback",
  ]),
  id: manifest.shape.id.optional(),
  source: z.string().max(1024).default(""),
  zip: z.string().optional(),
  hash: z.string().optional(),
  connected: z.boolean().optional(),
  repository: repository.optional(),
  active: z.boolean().default(false),
  data: values.default({}),
  acknowledged: z.boolean().default(false),
  purge: z.boolean().optional(),
})
export async function admin(q: z.infer<typeof adminInput>, immediate = false) {
  const db = await getDb(),
    col = await plugins()
  if (q.op === "admin")
    return {
      installed: await col.find().toArray(),
      config: await registry(),
      safe: safe(),
    }
  if (q.op === "connect") {
    const url = repository.parse(
      q.source
        .trim()
        .replace(/\/$/, "")
        .replace(/\.git$/, ""),
    )
    if (q.connected)
      check(process.env.PLUGIN_OFFLINE !== "true", "Community is offline")
    await db.collection("pluginConfig").updateOne(
      { type: "store" },
      {
        $set: { connected: !!q.connected, repository: url },
        $unset: { key: "", url: "" },
      },
      { upsert: true },
    )
    return true
  }
  if (q.op === "catalog") return community()
  if (q.op === "review" || q.op === "install") {
    const source = q.source
    let pkg
    if (source === "registry") {
      const release = (await community()).find(
        (r) => r.hash === q.hash && r.repository === q.repository,
      )
      check(release, "Release unavailable. Refresh the catalog.")
      pkg = await downloadRelease(release)
    } else {
      const bytes =
        source === "zip"
          ? Buffer.from(q.zip ?? "", "base64")
          : await request(gitURL(source))
      pkg = { bytes, ...unpack(bytes) }
    }
    const { bytes, m, hash } = pkg
    const old = await col.findOne({ _id: m.id })
    if (q.op === "review") return { m, hash, from: old?.m.version }
    check(q.acknowledged, "Confirm unrestricted access")
    check(hash === q.hash, "Package changed. Review again.")
    check(
      !old ||
        (old.source === source &&
          (source !== "registry" ||
            (old.catalogRepository ?? old.m.repository) === q.repository)),
      "Source changed. Remove the old plugin first.",
    )
    check(!old || old.m.version !== m.version, "Version already installed")
    await save(bytes)
    await provision(m)
    const history = [...new Set([...(old?.history ?? []), hash])]
    if (old?.enabled && (old.m.restart || m.restart) && !safe()) {
      await col.updateOne(
        { _id: m.id, hash: old.hash },
        { $set: { pendingHash: hash, history } },
      )
      return true
    }
    await col.replaceOne(
      {
        _id: m.id,
        ...(old ? { hash: old.hash } : { hash: { $exists: false } }),
      },
      {
        m,
        hash,
        enabled: false,
        source,
        ...(source === "registry" ? { catalogRepository: q.repository } : {}),
        history,
        previous: old?.hash,
        logs: [
          ...(old?.logs ?? []),
          "Installed " + m.version + " " + new Date().toISOString(),
        ],
      },
      { upsert: true },
    )
    if (old)
      for (const name of ["pluginConnections", "pluginApprovals"])
        await db.collection(name).deleteMany({ plugin: m.id })
    return true
  }
  check(q.id)
  const p = await col.findOne({ _id: q.id })
  check(p && p.hash === q.hash, "Refresh the plugin list")
  if (configOps.some((op) => op === q.op)) {
    check(p.enabled && !safe())
    return configure(p, q)
  }
  const filter = { _id: p._id, hash: p.hash }
  if (q.op === "rollback") check(p.previous, "No previous release")
  if (
    !immediate &&
    p.m.restart &&
    !safe() &&
    ["enable", "disable", "rollback", "remove"].includes(q.op)
  ) {
    if (p.enabled) check(!q.purge, "Disable and restart before erasing data")
    if (q.op !== "remove" || p.enabled) {
      await col.updateOne(filter, {
        $set: { pending: q.op as Plugin["pending"] },
      })
      return true
    }
  }
  if (q.op === "remove") {
    await db
      .collection("extensionChoices")
      .deleteMany({ $or: [{ plugin: p._id }, { pending: p._id }] })
    check((await col.deleteOne(filter)).deletedCount)
    // Keep documents if requested, but never silently restore permission grants or credentials.
    for (const name of [
      "pluginGrants",
      "pluginConnections",
      "pluginJobs",
      "pluginApprovals",
    ])
      await db.collection(name).deleteMany({ plugin: p._id })
    if (q.purge) await cleanup(undefined, p._id)
    for (const hash of p.history) await remove(hash)
    return true
  }
  let change: Partial<Plugin> = { enabled: q.op === "enable" }
  if (q.op === "rollback") {
    check(p.previous, "No previous release")
    const { m, hash } = await load(p.previous)
    check(m.id === p._id)
    await provision(m)
    change = { enabled: false, m, hash, previous: p.hash }
  }
  if (change.enabled) await load(p.hash)
  if (!change.enabled)
    await db.collection("extensionChoices").deleteMany({ plugin: p._id })
  if (!change.enabled)
    for (const name of ["pluginConnections", "pluginApprovals"])
      await db.collection(name).deleteMany({ plugin: p._id })
  await col.updateOne(filter, {
    $set: change,
    $push: {
      logs: { $each: [q.op + " " + new Date().toISOString()], $slice: -40 },
    },
  })
  return true
}
