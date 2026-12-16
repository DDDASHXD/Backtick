import { NextResponse } from "next/server"

import { SESSION_COOKIE } from "@/lib/cookie"
import { countUsers } from "@/lib/db"
import { resolveUser } from "@/lib/server/session"

const isPublic = (pathname: string) =>
  pathname === "/sign-in" ||
  pathname === "/register" ||
  pathname.startsWith("/invite/") ||
  pathname.startsWith("/s/") ||
  pathname.startsWith("/p/") ||
  pathname.startsWith("/api/") ||
  pathname.startsWith("/.well-known/") ||
  pathname.startsWith("/oauth/")

export const proxy = async (request: Request) => {
  const url = new URL(request.url)
  const { pathname } = url
  if (pathname === "/api/health") return NextResponse.next()
  const users = await countUsers()
  if (users === 0) {
    if (pathname === "/setup") return NextResponse.next()
    return NextResponse.redirect(new URL("/setup", url))
  }
  if (pathname === "/setup") {
    return NextResponse.redirect(new URL("/sign-in", url))
  }

  const token = request.headers.get("cookie")
  const sessionCookie = readCookie(token, SESSION_COOKIE)
  if (pathname === "/admin" || pathname.startsWith("/admin/")) {
    const user = await resolveUser(sessionCookie)
    if (!user) {
      const next = new URL("/sign-in", url)
      next.searchParams.set("next", pathname)
      return NextResponse.redirect(next)
    }
    if (user.role !== "admin") return NextResponse.redirect(new URL("/", url))
    return NextResponse.next()
  }

  if (!sessionCookie && !isPublic(pathname)) {
    const next = new URL("/sign-in", url)
    next.searchParams.set("next", pathname)
    return NextResponse.redirect(next)
  }
  return NextResponse.next()
}

const readCookie = (header: string | null, name: string) => {
  if (!header) return null
  for (const part of header.split(";")) {
    const [key, ...rest] = part.trim().split("=")
    if (key === name) return decodeURIComponent(rest.join("="))
  }
  return null
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\..*).*)"],
}
