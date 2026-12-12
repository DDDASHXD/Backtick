import { protectedResourceMetadata } from "@/lib/server/oauth"

/** Path-aware protected-resource metadata for clients that append the MCP path. */
export const GET = () =>
  Response.json(protectedResourceMetadata(), {
    headers: {
      "Cache-Control": "public, max-age=60",
      "Access-Control-Allow-Origin": "*",
    },
  })
