# Backtick plugins

Use Admin → Plugins to review a prebuilt ZIP, a public GitHub repository with a latest release asset named plugin.zip, or a public HTTPS release ZIP. No repository build scripts run on the instance. Review the publisher, origin, hash and permissions. Enable the package, then use Plugins in the workspace sidebar or the command palette to approve that exact version for the workspace. Users can select a theme and set their own plugin preferences. Open a saved note before using editor commands.

## Offline and community deployments

The store starts disconnected. Configure PLUGIN_REGISTRY and PLUGIN_REGISTRY_KEY (base64 Ed25519 SPKI) or enter an HTTPS registry and its independently verified public key in Settings. Explicitly connect in Admin → Plugins. Browse and check for updates manually. Disconnect to stop store access. PLUGIN_OFFLINE=true overrides registry consent. This flag does not block explicit Git installation or an authorized integration. Private network registry access requires the operator-configured exact URL. Use HTTPS for production.

Use Docker Compose with a fresh SESSION_SECRET and MongoDB password. The app persists packages in /data/plugins. A runner on an internal Docker network uses a new QuickJS runtime per request. It receives the function and input, with no shared environment or database mount. Only the app can read credentials. Preserve SESSION_SECRET across upgrades as it protects integration tokens.

## Authoring

See [the SDK](https://github.com/DDDASHXD/backtick-plugin-sdk) for packaging and examples. The contract is in lib/plugins/manifest.ts. ZIPs have a 2 MiB limit, including expanded files. Include manifest.json at root and only the declared main.js and background.js entry points, README.md and LICENSE. The host checks strict manifests, versioned workspace grants and current memberships. It also checks note permissions for editor calls. Browser code runs in a worker inside a sandboxed frame with a restricted tree of UI elements. Prefix rules decorate editor lines. Original Markdown and public readers remain independent of plugin code.

Files are workspace plugin attachments, up to 1 MiB per file. Download originals from the workspace plugin settings before removing an editor. The first protocol supports a flat set of scalar fields, exact matches and the latest 100 records. User posts are visible within the workspace. Only the author may edit or remove their posts. Personal job results are private to the connecting user. Workspace jobs use separate credentials managed by workspace owners and administrators.

A background entry is a synchronous function expression. It receives a job ID, event name and optional JSON from one approved HTTPS GET endpoint. It returns up to 25 records to insert in declared collections. Never include a secret in the manifest URL. A local fixture may use the exact PLUGIN_ALLOWED_ENDPOINT supplied to the app container. Use an optional bearer token in the connection form. Jobs have a 300 ms execution budget and three attempts. A leased job becomes eligible again after 60 seconds. Writes use stable IDs. Event dispatch is best effort before queue insertion. External requests can repeat after failures. Avoid non-idempotent endpoints.

## Recovery

- Use BACKTICK_SAFE_MODE=true and recreate app containers to start with community code disabled. Inspect plugin activity in Admin. Stop a job or disable a plugin to prevent further authorized operations. An in-flight external request may have already reached the remote service.
- Back up MongoDB, the plugins and uploads volumes and the deployment secrets together while writers are stopped. Restore the matching set and start in safe mode first. Keep a test restore before deploying incompatible releases.
- Updates install disabled. Reapprove the new version per workspace and reconnect automations. Rollback restores the previous package only. Version 1 creates indexes and never runs developer database migration scripts. Authors must preserve data compatibility. Uninstall can retain data or erase it. Removing a workspace cleans up its plugin data.
- Treat plugins as third-party code. Signatures verify origin, not quality. Review before enabling, especially for sensitive data. Sandbox limits do not guarantee availability under malicious resource use.

## Checks

Run npm run test:workspace, npm run typecheck and npm run build. The optional tests/plugin-host.integration.test.ts uses an isolated empty MongoDB database named bt_plugin_test, a disposable PLUGIN_DIR and a local PLUGIN_RUNNER URL. Run with node --import tsx --test tests/plugin-host.integration.test.ts. Never supply production database credentials.
