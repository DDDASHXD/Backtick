import { stat, readFile } from "node:fs/promises"
import path from "node:path"
import { unpack } from "./packages"
import type { Plugin } from "./manifest"

// Development archives never replace installed records or persist as enabled packages.
type Bundle = ReturnType<typeof unpack>
let cached: { stamp: string; bundle: Bundle } | undefined
export async function localBundle() {
  const dir = process.env.BACKTICK_EXTENSION_DIR
  if (!dir || process.env.BACKTICK_SAFE_MODE === "true") return
  const file = path.join(dir, "plugin.zip")
  try {
    const info = await stat(file)
    const stamp = [file, info.ino, info.mtimeMs, info.size].join(":")
    if (cached?.stamp !== stamp) {
      const bundle = unpack(await readFile(file))
      if (bundle.m.restart)
        throw Error("Restart providers need a regular installation")
      cached = { stamp, bundle }
    }
    return cached.bundle
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT")
      console.error("Local extension unavailable", error)
    cached = undefined
  }
}
export async function localPlugin(): Promise<
  (Plugin & { _id: string }) | undefined
> {
  const bundle = await localBundle()
  if (!bundle) return
  const { m, hash } = bundle
  return {
    _id: m.id,
    m: { ...m, scopes: ["instance"] },
    hash,
    source: "local",
    enabled: true,
    history: [],
    logs: [],
  }
}
