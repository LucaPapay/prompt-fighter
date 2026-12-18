import type { DatabaseSync } from "node:sqlite";
import { tasksById } from "../rounds/tasks.ts";

export function transaction<T>(db: DatabaseSync, write: () => T): T {
  db.exec("BEGIN IMMEDIATE");
  try {
    const result = write();
    db.exec("COMMIT");
    return result;
  } catch (error) {
    if (db.isTransaction) db.exec("ROLLBACK");
    throw error;
  }
}

export function migrate(db: DatabaseSync) {
  transaction(db, () => {
    const version = db.prepare("PRAGMA user_version").get()!.user_version;
    if (typeof version !== "number" || version < 0 || version > 7) {
      throw new Error("Unsupported Prompt Fighter database version");
    }
    if (version === 0) db.exec(`
      CREATE TABLE tasks (
        id TEXT PRIMARY KEY,
        title TEXT NOT NULL,
        description TEXT NOT NULL
      ) STRICT;
      CREATE TABLE rooms (
        id INTEGER PRIMARY KEY,
        code TEXT NOT NULL,
        created_at INTEGER NOT NULL,
        closed_at INTEGER
      ) STRICT;
      CREATE TABLE players (
        room_id INTEGER NOT NULL REFERENCES rooms ON DELETE CASCADE,
        side TEXT NOT NULL CHECK (side IN ('A', 'B')),
        name TEXT NOT NULL,
        ready INTEGER NOT NULL,
        PRIMARY KEY (room_id, side)
      ) STRICT;
      CREATE TABLE games (
        id INTEGER PRIMARY KEY,
        room_id INTEGER NOT NULL REFERENCES rooms ON DELETE CASCADE,
        score_a INTEGER NOT NULL,
        score_b INTEGER NOT NULL,
        current_round INTEGER NOT NULL,
        status TEXT NOT NULL CHECK (status IN ('playing', 'between-rounds', 'finished'))
      ) STRICT;
      CREATE INDEX games_by_room ON games (room_id);
      CREATE TABLE rounds (
        game_id INTEGER NOT NULL REFERENCES games ON DELETE CASCADE,
        round_number INTEGER NOT NULL,
        task_id TEXT NOT NULL REFERENCES tasks,
        task_title TEXT NOT NULL,
        task_description TEXT NOT NULL,
        PRIMARY KEY (game_id, round_number),
        UNIQUE (game_id, task_id)
      ) STRICT;
      CREATE TABLE turns (
        game_id INTEGER NOT NULL,
        round_number INTEGER NOT NULL,
        turn_number INTEGER NOT NULL,
        deadline INTEGER NOT NULL,
        revealed INTEGER NOT NULL,
        PRIMARY KEY (game_id, round_number, turn_number),
        FOREIGN KEY (game_id, round_number) REFERENCES rounds ON DELETE CASCADE
      ) STRICT;
      CREATE TABLE entries (
        game_id INTEGER NOT NULL,
        round_number INTEGER NOT NULL,
        turn_number INTEGER NOT NULL,
        side TEXT NOT NULL CHECK (side IN ('A', 'B')),
        prompt TEXT,
        agent_reply TEXT,
        html TEXT,
        PRIMARY KEY (game_id, round_number, turn_number, side),
        FOREIGN KEY (game_id, round_number, turn_number) REFERENCES turns ON DELETE CASCADE
      ) STRICT;
      CREATE TABLE verdicts (
        game_id INTEGER NOT NULL,
        round_number INTEGER NOT NULL,
        winner_side TEXT NOT NULL CHECK (winner_side IN ('A', 'B')),
        reason TEXT NOT NULL,
        PRIMARY KEY (game_id, round_number),
        FOREIGN KEY (game_id, round_number) REFERENCES rounds ON DELETE CASCADE
      ) STRICT;
      PRAGMA user_version = 1;
    `);
    if (version < 2) db.exec(`
      ALTER TABLE players ADD COLUMN inventory TEXT NOT NULL DEFAULT '[]';
      ALTER TABLE players ADD COLUMN power_up_pending INTEGER NOT NULL DEFAULT 0;
      ALTER TABLE entries ADD COLUMN powered_up INTEGER NOT NULL DEFAULT 0;
      ALTER TABLE turns ADD COLUMN item_uses TEXT NOT NULL DEFAULT '[]';
      PRAGMA user_version = 2;
    `);
    if (version < 3) db.exec(`
      ALTER TABLE rounds ADD COLUMN wheel TEXT;
      ALTER TABLE turns ADD COLUMN reward TEXT;
      PRAGMA user_version = 3;
    `);
    if (version < 4) db.exec(`
      ALTER TABLE turns ADD COLUMN wheel TEXT;
      PRAGMA user_version = 4;
    `);

    if (version < 5) db.exec(`
      ALTER TABLE players ADD COLUMN history_hash TEXT;
      CREATE INDEX players_by_history ON players (history_hash, room_id);
      ALTER TABLE games ADD COLUMN started_at INTEGER;
      PRAGMA user_version = 5;
    `);

    if (version < 6) db.exec(`
      ALTER TABLE turns ADD COLUMN extra_requirement TEXT;
      PRAGMA user_version = 6;
    `);

    if (version < 7) db.exec(`
      ALTER TABLE verdicts ADD COLUMN feedback TEXT;
      PRAGMA user_version = 7;
    `);

    // The catalog follows the bundled tasks. Past rounds retain their original wording.
    const saveTask = db.prepare(`
      INSERT INTO tasks (id, title, description) VALUES (?, ?, ?)
      ON CONFLICT (id) DO UPDATE SET title = excluded.title, description = excluded.description
    `);
    for (const task of tasksById.values()) saveTask.run(task.id, task.title, task.description);
  });
}
