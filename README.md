# Prompt Fighter

A two-player desktop game. Both players get the same task and three 60-second turns. The first to win two rounds wins the game.

## Play locally

Use Node.js 24 and pnpm 12.

```sh
pnpm install --frozen-lockfile
pnpm dev
```

Open the printed URL in two desktop tabs. Create a room, join it from the second tab with the six-character code and click **Bereit** on both sides. For a faster local game, run `TURN_SECONDS=10 pnpm dev`.

- **Local demo** runs without credentials. Each task has a small interactive example. Try “Dunkelmodus, große Schrift, Animation, Neustart” or switch the button color with “rot” or “grün”. The demo counts the four optional features. It breaks ties by lot.
- **Live agents** use the Vercel AI SDK. Set `OPENAI_API_KEY` in an untracked `.env.local` file and restart Vite. Optionally set `OPENAI_MODEL` (default `gpt-4.1-mini`). This sends prompts and generated documents to OpenAI and can incur charges. Use a trusted local environment. The demo has no accounts or spending limits.

## How a turn works

Each player can submit once. The server hides prompts until the shared deadline, then runs the submitted requests in parallel. Each agent sees only its own round history. A missed submission keeps the last build. Both chats and both previews stay visible. Drafts show markup and styles as they arrive. Scripts run only in the completed sandboxed previews.

After turn three, the judge compares the task and two anonymous final documents. The sole submitted build wins by default. If both builds are empty, a coin flip decides the round. Both players confirm the next round or rematch. Each round starts with a different task and fresh chats.

## Development

- Vite serves the React and shadcn/ui client (`client/`, `@/` alias) and attaches the WebSocket game API at `/ws`. See `shared/messages.ts` for the protocol. No separate HTTP gameplay API is needed.
- The server keeps rooms, scores and chats in memory. Leaving, reloading or disconnecting closes the room for both players. The task catalog lives in `server/rounds/tasks.ts`.
- `pnpm server` runs the WebSocket server alone on `ws://127.0.0.1:3001/ws` using shell environment variables. It is independent of the Vite session.
- `pnpm test` runs offline model and AI SDK tests. `pnpm build` type-checks both sides and bundles the client. `pnpm exec vite preview` serves the build with the same game API.
