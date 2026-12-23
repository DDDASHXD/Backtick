import { ErrorPage } from "@/components/error-page"

export default function NotFound() {
  return (
    <ErrorPage
      title="Invitation unavailable"
      description="This invitation may have expired or already been used. Ask the person who invited you for a new one."
    />
  )
}
