import assert from "node:assert/strict"
import test from "node:test"
import { clientModule } from "../lib/plugins/client-module"
import { Input } from "../components/ui/input"
import { DialogContent } from "../components/ui/dialog"
import { toast } from "sonner"

test("plugin imports are the live Backtick UI exports", () => {
  const ui = clientModule(
    'module.exports = require("@backticknotes/plugin-sdk/host-ui")',
  ) as typeof import("../lib/plugins/host-ui")
  assert.equal(ui.Input, Input)
  assert.equal(ui.DialogContent, DialogContent)
  assert.equal(ui.toast, toast)
  assert.throws(
    () => clientModule('require("unknown")'),
    /Unknown external module/,
  )
})
