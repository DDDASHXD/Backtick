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
  verifyRelease,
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
  return {
    url: String(config?.url ?? process.env.PLUGIN_REGISTRY ?? ""),
    key: String(config?.key ?? process.env.PLUGIN_REGISTRY_KEY ?? ""),
    connected: !!config?.connected && process.env.PLUGIN_OFFLINE !== "true",
  }
}
const catalogue = z.array(
  z.object({
    m: manifest,
    hash: z.string().regex(/^[a-f0-9]{64}$/),
    signature: z.string(),
    changes: z.string().max(2000),
    category: z.string().max(60),
  }),
)
async function community() {
  const config = await registry()
  check(config.connected, "Community is disconnected")
  const get = (route: string) =>
    request(config.url + route, config.url === process.env.PLUGIN_REGISTRY)
  const releases = catalogue.parse(
    JSON.parse((await get("/api/releases")).toString()),
  )
  return { releases, get, config }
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
  op: z.enum([
    "admin",
    "connect",
    "catalog",
    "review",
    "install",
    "enable",
    "disable",
    "remove",
    "rollback",
    "report",
  ]),
  id: manifest.shape.id.optional(),
  source: z.string().max(1024).default(""),
  zip: z.string().optional(),
  hash: z.string().optional(),
  connected: z.boolean().optional(),
  key: z.string().max(512).optional(),
  purge: z.boolean().optional(),
})
export async function admin(q: z.infer<typeof adminInput>) {
  const db = await getDb(),
    col = await plugins()
  if (q.op === "admin")
    return {
      installed: await col.find().toArray(),
      config: await registry(),
      safe: safe(),
    }
  if (q.op === "connect") {
    const url = q.source.replace(/\/$/, "")
    if (q.connected) {
      check(
        process.env.PLUGIN_OFFLINE !== "true" && q.key && url,
        "Configure a registry and public key",
      )
      check(
        url === process.env.PLUGIN_REGISTRY ||
          new URL(url).protocol === "https:",
        "HTTPS required",
      )
    }
    await db
      .collection("pluginConfig")
      .updateOne(
        { type: "store" },
        { $set: { connected: !!q.connected, url, key: q.key } },
        { upsert: true },
      )
    return true
  }
  if (q.op === "catalog") return (await community()).releases
  if (q.op === "report") {
    const config = await registry()
    check(
      config.connected &&
        q.hash &&
        /^[a-f0-9]{64}$/.test(q.hash) &&
        config.url === process.env.PLUGIN_REGISTRY,
      "Report through the registry website",
    )
    const res = await fetch(config.url + "/api/report", {
      method: "POST",
      body: JSON.stringify({ hash: q.hash }),
      redirect: "error",
      signal: AbortSignal.timeout(6000),
    })
    check(res.ok, "Report failed")
    return true
  }
  if (q.op === "review" || q.op === "install") {
    let bytes: Buffer
    if (q.source === "registry") {
      const { releases, get, config } = await community()
      const release = releases.find((r) => r.hash === q.hash)
      check(release, "Release unavailable")
      bytes = await get("/packages/" + release.hash + ".zip")
      verifyRelease(bytes, release.signature, config.key)
      check(digest(bytes) === release.hash, "Release mismatch")
    } else
      bytes =
        q.source === "zip"
          ? Buffer.from(q.zip ?? "", "base64")
          : await request(gitURL(q.source))
    const { m, hash } = unpack(bytes)
    const old = await col.findOne({ _id: m.id })
    if (q.op === "review") return { m, hash, from: old?.m.version }
    check(hash === q.hash, "Package changed. Review again.")
    check(
      !old || old.source === q.source,
      "Source changed. Remove the old plugin first.",
    )
    check(!old || old.m.version !== m.version, "Version already installed")
    await save(bytes)
    await provision(m)
    const history = [...new Set([...(old?.history ?? []), hash])]
    await col.replaceOne(
      {
        _id: m.id,
        ...(old ? { hash: old.hash } : { hash: { $exists: false } }),
      },
      {
        m,
        hash,
        enabled: false,
        source: q.source,
        history,
        previous: old?.hash,
        logs: [
          ...(old?.logs ?? []),
          "Installed " + m.version + " " + new Date().toISOString(),
        ],
      },
      { upsert: true },
    )
    return true
  }
  check(q.id)
  const p = await col.findOne({ _id: q.id })
  check(p && p.hash === q.hash, "Refresh the plugin list")
  const filter = { _id: p._id, hash: p.hash }
  if (q.op === "remove") {
    check((await col.deleteOne(filter)).deletedCount)
    // Keep documents if requested, but never silently restore permission grants or credentials.
    for (const name of ["pluginGrants", "pluginConnections", "pluginJobs"])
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
    await db.collection("pluginConnections").deleteMany({ plugin: p._id })
  await col.updateOne(filter, {
    $set: change,
    $push: {
      logs: { $each: [q.op + " " + new Date().toISOString()], $slice: -40 },
    },
  })
  return true
}
