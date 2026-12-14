DROP TABLE entries;
--> statement-breakpoint
DROP TABLE entry_details;
--> statement-breakpoint
CREATE TABLE blogs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  topic TEXT NOT NULL,
  level TEXT NOT NULL,
  written_topics TEXT NOT NULL DEFAULT '',
  tone TEXT NOT NULL,
  cadence TEXT NOT NULL DEFAULT '매일 1편',
  created_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE saved_keywords (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  blog_key TEXT NOT NULL,
  blog_name TEXT NOT NULL,
  keyword TEXT NOT NULL,
  title TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE keyword_feedback (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  blog_key TEXT NOT NULL,
  keyword TEXT NOT NULL,
  kind TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE improvement_notes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  text TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);
