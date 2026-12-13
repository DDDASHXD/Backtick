import assert from "node:assert/strict"
import { createHash } from "node:crypto"
import { test } from "node:test"

import { hasScope, parseScopes, NOTES_READ, NOTES_WRITE } from "../lib/mcp/scopes"
import { validateAuthorizeRequest } from "../lib/server/oauth"
import { runAsUser, getRequestAuth, setFallbackAuth } from "../lib/server/request-user"
import type { UserDoc } from "../lib/db"
import { ObjectId } from "mongodb"

test("parseScopes defaults to read and write and expands write", () => {
  assert.deepEqual(parseScopes(undefined).sort(), [NOTES_READ, NOTES_WRITE].sort())
  assert.deepEqual(parseScopes("notes:write").sort(), [NOTES_READ, NOTES_WRITE].sort())
  assert.deepEqual(parseScopes("notes:read"), [NOTES_READ])
})

test("hasScope treats write as including read", () => {
  assert.equal(hasScope([NOTES_WRITE], NOTES_READ), true)
  assert.equal(hasScope([NOTES_READ], NOTES_WRITE), false)
})

test("validateAuthorizeRequest accepts ChatGPT redirect and S256", () => {
  const result = validateAuthorizeRequest({
    responseType: "code",
    clientId: "https://chatgpt.com/oauth/client.json",
    redirectUri: "https://chatgpt.com/connector_platform_oauth_redirect",
    scope: "notes:read notes:write",
    state: "abc",
    codeChallenge: "challenge",
    codeChallengeMethod: "S256",
    resource: null,
  })
  assert.equal(result.ok, true)
  if (result.ok) {
    assert.equal(result.request.clientId, "https://chatgpt.com/oauth/client.json")
    assert.ok(result.request.scopes.includes(NOTES_READ))
  }
})

test("validateAuthorizeRequest accepts public MCP resource for request origin", () => {
  const publicOrigin = "https://backtick.skxv.dev"
  const resource = `${publicOrigin}/api/mcp`
  const result = validateAuthorizeRequest(
    {
      responseType: "code",
      clientId: "https://chatgpt.com/oauth/client.json",
      redirectUri: "https://chatgpt.com/connector_platform_oauth_redirect",
      scope: "notes:read",
      state: "abc",
      codeChallenge: "challenge",
      codeChallengeMethod: "S256",
      resource,
    },
    new Request(`${publicOrigin}/oauth/authorize`),
    publicOrigin,
  )
  assert.equal(result.ok, true)
  if (result.ok) {
    assert.equal(result.request.resource, resource)
  }
})

test("validateAuthorizeRequest rejects bad redirect and response_type", () => {
  const badRedirect = validateAuthorizeRequest({
    responseType: "code",
    clientId: "https://example.com/client.json",
    redirectUri: "https://evil.example/callback",
    scope: "notes:read",
    state: null,
    codeChallenge: "challenge",
    codeChallengeMethod: "S256",
    resource: null,
  })
  assert.equal(badRedirect.ok, false)

  const badType = validateAuthorizeRequest({
    responseType: "token",
    clientId: "https://chatgpt.com/oauth/client.json",
    redirectUri: "https://chatgpt.com/connector_platform_oauth_redirect",
    scope: "notes:read",
    state: null,
    codeChallenge: "challenge",
    codeChallengeMethod: "S256",
    resource: null,
  })
  assert.equal(badType.ok, false)
})

test("PKCE S256 challenge matches OAuth verifier hashing", () => {
  const verifier = "dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk"
  const challenge = createHash("sha256").update(verifier).digest("base64url")
  assert.equal(challenge, "E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM")
})

test("runAsUser and fallback auth expose the current user", () => {
  const user = {
    _id: new ObjectId(),
    name: "Ada",
    email: "ada@example.com",
    passwordHash: "x",
    role: "member",
    disabled: false,
    createdAt: new Date(),
  } as UserDoc

  assert.equal(getRequestAuth(), null)
  const value = runAsUser({ user, scopes: [NOTES_READ] }, () => getRequestAuth()?.user.name)
  assert.equal(value, "Ada")
  assert.equal(getRequestAuth(), null)

  setFallbackAuth({ user, scopes: [NOTES_WRITE] })
  assert.equal(getRequestAuth()?.user.email, "ada@example.com")
  setFallbackAuth(null)
  assert.equal(getRequestAuth(), null)
})
