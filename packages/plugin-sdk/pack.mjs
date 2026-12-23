#!/usr/bin/env node
import { watch, renameSync } from "node:fs"
import { spawnSync } from "node:child_process"
import { build } from "esbuild"
import { readFileSync, writeFileSync, existsSync } from "node:fs"
import { zipSync, strToU8 } from "fflate"
import { manifest } from "./dist/manifest.js"
if (process.argv.includes("--watch")) {
  let timer
  const rebuild = () => {
    const result = spawnSync(process.execPath, [process.argv[1]], {
      stdio: "inherit",
    })
    if (result.status) console.error("Build failed. Waiting for changes.")
  }
  watch(".", { recursive: true }, (_, file) => {
    if (
      !file ||
      !/^(src[\\/]|manifest\.json$|background\.js$|README\.md$|LICENSE$)/.test(
        file,
      )
    )
      return
    clearTimeout(timer)
    timer = setTimeout(rebuild, 150)
  })
  rebuild()
  await new Promise(() => {})
}
const m = manifest.parse(JSON.parse(readFileSync("manifest.json", "utf8")))
const files = { "manifest.json": strToU8(JSON.stringify(m)) }
for (const entry of ["main", "settings", "client", "server"]) {
  if (
    entry === "main"
      ? !m.view
      : entry === "settings"
        ? !m.settings.some((s) => s.custom)
        : !m[entry]
  )
    continue
  const hostFile = `src/${entry}.host.tsx`
  const hostView = (entry === "main" || entry === "settings") && existsSync(hostFile)
  const native = entry === "client" || hostView
  const { outputFiles } = await build({
    ...(hostView && {
      banner: { js: "__backtick.renderHost((module,exports,require)=>{" },
      footer: { js: "})" },
    }),
    entryPoints: [
      hostView ? hostFile : existsSync(`src/${entry}.ts`) ? `src/${entry}.ts` : `src/${entry}.tsx`,
    ],
    external: native ? ["react", "react/jsx-runtime", "yjs", "@backticknotes/plugin-sdk/host-ui"] : [],
    format: entry === "server" || native ? "cjs" : "iife",
    outdir: "dist",
    jsx: "automatic",
    define: { "process.env.NODE_ENV": '"production"' },
    loader: {
      ".wasm": "binary",
      ".jpg": "dataurl",
      ".webp": "dataurl",
      ".gif": "dataurl",
      ".woff": "dataurl",
      ".svg": "dataurl",
      ".png": "dataurl",
      ".woff2": "dataurl",
    },
    write: false,
    bundle: true,
    platform: entry === "server" ? "node" : "browser",
    target: "es2022",
    minify: true,
  })
  for (const file of outputFiles) {
    const extension = file.path.endsWith(".css") ? "css" : "js"
    if (extension === "css" && hostView)
      throw Error("Host views use Backtick styles. Use inline styles or a native client stylesheet.")
    if (extension === "css" && entry === "client") {
      files["client.css"] = file.contents
      continue
    }
    if (extension === "css" && entry === "server")
      throw Error(
        "Import CSS in a view or use inline styles in client components",
      )
    files[entry + "." + extension] = file.contents
  }
}
if (m.jobs) files["background.js"] = readFileSync("background.js")
for (const name of ["LICENSE", "README.md"])
  if (existsSync(name)) files[name] = readFileSync(name)
const bytes = zipSync(files)
if (
  Object.values(files).reduce((n, f) => n + f.length, 0) > 33554432 ||
  bytes.length > 33554432
)
  throw Error("Plugin exceeds 32 MiB")
const pending = ".plugin-" + process.pid + ".zip"
writeFileSync(pending, bytes)
renameSync(pending, "plugin.zip")
console.log(m.id, m.version, bytes.length, "bytes")
