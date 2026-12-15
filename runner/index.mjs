import { createServer } from "node:http"
import { getQuickJS, shouldInterruptAfterDeadline } from "quickjs-emscripten"
const engine = await getQuickJS()
createServer(async (req, res) => {
  try {
    if (req.method !== "POST" || req.url !== "/run") throw Error()
    let body = ""
    req.setEncoding("utf8")
    for await (const part of req) {
      body += part
      if (body.length > 3000000) throw Error()
    }
    const { code, input } = JSON.parse(body)
    const output = engine.evalCode(
      '"use strict";JSON.stringify((' +
        code +
        "\n)(" +
        JSON.stringify(input) +
        "))",
      {
        memoryLimitBytes: 16000000,
        maxStackSizeBytes: 256000,
        shouldInterrupt: shouldInterruptAfterDeadline(Date.now() + 300),
      },
    )
    if (typeof output !== "string" || output.length > 64000) throw Error()
    res.end(output)
  } catch {
    res.writeHead(422)
    res.end("Job rejected")
  }
}).listen(8080, "0.0.0.0")
