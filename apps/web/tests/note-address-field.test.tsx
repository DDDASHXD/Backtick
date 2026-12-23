import assert from "node:assert/strict"
import { test } from "node:test"

import * as React from "react"
import { renderToStaticMarkup } from "react-dom/server"

import { normalizeAddress, NoteAddressField, suggestedNoteSlug } from "../components/note-address-field"

const renderAddress = (status: React.ComponentProps<typeof NoteAddressField>["status"]) =>
  renderToStaticMarkup(
    <NoteAddressField
      id="public-address"
      title="Launch notes"
      value="release"
      prefix="/p/docs/updates/"
      status={status}
      onChange={() => {}}
    />,
  )

test("the address field separates the fixed route prefix and editable slug", () => {
  const html = renderAddress("idle")
  assert.match(html, /<label[^>]*for="public-address"[^>]*>Address<\/label>/)
  assert.match(html, /<span[^>]*>\/p\/docs\/updates\/<\/span>/)
  assert.match(html, /<input[^>]*value="release"/)
  assert.match(html, /<button[^>]*type="button"[^>]*>Use note title<\/button>/)
  assert.equal(suggestedNoteSlug("  Launch notes!  "), "launch-notes")
  assert.equal(normalizeAddress("  Release_1  "), "release_1")
})

test("address states announce availability and mark conflicts and invalid slugs", () => {
  for (const [status, message] of [
    ["checking", "Checking availability…"],
    ["available", "Address available."],
    ["taken", "This address is already in use."],
    ["invalid", "Enter a valid address."],
    ["unknown", "Availability couldn’t be checked."],
  ] as const) {
    const html = renderAddress(status)
    assert.match(html, /aria-describedby="public-address-help public-address-status"/)
    assert.match(html, /id="public-address-status" aria-live="polite"/)
    assert.ok(html.includes(message))
    assert.equal(html.includes('aria-invalid="true"'), status === "taken" || status === "invalid")
  }
})
