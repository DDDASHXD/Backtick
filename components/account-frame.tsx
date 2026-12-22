import type { ReactNode } from "react"

import { BacktickWordmark } from "@/components/backtick-wordmark"

export const AccountFrame = ({ title, illustration, children, footer }: {
  title: string
  illustration?: ReactNode
  children: ReactNode
  footer?: ReactNode
}) => (
  <main className="flex min-h-dvh flex-col items-center bg-sidebar px-1 pb-1 sm:justify-center sm:px-6 sm:py-12">
    <header className="workspace-navigation w-full max-w-[28rem] px-5 py-5 text-lg sm:px-1 sm:pt-0">
      <BacktickWordmark />
    </header>
    <section
      aria-labelledby="account-title"
      className="flex w-full max-w-[28rem] flex-1 flex-col rounded-2xl bg-workspace-paper shadow-xl sm:flex-none sm:rounded-3xl"
    >
      <div className="px-5 py-8 sm:p-9">
        {illustration}
        <h1 id="account-title" className="text-3xl font-bold">
          {title}
        </h1>
        {children}
      </div>
      {footer}
    </section>
  </main>
)
