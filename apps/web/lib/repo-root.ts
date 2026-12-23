import { existsSync } from "node:fs"
import path from "node:path"

export const repoRoot = () => {
  let dir = process.cwd()
  for (let i = 0; i < 8; i++) {
    if (existsSync(path.join(dir, "pnpm-workspace.yaml"))) return dir
    const parent = path.dirname(dir)
    if (parent === dir) break
    dir = parent
  }
  return process.cwd()
}

export const resolveFromRepoRoot = (value: string) =>
  path.isAbsolute(value) ? value : path.resolve(repoRoot(), value)

export const repoEnvPath = () => path.join(repoRoot(), ".env")
