"use server"

import { redirect } from "next/navigation"

import { publicOriginFromHeaders } from "@/lib/mcp/resource"
import {
  buildAuthorizeRedirect,
  issueAuthorizationCode,
  validateAuthorizeRequest,
} from "@/lib/server/oauth"
import { getCurrentUser } from "@/lib/server/session"

export const approveOAuthConsent = async (formData: FormData): Promise<void> => {
  const user = await getCurrentUser()
  if (!user) {
    redirect("/sign-in")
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

  const request = validated.request
  const decision = String(formData.get("decision") ?? "")
  if (decision === "deny") {
    redirect(
      buildAuthorizeRedirect(request.redirectUri, {
        error: "access_denied",
        error_description: "The user denied the request.",
        state: request.state,
        iss: origin,
      }),
    )
  }

  const code = await issueAuthorizationCode(user, request)
  redirect(
    buildAuthorizeRedirect(request.redirectUri, {
      code,
      state: request.state,
      iss: origin,
    }),
  )
}
