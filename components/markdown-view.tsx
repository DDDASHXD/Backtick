"use client"

import * as React from "react"
import ReactMarkdown, { type Options } from "react-markdown"
import rehypeHighlight from "rehype-highlight"
import rehypeSanitize, { defaultSchema } from "rehype-sanitize"
import remarkGfm from "remark-gfm"

import "highlight.js/styles/github-dark.css"

const schema = {
  ...defaultSchema,
  tagNames: [...(defaultSchema.tagNames ?? []), "input"],
  attributes: {
    ...defaultSchema.attributes,
    code: [...(defaultSchema.attributes?.code ?? []), "className"],
    span: [...(defaultSchema.attributes?.span ?? []), "className"],
    pre: [...(defaultSchema.attributes?.pre ?? []), "className"],
    input: [
      ...(defaultSchema.attributes?.input ?? []),
      ["type", "checkbox"],
      "checked",
      "disabled",
    ],
  },
}

const sourceBlocks = new Set([
  "blockquote", "h1", "h2", "h3", "h4", "h5", "h6", "hr", "li", "p", "pre", "table", "tr",
])

type MarkdownTree = ReturnType<ReturnType<typeof rehypeSanitize>>

const rehypeSourceLines = () => (tree: MarkdownTree) => {
  const mark = (parent: Pick<MarkdownTree, "children">) => {
    for (const child of parent.children) {
      if (child.type !== "element") continue
      if (sourceBlocks.has(child.tagName) && child.position) {
        child.properties.dataSourceLine = child.position.start.line
      }
      if (child.tagName !== "pre") mark(child)
    }
  }
  mark(tree)
}

const markdownPlugins: Options["rehypePlugins"] = [[rehypeSanitize, schema], rehypeHighlight]
// Add positions from the parsed document after sanitizing, not from user HTML.
const splitPlugins: Options["rehypePlugins"] = [...markdownPlugins, rehypeSourceLines]

export const MarkdownView = ({
  content,
  className,
  sourceLines = false,
}: {
  content: string
  className?: string
  sourceLines?: boolean
}) => (
  <div className={className}>
    <ReactMarkdown
      remarkPlugins={[remarkGfm]}
      rehypePlugins={sourceLines ? splitPlugins : markdownPlugins}
      components={{
        a: ({ href, children }) => (
          <a href={href} target="_blank" rel="noreferrer">
            {children}
          </a>
        ),
      }}
    >
      {content || ""}
    </ReactMarkdown>
  </div>
)
