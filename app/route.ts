import { countUsers, memberships, workspaces } from "@/lib/db"
import { getCurrentUser } from "@/lib/server/session"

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

  const owned = await (await memberships()).find({ userId: user._id, role: "owner" }).toArray()
  const workspace = await (await workspaces()).findOne({
    _id: { $in: owned.map((membership) => membership.workspaceId) },
    kind: "personal",
  })
  return redirectTo(workspace ? `/w/${workspace.slug}` : "/sign-in")
}
