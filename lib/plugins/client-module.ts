import * as ui from "./host-ui"
import * as Y from "yjs"
import * as React from "react"
import * as JSX from "react/jsx-runtime"
import type { Entry } from "./runtime"
export type ClientModule = { default?: Entry; collaboration?: Entry }
export function clientModule(source: string) {
  const module = { exports: {} as ClientModule }
  Function(
    "module",
    "exports",
    "require",
    source,
  )(module, module.exports, (id: string) => {
    if (id === "@backticknotes/plugin-sdk/host-ui") return ui
    if (id === "yjs") return Y
    if (id === "react") return React
    if (id === "react/jsx-runtime") return JSX
    throw Error("Unknown external module " + id)
  })
  return module.exports
}
