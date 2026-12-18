import { mkdirSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import type { GameSummary, ReplayTurn } from "../../shared/replay.ts";
import type { Game, Room, Side } from "../../shared/game.ts";
import { tasksById } from "../rounds/tasks.ts";
import { migrate, transaction } from "./schema.ts";

export interface RoomStore {
  readonly id: number;
  readonly historyHashes: Partial<Record<Side, string>>;
  save(room: Room): void;
  close(): void;
}

export function openStore(path = join(homedir(), ".prompt-fighter", "prompt-fighter.sqlite")) {
  if (path !== ":memory:") mkdirSync(dirname(path), { recursive: true, mode: 0o700 });
  const db = new DatabaseSync(path, { timeout: 2000 });
  try {
    migrate(db);
  } catch (error) {
    db.close();
    throw error;
  }

  const createRoom = db.prepare("INSERT INTO rooms (code, created_at) VALUES (?, ?)");
  const closeRoom = db.prepare("UPDATE rooms SET closed_at = ? WHERE id = ? AND closed_at IS NULL");
  const savePlayer = db.prepare(`
    INSERT INTO players (room_id, side, name, ready, inventory, power_up_pending, history_hash) VALUES (?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT (room_id, side) DO UPDATE SET ready = excluded.ready, inventory = excluded.inventory,
      power_up_pending = excluded.power_up_pending, history_hash = excluded.history_hash
  `);
  const saveGame = db.prepare(`
    INSERT INTO games (id, room_id, score_a, score_b, current_round, status, started_at) VALUES (?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT (id) DO UPDATE SET score_a = excluded.score_a, score_b = excluded.score_b,
      current_round = excluded.current_round, status = excluded.status
    RETURNING id
  `);
  const saveRound = db.prepare(`
    INSERT INTO rounds (game_id, round_number, task_id, task_title, task_description)
    VALUES (?, ?, ?, ?, ?)
    ON CONFLICT (game_id, round_number) DO NOTHING
  `);
  const saveTurn = db.prepare(`
    INSERT INTO turns (game_id, round_number, turn_number, deadline, revealed, item_uses, reward, wheel, extra_requirement)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT (game_id, round_number, turn_number) DO UPDATE SET
      deadline = excluded.deadline, revealed = excluded.revealed, item_uses = excluded.item_uses, reward = excluded.reward
  `);
  const saveEntry = db.prepare(`
    INSERT INTO entries (game_id, round_number, turn_number, side, prompt, agent_reply, html, powered_up)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT (game_id, round_number, turn_number, side) DO UPDATE SET
      prompt = excluded.prompt, agent_reply = excluded.agent_reply, html = excluded.html, powered_up = excluded.powered_up
    WHERE entries.agent_reply IS NULL
  `);
  const saveVerdict = db.prepare(`
    INSERT INTO verdicts (game_id, round_number, winner_side, reason, feedback) VALUES (?, ?, ?, ?, ?)
    ON CONFLICT (game_id, round_number) DO NOTHING
  `);

  function persist(state: Room, roomId: number, historyHashes: RoomStore["historyHashes"], previous?: { game: Game; id: number }) {
    for (const player of state.players) {
      if (player) savePlayer.run(roomId, player.side, player.name, Number(player.ready), JSON.stringify(player.inventory),
        Number(!!player.powerUpPending), historyHashes[player.side] ?? null);
    }

    const game = state.game;
    if (!game) return;
    const previousId = previous?.game === game ? previous.id : null;
    const id = Number(saveGame.get(previousId, roomId, game.scoreA, game.scoreB, game.currentRoundNumber, game.status, Date.now())!.id);

    // A game is bounded to three rounds of three turns. Only finalized HTML is part of state.
    for (const round of game.rounds) {
      const task = tasksById.get(round.taskId)!;
      saveRound.run(id, round.number, task.id, task.title, task.description);
      for (const turn of round.turns) {
        saveTurn.run(id, round.number, turn.number, turn.deadline, Number(turn.revealed), JSON.stringify(turn.uses),
          turn.reward ? JSON.stringify(turn.reward) : null, turn.wheel ? JSON.stringify(turn.wheel) : null, turn.constraint ?? null);
        for (const entry of Object.values(turn.entries)) {
          saveEntry.run(id, round.number, turn.number, entry.side,
            entry.prompt ?? null, entry.agentReply ?? null, entry.html ?? null, Number(!!entry.poweredUp));
        }
      }
      if (round.verdict) {
        const { winnerSide, reason, appFeedback, promptFeedback } = round.verdict;
        saveVerdict.run(id, round.number, winnerSide, reason, JSON.stringify({ appFeedback, promptFeedback }));
      }
    }
    return { game, id };
  }

  function startRoom(room: Room): RoomStore {
    // Room codes can be reused. A rematch replaces the Game object within the same room.
    const historyHashes: RoomStore["historyHashes"] = {};
    const initial = transaction(db, () => {
      const roomId = Number(createRoom.run(room.code, Date.now()).lastInsertRowid);
      return { roomId, current: persist(room, roomId, historyHashes) };
    });
    const { roomId } = initial;
    let { current } = initial;
    return {
      id: roomId, historyHashes,
      save(state) {
        current = transaction(db, () => persist(state, roomId, historyHashes, current));
      },
      close() {
        closeRoom.run(Date.now(), roomId);
      },
    };
  }

  // Server-only history includes prompts which may not have been revealed yet.
  function history(roomId: number) {
    return db.prepare(`
      SELECT r.code, r.closed_at, g.id AS game_id, g.score_a, g.score_b, g.current_round, g.status,
        a.round_number, a.task_id, a.task_title, a.task_description, t.turn_number, t.deadline, t.revealed, t.reward, t.extra_requirement,
        -- Earlier matches used a single spin for the whole round.
        COALESCE(t.wheel, a.wheel) AS wheel,
        e.side, p.name, p.ready, p.inventory, p.power_up_pending, t.item_uses, e.powered_up, e.prompt, e.agent_reply, e.html, v.winner_side, v.reason
      FROM rooms r JOIN games g ON g.room_id = r.id
      JOIN rounds a ON a.game_id = g.id
      JOIN turns t USING (game_id, round_number)
      JOIN entries e USING (game_id, round_number, turn_number)
      JOIN players p ON p.room_id = r.id AND p.side = e.side
      LEFT JOIN verdicts v USING (game_id, round_number)
      WHERE r.id = ? ORDER BY g.id, a.round_number, t.turn_number, e.side
    `).all(roomId);
  }

  // A room code can be shared or reused. Only a participant's browser key unlocks finished games.
  const accessible = `g.status = 'finished' AND g.room_id IN (
    SELECT room_id FROM players WHERE history_hash = ?
  )`;
  const listGames = db.prepare(`
    SELECT g.id, g.started_at AS startedAt, a.name AS nameA, b.name AS nameB, g.score_a AS scoreA, g.score_b AS scoreB
    FROM games g
    JOIN players a ON a.room_id = g.room_id AND a.side = 'A'
    JOIN players b ON b.room_id = g.room_id AND b.side = 'B'
    WHERE ${accessible} ORDER BY g.id DESC
  `);
  const replayGame = db.prepare(`
    SELECT t.round_number AS round, t.turn_number AS turn, r.task_title AS title, r.task_description AS description, t.extra_requirement AS requirement,
      v.winner_side AS winner, v.reason, v.feedback, a.prompt AS promptA, b.prompt AS promptB, a.html AS htmlA, b.html AS htmlB
    FROM games g JOIN rounds r ON r.game_id = g.id
    JOIN turns t USING (game_id, round_number)
    JOIN verdicts v USING (game_id, round_number)
    JOIN entries a USING (game_id, round_number, turn_number)
    JOIN entries b USING (game_id, round_number, turn_number)
    WHERE ${accessible} AND g.id = ? AND t.revealed = 1 AND a.side = 'A' AND b.side = 'B'
    ORDER BY t.round_number, t.turn_number
  `);

  function finishedGames(hash: string) {
    return listGames.all(hash) as GameSummary[];
  }

  function replay(hash: string, gameId: number) {
    const rows = replayGame.all(hash, gameId) as (Omit<ReplayTurn, "appFeedback" | "promptFeedback"> & { feedback: string | null })[];
    return rows.map(({ feedback, ...turn }): ReplayTurn => {
      if (feedback !== null) return { ...turn, ...JSON.parse(feedback) };
      // Older matches stored both prompt comments at the end of the winning reason.
      const legacy = /^(.*?) Prompts A: (.+) Prompts B: (.+)$/s.exec(turn.reason);
      return legacy ? { ...turn, reason: legacy[1], promptFeedback: { A: legacy[2], B: legacy[3] } } : turn;
    });
  }

  return { startRoom, history, finishedGames, replay, close: () => db.close() };
}
