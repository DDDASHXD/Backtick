#!/usr/bin/env node
import { build } from "esbuild"
import { readFileSync, writeFileSync, existsSync } from "node:fs"
import { zipSync, strToU8 } from "fflate"
import { manifest } from "./dist/manifest.js"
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
  const { outputFiles } = await build({
    entryPoints: [
      existsSync(`src/${entry}.ts`) ? `src/${entry}.ts` : `src/${entry}.tsx`,
    ],
    external: entry === "client" ? ["react", "react/jsx-runtime"] : [],
    format: entry === "server" || entry === "client" ? "cjs" : "iife",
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
writeFileSync("plugin.zip", bytes)
console.log(m.id, m.version, bytes.length, "bytes")
