import { existsSync } from "node:fs"
import { extname } from "node:path"

let output

export const initialize = (outputUrl) => {
  output = outputUrl
}

export const resolve = (specifier, context, nextResolve) => {
  // codemirror-kakoune ships ESM without .js extensions; Node cannot load it otherwise.
  if (
    context.parentURL?.includes("/node_modules/codemirror-kakoune/") ||
    context.parentURL?.includes("/node_modules/kakoune-core-js/")
  ) {
    if (
      (specifier.startsWith("./") || specifier.startsWith("../")) &&
      !extname(specifier)
    ) {
      const file = new URL(`${specifier}.js`, context.parentURL)
      if (existsSync(file)) return nextResolve(file.href, context)
    }
  }

  const fromWorkspacePackage =
    context.parentURL?.includes("/packages/ui/dist/") ||
    context.parentURL?.includes("/packages/shared/dist/")

  // Only adapt app/test imports and compiled workspace packages.
  if (!context.parentURL?.startsWith(output) && !fromWorkspacePackage)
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
    specifier === "@backtick/shared" ||
    specifier.startsWith("@backtick/shared/") ||
    specifier === "@backtick/ui" ||
    specifier.startsWith("@backtick/ui/")
  ) {
    return nextResolve(specifier, context)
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
