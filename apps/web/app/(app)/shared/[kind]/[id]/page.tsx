import { SharedItem } from "@/components/shared-items"
export default async function Page({
  params,
}: {
  params: Promise<{ kind: string; id: string }>
}) {
  return <SharedItem {...await params} accessKey="direct" />
}
