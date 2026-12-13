import assert from "node:assert/strict"
import { mkdtemp, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { test } from "node:test"

import { bytesPerMb, imageFormOverheadBytes } from "../lib/image-upload-limit"
import {
  imageWriter,
  parseImage,
  readImageForm,
  readStoredImage,
  storeImage,
} from "../lib/server/image-storage"
import { isPublicS3Address } from "../lib/server/s3-client"
import {
  decryptS3Credentials,
  encryptS3Credentials,
  normalizeS3Destination,
  readEnvironmentS3,
  s3LocationId,
  s3SettingsView,
  toSavedS3ClientConfig,
} from "../lib/server/s3-config"

const credentials = {
  accessKeyId: "test-key",
  secretAccessKey: "test-secret",
  sessionToken: "test-token",
}
const key = { S3_SETTINGS_KEY: "test-instance-password" }
const destination = normalizeS3Destination({
  bucket: "saved-bucket",
  region: "auto",
  endpoint: "https://objects.example.test/",
  pathStyle: true,
})
const png = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+X2S8AAAAASUVORK5CYII=",
  "base64",
)

test("saved credentials are encrypted, randomized, authenticated, and never in settings props", () => {
  const blob = encryptS3Credentials(credentials, key)
  assert.notEqual(blob, encryptS3Credentials(credentials, key))
  assert.deepEqual(decryptS3Credentials(blob, key), credentials)
  assert.throws(
    () => decryptS3Credentials(blob, { S3_SETTINGS_KEY: "not-the-test-key" }),
    /decrypt/,
  )
  const tampered = Buffer.from(blob, "base64url")
  tampered[tampered.length - 1] ^= 1
  assert.throws(
    () => decryptS3Credentials(tampered.toString("base64url"), key),
    /decrypt/,
  )
  const view = s3SettingsView(
    {
      ...destination,
      encryptedCredentials: blob,
      enabled: true,
      revision: "1",
    },
    key,
  )
  assert.equal(view.hasSavedCredentials, true)
  assert.equal(view.enabled, true)
  assert.deepEqual(view.error, "")
  for (const secret of [blob, ...Object.values(credentials)])
    assert.ok(!JSON.stringify(view).includes(secret))
})

test("environment S3 settings take precedence without falling back when partly set", () => {
  const saved = {
    ...destination,
    encryptedCredentials: encryptS3Credentials(credentials, key),
    enabled: true,
    revision: "1",
  }
  assert.equal(readEnvironmentS3(key), null)
  const env = {
    ...key,
    S3_BUCKET: "env-bucket",
    S3_ACCESS_KEY_ID: "env-key",
    S3_SECRET_ACCESS_KEY: "env-secret",
  }
  const managed = s3SettingsView(saved, env)
  assert.equal(managed.source, "environment")
  assert.equal(managed.bucket, "env-bucket")
  assert.equal(managed.enabled, true)
  assert.ok(!JSON.stringify(managed).includes("env-secret"))
  assert.equal(
    readEnvironmentS3({ ...env, S3_ENABLED: "false" })?.config?.bucket,
    "env-bucket",
  )
  assert.equal(
    s3SettingsView(saved, { ...env, S3_ENABLED: "false" }).enabled,
    false,
  )
  assert.throws(
    () => readEnvironmentS3({ S3_ACCESS_KEY_ID: "partial" }),
    /bucket/,
  )
  assert.equal(
    s3SettingsView(saved, { S3_BUCKET: "?", ...key }).source,
    "environment",
  )
  assert.equal(s3SettingsView(saved, { S3_BUCKET: "?", ...key }).enabled, false)
  assert.throws(
    () =>
      readEnvironmentS3({
        S3_BUCKET: "test-bucket",
        S3_SECRET_ACCESS_KEY: "partial",
      }),
    /both/,
  )
  assert.throws(
    () => readEnvironmentS3({ S3_ENABLED: "typo" }),
    /true or false/,
  )
})

test("S3 destinations stay stable when credentials or connection options change", () => {
  assert.equal(destination.endpoint, "https://objects.example.test")
  assert.equal(
    s3LocationId(destination),
    s3LocationId({ ...destination, region: "us-east-1", pathStyle: false }),
  )
  assert.notEqual(
    s3LocationId(destination),
    s3LocationId({ ...destination, bucket: "other-bucket" }),
  )
  assert.notEqual(
    s3LocationId(destination),
    s3LocationId({ ...destination, endpoint: "https://other.example.test" }),
  )
  assert.throws(() =>
    normalizeS3Destination({
      ...destination,
      endpoint: "https://user:password@example.test",
    }),
  )
  const privateDestination = { ...destination, endpoint: "http://minio:9000" }
  assert.throws(
    () => toSavedS3ClientConfig(privateDestination, credentials, {}),
    /HTTPS/,
  )
  assert.equal(
    toSavedS3ClientConfig(privateDestination, credentials, {
      S3_TRUSTED_ENDPOINT: "http://minio:9000/",
    }).trusted,
    true,
  )
  for (const address of [
    "127.0.0.1",
    "169.254.169.254",
    "10.10.0.1",
    "224.1.1.1",
  ]) {
    assert.equal(isPublicS3Address(address, 4), false)
  }
  for (const address of ["::1", "::ffff:127.0.0.1", "fc00::1", "fe80::1"]) {
    assert.equal(isPublicS3Address(address, 6), false)
  }
  assert.equal(isPublicS3Address("8.8.8.8", 4), true)
  assert.equal(isPublicS3Address("2606:4700::1111", 6), true)
})

test("image validation checks bytes, size, and an omitted browser MIME type", async () => {
  assert.equal(
    (await parseImage(new File([png], "drop.png"))).image?.contentType,
    "image/png",
  )
  assert.ok(
    (await parseImage(new File([png], "forged.gif", { type: "image/gif" })))
      .error,
  )
  assert.ok(
    (await parseImage(new File(["<svg/>"], "icon.png", { type: "image/png" })))
      .error,
  )
  assert.match(
    (
      await parseImage(
        new File([new Uint8Array(5 * 1024 * 1024 + 1)], "large.png"),
      )
    ).error ?? "",
    /5 MB/,
  )
})

test("the configured limit applies to both the file and streamed multipart payload", async () => {
  const formFor = (size: number) => {
    const form = new FormData()
    const bytes = new Uint8Array(size)
    bytes.set(png)
    form.set("file", new File([bytes], "cover.png", { type: "image/png" }))
    return new Request("https://backtick.test/api/uploads", { method: "POST", body: form })
  }
  const valid = await readImageForm(formFor(2 * bytesPerMb), 2)
  assert.equal((await parseImage(valid.form?.get("file"), 2)).image?.bytes.length, 2 * bytesPerMb)

  const largeFile = await readImageForm(formFor(2 * bytesPerMb + 1), 2)
  assert.equal((await parseImage(largeFile.form?.get("file"), 2)).status, 413)

  const chunked = formFor(bytesPerMb + imageFormOverheadBytes)
  assert.equal(chunked.headers.get("content-length"), null)
  assert.deepEqual(await readImageForm(chunked, 1), { status: 413, error: "Images must be 1 MB or smaller." })
})

test("failed object writes never publish metadata, and rejected commits clean up bytes", async (t) => {
  const directory = await mkdtemp(join(tmpdir(), "backtick-uploads-"))
  t.after(() => rm(directory, { recursive: true, force: true }))
  const before = process.env.UPLOAD_DIR
  process.env.UPLOAD_DIR = directory
  t.after(() => {
    if (before === undefined) delete process.env.UPLOAD_DIR
    else process.env.UPLOAD_DIR = before
  })
  const image = { bytes: png, contentType: "image/png" }
  const local = imageWriter(null, "legacy-id")
  assert.equal(
    await storeImage(local, image, async (location) => {
      assert.equal(location, undefined)
      assert.deepEqual(await readStoredImage("legacy-id"), png)
      return "created"
    }),
    "created",
  )
  assert.deepEqual(await readStoredImage("legacy-id"), png)

  const rejected = imageWriter(null, "rejected-id")
  assert.equal(await storeImage(rejected, image, async () => null), null)
  await assert.rejects(readStoredImage("rejected-id"), { code: "ENOENT" })

  const calls: string[] = []
  await assert.rejects(
    storeImage(
      {
        location: undefined,
        write: async () => {
          calls.push("write")
          throw new Error("storage offline")
        },
        remove: async () => {
          calls.push("remove")
        },
        close: () => {
          calls.push("close")
        },
      },
      image,
      async () => {
        calls.push("commit")
        return true
      },
    ),
    /offline/,
  )
  assert.deepEqual(calls, ["write", "remove", "close"])
})
