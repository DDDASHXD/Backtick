"use client"

import { Geist } from "next/font/google"

import "./globals.css"
import { ErrorPage } from "@/components/error-page"

const geist = Geist({ subsets: ["latin"], variable: "--font-sans" })

export default function GlobalError() {
  return (
    <html lang="en" className={`${geist.variable} font-sans antialiased`}>
      <body>
        <title>Something went wrong · Backtick</title>
        <ErrorPage retry={() => window.location.reload()} />
      </body>
    </html>
  )
}
