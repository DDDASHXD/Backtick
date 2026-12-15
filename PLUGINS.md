# Backtick plugins

Use Admin settings → Plugin store to review a prebuilt ZIP, a public GitHub repository with a latest release asset named plugin.zip, or a public HTTPS release ZIP. No repository build scripts run on the instance. Review the publisher, origin, hash and permissions. Enable the package, then use Settings → Plugins or the Workspace plugins command to approve that exact version for the workspace. Users can select a theme and set their own plugin preferences. Enabled plugins get individual entries under Plugin settings. Open workspace views such as Chat and Calendar under Library. Switch to Kanban and Tasks beside Book and Slides in the note menu. When no note is open, a note view launched from the command palette lets you choose or create a note. Use the Edit, Split or Preview buttons to return. Editor commands appear in the command palette and the formatting menu for a saved note.

Built-in reminder cards are independent of Enhanced Todos. Turn on Admin settings → Experimentals → To-do cards for `/todo`, `- [{} ] Task`, assignees and scheduled notifications. The switch is off on fresh instances.

## Offline and community deployments

The store starts disconnected. Go to Admin settings → Plugin store → Settings and connect the [community catalog](https://github.com/DDDASHXD/backtick-plugin-registry) or a public GitHub fork. Set `PLUGIN_REGISTRY` to a GitHub repository URL to change the default. Older HTTP registry connections require fresh consent. Disconnect to stop catalog access. `PLUGIN_OFFLINE=true` overrides consent. Direct Git installs and authorized integrations have separate network paths.

Browsing and update checks read `plugins.json` from the default branch. Each listing links to its plugin repository. Review and installation fetch `plugin.zip` from the release tagged `v<version>` and verify the SHA-256 and manifest against the catalog. The catalog maintainers control those pins. Check repository ownership before connecting. Installed packages and workspace data stay on the instance. Propose additions or updates by pull request following the [catalog instructions](https://github.com/DDDASHXD/backtick-plugin-registry#submit-a-plugin-or-update).

Use Docker Compose with a fresh SESSION_SECRET and MongoDB password. The app persists packages in /data/plugins. A runner on an internal Docker network uses a new QuickJS runtime per request. It receives the function and input, with no shared environment or database mount. Only the app can read credentials. Preserve SESSION_SECRET across upgrades as it protects integration tokens.

## Authoring

Use `npm install -D @backticknotes/plugin-sdk` and `npx backtick-plugin`. See [the SDK](https://github.com/DDDASHXD/backtick-plugin-sdk) for packaging and examples. The contract is API 2 in lib/plugins/manifest.ts. ZIPs have a 2 MiB limit, including expanded files. Include manifest.json at the root and only the declared main.js, main.css, settings.js, settings.css and background.js entry points, plus README.md and LICENSE. The host checks strict manifests, versioned workspace grants and current memberships. It also checks note permissions for editor calls. Browser code runs inside a sandboxed frame. The optional presentation object can set the view title, scope (note or workspace) and icon. Without an explicit scope, editor permissions imply a note view. Workspace views receive no editor bridge. Prefix rules decorate editor lines. Original Markdown and public readers remain independent of plugin code.

Files are workspace plugin attachments, up to 1 MiB per file. Download originals from the workspace plugin settings before removing an editor. The first protocol supports a flat set of scalar fields, exact matches and the latest 100 records. User posts are visible within the workspace. Only the author may edit or remove their posts. Personal job results are private to the connecting user. Workspace jobs use separate credentials managed by workspace owners and administrators.

A background entry is a synchronous function expression. It receives a job ID, event name and the optional JSON response from the declared GET action. It returns up to 25 records to insert in declared collections. Never include a secret in the manifest URL. A local fixture may use the exact PLUGIN_ALLOWED_ENDPOINT supplied to the app container. Credentials belong in an approved action, and tokens require HTTPS. Jobs have a 300 ms execution budget and three attempts. A leased job becomes eligible again after 60 seconds. Writes use stable IDs. Event dispatch is best effort before queue insertion. External requests can repeat after failures. Avoid non-idempotent endpoints.

## Recovery

- Use BACKTICK_SAFE_MODE=true and recreate app containers to start with community code disabled. Inspect plugin activity in Admin. Stop a job or disable a plugin to prevent further authorized operations. An in-flight external request may have already reached the remote service.
- Back up MongoDB, the plugins and uploads volumes and the deployment secrets together while writers are stopped. Restore the matching set and start in safe mode first. Keep a test restore before deploying incompatible releases.
- Updates install disabled. Reapprove the new version per workspace and reconnect automations. Rollback restores the previous package only. Version 1 creates indexes and never runs developer database migration scripts. Authors must preserve data compatibility. Uninstall can retain data or erase it. Removing a workspace cleans up its plugin data.
- Treat plugins as third-party code. Review before enabling, especially for sensitive data. Sandbox limits do not guarantee availability under malicious resource use.

## Checks

Run npm run test:workspace, npm run typecheck and npm run build. The optional tests/plugin-host.integration.test.ts uses an isolated empty MongoDB database named bt_plugin_test, a disposable PLUGIN_DIR and a local PLUGIN_RUNNER URL. Run with node --import tsx --test tests/plugin-host.integration.test.ts. Never supply production database credentials.
