import assert from "node:assert/strict"
import { test } from "node:test"

import {
  folderInWebhookScope,
  signWebhookBody,
  verifyWebhookSignature,
  webhookMatchesScope,
} from "../lib/server/webhooks"
import { ObjectId } from "mongodb"

test("webhook signatures use sha256 HMAC of the raw body", () => {
  const secret = "test-secret"
  const body = JSON.stringify({ type: "ping" })
  const signature = signWebhookBody(secret, body)
  assert.equal(signature.startsWith("sha256="), true)
  assert.equal(verifyWebhookSignature(secret, body, signature), true)
  assert.equal(verifyWebhookSignature(secret, body, "sha256=deadbeef"), false)
  assert.equal(verifyWebhookSignature(secret, `${body} `, signature), false)
})

test("folder scope includes the folder and its descendants", () => {
  const root = "root"
  const child = "child"
  const nested = "nested"
  const other = "other"
  const tree = [
    { id: root, parentId: null },
    { id: child, parentId: root },
    { id: nested, parentId: child },
    { id: other, parentId: null },
  ]

  assert.equal(folderInWebhookScope(root, root, tree), true)
  assert.equal(folderInWebhookScope(root, child, tree), true)
  assert.equal(folderInWebhookScope(root, nested, tree), true)
  assert.equal(folderInWebhookScope(root, other, tree), false)
  assert.equal(folderInWebhookScope(root, null, tree), false)

  assert.equal(webhookMatchesScope({ folderId: null }, null, tree), true)
  assert.equal(webhookMatchesScope({ folderId: null }, child, tree), true)
  assert.equal(
    webhookMatchesScope({ folderId: ObjectId.createFromHexString("507f1f77bcf86cd799439011") }, child, [
      { id: "507f1f77bcf86cd799439011", parentId: null },
      { id: child, parentId: "507f1f77bcf86cd799439011" },
    ]),
    true,
  )
})
