const db = require("./db");

function searchGames(query) {
  // Use FTS5 full-text match with BM25 ranking
  const stmt = db.prepare(`
  SELECT g.id, g.name, g.price, g.image, bm25(games_fts) AS score
    FROM games_fts f
    JOIN games g ON g.id = f.rowid
    WHERE f.name MATCH ?
    ORDER BY score
    LIMIT 5;
  `);

  return stmt.all(query);
}

module.exports = { searchGames };
