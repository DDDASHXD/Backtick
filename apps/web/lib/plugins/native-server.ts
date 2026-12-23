import { localPlugin } from "./local"
import {
  onDocument,
  registerDocument,
  type DocumentProvider,
} from "./documents"
import { createRequire } from "node:module"
import path from "node:path"
import { getDb } from "../db"
import { plugins, safe } from "./store"
import { load } from "./packages"
import { Lifetime, Hooks, evaluate, type Hook } from "./runtime"
import type { Plugin } from "./manifest"
type Handler = (
  request: Request,
  user: unknown,
  core?: unknown,
) => Response | Promise<Response>
type Service = (...args: any[]) => any
class ServerHost {
  role: "web" | "collaboration" = "web"
  entries = new Map<
    string,
    {
      hash: string
      life: Lifetime
      mounts?: string[]
      publicHandler?: Handler
      handler?: Handler
      services: Map<string, Service>
    }
  >()
  hooks = new Hooks()
  queue = Promise.resolve()
  async sync() {
    const list = safe()
      ? []
      : await (
          await plugins()
        )
          .find({
            enabled: true,
            "m.apiVersion": 3,
            "m.server": true,
            ...(this.role === "collaboration"
              ? { "m.replaces": "collaboration" }
              : {}),
          })
          .toArray()
    const local = this.role === "web" ? await localPlugin() : undefined
    if (
      local?.m.server &&
      !(await (await plugins()).findOne({ _id: local._id }))
    )
      list.push(local)
    for (const [id, item] of this.entries) {
      if (list.some((p) => p.hash === item.hash)) continue
      this.entries.delete(id)
      await item.life.close()
    }
    for (const p of list) if (!this.entries.has(p.m.id)) await this.start(p)
  }
  async start(p: Plugin) {
    const id = p.m.id,
      life = new Lifetime(id)
    const item = {
      life,
      hash: p.hash,
      services: new Map<string, Service>(),
      mounts: p.m.mounts,
      publicHandler: undefined as Handler | undefined,
      handler: undefined as Handler | undefined,
    }
    try {
      const { server } = await load(p.hash)
      await life.start(
        evaluate(
          server,
          createRequire(path.join(process.cwd(), "package.json")),
        ),
        {
          db: await getDb(),
          ...((await import("./document-access")).documentAccess(id)),
          process,
          role: this.role,
          manifest: p.m,
          onDocument: (...args: Parameters<typeof onDocument>) =>
            life.add(onDocument(...args)),
          document: (name: string, provider: DocumentProvider) => {
            if (!p.m.documents?.some((d) => d.id === name))
              throw Error("Undeclared document type")
            life.add(registerDocument(id + ":" + name, provider))
          },
          publicRoute: (fn: Handler) => {
            if (!p.m.mounts?.length) throw Error("Declare public mounts first")
            item.publicHandler = fn
          },
          route: (fn: Handler) => {
            item.handler = fn
          },
          provide: (name: string, service: Service) => {
            if (!p.m.replaces.includes(name)) throw Error("Undeclared provider")
            item.services.set(name, service)
          },
          intercept: (name: string, fn: Hook) =>
            life.add(this.hooks.register(name, fn)),
          emit: (name: string, value: unknown) => this.hooks.run(name, value),
        },
      )
      this.entries.set(id, item)
    } catch (error) {
      console.error("Extension startup failed", id, error)
      if (p.source === "local") return
      await (
        await getDb()
      )
        .collection("extensionChoices")
        .deleteMany({ plugin: id })
      await (
        await plugins()
      ).updateOne(
        { _id: id, hash: p.hash },
        {
          $set: { enabled: false },
          $push: { logs: "Startup failed. Disabled for recovery." },
        },
      )
    }
  }
  refresh() {
    const next = this.queue.then(() => this.sync())
    this.queue = next.catch((e) => console.error("Extension refresh failed", e))
    return next
  }
}
const globalHost = globalThis as typeof globalThis & {
  backtickServer?: ServerHost
}
export const host = (globalHost.backtickServer ??= new ServerHost())
export async function service(name: string) {
  if (safe()) return
  const choice = await (
    await getDb()
  )
    .collection("extensionChoices")
    .findOne({ name, scope: "instance" })
  if (!choice?.plugin) return
  const fn = host.entries.get(choice.plugin)?.services.get(name)
  if (!fn) throw Error("Selected extension service unavailable")
  return fn
}
