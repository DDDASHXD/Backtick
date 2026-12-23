import type { McpServer } from "@modelcontextprotocol/server"
import { z } from "zod"

import {
  createFolderTool,
  createNoteTool,
  getNoteTool,
  listFoldersTool,
  listNotesTool,
  listWorkspacesTool,
  searchNotesTool,
  trashNoteTool,
  updateNoteTool,
} from "@/lib/mcp/tools"

export const registerBacktickTools = (server: McpServer) => {
  server.registerTool(
    "list_workspaces",
    {
      title: "List workspaces",
      description: "List Backtick workspaces the signed-in user can access.",
      inputSchema: z.object({}),
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    async () => listWorkspacesTool(),
  )

  server.registerTool(
    "list_folders",
    {
      title: "List folders",
      description: "List folders in a workspace by slug.",
      inputSchema: z.object({
        workspace_slug: z.string().min(1).describe("Workspace slug from list_workspaces"),
      }),
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    async ({ workspace_slug }) => listFoldersTool(workspace_slug),
  )

  server.registerTool(
    "list_notes",
    {
      title: "List notes",
      description:
        "List notes in a workspace. Optionally limit to one folder. Quick notes are excluded unless include_quick is true.",
      inputSchema: z.object({
        workspace_slug: z.string().min(1),
        folder_id: z.string().nullable().optional(),
        include_quick: z.boolean().optional(),
        limit: z.number().int().min(1).max(200).optional(),
      }),
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    async ({ workspace_slug, folder_id, include_quick, limit }) =>
      listNotesTool({
        workspaceSlug: workspace_slug,
        folderId: folder_id,
        includeQuick: include_quick,
        limit,
      }),
  )

  server.registerTool(
    "search_notes",
    {
      title: "Search notes",
      description: "Search note titles, tags, and bodies in one workspace (min 2 characters).",
      inputSchema: z.object({
        workspace_slug: z.string().min(1),
        query: z.string().min(2),
      }),
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    async ({ workspace_slug, query }) => searchNotesTool(workspace_slug, query),
  )

  server.registerTool(
    "get_note",
    {
      title: "Get note",
      description:
        "Read a note’s title, tags, Markdown body (`markdown` field), and URL.",
      inputSchema: z.object({
        workspace_slug: z.string().min(1),
        note_id: z.string().min(1),
      }),
      outputSchema: z.object({
        id: z.string(),
        title: z.string(),
        markdown: z.string(),
        tags: z.array(z.string()),
        folderId: z.string().nullable(),
        quick: z.boolean(),
        revision: z.number(),
        updatedAt: z.string(),
        url: z.string(),
      }),
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    async ({ workspace_slug, note_id }) => getNoteTool(workspace_slug, note_id),
  )

  server.registerTool(
    "create_note",
    {
      title: "Create note",
      description: "Create a note in a workspace, optionally inside a folder, with optional title/content/tags.",
      inputSchema: z.object({
        workspace_slug: z.string().min(1),
        folder_id: z.string().nullable().optional(),
        document_type: z.string().optional(),
        document_data: z.unknown().optional(),
        title: z.string().optional(),
        content: z.string().optional(),
        tags: z.array(z.string()).optional(),
      }),
      annotations: {
        readOnlyHint: false,
        destructiveHint: false,
        idempotentHint: false,
        openWorldHint: false,
      },
    },
    async ({ workspace_slug, folder_id, title, content, tags,document_type,document_data }) =>
      createNoteTool({
        documentType:document_type,documentData:document_data,
        workspaceSlug: workspace_slug,
        folderId: folder_id,
        title,
        content,
        tags,
      }),
  )

  server.registerTool(
    "update_note",
    {
      title: "Update note",
      description:
        "Update a note’s title, Markdown content, and/or tags. Pass revision when known to avoid overwriting concurrent edits.",
      inputSchema: z.object({
        workspace_slug: z.string().min(1),
        note_id: z.string().min(1),
        document_data: z.unknown().optional(),
        title: z.string().optional(),
        content: z.string().optional(),
        tags: z.array(z.string()).optional(),
        revision: z.number().int().optional(),
      }),
      annotations: {
        readOnlyHint: false,
        destructiveHint: false,
        idempotentHint: false,
        openWorldHint: false,
      },
    },
    async ({ workspace_slug, note_id, title, content, tags, revision,document_data }) =>
      updateNoteTool({
        documentData:document_data,
        workspaceSlug: workspace_slug,
        noteId: note_id,
        title,
        content,
        tags,
        revision,
      }),
  )

  server.registerTool(
    "create_folder",
    {
      title: "Create folder",
      description: "Create a folder in a workspace, optionally nested under a parent folder.",
      inputSchema: z.object({
        workspace_slug: z.string().min(1),
        name: z.string().min(1),
        parent_id: z.string().nullable().optional(),
      }),
      annotations: {
        readOnlyHint: false,
        destructiveHint: false,
        idempotentHint: false,
        openWorldHint: false,
      },
    },
    async ({ workspace_slug, name, parent_id }) =>
      createFolderTool({
        workspaceSlug: workspace_slug,
        name,
        parentId: parent_id,
      }),
  )

  server.registerTool(
    "trash_note",
    {
      title: "Trash note",
      description: "Move a note to trash. This is destructive and should be confirmed with the user.",
      inputSchema: z.object({
        workspace_slug: z.string().min(1),
        note_id: z.string().min(1),
      }),
      annotations: {
        readOnlyHint: false,
        destructiveHint: true,
        idempotentHint: true,
        openWorldHint: false,
      },
    },
    async ({ workspace_slug, note_id }) => trashNoteTool(workspace_slug, note_id),
  )
}
