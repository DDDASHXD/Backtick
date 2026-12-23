import { DocsLayout } from "fumadocs-ui/layouts/docs"
import { source } from "@/lib/source"
import { baseOptions } from "@/lib/layout.shared"

const Layout = ({ children }: { children: React.ReactNode }) => {
  return (
    <DocsLayout tree={source.getPageTree()} {...baseOptions()}>
      {children}
    </DocsLayout>
  )
}

export default Layout
