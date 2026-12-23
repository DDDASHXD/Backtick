import { NextResponse } from "next/server"

import { startGithubOAuth } from "@/lib/server/github-oauth"
import { getCurrentUser } from "@/lib/server/session"

export const GET = async (request: Request) => {
  const user = await getCurrentUser()
  if (!user) {
    const next = encodeURIComponent(
      `/api/github/oauth/start?${new URL(request.url).searchParams.toString()}`,
    )
    return NextResponse.redirect(new URL(`/sign-in?next=${next}`, request.url))
  }

  const returnTo = new URL(request.url).searchParams.get("returnTo") || "/"
  try {
    const url = await startGithubOAuth(user, returnTo)
    return NextResponse.redirect(url)
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Could not start GitHub authorization."
    const dest = new URL(returnTo.startsWith("/") ? returnTo : "/", request.url)
    dest.searchParams.set("github_error", message)
    return NextResponse.redirect(dest)
  }
}
