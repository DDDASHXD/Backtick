# Backtick Docs

This app is the Backtick documentation site. It runs without MongoDB, authentication, or the Backtick process.

## Local

Use Node 22.15 or newer and pnpm.

```bash
pnpm install
pnpm dev:docs
```

The site listens on [http://localhost:3002](http://localhost:3002).

## Production target

The intended public host is `docs.backticknotes.com`. This repository prepares the docs image and deploy config only. It does not deploy the site.

Build:

```bash
pnpm build:docs
```

Docker:

```bash
docker build -f Dockerfile.docs -t backtick-docs .
```
