import "server-only"

import { randomUUID } from "node:crypto"
import { lookup } from "node:dns/promises"
import { Agent } from "node:https"
import { BlockList, isIP, type LookupFunction } from "node:net"
import {
  DeleteObjectCommand,
  GetObjectCommand,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3"

import type { S3Config } from "@/lib/server/s3-config"

const privateAddresses = new BlockList()
for (const [address, bits] of [
  ["0.0.0.0", 8],
  ["10.0.0.0", 8],
  ["100.64.0.0", 10],
  ["127.0.0.0", 8],
  ["169.254.0.0", 16],
  ["172.16.0.0", 12],
  ["192.0.0.0", 24],
  ["192.0.2.0", 24],
  ["192.88.99.0", 24],
  ["192.168.0.0", 16],
  ["198.18.0.0", 15],
  ["198.51.100.0", 24],
  ["203.0.113.0", 24],
  ["224.0.0.0", 3],
] as const)
  privateAddresses.addSubnet(address, bits)
for (const [address, bits] of [
  ["2001::", 23],
  ["2001:db8::", 32],
  ["2002::", 16],
  ["3fff::", 20],
] as const)
  privateAddresses.addSubnet(address, bits, "ipv6")
const globalV6 = new BlockList()
globalV6.addSubnet("2000::", 3, "ipv6")

export const isPublicS3Address = (address: string, family: number) =>
  family === 4
    ? !privateAddresses.check(address)
    : family === 6 &&
      globalV6.check(address, "ipv6") &&
      !privateAddresses.check(address, "ipv6")

const publicLookup: LookupFunction = (hostname, options, callback) => {
  void lookup(hostname, { ...options, all: true }).then(
    (addresses) => {
      const allowed = addresses.filter(({ address, family }) =>
        isPublicS3Address(address, family),
      )
      if (!allowed.length) {
        callback(
          Object.assign(
            new Error("The S3 endpoint did not resolve to a public address."),
            { code: "EACCES" },
          ),
          "",
        )
      } else if (options.all) {
        callback(null, allowed)
      } else {
        callback(null, allowed[0].address, allowed[0].family)
      }
    },
    (error: NodeJS.ErrnoException) => callback(error, ""),
  )
}

const publicEndpointAgent = new Agent({
  keepAlive: true,
  lookup: publicLookup,
})

const createClient = (config: S3Config) => {
  const restricted = Boolean(config.endpoint && !config.trusted)
  if (restricted) {
    const address = new URL(config.endpoint).hostname.replace(/^\[|\]$/g, "")
    const family = isIP(address)
    if (family && !isPublicS3Address(address, family)) {
      throw new Error("The S3 endpoint is not a public address.")
    }
  }
  return new S3Client({
    region: config.region,
    endpoint: config.endpoint || undefined,
    forcePathStyle: config.pathStyle,
    credentials: config.credentials,
    ignoreConfiguredEndpointUrls: true,
    followRegionRedirects: false,
    requestChecksumCalculation: "WHEN_REQUIRED",
    responseChecksumValidation: "WHEN_REQUIRED",
    maxAttempts: 2,
    requestHandler: {
      connectionTimeout: 4_000,
      requestTimeout: 12_000,
      throwOnRequestTimeout: true,
      ...(restricted ? { httpsAgent: publicEndpointAgent } : {}),
    },
  })
}

export const s3Objects = (config: S3Config) => {
  const client = createClient(config)
  return {
    write: async (key: string, body: Buffer, contentType: string) => {
      await client.send(
        new PutObjectCommand({
          Bucket: config.bucket,
          Key: key,
          Body: body,
          ContentType: contentType,
          ContentLength: body.length,
        }),
      )
    },
    read: async (key: string) => {
      const { Body } = await client.send(
        new GetObjectCommand({ Bucket: config.bucket, Key: key }),
      )
      if (!Body) throw new Error("Missing S3 object body.")
      return Body.transformToByteArray()
    },
    remove: async (key: string) => {
      await client.send(
        new DeleteObjectCommand({ Bucket: config.bucket, Key: key }),
      )
    },
    close: () => {
      if (!config.endpoint || config.trusted) client.destroy()
    },
  }
}

export const testS3Connection = async (config: S3Config) => {
  const objects = s3Objects(config)
  const key = `whackmd/probes/${randomUUID()}`
  const payload = Buffer.from(key)
  try {
    try {
      await objects.write(key, payload, "text/plain")
      if (!payload.equals(Buffer.from(await objects.read(key)))) {
        throw new Error("S3 returned unexpected probe data.")
      }
    } finally {
      await objects.remove(key)
    }
  } finally {
    objects.close()
  }
}
