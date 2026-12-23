import type { Root as HastRoot } from "hast"
import rehypeRaw from "rehype-raw"
import rehypeSanitize from "rehype-sanitize"
import rehypeStringify from "rehype-stringify"
import remarkDirective from "remark-directive"
import remarkGfm from "remark-gfm"
import remarkParse from "remark-parse"
import remarkRehype from "remark-rehype"
import { unified } from "unified"
import { visit } from "unist-util-visit"

import { remarkAlphabeticalLists } from "@/lib/markdown-alpha-lists"
import { remarkQuoteAlerts } from "@/lib/markdown-alerts"
import { remarkCodeFenceOptions, rehypeCodeFence } from "@/lib/markdown-code-fence"
import { remarkColorBlocks } from "@/lib/markdown-color-blocks"
import { remarkEmoji } from "@/lib/markdown-emoji"
import { markdownHtmlSchema } from "@/lib/markdown-html"
import { remarkInlineMarkup } from "@/lib/markdown-inline"
import { remarkTimeQuotes } from "@/lib/markdown-time"
import { withReaderAssetQuery } from "@/lib/reader-assets"

type AssetOptions = { assetQuery?: string; uploadOrigin?: string }

const rehypeAssetUrls =
  ({ assetQuery, uploadOrigin }: AssetOptions) =>
  (tree: HastRoot) => {
    if (!assetQuery && !uploadOrigin) return
    visit(tree, "element", (node) => {
      if (node.tagName !== "img") return
      const src = node.properties.src
      if (typeof src !== "string" || !src) return
      node.properties.src = withReaderAssetQuery(src, assetQuery, uploadOrigin)
    })
  }

/**
 * Render a Markdown fragment to sanitized HTML (for HTML containers in the
 * rich editor). Mirrors preview plugins without React or highlight CSS.
 */
export const renderMarkdownHtml = (
  markdown: string,
  assets: AssetOptions = {},
) => {
  if (!markdown.trim()) return ""
  try {
    return String(
      unified()
        .use(remarkParse)
        .use(remarkGfm, { singleTilde: false })
        .use(remarkAlphabeticalLists)
        .use(remarkDirective)
        .use(remarkEmoji)
        .use(remarkInlineMarkup)
        .use(remarkColorBlocks)
        .use(remarkQuoteAlerts)
        .use(remarkTimeQuotes)
        .use(remarkCodeFenceOptions)
        .use(remarkRehype, { allowDangerousHtml: true })
        .use(rehypeRaw)
        .use(rehypeSanitize, markdownHtmlSchema)
        .use(rehypeCodeFence)
        .use(rehypeAssetUrls, assets)
        .use(rehypeStringify)
        .processSync(markdown),
    )
  } catch {
    return ""
  }
}
