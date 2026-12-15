#!/usr/bin/env node
import { build } from "esbuild"
import { readFileSync, writeFileSync, existsSync } from "node:fs"
import { zipSync, strToU8 } from "fflate"
import { manifest } from "./dist/manifest.js"
const m = manifest.parse(JSON.parse(readFileSync("manifest.json", "utf8")))
const files = { "manifest.json": strToU8(JSON.stringify(m)) }
for(const entry of ["main","settings"]){
  if(entry==="main"?!m.view:!m.settings.some(s=>s.custom))continue
  const { outputFiles } = await build({
    entryPoints: [`src/${entry}.tsx`],
    outdir:"dist",
    jsx:"automatic",
    define:{"process.env.NODE_ENV":'"production"'},
    loader:{".svg":"dataurl",".png":"dataurl",".woff2":"dataurl"},
    write: false,
    bundle: true,
    platform: "browser",
    target: "es2022",
    minify: true,
  })
  for(const file of outputFiles){
    const extension=file.path.endsWith(".css")?"css":"js"
    files[entry+"."+extension]=file.contents
  }
}
if (m.jobs) files["background.js"] = readFileSync("background.js")
for (const name of ["LICENSE", "README.md"])
  if (existsSync(name)) files[name] = readFileSync(name)
const bytes = zipSync(files)
if (
  Object.values(files).reduce((n, f) => n + f.length, 0) > 2097152 ||
  bytes.length > 2097152
)
  throw Error("Plugin exceeds 2 MiB")
writeFileSync("plugin.zip", bytes)
console.log(m.id, m.version, bytes.length, "bytes")
