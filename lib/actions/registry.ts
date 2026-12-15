import type { Action, ActionContext, ActionSpec } from "@/lib/actions/types"

const registry = new Map<string, Action>()
let host: ActionContext | null = null

export const bindActionHost = (context: ActionContext | null) => {
  host = context
}

export const getActionHost = () => host

const requireHost = () => {
  if (!host) throw new Error("Action called before the action host is mounted.")
  return host
}

export const defineAction = (spec: ActionSpec) => {
  const call = (...args: unknown[]) => spec.run(requireHost(), ...args)
  const action = new Proxy(call, {
    get(target, prop) {
      if (prop === "id") return spec.id
      if (prop === "name") return spec.name
      if (prop === "description") return spec.description
      if (prop === "shortcut") return spec.shortcut
      if (prop === "category") return spec.category
      if (prop === "palette") return spec.palette
      if (prop === "shortcutActive") {
        return spec.shortcutActive !== false && (spec.shortcut?.length ?? 0) > 0
      }
      if (prop === "enabled") {
        return (context = host) => {
          if (!context) return false
          return spec.enabled ? spec.enabled(context) : true
        }
      }
      return target[prop as keyof typeof target]
    },
  }) as Action
  registry.set(spec.id, action)
  return action
}

export const listActions = () => [...registry.values()]

export const registerPluginAction = (spec: ActionSpec) => {
  if (!spec.id.startsWith("plugin.") || registry.has(spec.id)) throw Error("Duplicate action")
  const action = defineAction(spec)
  return () => {
    if (registry.get(spec.id) === action) registry.delete(spec.id)
  }
}
