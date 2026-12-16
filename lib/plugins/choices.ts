import type { SettingScope, Active } from "./manifest"
export type Choice = {
  scope: SettingScope
  name: string
  plugin: string
  pending?: string
}
export function selected(items: Active[], choices: Choice[], name: string) {
  for (const scope of ["personal", "workspace", "instance"] as const) {
    const c = choices.find((c) => c.scope === scope && c.name === name)
    if (!c) continue
    if (!c.plugin) return
    const p = items.find(
      (p) =>
        p.m.id === c.plugin &&
        p.m.replaces.includes(name) &&
        p.enabledScopes.includes(scope),
    )
    if (p) return p
  }
}
export const core = (name: string) =>
  name === "authentication" || name === "collaboration"
