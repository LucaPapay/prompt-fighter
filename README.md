# Prompt Fighter

Two-player prompt duel. This starter has a Vue client and an empty WebSocket server.

## Local setup

Use Node.js 24 and pnpm 12.

```sh
pnpm install --frozen-lockfile
pnpm dev
```

Open the URL Vite prints. To work on the server, run `pnpm server` in a second terminal. It listens on `ws://127.0.0.1:3001`.

`pnpm build` type-checks both sides and builds the client.

## Structure

- `client/` contains the lobby, arena, preview and results folders.
- `server/` contains the rooms, rounds, agents and jury folders.
- `shared/` is for message types used by both sides.
