import { SignJWT, jwtVerify } from "jose"

import { sessionSecret } from "@/lib/cookie"

const issuer = "backtick-collab"
const audience = "backtick-collab"
const ttl = "15m"

export type CollabTokenPayload = {
  access?: string
  noteId: string
  userId: string
  name: string
  canWrite: boolean
  color: string
}

const secretKey = () => new TextEncoder().encode(sessionSecret())

export const collaboratorColor = (userId: string) => {
  let hash = 0
  for (let i = 0; i < userId.length; i += 1)
    hash = (hash * 31 + userId.charCodeAt(i)) >>> 0
  const hue = hash % 360
  return `oklch(0.62 0.18 ${hue})`
}

export const signCollabToken = async (payload: CollabTokenPayload) =>
  new SignJWT({
    access: payload.access,
    noteId: payload.noteId,
    userId: payload.userId,
    name: payload.name,
    canWrite: payload.canWrite,
    color: payload.color,
  })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setIssuer(issuer)
    .setAudience(audience)
    .setExpirationTime(ttl)
    .sign(secretKey())

export const verifyCollabToken = async (
  token: string,
): Promise<CollabTokenPayload | null> => {
  try {
    const { payload } = await jwtVerify(token, secretKey(), {
      issuer,
      audience,
    })
    if (
      typeof payload.noteId !== "string" ||
      typeof payload.userId !== "string" ||
      typeof payload.name !== "string" ||
      typeof payload.canWrite !== "boolean" ||
      typeof payload.color !== "string"
    ) {
      return null
    }
    return {
      ...(typeof payload.access === "string" ? { access: payload.access } : {}),
      noteId: payload.noteId,
      userId: payload.userId,
      name: payload.name,
      canWrite: payload.canWrite,
      color: payload.color,
    }
  } catch {
    return null
  }
}
