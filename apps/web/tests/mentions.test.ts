import assert from "node:assert/strict"
import { test } from "node:test"
import { emailsIn, mentionQuery } from "../lib/mentions"
import { pendingMentions } from "../lib/server/mentions"

test("only explicit mentions count and duplicate addresses collapse", () => {
  assert.deepEqual(
    [...emailsIn("name@example.com @name @(A@test.com) @(a@test.com) @(bad)")],
    ["a@test.com"],
  )
})

test("edits preserve deadlines, removal cancels and re-tagging starts a fresh minute", () => {
  const content = "@(a@test.com)"
  const first = pendingMentions({ content: "" }, content, 0)
  assert.equal(first[0].due.getTime(), 60000)
  const note = { content, pendingMentions: first }
  assert.deepEqual(pendingMentions(note, content + " " + content, 5000), first)
  assert.deepEqual(pendingMentions(note, "", 59999), [])
  const second = pendingMentions({ content: "" }, content, 60001)
  assert.equal(second[0].due.getTime(), 120001)
  assert.notEqual(String(second[0].id), String(first[0].id))
  assert.deepEqual(pendingMentions({ content }, content + " edited", 90000), [])
})

test("inline search accepts names and email addresses without matching normal email typing", () => {
  assert.equal(mentionQuery("Hello @"), "")
  assert.equal(mentionQuery("Hello @Ada Lov"), "Ada Lov")
  assert.equal(mentionQuery("@ada@example.com"), "ada@example.com")
  assert.equal(mentionQuery("ada@example.com"), undefined)
  assert.equal(mentionQuery("@(ada@example.com)"), undefined)
  assert.equal(mentionQuery("@(ada@example.com) @Grace"), "Grace")
})
