import { ErrorPage } from "@/components/error-page"

export default function NotFound() {
  return (
    <ErrorPage
      workspace
      title="Page unavailable"
      description="This page may have moved, or you may no longer have access. Check that you’re in the right workspace."
    />
  )
}
