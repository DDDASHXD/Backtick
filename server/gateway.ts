import { createServer } from "node:http"
import httpProxy from "http-proxy"

import { collabPath, DEFAULT_COLLAB_DEV_PORT } from "../lib/collab/config"

const publicPort = Number(process.env.PORT || 3000)
const hostname = process.env.HOSTNAME || "0.0.0.0"
const nextTarget = process.env.NEXT_INTERNAL_URL || "http://127.0.0.1:3001"
const collabTarget =
  process.env.COLLAB_INTERNAL_URL || `http://127.0.0.1:${DEFAULT_COLLAB_DEV_PORT}`
const path = collabPath()

const proxy = httpProxy.createProxyServer({ xfwd: true, ws: true })

proxy.on("error", (error, _req, res) => {
  console.error("[gateway] proxy error", error.message)
  if (res && "writeHead" in res && typeof res.writeHead === "function" && !res.headersSent) {
    res.writeHead(502)
    res.end("Bad gateway")
  }
})

const server = createServer((req, res) => {
  proxy.web(req, res, { target: nextTarget })
})

server.on("upgrade", (req, socket, head) => {
  const url = new URL(req.url ?? "/", "http://localhost")
  if (url.pathname === path) {
    proxy.ws(req, socket, head, { target: collabTarget })
    return
  }
  proxy.ws(req, socket, head, { target: nextTarget })
})

server.listen(publicPort, hostname, () => {
  console.info(`[gateway] ${hostname}:${publicPort} → next ${nextTarget}, collab ${collabTarget}${path}`)
})
