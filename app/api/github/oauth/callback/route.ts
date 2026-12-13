import { NextResponse } from "next/server"

import { finishGithubOAuth } from "@/lib/server/github-oauth"
import { getCurrentUser } from "@/lib/server/session"

export const GET = async (request: Request) => {
  const user = await getCurrentUser()
  const url = new URL(request.url)
  const code = url.searchParams.get("code")
  const state = url.searchParams.get("state")
  const oauthError = url.searchParams.get("error_description") || url.searchParams.get("error")

  const fail = (message: string, returnTo = "/") => {
    const dest = new URL(returnTo.startsWith("/") ? returnTo : "/", request.url)
    dest.searchParams.set("github_error", message)
    return NextResponse.redirect(dest)
  }

  if (!user) return fail("Sign in before connecting GitHub.")
  if (oauthError) return fail(oauthError)
  if (!code || !state) return fail("GitHub did not return an authorization code.")

  try {
    const { returnTo, login } = await finishGithubOAuth({ code, state, user })
    const dest = new URL(returnTo.startsWith("/") ? returnTo : "/", request.url)
    dest.searchParams.set("github_connected", login)
    return NextResponse.redirect(dest)
  } catch (error) {
    return fail(
      error instanceof Error ? error.message : "GitHub authorization failed.",
    )
  }
}
