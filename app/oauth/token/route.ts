import {
  exchangeAuthorizationCode,
  exchangeRefreshToken,
} from "@/lib/server/oauth"

const readBody = async (request: Request) => {
  const contentType = request.headers.get("content-type") ?? ""
  if (contentType.includes("application/json")) {
    const json = (await request.json()) as Record<string, unknown>
    return json
  }
  const form = await request.formData()
  const entries: Record<string, string> = {}
  for (const [key, value] of form.entries()) {
    if (typeof value === "string") entries[key] = value
  }
  return entries
}

const oauthError = (error: string, description: string, status = 400) =>
  Response.json(
    { error, error_description: description },
    {
      status,
      headers: {
        "Cache-Control": "no-store",
        Pragma: "no-cache",
        "Access-Control-Allow-Origin": "*",
      },
    },
  )

export const OPTIONS = () =>
  new Response(null, {
    status: 204,
    headers: {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type, Authorization",
    },
  })

export const POST = async (request: Request) => {
  const body = await readBody(request)
  const grantType = typeof body.grant_type === "string" ? body.grant_type : ""
  const clientId = typeof body.client_id === "string" ? body.client_id : ""
  if (!clientId) return oauthError("invalid_client", "Missing client_id.")

  if (grantType === "authorization_code") {
    const code = typeof body.code === "string" ? body.code : ""
    const redirectUri = typeof body.redirect_uri === "string" ? body.redirect_uri : ""
    const codeVerifier = typeof body.code_verifier === "string" ? body.code_verifier : ""
    const resource = typeof body.resource === "string" ? body.resource : null
    if (!code || !redirectUri || !codeVerifier) {
      return oauthError("invalid_request", "code, redirect_uri, and code_verifier are required.")
    }
    const result = await exchangeAuthorizationCode({
      code,
      redirectUri,
      clientId,
      codeVerifier,
      resource,
    })
    if (!result.ok) return oauthError(result.error, result.description)
    return Response.json(
      {
        access_token: result.accessToken,
        refresh_token: result.refreshToken,
        token_type: result.tokenType,
        expires_in: result.expiresIn,
        scope: result.scope,
      },
      {
        headers: {
          "Cache-Control": "no-store",
          Pragma: "no-cache",
          "Access-Control-Allow-Origin": "*",
        },
      },
    )
  }

  if (grantType === "refresh_token") {
    const refreshToken = typeof body.refresh_token === "string" ? body.refresh_token : ""
    const resource = typeof body.resource === "string" ? body.resource : null
    const scope = typeof body.scope === "string" ? body.scope : null
    if (!refreshToken) return oauthError("invalid_request", "refresh_token is required.")
    const result = await exchangeRefreshToken({
      refreshToken,
      clientId,
      resource,
      scope,
    })
    if (!result.ok) return oauthError(result.error, result.description)
    return Response.json(
      {
        access_token: result.accessToken,
        refresh_token: result.refreshToken,
        token_type: result.tokenType,
        expires_in: result.expiresIn,
        scope: result.scope,
      },
      {
        headers: {
          "Cache-Control": "no-store",
          Pragma: "no-cache",
          "Access-Control-Allow-Origin": "*",
        },
      },
    )
  }

  return oauthError("unsupported_grant_type", "Use authorization_code or refresh_token.")
}
