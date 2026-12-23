import { notFound } from "next/navigation"
import { docsLlms } from "@/lib/llm-text"

export const dynamic = "force-static"

export const GET = async (
  _request: Request,
  { params }: { params: Promise<{ slug?: string[] }> },
) => {
  const { slug } = await params
  const path = `/${(slug ?? []).join("/")}`
  const response = await docsLlms.serve(path)
  if (!response) notFound()
  return response
}

export const generateStaticParams = async () => {
  const files = await docsLlms.files()
  return files
    .filter((file) => file.endsWith(".md"))
    .map((file) => ({
      slug: file.replace(/^\//, "").split("/"),
    }))
}
