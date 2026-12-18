# Prompt Fighter

- Target desktop browsers only. Skip mobile layouts, mobile breakpoints and mobile testing unless explicitly requested.
- The client is React (Vite) with shadcn/ui. Add components with `pnpm dlx shadcn@latest add <name>`.
- Use CritUI (`@critui/<name>`, see https://critui.com/docs) for game UI such as HUD, scoreboards, player cards and banners. Use plain shadcn/ui for AI elements such as streaming output and chat, styled to match.
- Keep the interface unstyled during iteration. Use components with their default appearance. Limit extra classes to layout and sizing. Defer custom themes, decorative styling and bespoke controls until explicitly requested.
- Keep both chats and both current output previews visible together in the arena.
- Use the Vercel AI SDK for player chats and judging.
