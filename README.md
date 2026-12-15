# Backtick plugin SDK

Build small workspace apps and declarative themes. Version 0.1 targets API 1 in the Backtick plugin platform branch.

In an empty project run `npm init -y`, then `npm install -D @backticknotes/plugin-sdk`. Copy the contents of `node_modules/@backticknotes/plugin-sdk/example/` into the project root and run `npx backtick-plugin`. Review `plugin.zip` in Admin settings → Plugin store. Attach it to a GitHub release named for the version (for example `v1.0.0`).

## Contracts

- The manifest schema is exported under the manifest subpath. Commands insert literal text and can provide a primary + shift + letter shortcut. Syntax rules match line prefixes. Theme values use six-digit hex colors. See the Nord and Todos repositories for examples.
- A view contributes main.ts, bundled as a web worker. definePlugin receives an initial open event and each button or form action. Use app.render with an element tree. Forms send a map of string values. No DOM access is required.
- Use app.db.collection(name) for declared collections. find returns the latest 100 matching rows. insert, update and delete operate on scalar fields. Use lowercase field names with digits or hyphens. The host sets author and workspace. Storage requires the storage grant.
- app.editor.read and edit require editor.read and editor.write respectively. Submit offsets against the exact base string you read. Refresh on conflicts. app.notes returns authorized workspace note titles and dates with notes.read.
- app.files.list and save use base64 content with the files permission and a declared extension. app.settings reads the current user's preference string.
- A jobs contribution requires automation and a background.js file containing a single synchronous function expression matching the Job type. With network permission the host performs a GET to the declared endpoint, parses JSON and passes response to the function. Return records for declared collections. Use the job ID to identify a repeated delivery.
- Only package trusted sources. The packer runs esbuild locally. Never include secrets in packages.

Run npm ci and npm test to develop. npm pack builds JS and declarations. The project examples live at https://github.com/DDDASHXD under backtick-plugin-*.

## Native views

The optional manifest field `presentation` supports `title`, `scope` (note or workspace), `icon` (board, chat, calendar, tasks, theme or plugin), and `setting` (a label for the personal preference string, or false to hide it). Editor permissions default to note scope. Other views open as workspace pages. Menu labels use the presentation title or the plugin name, while the manifest view label names the command palette action.

The host renders ordinary elements with its own shadcn controls. Give the root section a layout only when implementing one of the following conventions. Other plugins can omit layout and compose their own tree.

- `board` uses a main row of articles, each with a heading and card sections. A card has a strong title and move buttons in destination order excluding its own column. Actions begin with `move/`. An optional column form receives the new card as `values.title`. See the Kanban example.
- `tasks` uses action buttons beginning with `toggle/` and a visible prefix of ✓, ○ or ! followed by a space and the task text.
- `chat` uses a main row of channel buttons, a heading with the active channel and newest-first message articles with a small author line and paragraph. The host sends create and send actions with name and text fields respectively.
- `calendar` uses a localized month and year heading and articles starting with a strong ISO date followed by entry paragraphs. Handle previous, next and refresh actions.

UI payloads are limited to 12,000 nodes, 30 levels below the root and two million characters. The host ignores arbitrary HTML attributes, styles and script handlers.
