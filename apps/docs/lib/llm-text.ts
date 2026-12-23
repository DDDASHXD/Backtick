import { llms, type InferPageType } from "fumadocs-core/source"
import { source } from "@/lib/source"

type DocsPage = InferPageType<typeof source>

const previewMarkdown = (markdown: string) =>
  markdown.replace(
    /<ComponentPreview\s+name=(?:"([^"]+)"|'([^']+)')\s*\/>/g,
    (_match, doubleQuoted: string | undefined, singleQuoted: string | undefined) => {
      const name = doubleQuoted ?? singleQuoted ?? "component"
      return `Live \`${name}\` preview from \`@backtick/ui\`.`
    },
  )

export const docsLlms = llms(source, {
  renderPage: async (page: DocsPage) => {
    const processed = await page.data.getText("processed")
    const description = page.data.description ? `> ${page.data.description}\n\n` : ""
    return `# ${page.data.title}\n\n${description}${previewMarkdown(processed)}`.trimEnd() + "\n"
  },
})

export const llmFull = async () => {
  const body = await docsLlms.full()
  if (!body) throw new Error("Failed to generate llm.txt")
  return `${body.trimEnd()}\n`
}

export const textResponse = (body: string, contentType = "text/plain; charset=utf-8") =>
  new Response(body, {
    headers: {
      "Content-Type": contentType,
    },
  })
