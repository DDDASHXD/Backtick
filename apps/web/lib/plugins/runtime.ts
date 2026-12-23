// Each installed version owns its registrations. Dispose in reverse order.
export type Dispose = () => void | Promise<void>
export type Entry = (
  api: Record<string, unknown>,
) => void | Dispose | Promise<void | Dispose>
export function evaluate(source: string, requireModule?: unknown): Entry {
  const module = { exports: {} as { default?: Entry } }
  Function(
    "module",
    "exports",
    "require",
    source,
  )(module, module.exports, requireModule)
  const start = module.exports.default ?? module.exports
  if (typeof start !== "function") throw Error("Missing extension entry")
  return start as Entry
}
export class Lifetime {
  private cleanups: Dispose[] = []
  readonly controller = new AbortController()
  constructor(readonly id: string) {}
  add = (callback: Dispose) => {
    if (this.controller.signal.aborted)
      void Promise.resolve()
        .then(callback)
        .catch((e) => console.error(this.id, e))
    else this.cleanups.push(callback)
  }
  async start(entry: Entry, api: Record<string, unknown>) {
    try {
      const stop = await entry({
        ...api,
        id: this.id,
        signal: this.controller.signal,
        onUnload: this.add,
      })
      if (typeof stop === "function") this.add(stop)
    } catch (error) {
      await this.close()
      throw error
    }
  }
  async close() {
    this.controller.abort()
    for (const cleanup of this.cleanups.splice(0).reverse()) {
      try {
        await cleanup()
      } catch (error) {
        console.error(this.id, error)
      }
    }
  }
}
export type Hook = (value: unknown) => unknown
export class Hooks {
  private revision = 0
  private listeners = new Set<() => void>()
  snapshot = () => this.revision
  subscribe = (fn: () => void) => {
    this.listeners.add(fn)
    return () => {
      this.listeners.delete(fn)
    }
  }
  invalidate = () => {
    this.revision++
    for (const listener of this.listeners) listener()
  }
  private handlers = new Map<string, Set<Hook>>()
  register = (name: string, handler: Hook) => {
    const group = this.handlers.get(name) ?? new Set<Hook>()
    this.handlers.set(name, group)
    group.add(handler)
    this.invalidate()
    return () => {
      if (group.delete(handler)) this.invalidate()
    }
  }
  run(name: string, input: unknown) {
    let value = input
    for (const fn of this.handlers.get(name) ?? []) {
      try {
        value = fn(value) ?? value
      } catch (error) {
        console.error(name, error)
      }
    }
    return value
  }
}
