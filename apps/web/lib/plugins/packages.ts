import { createHash } from "node:crypto"
import { mkdir, readFile, writeFile, rm } from "node:fs/promises"
import path from "node:path"
import { request as httpsRequest } from "node:https"
import { lookup } from "node:dns/promises"
import ipaddr from "ipaddr.js"
import { unzipSync, strFromU8 } from "fflate"
import { repoRoot } from "../repo-root"
import { manifest } from "./manifest"
export const max = 32 * 1024 * 1024
export function check(value: unknown, reason = "Access denied"): asserts value {
  if (!value) throw Error(reason)
}
export const digest = (data: Uint8Array | string) =>
  createHash("sha256").update(data).digest("hex")
export function unpack(bytes: Uint8Array) {
  check(bytes.length <= max, "Package exceeds 32 MiB")
  let size = 0
  const names = new Set<string>()
  const files = unzipSync(bytes, {
    filter: (f) => {
      check(
        [
          "manifest.json",
          "main.js", "main.css", "settings.js", "settings.css",
          "background.js","client.css","client.js","server.js",
          "README.md",
          "LICENSE",
        ].includes(f.name) && !names.has(f.name),
        "Unexpected archive entry",
      )
      names.add(f.name)
      size += f.originalSize
      check(size <= max && [0, 8].includes(f.compression), "Invalid archive")
      return true
    },
  })
  check(files["manifest.json"], "Missing manifest")
  const m = manifest.parse(JSON.parse(strFromU8(files["manifest.json"])))
  const main = strFromU8(files["main.js"] ?? new Uint8Array()),
    background = strFromU8(files["background.js"] ?? new Uint8Array())
  check(
    !!main === !!m.view && !!background === !!m.jobs,
    "Mismatched entry points",
  )
  const settings = strFromU8(files["settings.js"] ?? new Uint8Array())
  check(!!settings === m.settings.some(s => s.custom) && (!files["main.css"] || main) && (!files["settings.css"] || settings), "Unexpected UI assets")
  const client=strFromU8(files["client.js"]??new Uint8Array()),server=strFromU8(files["server.js"]??new Uint8Array())
  check(!files["client.css"] || client, "Unexpected client stylesheet")
  check(!!client===m.client && !!server===m.server,"Mismatched native entries")
  return { clientCss: strFromU8(files["client.css"] ?? new Uint8Array()), client,server,m, main, background, hash: digest(bytes), settings,
    css: strFromU8(files["main.css"] ?? new Uint8Array()),
    settingsCss: strFromU8(files["settings.css"] ?? new Uint8Array()) }
}
export async function viewBundle(hash:string, custom=false) {
  const pkg=await load(hash)
  const code=custom?pkg.settings:pkg.main
  check(code,"Missing UI bundle")
  return {code, css:custom?pkg.settingsCss:pkg.css}
}
const dir = () =>
  process.env.PLUGIN_DIR
    ? path.resolve(process.env.PLUGIN_DIR)
    : path.resolve(repoRoot(), "data/plugins")
export const save = async (bytes: Uint8Array) => {
  await mkdir(dir(), { recursive: true })
  await writeFile(path.join(dir(), digest(bytes) + ".zip"), bytes)
}
export async function load(hash: string) {
  check(/^[0-9a-f]{64}$/.test(hash))
  if (process.env.BACKTICK_EXTENSION_DIR) {
    const local = await (await import("./local")).localBundle()
    if (local?.hash === hash) return local
  }
  const bytes = await readFile(path.join(dir(), hash + ".zip"))
  check(digest(bytes) === hash, "Corrupt package")
  return unpack(bytes)
}
export const remove = (hash: string) => {
  check(/^[0-9a-f]{64}$/.test(hash))
  return rm(path.join(dir(), hash + ".zip"), { force: true })
}
export class DownloadError extends Error {
  constructor(readonly status: number) {
    super("Download failed")
  }
}

export async function request(
  url: string,
  approved = false,
  headers: Record<string, string> = {},
  depth = 0,
  action?: {method:string; body?:string},
): Promise<Buffer> {
  const u = new URL(url)
  check(
    !u.username && !u.password && !u.hash && url.length <= 1024,
    "Invalid URL",
  )
  if (approved) {
    const res = await fetch(u, {
      headers, ...action,
      redirect: "error",
      cache: "no-store",
      signal: AbortSignal.timeout(10000),
    })
    check(res.ok && res.body, "Service unavailable")
    const reader = res.body.getReader(),
      chunks = []
    let n = 0
    for (;;) {
      const { value, done } = await reader.read()
      if (done) break
      n += value.length
      if (n > max) {
        await reader.cancel()
        throw Error("Response too large")
      }
      chunks.push(value)
    }
    return Buffer.concat(chunks)
  }
  check(u.protocol === "https:" && !u.port, "Use public HTTPS")
  const { address, family } = await lookup(u.hostname)
  check(
    ipaddr.process(address).range() === "unicast",
    "Private address blocked",
  )
  return new Promise((resolve, reject) => {
    const req = httpsRequest(
      u,
      {
        method:action?.method,
        family,
        lookup: (_h, _o, cb) => cb(null, address, family),
        headers: { "user-agent": "Backtick", ...headers },
        signal: AbortSignal.timeout(12000),
      },
      (res) => {
        if (
          res.statusCode === 302 &&
          res.headers.location &&
          !action && depth < 3 &&
          !Object.keys(headers).length
        ) {
          res.destroy()
          resolve(
            request(
              new URL(res.headers.location, u).href,
              false,
              {},
              depth + 1,
            ),
          )
          return
        }
        if (!res.statusCode || (action ? res.statusCode<200 || res.statusCode>=300 : res.statusCode !== 200)) {
          res.destroy()
          reject(new DownloadError(res.statusCode ?? 0))
          return
        }
        const chunks: Buffer[] = []
        let n = 0
        res.on("data", (b) => {
          n += b.length
          if (n > max) res.destroy(Error("Response too large"))
          else chunks.push(b)
        })
        res.on("error", reject)
        res.on("end", () => resolve(Buffer.concat(chunks)))
      },
    )
    req.on("error", reject)
    req.end(action?.body)
  })
}
export function gitURL(source: string) {
  const u = new URL(source)
  if (u.hostname === "github.com" && /^\/[\w.-]+\/[\w.-]+\/?$/.test(u.pathname))
    return (
      "https://github.com" +
      u.pathname.replace(/\/$/, "").replace(/\.git$/, "") +
      "/releases/latest/download/plugin.zip"
    )
  check(
    u.pathname.endsWith(".zip"),
    "Enter a GitHub repository or HTTPS release ZIP URL",
  )
  return source
}
