import { test } from "node:test"
import assert from "node:assert/strict"
import { evaluate, Hooks, Lifetime } from "../lib/plugins/runtime"
import { selected } from "../lib/plugins/choices"
import type { Active } from "../lib/plugins/manifest"
test("a failed entry unregisters its hooks and disposal is repeatable", async () => {
  const life = new Lifetime("test.entry"),
    hooks = new Hooks()
  await assert.rejects(
    life.start(
      evaluate(
        'module.exports=({onUnload,hooks})=>{onUnload(hooks.register("navigate",()=>"/changed"));throw Error("broken")}',
      ),
      { hooks },
    ),
  )
  assert.equal(hooks.run("navigate", "/original"), "/original")
  await life.close()
  assert.ok(life.controller.signal.aborted)
})
test("disabled replacements fall back while enabling a competitor preserves explicit selection", () => {
  const items = ["first", "second"].map((id) => ({
    m: { id, replaces: ["sidebar"] },
    enabledScopes: ["personal"],
  })) as Active[]
  const choices = [
    { scope: "personal" as const, name: "sidebar", plugin: "first" },
  ]
  assert.equal(selected(items, [], "sidebar"), undefined)
  assert.equal(selected(items, choices, "sidebar"), items[0])
  items[0].enabledScopes = []
  assert.equal(selected(items, choices, "sidebar"), undefined)
})
