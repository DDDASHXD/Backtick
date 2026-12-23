# Monorepo migration

Backtick now lives in a pnpm + Turborepo workspace.

## Layout

- `apps/web` — the Next.js app, previously the repository root
- `apps/docs` — Fumadocs site, intended for `docs.backticknotes.com`
- `packages/ui` — shared presentation
- `packages/shared` — portable types, manifest schema, and `cn`
- `packages/plugin-sdk` — `@backticknotes/plugin-sdk`
- `packages/config` — shared TypeScript and ESLint config

## Local requirements

- Node 22.15 or newer
- pnpm 10.23.0

```bash
pnpm install
pnpm dev
pnpm dev:docs
```

## Paths that stayed at the repository root

- `.env`
- `data/mongodb`
- `data/plugins`
- `uploads`
- `docs/` for the banner and repository notes

The web app resolves those paths from the monorepo root, not from `apps/web`.

## Plugin SDK

SDK history was imported from `https://github.com/DDDASHXD/backtick-plugin-sdk` at `v1.5.0`, then overlaid with local uncommitted SDK work. The old SDK GitHub repository was not deleted. The public package name, `backtick-plugin` binary, and export map are unchanged.

## Docs

`apps/docs` builds without MongoDB, auth, or the Backtick process. Deploy config is prepared only. This migration does not publish the docs site.

## Remaining issues

`pnpm lint` currently fails in `@backtick/web` on pre-existing `eslint-config-next` findings in the moved app sources, including `react-hooks/set-state-in-effect`, React Compiler memoization skips, and a few existing `any` / `module` assignments. Those findings were already present with the original root ESLint config. They were left unchanged to avoid an unrelated cleanup.

The Next.js production build still prints `Yjs was already imported` while collecting page data. `pnpm why yjs` shows a single `yjs@13.6.33` install. React and React DOM resolve to `19.3.1`.

## Remaining manual steps

- Install Node 22 locally if the default `node` is still 20
- Use pnpm instead of npm
- Keep `.env`, `data/`, and `uploads/` at the repository root
- Do not delete the old SDK GitHub repo as part of this change
