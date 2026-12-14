"use server"

import { revalidatePath } from "next/cache"
import { oid, oauthRefreshTokens } from "@/lib/db"
import { selectedScopes } from "@/lib/mcp/scopes"
import { redirect } from "next/navigation"

import { publicOriginFromHeaders } from "@/lib/mcp/resource"
import {
  buildAuthorizeRedirect,
  consentWorkspaces,
  validWorkspaceIds,
  issueAuthorizationCode,
  validateAuthorizeRequest,
} from "@/lib/server/oauth"
import { getCurrentUser } from "@/lib/server/session"

export const approveOAuthConsent = async (formData: FormData): Promise<void> => {
  const user = await getCurrentUser()
  if (!user || user._id.toString() !== formData.get("user_id")) {
    const query = new URLSearchParams()
    for (const key of ["response_type", "client_id", "redirect_uri", "scope", "state",
      "code_challenge", "code_challenge_method", "resource"]) {
      const value = formData.get(key)
      if (typeof value === "string") query.set(key, value)
    }
    const next = `/oauth/authorize?${query}`
    redirect(user ? next : `/sign-in?next=${encodeURIComponent(next)}`)
  }
  const origin = await publicOriginFromHeaders()
  const requestContext = new Request(`${origin}/oauth/authorize`)
  const validated = validateAuthorizeRequest(
    {
      responseType: String(formData.get("response_type") ?? ""),
      clientId: String(formData.get("client_id") ?? ""),
      redirectUri: String(formData.get("redirect_uri") ?? ""),
      scope: String(formData.get("scope") ?? ""),
      state: formData.get("state") ? String(formData.get("state")) : null,
      codeChallenge: String(formData.get("code_challenge") ?? ""),
      codeChallengeMethod: String(formData.get("code_challenge_method") ?? "S256"),
      resource: formData.get("resource") ? String(formData.get("resource")) : null,
    },
    requestContext,
    origin,
  )
  if (!validated.ok) {
    redirect("/settings/developer")
  }

  const request = { ...validated.request, scopes: selectedScopes(formData) }
  const decision = String(formData.get("decision") ?? "")
  const ids = [...new Set(formData.getAll("workspace_id").map(String))]
  const code = decision === "allow" ? await issueAuthorizationCode(user, request, ids) : null
  if (!code) {
    redirect(
      buildAuthorizeRedirect(request.redirectUri, {
        error: "access_denied",
        error_description: decision === "deny" ? "The user denied the request." : "Invalid workspace selection.",
        state: request.state,
        iss: origin,
      }),
    )
  }

  redirect(
    buildAuthorizeRedirect(request.redirectUri, {
      code,
      state: request.state,
      iss: origin,
    }),
  )
}

export const manageMcpConnection = async (_previous: string, form: FormData) => {
  const user = await getCurrentUser()
  const id = oid(String(form.get("connection_id")))
  if (!user || !id) return "Connection unavailable."
  const remove = form.get("decision") === "remove"
  const workspaceIds = [...new Set(form.getAll("workspace_id").map(String))]
  if (!remove) {
    const available = new Set((await consentWorkspaces(user)).map(({ id }) => id))
    if (!validWorkspaceIds(workspaceIds) || workspaceIds.some((id) => !available.has(id))) {
      return "Select at least one available workspace."
    }
  }
  const result = await (await oauthRefreshTokens()).updateOne(
    { _id: id, userId: user._id, revokedAt: null, expiresAt: { $gt: new Date() } },
    { $set: remove ? { revokedAt: new Date() } : { workspaceIds, scopes: selectedScopes(form) } },
  )
  revalidatePath("/settings/developer")
  return result.matchedCount ? "Access saved." : "Connection unavailable."
}
