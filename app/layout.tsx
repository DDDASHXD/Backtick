import type { Metadata } from "next"
import { Geist, Geist_Mono } from "next/font/google"

import "./globals.css"
import { LaunchScreen } from "@/components/launch-screen"
import { startupImages } from "@/lib/startup-images"
import { ThemeProvider } from "@/components/theme-provider"
import { Toaster } from "@/components/ui/sonner"
import { TooltipProvider } from "@/components/ui/tooltip"
import { cn } from "@/lib/utils"

export const metadata: Metadata = {
  appleWebApp: {
    capable: true,
    title: "Backtick",
    statusBarStyle: "black",
    startupImage: startupImages.map(({ url, media }) => ({ url, media })),
  },
  icons: { icon: "/backtick.svg", apple: "/apple-touch-icon.png" },
  title: { default: "Backtick", template: "%s · Backtick" },
  description: "Self-hosted markdown workspaces.",
}

const geist = Geist({subsets:['latin'],variable:'--font-sans'})

const fontMono = Geist_Mono({
  subsets: ["latin"],
  variable: "--font-mono",
})

const RootLayout = ({
  children,
}: Readonly<{
  children: React.ReactNode
}>) => {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={cn("antialiased", fontMono.variable, "font-sans", geist.variable)}
    >
      <body>
        <ThemeProvider>
          <TooltipProvider>
            {children}
            <Toaster />
          </TooltipProvider>
        </ThemeProvider>
        <LaunchScreen />
      </body>
    </html>
  )
}

export default RootLayout
