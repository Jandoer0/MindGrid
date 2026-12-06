import { mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';

const SCHEMA = `
CREATE TABLE IF NOT EXISTS profiles (
  token TEXT PRIMARY KEY,
  nick TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  last_seen_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS results (
  id TEXT PRIMARY KEY,
  token TEXT NOT NULL,
  game TEXT NOT NULL,
  difficulty TEXT NOT NULL,
  score INTEGER NOT NULL,
  duration_ms INTEGER NOT NULL,
  finished_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS results_token ON results (token);
CREATE INDEX IF NOT EXISTS results_game ON results (game, score DESC);

CREATE TABLE IF NOT EXISTS matches (
  id TEXT PRIMARY KEY,
  game TEXT NOT NULL,
  status TEXT NOT NULL,
  a_token TEXT,
  b_token TEXT,
  state TEXT NOT NULL,
  version INTEGER NOT NULL DEFAULT 1,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS matches_a ON matches (a_token, status);
CREATE INDEX IF NOT EXISTS matches_b ON matches (b_token, status);

CREATE TABLE IF NOT EXISTS queue (
  token TEXT NOT NULL,
  game TEXT NOT NULL,
  joined_at INTEGER NOT NULL,
  PRIMARY KEY (token, game)
);
`;

export function openDatabase(dataDir) {
  const file = join(dataDir, 'mindgrid.sqlite');
  mkdirSync(dirname(file), { recursive: true });
  const db = new DatabaseSync(file);
  db.exec('PRAGMA journal_mode = WAL');
  db.exec('PRAGMA foreign_keys = ON');
  db.exec('PRAGMA busy_timeout = 3000');
  db.exec(SCHEMA);
  return db;
}

export function createStore(db) {
  const statements = {
    profileGet: db.prepare('SELECT * FROM profiles WHERE token = ?'),
    profileInsert: db.prepare(
      'INSERT INTO profiles (token, nick, created_at, last_seen_at) VALUES (?, ?, ?, ?)',
    ),
    profileTouch: db.prepare('UPDATE profiles SET last_seen_at = ? WHERE token = ?'),
    profileRenick: db.prepare('UPDATE profiles SET nick = ? WHERE token = ?'),
    profileDelete: db.prepare('DELETE FROM profiles WHERE token = ?'),
    profileExpired: db.prepare('SELECT token FROM profiles WHERE last_seen_at < ?'),
    resultInsert: db.prepare(
      `INSERT OR IGNORE INTO results
        (id, token, game, difficulty, score, duration_ms, finished_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
    ),
    resultsByToken: db.prepare(
      `SELECT game, COUNT(*) AS games, SUM(score) AS score, MAX(score) AS best,
              MAX(finished_at) AS last
         FROM results WHERE token = ? GROUP BY game ORDER BY score DESC`,
    ),
    leaderboard: db.prepare(
      `SELECT r.token, p.nick, SUM(r.score) AS score, COUNT(*) AS games, MAX(r.score) AS best
         FROM results r JOIN profiles p ON p.token = r.token
        WHERE r.game = ?
        GROUP BY r.token
        ORDER BY score DESC, games DESC
        LIMIT ?`,
    ),
    rankOf: db.prepare(
      `SELECT COUNT(*) + 1 AS rank FROM (
         SELECT token, SUM(score) AS total FROM results WHERE game = ? GROUP BY token
       ) WHERE total > (
         SELECT COALESCE(SUM(score), 0) FROM results WHERE game = ? AND token = ?
       )`,
    ),
    resultDeleteByToken: db.prepare('DELETE FROM results WHERE token = ?'),
    queueInsert: db.prepare(
      'INSERT OR REPLACE INTO queue (token, game, joined_at) VALUES (?, ?, ?)',
    ),
    queueDelete: db.prepare('DELETE FROM queue WHERE token = ? AND game = ?'),
    queueFind: db.prepare(
      `SELECT token FROM queue WHERE game = ? AND token != ? ORDER BY joined_at LIMIT 1`,
    ),
    queueDrop: db.prepare('DELETE FROM queue WHERE token = ?'),
    matchInsert: db.prepare(
      `INSERT INTO matches (id, game, status, a_token, b_token, state, version, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?)`,
    ),
    matchGet: db.prepare('SELECT * FROM matches WHERE id = ?'),
    matchUpdate: db.prepare(
      'UPDATE matches SET state = ?, status = ?, version = version + 1, updated_at = ? WHERE id = ?',
    ),
    matchActive: db.prepare(
      `SELECT * FROM matches
        WHERE game = ? AND status != 'finished' AND (a_token = ? OR b_token = ?)
        ORDER BY updated_at DESC LIMIT 1`,
    ),
    matchDeleteByToken: db.prepare(
      'DELETE FROM matches WHERE a_token = ? OR b_token = ?',
    ),
    matchDelete: db.prepare('DELETE FROM matches WHERE id = ?'),
    queuePrune: db.prepare('DELETE FROM queue WHERE game = ? AND joined_at < ?'),
  };

  // node:sqlite синхронный: BEGIN/COMMIT достаточно, вложенные вызовы
  // выполняются в уже открытой транзакции.
  let depth = 0;
  function transaction(run) {
    if (depth > 0) return run();
    db.exec('BEGIN IMMEDIATE');
    depth += 1;
    try {
      const result = run();
      db.exec('COMMIT');
      return result;
    } catch (error) {
      try {
        db.exec('ROLLBACK');
      } catch {
        // Транзакция уже откатилась вместе с ошибкой.
      }
      throw error;
    } finally {
      depth -= 1;
    }
  }

  return {
    db,
    transaction,
    getProfile(token) {
      return statements.profileGet.get(token);
    },
    createProfile(token, nick, now) {
      statements.profileInsert.run(token, nick, now, now);
      return statements.profileGet.get(token);
    },
    touchProfile(token, now) {
      statements.profileTouch.run(now, token);
    },
    renameProfile(token, nick) {
      statements.profileRenick.run(nick, token);
    },
    deleteProfile(token) {
      transaction(() => {
        statements.profileDelete.run(token);
        statements.resultDeleteByToken.run(token);
        statements.matchDeleteByToken.run(token, token);
        statements.queueDrop.run(token);
      });
    },
    expiredProfiles(before) {
      return statements.profileExpired.all(before).map((row) => row.token);
    },
    addResult(result) {
      statements.resultInsert.run(
        result.id,
        result.token,
        result.game,
        result.difficulty,
        result.score,
        result.durationMs,
        result.finishedAt,
      );
    },
    statsFor(token) {
      return statements.resultsByToken.all(token).map((row) => ({
        game: row.game,
        games: Number(row.games),
        score: Number(row.score),
        best: Number(row.best),
        last: Number(row.last),
      }));
    },
    leaderboard(game, limit) {
      return statements.leaderboard.all(game, limit).map((row, index) => ({
        rank: index + 1,
        nick: row.nick,
        score: Number(row.score),
        games: Number(row.games),
        best: Number(row.best),
      }));
    },
    rankOf(game, token) {
      const row = statements.rankOf.get(game, game, token);
      return Number(row?.rank ?? 0);
    },
    enqueue(token, game, now, queueTtlMs = 60_000) {
      return transaction(() => {
        statements.queuePrune.run(game, now - queueTtlMs);
        statements.queueInsert.run(token, game, now);
        const opponent = statements.queueFind.get(game, token);
        if (!opponent) return null;
        statements.queueDrop.run(opponent.token);
        statements.queueDelete.run(token, game);
        return opponent.token;
      });
    },
    dequeue(token, game) {
      statements.queueDelete.run(token, game);
    },
    createMatch(match) {
      statements.matchInsert.run(
        match.id,
        match.game,
        match.status,
        match.aToken,
        match.bToken,
        JSON.stringify(match.state),
        match.now,
        match.now,
      );
      return this.getMatch(match.id);
    },
    getMatch(id) {
      const row = statements.matchGet.get(id);
      if (!row) return undefined;
      return {
        id: row.id,
        game: row.game,
        status: row.status,
        aToken: row.a_token,
        bToken: row.b_token,
        state: JSON.parse(row.state),
        version: Number(row.version),
        createdAt: Number(row.created_at),
        updatedAt: Number(row.updated_at),
      };
    },
    updateMatch(match) {
      statements.matchUpdate.run(
        JSON.stringify(match.state),
        match.status,
        Date.now(),
        match.id,
      );
    },
    activeMatch(game, token) {
      const row = statements.matchActive.get(game, token, token);
      return row ? this.getMatch(row.id) : undefined;
    },
    deleteMatch(id) {
      statements.matchDelete.run(id);
    },
  };
}
