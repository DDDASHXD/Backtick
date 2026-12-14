"use client"

import { useState } from "react"

import { AccountFrame } from "@/components/account-frame"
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
  userId,
  workspaces,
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
  userId: string
  workspaces: { id: string; name: string; slug: string }[]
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

  const [selected, setSelected] = useState<string[]>([])
  const all = selected.length === workspaces.length

  return (
    <AccountFrame title="Connect an AI client">
      <p className="mt-3 break-words text-sm text-muted-foreground">Signed in as {userName}</p>
      <form action={approveOAuthConsent} className="mt-6 grid gap-5 text-sm">
        {fields}
        <input type="hidden" name="user_id" value={userId} />
        <div className="min-w-0">
          <p className="break-all font-medium">{clientId}</p>
          <p className="mt-1 text-muted-foreground">This client requests permission to</p>
          <ul className="mt-1 list-disc ps-5">
            {scopes.map((scope) => <li key={scope}>{scopeLabels[scope]}</li>)}
          </ul>
        </div>
        <fieldset className="min-w-0">
          <legend className="sr-only">Workspace access</legend>
          <div className="mb-2 flex items-center justify-between">
            <span className="font-medium">Workspaces ({selected.length} selected)</span>
            {workspaces.length > 0 && (
              <button
                type="button"
                className="cursor-pointer font-semibold underline-offset-4 hover:underline"
                onClick={() => setSelected(all ? [] : workspaces.map(({ id }) => id))}
              >
                {all ? "Clear all" : "Select all"}
              </button>
            )}
          </div>
          <div className="max-h-56 divide-y overflow-y-auto rounded-xl border border-(--settings-field-border) bg-(--settings-field)">
            {!workspaces.length && <p className="p-3 text-muted-foreground">No workspaces available.</p>}
            {workspaces.map(({ id, name, slug }) => (
              <label key={id} className="flex cursor-pointer items-center gap-3 px-3 py-2 hover:bg-muted">
                <input
                  className="size-4 shrink-0 accent-primary"
                  type="checkbox"
                  name="workspace_id"
                  value={id}
                  checked={selected.includes(id)}
                  onChange={(event) => setSelected(event.target.checked
                    ? [...selected, id]
                    : selected.filter((item) => item !== id))}
                />
                <span className="min-w-0 break-words font-medium">
                  {name}
                  <span className="block text-xs font-normal text-muted-foreground">/w/{slug}</span>
                </span>
              </label>
            ))}
          </div>
        </fieldset>
        <div className="grid grid-cols-2 gap-3">
          <Button type="submit" name="decision" value="deny" variant="outline" className="h-11 rounded-xl font-semibold">
            Deny
          </Button>
          <Button type="submit" name="decision" value="allow" disabled={!selected.length} className="h-11 rounded-xl font-semibold">
            Allow
          </Button>
        </div>
      </form>
    </AccountFrame>
  )
}
