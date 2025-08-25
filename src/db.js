const Database = require("better-sqlite3");

const db = new Database("games.db");

db.exec(`
CREATE TABLE IF NOT EXISTS games (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  image TEXT,
  price REAL,
  last_modified INTEGER,
  price_change_number INTEGER,
  to_update BOOLEAN DEFAULT 1
);

CREATE TABLE IF NOT EXISTS subscriptions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id TEXT NOT NULL,
  game_id INTEGER NOT NULL,
  FOREIGN KEY (game_id) REFERENCES games(id)
);

-- Full-text search table for game names
CREATE VIRTUAL TABLE IF NOT EXISTS games_fts USING fts5(
  name, 
  content='games', 
  content_rowid='id'
);
`);

// Trigger to keep FTS in sync
db.exec(`
CREATE TRIGGER IF NOT EXISTS games_ai AFTER INSERT ON games BEGIN
  INSERT INTO games_fts(rowid, name) VALUES (new.id, new.name);
END;
CREATE TRIGGER IF NOT EXISTS games_ad AFTER DELETE ON games BEGIN
  INSERT INTO games_fts(games_fts, rowid, name) VALUES('delete', old.id, old.name);
END;
CREATE TRIGGER IF NOT EXISTS games_au AFTER UPDATE ON games BEGIN
  INSERT INTO games_fts(games_fts, rowid, name) VALUES('delete', old.id, old.name);
  INSERT INTO games_fts(rowid, name) VALUES (new.id, new.name);
END;
CREATE UNIQUE INDEX IF NOT EXISTS idx_subscriptions_user_game ON subscriptions(user_id, game_id);
`);

module.exports = db;
