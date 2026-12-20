import { SharedItem } from "@/components/shared-items"
import { notFound } from "next/navigation"
export const metadata = {
  title: "Shared with you",
  referrer: "no-referrer",
  robots: { index: false, follow: false, noarchive: true },
}
export default async function Page({
  params,
}: {
  params: Promise<{ key: string; kind: string; id: string }>
}) {
  const { key, kind, id } = await params
  if (!/^[a-f0-9]{48}$/.test(key)) notFound()
  return <SharedItem kind={kind} id={id} accessKey={key} />
}
