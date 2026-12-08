import { redirect } from "next/navigation"

import { AccountForm } from "@/components/account-form"
import { getShellData } from "@/lib/server/queries"

const AccountPage = async () => {
  const shell = await getShellData()
  if (!shell) redirect("/sign-in")
  return <AccountForm name={shell.user.name} email={shell.user.email} />
}

export default AccountPage
