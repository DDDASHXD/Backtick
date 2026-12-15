# Backtick plugin SDK

Build small workspace apps and declarative themes. Version 0.1 targets API 1 in the Backtick plugin platform branch.

Install the SDK from a local npm pack tarball until it is published. Copy the example directory to a new project, install the tarball there, then run npx backtick-plugin. Review plugin.zip in Admin → Plugins. Publish the same file as a GitHub release asset for Git installs.

## Contracts

- The manifest schema is exported under the manifest subpath. Commands insert literal text and can provide a primary + shift + letter shortcut. Syntax rules match line prefixes. Theme values use six-digit hex colors. See the Nord and Todos repositories for examples.
- A view contributes main.ts, bundled as a web worker. definePlugin receives an initial open event and each button or form action. Use app.render with an element tree. Forms send a map of string values. No DOM access is required.
- Use app.db.collection(name) for declared collections. find returns the latest 100 matching rows. insert, update and delete operate on scalar fields. Use lowercase field names with digits or hyphens. The host sets author and workspace. Storage requires the storage grant.
- app.editor.read and edit require editor.read and editor.write respectively. Submit offsets against the exact base string you read. Refresh on conflicts. app.notes returns authorized workspace note titles and dates with notes.read.
- app.files.list and save use base64 content with the files permission and a declared extension. app.settings reads the current user's preference string.
- A jobs contribution requires automation and a background.js file containing a single synchronous function expression matching the Job type. With network permission the host performs a GET to the declared endpoint, parses JSON and passes response to the function. Return records for declared collections. Use the job ID to identify a repeated delivery.
- Only package trusted sources. The packer runs esbuild locally. Never include secrets in packages.

Run npm ci and npm test to develop. npm pack builds JS and declarations. The project examples live at https://github.com/DDDASHXD under backtick-plugin-*.
