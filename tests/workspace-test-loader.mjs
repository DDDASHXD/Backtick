import { existsSync } from "node:fs"
import { extname } from "node:path"

let output

export const initialize = (outputUrl) => {
  output = outputUrl
}

export const resolve = (specifier, context, nextResolve) => {
  // Only adapt app/test imports, not imports made by installed dependencies.
  if (!context.parentURL?.startsWith(output))
    return nextResolve(specifier, context)

  if (specifier === "highlight.js/styles/github-dark.css") {
    // Styles do not affect server-rendered Markdown markup.
    return nextResolve("data:text/javascript,export{}", context)
  }
  if (specifier === "server-only") {
    return nextResolve("data:text/javascript,export{}", context)
  }
  if (specifier.startsWith("@/")) {
    specifier = new URL(specifier.slice(2), output).href
  }
  if (
    (specifier.startsWith(".") || specifier.startsWith(output)) &&
    !extname(specifier)
  ) {
    const file = new URL(`${specifier}.js`, context.parentURL)
    specifier = existsSync(file)
      ? file.href
      : new URL(`${specifier}/index.js`, context.parentURL).href
  }
  if (/^next\/(?:cache|headers|link|navigation|server)$/.test(specifier)) {
    specifier += ".js"
  }

  return nextResolve(specifier, context)
}
