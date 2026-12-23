import defaultMdxComponents from "fumadocs-ui/mdx"
import type { MDXComponents } from "mdx/types"
import { ComponentPreview } from "@/components/component-preview"

export const getMDXComponents = (components?: MDXComponents) =>
  ({
    ...defaultMdxComponents,
    ComponentPreview,
    ...components,
  }) satisfies MDXComponents

export const useMDXComponents = getMDXComponents

declare global {
  type MDXProvidedComponents = ReturnType<typeof getMDXComponents>
}
