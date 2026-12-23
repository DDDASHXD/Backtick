<!-- BEGIN:nextjs-agent-rules -->

# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `apps/web/node_modules/next/dist/docs/` (or `apps/docs/node_modules/next/dist/docs/` for the docs app; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

# Design and UI

Match the existing Backtick UI. New screens, dialogs, lists, editors, breadcrumbs, settings, and empty states use the same layout chrome, spacing, typography, theme tokens, and Hugeicons as the rest of the app. A new section such as Shared with you should look like Home, Trash, Quick notes, and Untagged.

Reuse the app components that are already used everywhere else:

- shadcn primitives in `packages/ui` and the web re-exports in `apps/web/components/ui/`, including `Button`, `Input`, `Label`, `Select`, `Dialog`, `DropdownMenu`, `Combobox`, `Switch`, `Tabs`, and `Textarea`
- Shared workspace chrome such as `FolderBrowser`, `FolderTrail`, `NoteEditor`, and the sidebar in `apps/web`
- Existing dialogs, settings groups, and invite or search fields

Keep one visual style across the app. Use the matching primitive whenever one exists, including `Select` for dropdowns, `Input` for text fields, and `Button` for actions. Dropdowns use the app `Select`, which already renders the Hugeicons chevron. Icons come from Hugeicons.

This repository is a pnpm + Turborepo monorepo. The web app is `apps/web`, the docs site is `apps/docs`, shared presentation is `packages/ui`, portable types are `packages/shared`, and the plugin SDK is `packages/plugin-sdk`. Use pnpm, not npm.

For plugin UI, start with the live examples in `apps/web/app/(app)/ui/page.tsx` and the exports in `apps/web/lib/plugins/host-ui.ts`. The docs site also previews `@backtick/ui` with mock data. See the Backtick UI playground section of `PLUGINS.md` for entry points and component choices. Reuse the shared screens, frames, toolbars, tags, menus and dialogs before composing new layouts. When extracting another repeated pattern, use it in the app too, export it for plugins and add a playground example.
