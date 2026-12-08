import { countUsers } from "@/lib/db"
import { getCurrentUser } from "@/lib/server/session"
import { homeWorkspaceSlug } from "@/lib/server/workspace-home"

// Home only redirects, so it doesn't need to start a Server Component render.
const redirectTo = (location: string) =>
  new Response(null, {
    status: 307,
    headers: { Location: location, "Cache-Control": "private, no-store" },
  })

export const GET = async () => {
  if ((await countUsers()) === 0) return redirectTo("/setup")
  const user = await getCurrentUser()
  if (!user) return redirectTo("/sign-in")

  const slug = await homeWorkspaceSlug(user._id)
  return redirectTo(slug ? `/w/${slug}` : "/sign-in")
}
