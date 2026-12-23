import { ObjectId } from "mongodb"
import {service} from "@/lib/plugins/native-server"
import { cookies } from "next/headers"
import { cache } from "react"

import { decodeSession, encodeSession, SESSION_COOKIE } from "@/lib/cookie"
import { secureCookie } from "@/lib/server/secure-cookie"
import { sessions, users, type UserDoc } from "@/lib/db"
import { getRequestAuth } from "@/lib/server/request-user"

const MONTH = 1000 * 60 * 60 * 24 * 30

export const resolveUser = async (token: string | undefined | null) => {
  const payload = decodeSession(token)
  if (!payload || !ObjectId.isValid(payload.sid)) return null
  const session = await (
    await sessions()
  ).findOne({
    _id: new ObjectId(payload.sid),
    expiresAt: { $gt: new Date() },
  })
  if (!session) return null
  const user = await (
    await users()
  ).findOne({ _id: session.userId, disabled: { $ne: true } })
  return user
}

export const getCurrentUser = async () => {
  const auth = getRequestAuth()
  if (auth) return auth.user
  const jar = await cookies()
  const authProvider=await service("authentication")
  const token=jar.get(SESSION_COOKIE)?.value
  return authProvider?await authProvider({token,resolveUser,cookies:jar}) as UserDoc|null:resolveUser(token)
}

export const getRenderUser = cache(getCurrentUser)

export const setSessionCookie = async (user: UserDoc, sessionId: ObjectId) => {
  const jar = await cookies()
  const exp = Date.now() + MONTH
  jar.set(SESSION_COOKIE, encodeSession({ sid: sessionId.toString(), role: user.role, exp }), {
    httpOnly: true,
    sameSite: "lax",
    secure: await secureCookie(),
    path: "/",
    expires: new Date(exp),
  })
}

export const clearSessionCookie = async () => {
  const jar = await cookies()
  jar.delete(SESSION_COOKIE)
}

export const startSession = async (user: UserDoc) => {
  const sessionId = new ObjectId()
  await (
    await sessions()
  ).insertOne({
    _id: sessionId,
    userId: user._id,
    expiresAt: new Date(Date.now() + MONTH),
    createdAt: new Date(),
  })
  await setSessionCookie(user, sessionId)
}

export const endSession = async () => {
  const jar = await cookies()
  const payload = decodeSession(jar.get(SESSION_COOKIE)?.value)
  if (payload && ObjectId.isValid(payload.sid)) {
    await (await sessions()).deleteOne({ _id: new ObjectId(payload.sid) })
  }
  await clearSessionCookie()
}
