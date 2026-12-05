CREATE TABLE IF NOT EXISTS stories (
 id INTEGER PRIMARY KEY AUTOINCREMENT,
 url TEXT NOT NULL UNIQUE,
 title TEXT NOT NULL,
 source TEXT NOT NULL,
 published_at TEXT,
 summary TEXT,
 status TEXT NOT NULL DEFAULT 'queued',
 facebook_post_id TEXT,
 error TEXT,
 discovered_at TEXT NOT NULL,
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_stories_status ON stories(status,discovered_at);
CREATE TABLE IF NOT EXISTS runs (
 id INTEGER PRIMARY KEY AUTOINCREMENT,
 ran_at TEXT NOT NULL,
 outcome TEXT NOT NULL,
 details TEXT
);
