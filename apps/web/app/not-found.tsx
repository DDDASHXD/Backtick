import { ErrorPage } from "@/components/error-page"

export default function NotFound() {
  return (
    <ErrorPage
      title="Page not found"
      description="Check the address for typos. The page may have moved or been deleted."
    />
  )
}
