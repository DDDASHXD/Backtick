import { checkFolderSiteAddressFor } from "@/lib/server/store"

export const GET = async (
  request: Request,
  { params }: { params: Promise<{ workspace: string; folderId: string }> },
) => {
  const { workspace, folderId } = await params
  const slug = new URL(request.url).searchParams.get("slug") ?? ""
  const result = await checkFolderSiteAddressFor(workspace, folderId, slug)
  return Response.json(result ?? { error: "Site not found." }, {
    status: result ? 200 : 404,
    headers: { "Cache-Control": "private, no-store" },
  })
}
