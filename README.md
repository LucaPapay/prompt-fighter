# Prompt Fighter

A two-player desktop game. Both players get the same task and three 60-second turns. The first to win two rounds wins the game.

## Play locally

Use Node.js 24 and pnpm 12.

```sh
pnpm install --frozen-lockfile
pnpm dev
```

Open the printed URL in two desktop tabs. Enter a player name in each tab and create a room in the first one. In the second tab, click **Beitreten** next to the open room or enter its six-character code. Click **Bereit** on both sides. Anyone in the lobby can click **Zuschauen** to watch a waiting or full room without a name. Viewers see both previews, chats after reveal and results, and can leave without interrupting play. For a faster local game, run `TURN_SECONDS=10 pnpm dev`.

- **Local demo** runs without credentials. All tasks use the same neutral click counter. Try “Dunkelmodus, große Schrift, Animation, Neustart” or switch the button color with “rot” or “grün”. The demo counts the four optional features. It breaks ties by lot.
- **Live agents** use the Vercel AI SDK. Set `OPENAI_API_KEY` in an untracked `.env.local` file and restart Vite. Both players start with `OPENAI_MODEL` (default `gpt-6-luna`). Power-up selects `OPENAI_POWER_MODEL` (default `gpt-6.1-terra`) for one turn and can cost more per token. The Game Master uses the base model for up to two extra generations per round, plus one possible retry per request. The judge uses the same model unless you set `OPENAI_JUDGE_MODEL`. This sends prompts and generated documents to OpenAI and can incur charges. Use a trusted local environment. The demo has no accounts or spending limits.

## Invitations, reconnect and history

- **Einladungslink kopieren** shares a prefilled room code. The recipient enters a name and joins the free seat. **Zuschauerlink kopieren** opens spectator mode directly, even in a full room. Neither link contains credentials.
- Reloading the same tab rejoins automatically. Each player’s seat stays reserved for 90 seconds after a disconnect. The clock keeps running and missed turns still count. **Verlassen** ends the room immediately for players and only exits the view for spectators.
- **Spielverlauf** opens completed matches played in this browser profile on this origin. Select a match, round and turn to compare the revealed prompts and the last working builds at that point. Replays use saved HTML without model calls. Anyone sharing the profile can view its matches. Clearing site data loses access.

## How a turn works

While a player types, the opponent sees blurred placeholder text that grows, shrinks and changes with edits. The browser generates the placeholder from the character count alone. Removing the blur only reveals the placeholder. Spectators receive no typing updates. Spion still reveals the actual text for that turn.

After turns one and two, a Game Master inspects both anonymous working builds, the task and the earlier request. It gives both players one new, cumulative requirement, voiced as a demanding customer. Neither the wheel nor the next timer starts until this is ready. A duplicate or failed request gets one retry, then the server picks a local alternative. In the offline demo, requests use the counter's built-in features.

Each player can submit once. Except for Spion, prompts stay hidden until each player has submitted or reached their own deadline. It then runs the submitted requests in parallel. Players and the judge see the challenge. Builders receive only their own prompt history, previous working HTML and generic technical instructions. Players must describe what to build. A missed submission skips generation. Both agents share a 45-second clock and each gets up to 6,000 output tokens, including one possible retry. GPT-6 builds use low reasoning effort. A permanent error or an interrupted generation with unknown remaining budget ends that attempt. A missed turn or failed generation keeps the last successful build. Both chats and both previews stay visible. The first build streams markup and styles. For later live builds, the model edits the last working body, CSS and JavaScript with targeted replacements. The old preview stays playable until validation succeeds. Changed documents reload once in their sandbox, so runtime state may reset. Scripts run only in completed previews.

Once both agents finish turn three, players and spectators get at least 30 seconds to try the final builds before the verdict appears. The judge compares the task and two anonymous final documents during that time. The playtest is skipped if neither player has a build. A build fulfilling the original brief and both additions beats an incomplete one. Otherwise, the most original working interpretation of the Game Master’s requests wins. Execution breaks an originality tie. If judging fails after a retry, both builds and the score stay in place. The server retries after 15 seconds, doubling the delay up to five minutes while the room remains open. The sole submitted build wins by default. If both builds are empty, a coin flip decides the round. The next round starts 30 seconds after the verdict or as soon as both players click **Bereit**. A rematch still requires both players to opt in. Each room draws randomly from 15 challenges without replacement across rounds and rematches. After all 15, the pool refills. A match always uses distinct challenges. Each round starts with fresh chats.

After the match, the final builds are playable side by side for each round. A 2–0 match shows four slots and a 2–1 match shows six. Expand a round for more space or switch back to the last round’s chats.

## Turn wheel and items

The whole room spins before every turn, including the first turn of every round. The server draws a challenge 90% of the time and a mine 10% of the time. Each rule within its group is equally likely. Each draw applies to that turn only. Its clock starts after the three-second spin and a 1.5-second result display.

- **Challenge** — the shortest prompt, the closest to 20 words, the first valid submission or the only prompt without E/e wins, depending on the sector. The server compares original submissions before sabotage and awards one random item per win at reveal. Empty submissions and ties earn nothing. This does not affect the jury’s verdict.
- **Mine** — one randomly selected player gets half the normal starting time or a 100-character prompt limit for this turn. Mines expire at the end of the turn and never award items.

Inventories are visible to everyone and carry over across rounds and rematches in the same room. Players can use several saved items during one prompt window. Both submissions still trigger immediate reveal.

- **Spion** shows the opponent’s current prompt live for this turn. Unsubmitted text is never stored or sent to viewers.
- **Sabotage** appends up to ten words (200 characters) at reveal. It can be armed before or after the opponent submits. A missed turn stays empty.
- **Zeitdruck** sets the opponent’s running clock to exactly 20 seconds, even if less time remains.
- **Zeitpolster** adds 60 seconds to your own running clock.
- **Zurückspulen** makes the opponent’s third build start from the first version if both previous builds succeeded. The second version remains in the chat history.
- **Power-up** switches to the larger model for the next turn, even across rounds. The same time and token limits apply. In the local demo there is no model to upgrade.

## Development

- Vite serves the React and shadcn/ui client (`client/`, `@/` alias) and attaches the WebSocket game API at `/ws`. See `shared/messages.ts` for the protocol. No separate HTTP gameplay API is needed.
- The server creates and migrates a SQLite database at `~/.prompt-fighter/prompt-fighter.sqlite` on startup. It stores rooms, players, inventories, item uses, wheel outcomes, prizes, games, scores, rounds, turns, Game Master requirements, submitted prompts (including unrevealed ones), replies, completed HTML and verdicts. Drafts stay in memory. Keep the database private. The server seeds tasks from `server/rounds/tasks.ts` and retains each round’s original wording.
- Active rooms, seat tokens and timers live in memory. Restarting the server ends active games. Finished games remain available through a separate browser key whose hash is stored with each player. Games saved before browser keys were introduced have no associated profile.
- `pnpm server` runs the WebSocket server alone on `ws://127.0.0.1:3001/ws` using shell environment variables. It is independent of the Vite session.
- `pnpm test` runs offline model and AI SDK tests. `pnpm build` type-checks both sides and bundles the client. `pnpm exec vite preview` serves the build with the same game API.
