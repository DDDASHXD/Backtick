<!-- BEGIN:nextjs-agent-rules -->

# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

# Design and UI

Match the existing Backtick UI. New screens, dialogs, lists, editors, breadcrumbs, settings, and empty states use the same layout chrome, spacing, typography, theme tokens, and Hugeicons as the rest of the app. A new section such as Shared with you should look like Home, Trash, Quick notes, and Untagged.

Reuse the app components that are already used everywhere else:

- shadcn primitives in `components/ui/`, including `Button`, `Input`, `Label`, `Select`, `Dialog`, `DropdownMenu`, `Combobox`, `Switch`, `Tabs`, and `Textarea`
- Shared workspace chrome such as `FolderBrowser`, `FolderTrail`, `NoteEditor`, and the sidebar
- Existing dialogs, settings groups, and invite or search fields

Keep one visual style across the app. Use the matching primitive whenever one exists, including `Select` for dropdowns, `Input` for text fields, and `Button` for actions. Dropdowns use the app `Select`, which already renders the Hugeicons chevron. Icons come from Hugeicons.
