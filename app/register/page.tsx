import { redirect } from "next/navigation"

import { RegistrationForm } from "@/components/auth-forms"
import { isRegistrationAllowed } from "@/lib/db"
import { getCurrentUser } from "@/lib/server/session"
import { safeNextPath } from "@/lib/slug"

const RegistrationPage = async ({
  searchParams,
}: {
  searchParams: Promise<{ next?: string | string[] }>
}) => {
  if (await getCurrentUser()) redirect("/")
  const query = await searchParams
  const registrationAllowed = await isRegistrationAllowed()
  return (
    <RegistrationForm
      next={safeNextPath(query.next) ?? undefined}
      registrationAllowed={registrationAllowed}
    />
  )
}

export default RegistrationPage
