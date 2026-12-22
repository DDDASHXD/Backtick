import { ErrorPage } from "@/components/error-page"

export default function NotFound() {
  return (
    <ErrorPage
      title="Link unavailable"
      description="This link may be incorrect or no longer active. Ask the person who shared it for a new link."
    />
  )
}
