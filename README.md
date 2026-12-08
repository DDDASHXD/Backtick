# WhackMD

Self-hosted markdown workspaces: nested folders, a split markdown editor with synchronized scrolling, sharing, publishing, and an admin account. The stack is Next.js, shadcn/ui, Tailwind, MongoDB, and Hugeicons.

## Develop

```bash
cp .env.example .env
npm install
npm run dev
```

MongoDB has to be running at `MONGODB_URI`. The first visit asks for an admin user. Later accounts are created by an admin or by invite, unless an admin enables **Registration allowed** in Admin → Settings. When enabled, the sign-in page links to public registration.

Docker, with the database included:

```bash
docker compose -f docker-compose.dev.yml up --build
```

Production:

```bash
docker compose up --build
```

Set `SESSION_SECRET` and `APP_URL` in the environment. Details, routes, and the data model are in [API.md](API.md). Commands and shortcuts are in [actions.md](actions.md).
