"use client"

import { ErrorPage } from "@/components/error-page"

export default function PageError({ retry }: { retry: () => void }) {
  return <ErrorPage workspace retry={retry} />
}
