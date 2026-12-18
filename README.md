# Prompt Fighter

A desktop game for two players in Duell or 3–10 players in Battle Royale. Each round gives everyone the same new task and 60 seconds for one prompt. Duell is first to three wins. Battle Royale adds up points over five rounds.

## Play locally

Use Node.js 24 and pnpm 12.

```sh
pnpm install --frozen-lockfile
pnpm dev
```

Open the printed URL in two desktop tabs. Enter a player name in each tab and create a room in the first one. In the second tab, click **Beitreten** next to the open room or enter its six-character code. Click **Bereit** on both sides. Anyone in the lobby can click **Zuschauen** to watch a waiting or full room without a name. Viewers see both previews, chats after reveal and results, and can leave without interrupting play. For a faster local game, run `TURN_SECONDS=10 pnpm dev`.

- **Local demo** runs without credentials. All tasks use the same neutral click counter. Try “Dunkelmodus, große Schrift, Animation, Neustart” or switch the button color with “rot” or “grün”. The demo counts the four optional features. It breaks ties by lot.
- **Live agents** use the Vercel AI SDK. Set `OPENAI_API_KEY` in an untracked `.env.local` file and restart Vite. Both players start with `OPENAI_MODEL` (default `gpt-6-luna`). Power-up selects `OPENAI_POWER_MODEL` (default `gpt-6.1-terra`) for one round and can cost more per token. The judge uses `gpt-6.2-sol` by default (override with `OPENAI_JUDGE_MODEL`). This sends prompts, generated documents and two screenshots to OpenAI and can incur charges. Use a trusted local environment. The demo has no accounts or spending limits.

## Battle Royale

Select **Battle Royale** before creating a room. Guests join by code, invitation or lobby. Once all guests are ready, the host can start with 3–10 players. The roster then locks. Each player gets one private prompt per round. Builds run in parallel with the duel's model and budgets, so a full round can start 10 builder jobs. Before each round the wheel draws a different points challenge. The 60-second timer starts after the spin. There are no items or AI judge in this mode.

Everyone gets an independent playable copy of the same anonymous build for 15 seconds at a time. Players can star favorites privately and skip when everyone is ready. After the showcase, all playable builds appear on interactive cards. Expand any card, then choose distinct favorites and submit within 20 seconds. Self-votes are blocked. Three players get one vote each, four or five get two, and six to ten get three. Fewer playable builds can reduce that limit.

Each vote adds one point. Blitzrunde, Kurz & knapp and Punktlandung give +2 for first submission, shortest prompt or closest to 20 words respectively. Earlier submissions break ties. Schlusslicht deducts 2 for the last submission. Verbotener Buchstabe deducts 1 for any E/e. Einzigartig deducts 1 for sharing any word with anyone else. Gleichgesinnt gives +1 for using a word shared by the most players (at least two). Both word challenges ignore case and punctuation, count each word once per player and apply at most once per prompt. Only valid submissions participate.

The reveal shows votes, the challenge adjustment, running totals and the leading prompts. The next round starts after 30 seconds or once everyone is ready. The highest total after five rounds wins. A tie for first triggers a 10-second single-vote runoff with the leaders’ latest playable builds. Runoff votes only break the tie. A repeated tie is decided by lot. Players need a playable build in at least one round to win.

Spectators can watch the presentation and results. Disconnected seats have a 90-second grace period. Play can continue with at least three remaining players. Battle Royale rooms are in memory for the session. SQLite replays and the following duel rules apply to Duell.

## Invitations, reconnect and history

- **Einladungslink kopieren** shares a prefilled room code. The recipient enters a name and joins the free seat. **Zuschauerlink kopieren** opens spectator mode directly, even in a full room. Neither link contains credentials.
- Reloading the same tab rejoins automatically. Each player’s seat stays reserved for 90 seconds after a disconnect. The clock keeps running and missed turns still count. **Verlassen** ends the room immediately for players and only exits the view for spectators.
- **Spielverlauf** opens completed matches played in this browser profile on this origin. Select a match and round to compare prompts and builds. Older matches also provide a turn selector. Replays use saved HTML without model calls. Anyone sharing the profile can view its matches. Clearing site data loses access.

## How a round works

While a player types, the opponent sees blurred placeholder text that grows, shrinks and changes with edits. The browser generates the placeholder from the character count alone. Removing the blur only reveals the placeholder. Spectators receive no typing updates. Spion still reveals the actual text for that round.

Each player can submit once. Except for Spion, prompts stay hidden until each player has submitted or reached their own deadline. It then runs the submitted requests in parallel. Players and the judge see the round task. Only players and spectators see the wheel challenge. Builders receive only their own submitted prompt (including any sabotage) and generic technical instructions. Players must describe what to build. A missed submission skips generation. Each agent has a 45-second deadline and up to 6,000 output tokens including one possible retry. GPT-6 builds use low reasoning effort. Both chats and previews stay visible. HTML and CSS stream as script-free drafts alongside live progress. Scripts run only in completed previews.

Once both agents finish the round, players and spectators get up to 30 seconds to try the final builds before the verdict appears. The judge compares the task, anonymous final documents, original prompts before sabotage and one screenshot per side. Install Google Chrome on the server for screenshots. Playwright Core opens two isolated offline contexts with sandboxed frames at 900 × 540 and captures each after 1.2 seconds. If rendering fails, both entries are judged without images. Screenshots are held in memory for retries. The playtest is skipped if neither player has a build. A build fulfilling the original brief beats an incomplete one. Otherwise prompt quality and originality each get a vote. Execution breaks ties. Both players get separate feedback on their final apps and their prompts, also available in the replay. If judging fails after a retry, both builds and the score stay in place. The server retries after 15 seconds, doubling the delay up to five minutes while the room remains open. The sole submitted build wins by default. If both builds are empty, a coin flip decides the round. The next round starts 30 seconds after the verdict or as soon as both players click **Bereit**. A rematch still requires both players to opt in. Each room draws randomly from 15 challenges without replacement across rounds and rematches. After all 15, the pool refills. A match always uses distinct challenges. Each round starts with fresh chats.

After the match, the final builds are playable side by side for each round. A 2–0 match shows four slots and a 2–1 match shows six. Expand a round for more space or switch back to the last round’s chats.

## Round wheel and items

Both players receive one random item at the start of each match, including rematches. The wheel draws one shared challenge or effect before each round. The clock starts after the three-second spin and a 1.5-second result display.

The wheel draws without replacement throughout a match. Challenges include word chains, alliteration, hidden initials, emoji sandwiches, prompt length and submission speed. The composer shows the current result for text-based rules. For competitive challenges the server compares original submissions before sabotage and awards one random item at reveal. The first valid submission breaks a tie. If both players miss the deadline, nobody gets an item. The wheel result does not affect the jury’s verdict.

Purple lightning tiles apply to both players for that round. They have no winner and award no item. Tabu blocks three task-specific terms in submissions. Gedächtnisverlust blurs the draft after five seconds of writing. Kein Zurück only allows appending. Betrunken swaps three pairs of keys. The latter three effects run in the desktop composer.

Inventories are visible to everyone and carry over across rounds and rematches in the same room. Players can use several saved items during one prompt window. Both submissions still trigger immediate reveal.

- **Spion** shows the opponent’s current prompt live for this round. Unsubmitted text is never stored or sent to viewers.
- **Sabotage** appends up to ten words (200 characters) at reveal. It can be armed before or after the opponent submits. A missed turn stays empty.
- **Zeitdruck** sets the opponent’s running clock to exactly 20 seconds, even if less time remains.
- **Zeitpolster** adds 60 seconds to your own running clock.
- **Power-up** switches to the larger model for the next round. The same time and token limits apply. In the local demo there is no model to upgrade.

## Development

- Vite serves the React and shadcn/ui client (`client/`, `@/` alias) and attaches the WebSocket game API at `/ws`. See `shared/messages.ts` for the protocol. No separate HTTP gameplay API is needed.
- The server creates and migrates a SQLite database at `~/.prompt-fighter/prompt-fighter.sqlite` on startup. It stores rooms, players, inventories, item uses, wheel outcomes, prizes, games, scores, rounds, turns, submitted prompts (including unrevealed ones), replies, completed HTML and verdicts. Drafts stay in memory. Keep the database private. The server seeds tasks from `server/rounds/tasks.ts` and retains each round’s original wording.
- Active rooms, seat tokens and timers live in memory. Restarting the server ends active games. Finished games remain available through a separate browser key whose hash is stored with each player. Games saved before browser keys were introduced have no associated profile.
- `pnpm server` runs the WebSocket server alone on `ws://127.0.0.1:3001/ws` using shell environment variables. It is independent of the Vite session.
- `pnpm test` runs offline model and AI SDK tests. `pnpm build` type-checks both sides and bundles the client. `pnpm exec vite preview` serves the build with the same game API.
