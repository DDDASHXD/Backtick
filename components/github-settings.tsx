"use client"

import * as React from "react"

import {
  SettingsGroup,
  SettingsPage,
  SettingsRow,
} from "@/components/settings-layout"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import type { GithubSettingsView } from "@/lib/server/github-config"
import { changeInstanceGithub } from "@/lib/server/github-actions"

export const GithubSettings = ({ settings }: { settings: GithubSettingsView }) => {
  const [pending, startTransition] = React.useTransition()
  const [feedback, setFeedback] = React.useState<{ message: string; error?: boolean }>()
  const envManaged = settings.source === "environment"

  const run = (operation: "save" | "remove", form: HTMLFormElement) => {
    startTransition(async () => {
      setFeedback(undefined)
      try {
        const result = await changeInstanceGithub(operation, new FormData(form))
        setFeedback(
          result.ok
            ? { message: operation === "remove" ? "GitHub OAuth removed." : "GitHub OAuth saved." }
            : { message: result.error, error: true },
        )
      } catch {
        setFeedback({
          message: "GitHub settings could not be saved. Try again.",
          error: true,
        })
      }
    })
  }

  return (
    <SettingsPage
      title="GitHub"
      description="Connect a GitHub OAuth App so users can authorize repositories for note and folder sync."
    >
      {settings.error ? (
        <p role="alert" className="mb-4 text-sm text-destructive">
          {settings.error}
        </p>
      ) : null}
      <form
        onSubmit={(event) => {
          event.preventDefault()
          if (!envManaged) run("save", event.currentTarget)
        }}
      >
        <input type="hidden" name="revision" value={settings.revision ?? ""} />
        <SettingsGroup
          title="OAuth App"
          description="Create an OAuth App in GitHub Developer Settings. Set the authorization callback URL to this instance’s callback path."
          footer={
            envManaged ? (
              <p className="text-sm text-muted-foreground">
                Managed by <code className="text-xs">GITHUB_CLIENT_ID</code> and{" "}
                <code className="text-xs">GITHUB_CLIENT_SECRET</code>.
              </p>
            ) : (
              <div className="flex flex-wrap items-center justify-end gap-3">
                {feedback ? (
                  <p
                    role={feedback.error ? "alert" : "status"}
                    className={
                      feedback.error
                        ? "text-sm text-destructive"
                        : "text-sm text-muted-foreground"
                    }
                  >
                    {feedback.message}
                  </p>
                ) : null}
                {settings.hasSavedSecret ? (
                  <Button
                    type="button"
                    variant="outline"
                    disabled={pending}
                    onClick={(event) => {
                      const form = event.currentTarget.closest("form")
                      if (form) run("remove", form)
                    }}
                  >
                    Remove
                  </Button>
                ) : null}
                <Button type="submit" disabled={pending}>
                  {pending ? "Saving…" : "Save"}
                </Button>
              </div>
            )
          }
        >
          <SettingsRow title="Status">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant={settings.configured ? "default" : "secondary"}>
                {settings.configured ? "Configured" : "Not configured"}
              </Badge>
              <Badge variant="outline">
                {envManaged ? "Environment" : "Instance"}
              </Badge>
            </div>
          </SettingsRow>
          <SettingsRow
            title="Callback URL"
            description={
              <>
                Register <code>{settings.callbackPath}</code> on your OAuth App using this
                instance’s public origin.
              </>
            }
          >
            <code className="block break-all text-xs text-muted-foreground">
              {settings.callbackPath}
            </code>
          </SettingsRow>
          <SettingsRow title="Client ID" htmlFor="github-client-id">
            <Input
              id="github-client-id"
              name="clientId"
              defaultValue={settings.clientId}
              disabled={envManaged}
              autoComplete="off"
              required={!envManaged}
            />
          </SettingsRow>
          <SettingsRow title="Client secret" htmlFor="github-client-secret">
            <Input
              id="github-client-secret"
              name="clientSecret"
              type="password"
              placeholder={
                settings.hasSavedSecret ? "Leave blank to keep the saved secret" : ""
              }
              disabled={envManaged}
              autoComplete="new-password"
            />
          </SettingsRow>
        </SettingsGroup>
      </form>
    </SettingsPage>
  )
}
