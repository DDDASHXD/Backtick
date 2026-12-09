import assert from "node:assert/strict"
import { test } from "node:test"

import { renderToStaticMarkup } from "react-dom/server"

import { StorageSettings } from "../components/storage-settings"
import { encryptS3Credentials, s3SettingsView } from "../lib/server/s3-config"

const env = { S3_SETTINGS_KEY: "test-storage-settings-key" }
const saved = {
  bucket: "saved-bucket",
  region: "auto",
  endpoint: "https://objects.example.test",
  pathStyle: true,
  enabled: true,
  revision: "saved-revision",
  encryptedCredentials: encryptS3Credentials(
    { accessKeyId: "test-key", secretAccessKey: "test-secret" },
    env
  ),
}

const renderSettings = (settings: ReturnType<typeof s3SettingsView>) =>
  renderToStaticMarkup(<StorageSettings settings={settings} limitMb={5} />)

test("configured S3 shows a summary and management actions instead of setup fields", () => {
  const enabled = renderSettings(s3SettingsView(saved, env))
  assert.match(enabled, /saved-bucket/)
  assert.match(enabled, /https:\/\/objects\.example\.test/)
  assert.match(enabled, /Path-style/)
  for (const action of ["Test connection", "Edit", "Disable", "Remove"])
    assert.match(enabled, new RegExp(`>${action}</button>`))
  assert.doesNotMatch(enabled, /name="(?:bucket|accessKeyId|secretAccessKey)"/)

  const disabled = renderSettings(s3SettingsView({ ...saved, enabled: false }, env))
  assert.match(disabled, />Disabled</)
  assert.match(disabled, />Enable<\/button>/)
  assert.doesNotMatch(disabled, /name="bucket"/)
})

test("setup is available without a saved connection, and environment settings stay read-only", () => {
  const unset = renderSettings(s3SettingsView(undefined, env))
  assert.match(unset, /name="bucket"/)
  assert.match(unset, />Save and enable<\/button>/)

  const managed = renderSettings(s3SettingsView(saved, { ...env, S3_BUCKET: "env-bucket" }))
  assert.match(managed, /env-bucket/)
  assert.match(managed, />Test connection<\/button>/)
  assert.doesNotMatch(managed, />(?:Edit|Enable|Disable|Remove)<\/button>|name="bucket"/)
})
