"use server"

import {
  connectHackmdFor,
  endHackmdImportFor,
  listHackmdImportsFor,
  previewHackmdFor,
  runHackmdBatchFor,
  startHackmdImportFor,
} from "@/lib/server/hackmd-import"

export const connectHackmd = async (token: string) => connectHackmdFor(token)

export const previewHackmd = async (token: string, sourceId: string) =>
  previewHackmdFor(token, sourceId)

export const startHackmdImport = async (...input: Parameters<typeof startHackmdImportFor>) =>
  startHackmdImportFor(...input)

export const runHackmdBatch = async (token: string, slug: string, id: string) =>
  runHackmdBatchFor(token, slug, id)

export const listHackmdImports = async (slug: string) => listHackmdImportsFor(slug)

export const endHackmdImport = async (slug: string, id: string) => endHackmdImportFor(slug, id)
