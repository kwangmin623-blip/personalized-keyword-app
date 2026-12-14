CREATE TABLE users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  email TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  plan TEXT NOT NULL DEFAULT 'free',
  created_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX users_email_unique ON users (email);
--> statement-breakpoint
CREATE TABLE sessions (
  id TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL,
  expires_at INTEGER NOT NULL,
  created_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE INDEX sessions_user_idx ON sessions (user_id);
--> statement-breakpoint
CREATE TABLE daily_reveals (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  day TEXT NOT NULL,
  category TEXT NOT NULL,
  keyword TEXT NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX daily_reveals_unique ON daily_reveals (user_id, day, category, keyword);
--> statement-breakpoint
CREATE TABLE daily_scans (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  day TEXT NOT NULL,
  keyword TEXT NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX daily_scans_unique ON daily_scans (user_id, day, keyword);
--> statement-breakpoint
ALTER TABLE blogs ADD COLUMN user_id INTEGER NOT NULL DEFAULT 0;
--> statement-breakpoint
ALTER TABLE saved_keywords ADD COLUMN user_id INTEGER NOT NULL DEFAULT 0;
--> statement-breakpoint
ALTER TABLE keyword_feedback ADD COLUMN user_id INTEGER NOT NULL DEFAULT 0;
--> statement-breakpoint
ALTER TABLE improvement_notes ADD COLUMN user_id INTEGER NOT NULL DEFAULT 0;
--> statement-breakpoint
CREATE INDEX blogs_user_idx ON blogs (user_id);
--> statement-breakpoint
CREATE INDEX saved_user_idx ON saved_keywords (user_id, blog_key);
--> statement-breakpoint
CREATE INDEX feedback_user_idx ON keyword_feedback (user_id, blog_key);
--> statement-breakpoint
CREATE INDEX notes_user_idx ON improvement_notes (user_id);
