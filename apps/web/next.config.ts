import path from "node:path"
import { fileURLToPath } from "node:url"
import { loadEnvConfig } from "@next/env"
import type { NextConfig } from "next"

import { bytesPerMb, imageFormOverheadBytes, maxImageUploadMb } from "./lib/image-upload-limit"

const appDir = path.dirname(fileURLToPath(import.meta.url))
const repoRoot = path.join(appDir, "../..")
loadEnvConfig(repoRoot)

const nextConfig: NextConfig = {
  output: "standalone",
  outputFileTracingRoot: repoRoot,
  transpilePackages: ["@backtick/shared", "@backtick/ui"],
  experimental: {
    // Proxy must pass through the largest supported multipart image request.
    proxyClientMaxBodySize: maxImageUploadMb * bytesPerMb + imageFormOverheadBytes,
  },
  headers: async () => [{
    source: "/s/:path*",
    headers: [
      { key: "Referrer-Policy", value: "no-referrer" },
      { key: "X-Robots-Tag", value: "noindex, nofollow, noarchive" },
    ],
  }],
}

export default nextConfig
