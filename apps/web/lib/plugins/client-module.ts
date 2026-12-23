import * as ui from "./host-ui"
import * as Y from "yjs"
import * as React from "react"
import * as JSX from "react/jsx-runtime"
import type { Entry } from "./runtime"
export type ClientModule = { default?: Entry; collaboration?: Entry }
export function clientModule(source: string) {
  const bundle = { exports: {} as ClientModule }
  Function(
    "module",
    "exports",
    "require",
    source,
  )(bundle, bundle.exports, hostRequire)
  return bundle.exports
}

function hostRequire(id: string) {
  if (id === "@backticknotes/plugin-sdk/host-ui") return ui
  if (id === "yjs") return Y
  if (id === "react") return React
  if (id === "react/jsx-runtime") return JSX
  throw Error("Unknown external module " + id)
}

type ViewModule = { default?: React.ComponentType }
export type HostViewFactory = (
  module: { exports: ViewModule },
  exports: ViewModule,
  require: typeof hostRequire,
) => void

export function loadHostView(load: HostViewFactory) {
  const bundle: { exports: ViewModule } = { exports: {} }
  load(bundle, bundle.exports, hostRequire)
  if (!bundle.exports.default) throw Error("Missing host view default export")
  return bundle.exports.default
}
