import type { Metadata } from "next"
import { Geist, Geist_Mono } from "next/font/google"
import { RootProvider } from "fumadocs-ui/provider/next"
import { Toaster } from "@backtick/ui/sonner"
import { TooltipProvider } from "@backtick/ui/tooltip"
import "./globals.css"

export const metadata: Metadata = {
  title: { default: "Backtick Docs", template: "%s · Backtick Docs" },
  description: "Documentation for Backtick, the self-hosted Markdown workspace.",
  metadataBase: new URL("https://docs.backticknotes.com"),
}

const geist = Geist({ subsets: ["latin"], variable: "--font-sans" })
const fontMono = Geist_Mono({ subsets: ["latin"], variable: "--font-mono" })

const RootLayout = ({ children }: { children: React.ReactNode }) => {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={`${geist.variable} ${fontMono.variable} font-sans antialiased`}
    >
      <body>
        <RootProvider
          theme={{
            attribute: "class",
            defaultTheme: "system",
            enableSystem: true,
          }}
        >
          <TooltipProvider>
            {children}
            <Toaster />
          </TooltipProvider>
        </RootProvider>
      </body>
    </html>
  )
}

export default RootLayout
