import { spawnSync } from "node:child_process"
import { existsSync, readdirSync, readFileSync } from "node:fs"
import os from "node:os"
import path from "node:path"
import { fileURLToPath } from "node:url"

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..")
const helperPath = fileURLToPath(import.meta.url)
const minimum = [22, 15, 0]

const parseVersion = (value) =>
  value
    .replace(/^v/, "")
    .split(".")
    .map((part) => Number.parseInt(part, 10))

const isSupported = (value) => {
  const version = parseVersion(value)
  for (let i = 0; i < minimum.length; i++) {
    if ((version[i] ?? 0) > minimum[i]) return true
    if ((version[i] ?? 0) < minimum[i]) return false
  }
  return true
}

const preferredVersion = () => {
  const nvmrc = path.join(repoRoot, ".nvmrc")
  if (!existsSync(nvmrc)) return "22.15.0"
  return readFileSync(nvmrc, "utf8").trim()
}

const nvmNode = (version) => {
  const nvmDir = process.env.NVM_DIR || path.join(os.homedir(), ".nvm")
  const binary = path.join(nvmDir, "versions", "node", `v${version.replace(/^v/, "")}`, "bin", "node")
  return existsSync(binary) ? binary : null
}

const findCompatibleNode = () => {
  const preferred = nvmNode(preferredVersion())
  if (preferred) return preferred

  const nvmDir = process.env.NVM_DIR || path.join(os.homedir(), ".nvm")
  const versionsDir = path.join(nvmDir, "versions", "node")
  if (!existsSync(versionsDir)) return null

  const matches = readdirSync(versionsDir)
    .filter((name) => isSupported(name))
    .sort((left, right) => {
      const a = parseVersion(left)
      const b = parseVersion(right)
      for (let i = 0; i < 3; i++) {
        if ((a[i] ?? 0) !== (b[i] ?? 0)) return (b[i] ?? 0) - (a[i] ?? 0)
      }
      return 0
    })

  for (const name of matches) {
    const binary = path.join(versionsDir, name, "bin", "node")
    if (existsSync(binary)) return binary
  }
  return null
}

const envForNode = (binary) => {
  const binDir = path.dirname(binary)
  return {
    ...process.env,
    PATH: `${binDir}${path.delimiter}${process.env.PATH ?? ""}`,
    NODE: binary,
    npm_node_execpath: binary,
  }
}

const run = (command, args, env) => {
  const result = spawnSync(command, args, {
    stdio: "inherit",
    env,
    shell: process.platform === "win32",
  })
  if (result.error) {
    console.error(result.error.message)
    process.exit(1)
  }
  process.exit(result.status ?? 1)
}

const args = process.argv.slice(2)
if (args.length === 0) {
  console.error("Usage: node scripts/require-node.mjs <command> [...args]")
  process.exit(1)
}

if (isSupported(process.versions.node)) {
  run(args[0], args.slice(1), envForNode(process.execPath))
}

const compatible = findCompatibleNode()
if (!compatible) {
  console.error(
    `Backtick requires Node.js 22.15.0 or newer. Current version is ${process.version}.`,
  )
  console.error("From the repository root, run: nvm use")
  process.exit(1)
}

console.error(
  `Using ${path.basename(path.dirname(path.dirname(compatible)))} because ${process.version} cannot run Fumadocs or this workspace.`,
)
run(compatible, [helperPath, ...args], envForNode(compatible))
