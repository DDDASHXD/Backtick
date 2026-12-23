import type { BaseLayoutProps } from "fumadocs-ui/layouts/shared"
import { BacktickWordmark } from "@backtick/ui/backtick-wordmark"

export const baseOptions = (): BaseLayoutProps => ({
  nav: {
    title: <BacktickWordmark />,
  },
})
