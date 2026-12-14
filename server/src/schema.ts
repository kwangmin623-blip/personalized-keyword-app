import { integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

export const blogs = sqliteTable("blogs", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  name: text("name").notNull(),
  topic: text("topic").notNull(),
  level: text("level").notNull(),
  writtenTopics: text("written_topics").notNull().default(""),
  tone: text("tone").notNull(),
  cadence: text("cadence").notNull().default("매일 1편"),
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
});

export const savedKeywords = sqliteTable("saved_keywords", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  blogKey: text("blog_key").notNull(),
  blogName: text("blog_name").notNull(),
  keyword: text("keyword").notNull(),
  title: text("title").notNull().default(""),
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
});

export const keywordFeedback = sqliteTable("keyword_feedback", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  blogKey: text("blog_key").notNull(),
  keyword: text("keyword").notNull(),
  kind: text("kind", { enum: ["written", "notfit"] }).notNull(),
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
});

export const improvementNotes = sqliteTable("improvement_notes", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  text: text("text").notNull(),
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
});

export const settings = sqliteTable("settings", {
  key: text("key").primaryKey(),
  value: text("value").notNull(),
});
