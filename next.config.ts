import type { NextConfig } from "next"

import { bytesPerMb, imageFormOverheadBytes, maxImageUploadMb } from "./lib/image-upload-limit"

const nextConfig: NextConfig = {
  output: "standalone",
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
