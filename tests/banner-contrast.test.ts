import assert from "node:assert/strict"
import test from "node:test"
import { prefersDarkTitle } from "../lib/banner-contrast"

test("banner titles follow the dominant contrast behind the text", () => {
  const light = [245, 245, 245, 255]
  const dark = [18, 18, 18, 255]
  assert.equal(
    prefersDarkTitle(new Uint8ClampedArray([...light, ...dark, ...light])),
    true,
  )
  assert.equal(
    prefersDarkTitle(new Uint8ClampedArray([...dark, ...light, ...dark])),
    false,
  )
  assert.equal(prefersDarkTitle(new Uint8ClampedArray([0, 255, 0, 255])), true)
  assert.equal(prefersDarkTitle(new Uint8ClampedArray([0, 0, 255, 255])), false)
})
