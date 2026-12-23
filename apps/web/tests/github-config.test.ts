import assert from "node:assert/strict"
import { test } from "node:test"

import { encryptSecret, githubSettingsView } from "../lib/server/github-config"

test("unreadable GitHub credentials disable OAuth and retain the admin diagnostic", () => {
  const env = { GITHUB_SETTINGS_KEY: "original" }
  const saved = {
    clientId: "client",
    encryptedClientSecret: encryptSecret("secret", env),
    revision: "1",
  }
  const status = githubSettingsView(saved, { GITHUB_SETTINGS_KEY: "changed" })
  assert.equal(status.configured, false)
  assert.equal(status.hasSavedSecret, true)
  assert.match(status.error, /could not be decrypted/)
  assert.equal(githubSettingsView(saved, env).configured, true)
})
