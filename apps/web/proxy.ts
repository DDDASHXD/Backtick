import { NextResponse } from "next/server"

import { SESSION_COOKIE } from "@/lib/cookie"
import { localPlugin } from "@/lib/plugins/local"
import { matchMount } from "@/lib/plugins/mounts"
import { countUsers, getDb } from "@/lib/db"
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
  if (pathname === "/api/health" || pathname === "/api/instance-stats")
    return NextResponse.next()
  const users = await countUsers()
  if (users === 0) {
    if (pathname === "/setup" || pathname.includes("."))
      return NextResponse.next()
    return NextResponse.redirect(new URL("/setup", url))
  }
  if (pathname === "/setup") {
    return NextResponse.redirect(new URL("/sign-in", url))
  }

  if (
    process.env.BACKTICK_SAFE_MODE !== "true" &&
    !/^\/(?:api\/(?:extension-recovery|extensions|plugins)|_next)(?:\/|$)/.test(
      pathname,
    )
  ) {
    const installed = await (
      await getDb()
    )
      .collection<{ _id: string; m: { mounts: string[] } }>("plugins")
      .find(
        {
          enabled: true,
          "m.apiVersion": 3,
          "m.server": true,
          "m.mounts.0": { $exists: true },
        },
        { projection: { "m.mounts": 1, "m.passThrough": 1 } },
      )
      .toArray()
    const local = await localPlugin()
    if (
      local?.m.mounts?.length &&
      !(await (
        await getDb()
      )
        .collection<{ _id: string }>("plugins")
        .findOne({ _id: local._id }))
    )
      installed.push({
        _id: local._id,
        m: { ...local.m, mounts: local.m.mounts },
      })
    const target = matchMount(pathname, installed)
    if (target) {
      const headers = new Headers(request.headers)
      headers.set("x-backtick-path", pathname)
      url.pathname = "/api/extensions/" + target + "/public"
      return NextResponse.rewrite(url, { request: { headers } })
    }
  }

  if (pathname.includes(".")) return NextResponse.next()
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
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
}
