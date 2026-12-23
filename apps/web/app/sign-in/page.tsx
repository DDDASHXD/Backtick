import { SignInForm } from "@/components/auth-forms"
import { isRegistrationAllowed } from "@/lib/db"
import { safeNextPath } from "@/lib/slug"

const SignInPage = async ({
  searchParams,
}: {
  searchParams: Promise<{ next?: string | string[] }>
}) => {
  const query = await searchParams
  const registrationAllowed = await isRegistrationAllowed()
  return (
    <SignInForm
      next={safeNextPath(query.next) ?? undefined}
      registrationAllowed={registrationAllowed}
    />
  )
}

export default SignInPage
