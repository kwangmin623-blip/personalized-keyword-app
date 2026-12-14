import { defineAction, z, type ActionsModule } from "@hatch/space-sdk";
import { and, asc, desc, eq } from "drizzle-orm";
import * as schema from "./schema";

const blogOut = z.object({
  id: z.number(),
  name: z.string(),
  topic: z.string(),
  level: z.string(),
  writtenTopics: z.string(),
  tone: z.string(),
  cadence: z.string(),
});

const stateResponse = z.object({
  blogs: z.array(blogOut),
  saved: z.array(
    z.object({
      id: z.number(),
      blogKey: z.string(),
      blogName: z.string(),
      keyword: z.string(),
      title: z.string(),
    }),
  ),
  feedback: z.array(
    z.object({ blogKey: z.string(), keyword: z.string(), kind: z.string() }),
  ),
  notes: z.array(z.object({ id: z.number(), text: z.string() })),
  plan: z.string(),
});

export const Actions = {
  getState: defineAction({
    description: "등록한 블로그, 저장한 키워드, 제외 표시, 개선 메모, 현재 요금제를 불러옵니다.",
    request: z.object({}),
    response: stateResponse,
    async handler(ctx): Promise<z.infer<typeof stateResponse>> {
      const db = ctx.db<typeof schema>();
      const blogs = await db.select().from(schema.blogs).orderBy(asc(schema.blogs.id));
      const saved = await db
        .select()
        .from(schema.savedKeywords)
        .orderBy(desc(schema.savedKeywords.id));
      const feedback = await db.select().from(schema.keywordFeedback);
      const notes = await db
        .select()
        .from(schema.improvementNotes)
        .orderBy(desc(schema.improvementNotes.id));
      const planRows = await db
        .select()
        .from(schema.settings)
        .where(eq(schema.settings.key, "plan"));
      return {
        blogs: blogs.map((b) => ({
          id: b.id,
          name: b.name,
          topic: b.topic,
          level: b.level,
          writtenTopics: b.writtenTopics,
          tone: b.tone,
          cadence: b.cadence,
        })),
        saved: saved.map((s) => ({
          id: s.id,
          blogKey: s.blogKey,
          blogName: s.blogName,
          keyword: s.keyword,
          title: s.title,
        })),
        feedback: feedback.map((f) => ({
          blogKey: f.blogKey,
          keyword: f.keyword,
          kind: f.kind,
        })),
        notes: notes.map((n) => ({ id: n.id, text: n.text })),
        plan: planRows[0]?.value ?? "pro",
      };
    },
  }),

  createBlog: defineAction({
    description: "새 블로그의 주제, 지수 수준, 이미 쓴 글, 말투를 등록합니다.",
    request: z.object({
      name: z.string().trim().min(1, "블로그 이름을 입력해 주세요.").max(40),
      topic: z.string().trim().min(1).max(20),
      level: z.string().trim().min(1).max(20),
      writtenTopics: z.string().max(500).default(""),
      tone: z.string().trim().min(1).max(30),
      cadence: z.string().trim().min(1).max(20),
    }),
    response: z.object({ id: z.number() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const [row] = await db.insert(schema.blogs).values(args).returning();
      if (!row) throw new Error("블로그를 등록하지 못했어요.");
      ctx.invalidateQueries();
      return { id: row.id };
    },
  }),

  deleteBlog: defineAction({
    description: "등록한 블로그를 삭제합니다.",
    request: z.object({ id: z.number().int().positive() }),
    response: z.object({ ok: z.boolean() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      await db.delete(schema.blogs).where(eq(schema.blogs.id, args.id));
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  toggleSave: defineAction({
    description: "키워드를 저장하거나 저장을 취소합니다.",
    request: z.object({
      blogKey: z.string().min(1).max(80),
      blogName: z.string().min(1).max(40),
      keyword: z.string().min(1).max(80),
      title: z.string().max(120).default(""),
    }),
    response: z.object({ saved: z.boolean() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const existing = await db
        .select()
        .from(schema.savedKeywords)
        .where(
          and(
            eq(schema.savedKeywords.blogKey, args.blogKey),
            eq(schema.savedKeywords.keyword, args.keyword),
          ),
        );
      if (existing.length > 0) {
        await db
          .delete(schema.savedKeywords)
          .where(
            and(
              eq(schema.savedKeywords.blogKey, args.blogKey),
              eq(schema.savedKeywords.keyword, args.keyword),
            ),
          );
        ctx.invalidateQueries();
        return { saved: false };
      }
      await db.insert(schema.savedKeywords).values(args);
      ctx.invalidateQueries();
      return { saved: true };
    },
  }),

  setFeedback: defineAction({
    description: "키워드를 이미 썼거나 맞지 않는다고 표시해 추천에서 제외합니다.",
    request: z.object({
      blogKey: z.string().min(1).max(80),
      keyword: z.string().min(1).max(80),
      kind: z.enum(["written", "notfit", "clear"]),
    }),
    response: z.object({ ok: z.boolean() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      await db
        .delete(schema.keywordFeedback)
        .where(
          and(
            eq(schema.keywordFeedback.blogKey, args.blogKey),
            eq(schema.keywordFeedback.keyword, args.keyword),
          ),
        );
      if (args.kind !== "clear") {
        await db.insert(schema.keywordFeedback).values({
          blogKey: args.blogKey,
          keyword: args.keyword,
          kind: args.kind,
        });
      }
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  addNote: defineAction({
    description: "프로토타입을 써 보며 발견한 개선점을 메모로 남깁니다.",
    request: z.object({
      text: z.string().trim().min(1, "개선점을 입력해 주세요.").max(300),
    }),
    response: z.object({ id: z.number() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const [row] = await db
        .insert(schema.improvementNotes)
        .values({ text: args.text })
        .returning();
      if (!row) throw new Error("메모를 저장하지 못했어요.");
      ctx.invalidateQueries();
      return { id: row.id };
    },
  }),

  deleteNote: defineAction({
    description: "개선 메모를 삭제합니다.",
    request: z.object({ id: z.number().int().positive() }),
    response: z.object({ ok: z.boolean() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      await db.delete(schema.improvementNotes).where(eq(schema.improvementNotes.id, args.id));
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  setPlan: defineAction({
    description: "프로토타입 요금제(Free, 베이직, 프로)를 전환합니다.",
    request: z.object({ plan: z.enum(["free", "basic", "pro"]) }),
    response: z.object({ plan: z.string() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const existing = await db
        .select()
        .from(schema.settings)
        .where(eq(schema.settings.key, "plan"));
      if (existing.length > 0) {
        await db
          .update(schema.settings)
          .set({ value: args.plan })
          .where(eq(schema.settings.key, "plan"));
      } else {
        await db.insert(schema.settings).values({ key: "plan", value: args.plan });
      }
      ctx.invalidateQueries();
      return { plan: args.plan };
    },
  }),
} satisfies ActionsModule;
