import { notFound } from "next/navigation"

import { InviteForm } from "@/components/auth-forms"
import { getInvitePreview } from "@/lib/server/queries"
import { getCurrentUser } from "@/lib/server/session"

const InvitePage = async ({
  params,
}: {
  params: Promise<{ token: string }>
}) => {
  const { token } = await params
  const user = await getCurrentUser()
  const invite = await getInvitePreview(token, user)
  if (!invite) notFound()
  return (
    <InviteForm
      token={token}
      email={invite.email}
      accountExists={invite.accountExists}
      signedIn={invite.signedIn}
      workspaceName={invite.workspaceName}
    />
  )
}

export default InvitePage
