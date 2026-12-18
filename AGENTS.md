# Prompt Fighter

- Target desktop browsers only. Skip mobile layouts, mobile breakpoints and mobile testing unless explicitly requested.
- The client is React (Vite) with shadcn/ui. Add components with `pnpm dlx shadcn@latest add <name>`.
- Use CritUI (`@critui/<name>`, see https://critui.com/docs) for game UI such as HUD, scoreboards, player cards and banners. Use AI Elements (`@ai-elements/<name>`, shadcn-based) for chat, streaming, reasoning traces, prompt input and previews, styled to match.
- The shadcn CLI writes AI Elements to a root `components/ai-elements/`. Move new files to `client/components/ai-elements/`.
- Previews render untrusted model output. Keep iframes at `sandbox="allow-scripts"` and never add `allow-same-origin`.
- Keep the interface unstyled during iteration. Use components with their default appearance. Limit extra classes to layout and sizing. Defer custom themes, decorative styling and bespoke controls until explicitly requested.
- Keep both chats and both current output previews visible together in the arena.
- Use the Vercel AI SDK for player chats and judging.
