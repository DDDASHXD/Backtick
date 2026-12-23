import { authorizationServerMetadata } from "@/lib/server/oauth"

export const GET = (request: Request) =>
  Response.json(authorizationServerMetadata(request), {
    headers: {
      "Cache-Control": "public, max-age=60",
      "Access-Control-Allow-Origin": "*",
    },
  })
