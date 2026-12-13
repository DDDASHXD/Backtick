# Backtick ChatGPT plugin notes

Backtick is self-hosted, so each instance has its own MCP URL. ChatGPT connects with **Add custom MCP server**, not a single global App Store listing.

## Connect on phone or desktop

1. Open your Backtick instance over HTTPS and set `APP_URL` to that origin.
2. In ChatGPT: **Plugins → + → Add custom MCP server**.
3. Server URL: `https://<your-host>/api/mcp`
4. Authentication: **OAuth**
5. Create as a plugin, install it, start a new chat, type `@`, and pick Backtick.

You will be redirected to your Backtick sign-in and consent screen (`notes:read` / `notes:write`).

## After connecting

Optional packaging with `@plugin-creator` can wrap the resulting `plugin_asdk_app…` ID for skills/branding. The live data path is always your instance’s `/api/mcp` endpoint.
