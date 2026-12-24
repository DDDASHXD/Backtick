import assert from "node:assert/strict"
import test from "node:test"
import { clientModule, loadHostView } from "../lib/plugins/client-module"
import { Input } from "../components/ui/input"
import { DialogContent } from "../components/ui/dialog"
import { toast } from "sonner"

import { createElement as h } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import * as ui from "../lib/plugins/host-ui"
import { SettingsGroup } from "../components/settings-layout"
import { ActionContextMenu } from "../components/action-context-menu"
import { WorkspaceTagFilter } from "../components/workspace-tag-controls"

test("plugin imports are the live Backtick UI exports", () => {
  const ui = clientModule(
    'module.exports = require("@backticknotes/plugin-sdk/host-ui")',
  ) as typeof import("../lib/plugins/host-ui")
  assert.equal(ui.Input, Input)
  assert.equal(ui.DialogContent, DialogContent)
  assert.equal(ui.toast, toast)
  assert.equal(typeof ui.DatePicker, "function")
  assert.equal(typeof ui.Calendar, "function")
  assert.equal(typeof ui.TimePicker, "function")
  assert.throws(
    () => clientModule('require("unknown")'),
    /Unknown external module/,
  )
})

test("plugins receive shared application components and the workspace shell selectors", () => {
  const host = clientModule(
    'module.exports = require("@backticknotes/plugin-sdk/host-ui")',
  ) as typeof ui
  assert.equal(host.SettingsGroup, SettingsGroup)
  assert.equal(host.ActionContextMenu, ActionContextMenu)
  assert.equal(host.WorkspaceTagFilter, WorkspaceTagFilter)
  const markup = (workspace: boolean) =>
    renderToStaticMarkup(
      h(host.DocumentFrame, {
        workspace,
        children: [
          h(host.DocumentTopBar, {
            key: "header",
            workspace,
            leading: h("h1", null, "Plan"),
            children: h(host.ShareButton, { workspace, onClick() {} }),
          }),
          h(host.DocumentBody, { key: "body", workspace, children: "Content" }),
        ],
      }),
    )
  assert.match(markup(true), /data-slot="workspace-note-editor"/)
  assert.match(markup(true), /workspace-note-header-frame/)
  assert.match(markup(true), /aria-label="Share"/)
  assert.match(markup(false), /data-slot="shared-note-editor"/)
  assert.doesNotMatch(markup(false), /workspace-note-header-frame/)
})

test("plugin settings, tags and search use host primitives", () => {
  const html = renderToStaticMarkup(
    h(ui.SettingsGroup, {
      title: "Options",
      children: h(ui.SettingsRow, {
        title: "Find",
        children: h(ui.SearchField, {
          label: "Search notes",
          value: "",
          onChange() {},
        }),
      }),
    }),
  )
  assert.match(html, /data-slot="frame-panel"/)
  assert.match(html, /data-slot="input"/)
  assert.match(html, /aria-label="Search notes"/)
  const tags = renderToStaticMarkup(
    h(ui.TagList, { tags: ["alpha", "alpha", "beta", "gamma", "delta"] }),
  )
  assert.equal(tags.match(/alpha/g)?.length, 1)
  assert.match(tags, /\+1/)
  assert.doesNotMatch(tags, /delta/)
})

test("standalone host views share the same React and UI loader", () => {
  const View = loadHostView((module, exports, require) => {
    assert.equal((require("react") as typeof import("react")).createElement, h)
    const { EmptyState } =
      require("@backticknotes/plugin-sdk/host-ui") as typeof ui
    module.exports.default = () => h(EmptyState, { children: "No matches" })
  })
  assert.match(renderToStaticMarkup(h(View)), /bg-workspace-tile.*No matches/)
  assert.throws(() => loadHostView(() => {}), /default export/)
})
