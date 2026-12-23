export function matches(path: string, prefix: string) {
  return prefix === "/" || path === prefix || path.startsWith(prefix + "/")
}

export function matchMount(
  path: string,
  plugins: { _id: string; m: { mounts: string[]; passThrough?: string[] } }[],
) {
  let best = "",
    id = ""
  for (const plugin of plugins) {
    if (plugin.m.passThrough?.some((prefix) => matches(path, prefix))) continue
    for (const prefix of plugin.m.mounts) {
      if (
        matches(path, prefix) &&
        (prefix.length > best.length || (prefix === best && plugin._id < id))
      ) {
        best = prefix
        id = plugin._id
      }
    }
  }
  return id
}
