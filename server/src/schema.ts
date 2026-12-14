import { integer, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";

const createdAt = () =>
  integer("created_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date());

export const users = sqliteTable(
  "users",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    email: text("email").notNull(),
    passwordHash: text("password_hash").notNull(),
    plan: text("plan", { enum: ["free", "basic", "pro"] }).notNull().default("free"),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("users_email_unique").on(t.email)],
);

export const sessions = sqliteTable("sessions", {
  // 쿠키에 담긴 토큰의 SHA-256 해시만 저장합니다. 토큰 원문은 DB에 남기지 않습니다.
  id: text("id").primaryKey(),
  userId: integer("user_id").notNull(),
  expiresAt: integer("expires_at", { mode: "timestamp_ms" }).notNull(),
  createdAt: createdAt(),
});

export const blogs = sqliteTable("blogs", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  userId: integer("user_id").notNull(),
  name: text("name").notNull(),
  topic: text("topic").notNull(),
  level: text("level").notNull(),
  writtenTopics: text("written_topics").notNull().default(""),
  tone: text("tone").notNull(),
  cadence: text("cadence").notNull().default("매일 1편"),
  createdAt: createdAt(),
});

export const savedKeywords = sqliteTable("saved_keywords", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  userId: integer("user_id").notNull(),
  blogKey: text("blog_key").notNull(),
  blogName: text("blog_name").notNull(),
  keyword: text("keyword").notNull(),
  title: text("title").notNull().default(""),
  createdAt: createdAt(),
});

export const keywordFeedback = sqliteTable("keyword_feedback", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  userId: integer("user_id").notNull(),
  blogKey: text("blog_key").notNull(),
  keyword: text("keyword").notNull(),
  kind: text("kind", { enum: ["written", "notfit"] }).notNull(),
  createdAt: createdAt(),
});

export const improvementNotes = sqliteTable("improvement_notes", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  userId: integer("user_id").notNull(),
  text: text("text").notNull(),
  createdAt: createdAt(),
});

/** 무료·유료 한도를 세기 위해 오늘 처음 열어 준 키워드를 분야별로 기록합니다. */
export const dailyReveals = sqliteTable(
  "daily_reveals",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    userId: integer("user_id").notNull(),
    day: text("day").notNull(),
    category: text("category").notNull(),
    keyword: text("keyword").notNull(),
  },
  (t) => [uniqueIndex("daily_reveals_unique").on(t.userId, t.day, t.category, t.keyword)],
);

/** 직접 검사 한도. 같은 날 같은 키워드를 다시 검사하면 횟수를 더 쓰지 않습니다. */
export const dailyScans = sqliteTable(
  "daily_scans",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    userId: integer("user_id").notNull(),
    day: text("day").notNull(),
    keyword: text("keyword").notNull(),
  },
  (t) => [uniqueIndex("daily_scans_unique").on(t.userId, t.day, t.keyword)],
);
