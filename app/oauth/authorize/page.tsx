import { redirect } from "next/navigation"

import { OAuthConsentForm } from "@/components/oauth-consent-form"
import { mcpResourceForOrigin } from "@/lib/public-origin"
import { publicOriginFromHeaders } from "@/lib/mcp/resource"
import { validateAuthorizeRequest } from "@/lib/server/oauth"
import { getCurrentUser } from "@/lib/server/session"

const AuthorizePage = async ({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>
}) => {
  const query = await searchParams
  const read = (key: string) => {
    const value = query[key]
    return typeof value === "string" ? value : Array.isArray(value) ? value[0] : null
  }

  const origin = await publicOriginFromHeaders()
  const requestContext = new Request(`${origin}/oauth/authorize`)
  const validated = validateAuthorizeRequest(
    {
      responseType: read("response_type"),
      clientId: read("client_id"),
      redirectUri: read("redirect_uri"),
      scope: read("scope"),
      state: read("state"),
      codeChallenge: read("code_challenge"),
      codeChallengeMethod: read("code_challenge_method") ?? "S256",
      resource: read("resource"),
    },
    requestContext,
    origin,
  )

  if (!validated.ok) {
    return (
      <main className="flex min-h-svh items-center justify-center bg-background px-4 py-10">
        <div className="w-full max-w-md rounded-2xl border bg-card p-6">
          <h1 className="text-xl font-semibold tracking-tight">Cannot authorize</h1>
          <p className="mt-2 text-sm text-muted-foreground">{validated.error}</p>
        </div>
      </main>
    )
  }

  const user = await getCurrentUser()
  if (!user) {
    const next = new URLSearchParams()
    for (const [key, value] of Object.entries(query)) {
      if (typeof value === "string") next.set(key, value)
      else if (Array.isArray(value) && value[0]) next.set(key, value[0])
    }
    redirect(`/sign-in?next=${encodeURIComponent(`/oauth/authorize?${next.toString()}`)}`)
  }

  return (
    <OAuthConsentForm
      clientId={validated.request.clientId}
      redirectUri={validated.request.redirectUri}
      scopes={validated.request.scopes}
      state={validated.request.state}
      codeChallenge={validated.request.codeChallenge}
      codeChallengeMethod={read("code_challenge_method") ?? "S256"}
      resource={validated.request.resource || mcpResourceForOrigin(origin)}
      responseType={read("response_type") ?? "code"}
      userName={user.name}
    />
  )
}

export default AuthorizePage
