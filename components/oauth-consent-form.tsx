import { BacktickWordmark } from "@/components/backtick-wordmark"
import { Button } from "@/components/ui/button"
import { approveOAuthConsent } from "@/lib/server/oauth-actions"
import { scopeLabels, type McpScope } from "@/lib/mcp/scopes"

export const OAuthConsentForm = ({
  clientId,
  redirectUri,
  scopes,
  state,
  codeChallenge,
  codeChallengeMethod,
  resource,
  responseType,
  userName,
}: {
  clientId: string
  redirectUri: string
  scopes: McpScope[]
  state: string | null
  codeChallenge: string
  codeChallengeMethod: string
  resource: string
  responseType: string
  userName: string
}) => {
  const fields = (
    <>
      <input type="hidden" name="response_type" value={responseType} />
      <input type="hidden" name="client_id" value={clientId} />
      <input type="hidden" name="redirect_uri" value={redirectUri} />
      <input type="hidden" name="scope" value={scopes.join(" ")} />
      <input type="hidden" name="code_challenge" value={codeChallenge} />
      <input type="hidden" name="code_challenge_method" value={codeChallengeMethod} />
      <input type="hidden" name="resource" value={resource} />
      {state ? <input type="hidden" name="state" value={state} /> : null}
    </>
  )

  return (
    <main className="flex min-h-svh items-center justify-center bg-background px-4 py-10">
      <div className="grid w-full max-w-md gap-5 rounded-2xl border bg-card p-6">
        <div>
          <BacktickWordmark />
          <h1 className="mt-3 text-xl font-semibold tracking-tight">
            Connect an AI client
          </h1>
          <p className="mt-2 text-sm text-muted-foreground">
            Signed in as {userName}. Allow this client to use your workspaces and
            notes through MCP?
          </p>
        </div>
        <div className="rounded-xl border bg-muted/40 px-4 py-3 text-sm">
          <p className="font-medium">Client</p>
          <p className="mt-1 break-all text-muted-foreground">{clientId}</p>
          <p className="mt-3 font-medium">Permissions</p>
          <ul className="mt-1 list-disc space-y-1 ps-5 text-muted-foreground">
            {scopes.map((scope) => (
              <li key={scope}>{scopeLabels[scope]}</li>
            ))}
          </ul>
        </div>
        <div className="flex gap-2">
          <form action={approveOAuthConsent} className="flex-1">
            {fields}
            <input type="hidden" name="decision" value="allow" />
            <Button type="submit" className="w-full">
              Allow
            </Button>
          </form>
          <form action={approveOAuthConsent} className="flex-1">
            {fields}
            <input type="hidden" name="decision" value="deny" />
            <Button type="submit" variant="outline" className="w-full">
              Deny
            </Button>
          </form>
        </div>
      </div>
    </main>
  )
}
