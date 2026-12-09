import { redirect } from "next/navigation"

import { AccountForm } from "@/components/account-form"
import { readImageUploadLimit } from "@/lib/db"
import { imageUploadsEnabled } from "@/lib/server/image-storage"
import { getShellData } from "@/lib/server/queries"

const AccountPage = async () => {
  const shell = await getShellData()
  if (!shell) redirect("/sign-in")
  const [uploadsEnabled, imageUploadLimitMb] = await Promise.all([imageUploadsEnabled(), readImageUploadLimit()])
  return <AccountForm id={shell.user.id} name={shell.user.name} email={shell.user.email}
    avatarUrl={shell.user.avatarUrl} uploadsEnabled={uploadsEnabled} imageUploadLimitMb={imageUploadLimitMb} />
}

export default AccountPage
