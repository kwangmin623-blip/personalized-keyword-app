// 로그인한 사용자 한 명의 요청만 처리하는 서버 액션입니다.
// 모든 조회와 변경은 ctx.userId로 범위를 좁힙니다. 요금제는 여기서 바꿀 수 없습니다.
import { and, asc, count, desc, eq } from "drizzle-orm";
import { z } from "zod";
import { defineAction, type ActionContext, type ActionsModule } from "./action-kit";
import { ActionError } from "./errors";
import * as schema from "./schema";
import { seoulDay } from "./time";
import { buildCard, home, openKeywordsToday, type CardDTO, type HomeDTO } from "./reco";
import { PLAN } from "../../shared/plans";
import {
  CATEGORIES, EXAMPLE_BLOGS, LEVELS, TONES, customKeywordItem, detectCategory,
  type BlogProfile, type Category, type Level,
} from "./keywords/data";

const categoryEnum = z.enum(CATEGORIES as [Category, ...Category[]]);
const levelEnum = z.enum(LEVELS as [Level, ...Level[]]);
const toneEnum = z.enum(TONES as [string, ...string[]]);
const blogKey = z.string().min(1).max(40);

const viewArgs = {
  blogKey,
  level: levelEnum.optional(),
  tone: toneEnum.optional(),
  experienced: z.boolean().default(false),
};

/** 예시 블로그이거나 이 사용자가 등록한 블로그만 찾아 줍니다. */
async function resolveBlog(ctx: ActionContext, key: string): Promise<BlogProfile> {
  const example = EXAMPLE_BLOGS.find((b) => b.key === key);
  if (example) return example;
  const m = /^my-(\d+)$/.exec(key);
  if (m) {
    const [row] = await ctx.db.select().from(schema.blogs)
      .where(and(eq(schema.blogs.id, Number(m[1])), eq(schema.blogs.userId, ctx.userId)));
    if (row) {
      return {
        key, name: row.name,
        topic: (CATEGORIES as string[]).includes(row.topic) ? (row.topic as Category) : "경제",
        level: (LEVELS as string[]).includes(row.level) ? (row.level as Level) : "성장",
        writtenTopics: row.writtenTopics,
        tone: TONES.includes(row.tone) ? row.tone : "담백한 정보형",
        cadence: row.cadence,
      };
    }
  }
  throw new ActionError("NOT_FOUND", "블로그를 찾지 못했어요. 목록에서 다시 골라 주세요.");
}

function withOverrides(blog: BlogProfile, level?: Level, tone?: string): BlogProfile {
  return { ...blog, level: level ?? blog.level, tone: tone ?? blog.tone };
}

async function scansUsedToday(ctx: ActionContext): Promise<number> {
  const [row] = await ctx.db.select({ n: count() }).from(schema.dailyScans)
    .where(and(eq(schema.dailyScans.userId, ctx.userId), eq(schema.dailyScans.day, seoulDay())));
  return row?.n ?? 0;
}

export const Actions = {
  getState: defineAction({
    description: "내 블로그, 저장한 키워드, 제외 표시, 개선 메모, 요금제와 오늘 검사 횟수를 불러옵니다.",
    request: z.object({}),
    async handler(ctx) {
      const uid = ctx.userId;
      const [blogs, saved, feedback, notes, scansToday] = await Promise.all([
        ctx.db.select().from(schema.blogs).where(eq(schema.blogs.userId, uid)).orderBy(asc(schema.blogs.id)),
        ctx.db.select().from(schema.savedKeywords).where(eq(schema.savedKeywords.userId, uid)).orderBy(desc(schema.savedKeywords.id)),
        ctx.db.select().from(schema.keywordFeedback).where(eq(schema.keywordFeedback.userId, uid)),
        ctx.db.select().from(schema.improvementNotes).where(eq(schema.improvementNotes.userId, uid)).orderBy(desc(schema.improvementNotes.id)),
        scansUsedToday(ctx),
      ]);
      return {
        plan: ctx.plan,
        scansToday,
        blogs: blogs.map((b) => ({ id: b.id, name: b.name, topic: b.topic, level: b.level, writtenTopics: b.writtenTopics, tone: b.tone, cadence: b.cadence })),
        saved: saved.map((s) => ({ id: s.id, blogKey: s.blogKey, blogName: s.blogName, keyword: s.keyword, title: s.title })),
        feedback: feedback.map((f) => ({ blogKey: f.blogKey, keyword: f.keyword, kind: f.kind })),
        notes: notes.map((n) => ({ id: n.id, text: n.text })),
      };
    },
  }),

  getHome: defineAction({
    description: "선택한 블로그의 오늘 추천을 요금제 한도 안에서 만듭니다.",
    request: z.object({ ...viewArgs, filter: z.enum(["all", "deadline", "blue", "chance"]).default("all") }),
    async handler(ctx, args): Promise<HomeDTO> {
      const blog = withOverrides(await resolveBlog(ctx, args.blogKey), args.level, args.tone);
      const feedback = await ctx.db.select({ keyword: schema.keywordFeedback.keyword, kind: schema.keywordFeedback.kind })
        .from(schema.keywordFeedback)
        .where(and(eq(schema.keywordFeedback.userId, ctx.userId), eq(schema.keywordFeedback.blogKey, blog.key)));
      return home(ctx.db, ctx.userId, ctx.plan, blog, args.filter, args.experienced, feedback);
    },
  }),

  scanKeyword: defineAction({
    description: "키워드 하나를 검사합니다. 같은 날 같은 키워드를 다시 검사하면 횟수를 더 쓰지 않습니다.",
    request: z.object({
      ...viewArgs,
      keyword: z.string().trim().min(2, "키워드를 두 글자 이상 입력해 주세요.").max(40, "키워드는 40자 이하로 입력해 주세요.")
        .refine((v) => /[\p{L}\p{N}]/u.test(v), "글자나 숫자가 들어간 키워드를 입력해 주세요."),
      category: z.union([z.literal("auto"), categoryEnum]).default("auto"),
    }),
    async handler(ctx, args): Promise<{ card: CardDTO; detected: Category; confidence: number; scansToday: number; limit: number | null }> {
      const blog = withOverrides(await resolveBlog(ctx, args.blogKey), args.level, args.tone);
      const keyword = args.keyword.replace(/\s+/g, " ");
      const limit = PLAN[ctx.plan].scans;
      const day = seoulDay();
      const [already] = await ctx.db.select({ id: schema.dailyScans.id }).from(schema.dailyScans)
        .where(and(eq(schema.dailyScans.userId, ctx.userId), eq(schema.dailyScans.day, day), eq(schema.dailyScans.keyword, keyword)));
      if (!already) {
        const used = await scansUsedToday(ctx);
        if (limit !== null && used >= limit) {
          throw new ActionError("QUOTA", `${PLAN[ctx.plan].name} 요금제는 하루 ${limit}회까지 검사할 수 있어요. 내일 다시 쓸 수 있어요.`);
        }
        await ctx.db.insert(schema.dailyScans).values({ userId: ctx.userId, day, keyword }).onConflictDoNothing();
      }
      const detected = detectCategory(keyword);
      const cat = args.category === "auto" ? detected.cat : args.category;
      const item = { ...customKeywordItem(keyword, cat), cat };
      const open = await openKeywordsToday(ctx.db, ctx.userId, cat);
      const card = buildCard(item, Math.max(55, Math.min(97, 100 - item.comp)), "직접 검사한 키워드예요", blog, ctx.plan, args.experienced, open);
      return { card, detected: detected.cat, confidence: detected.confidence, scansToday: await scansUsedToday(ctx), limit };
    },
  }),

  createBlog: defineAction({
    description: "새 블로그의 주제, 지수 수준, 이미 쓴 글, 말투를 등록합니다.",
    request: z.object({
      name: z.string().trim().min(1, "블로그 이름을 입력해 주세요.").max(40, "블로그 이름은 40자 이하로 입력해 주세요."),
      topic: categoryEnum,
      level: levelEnum,
      writtenTopics: z.string().max(500, "이미 쓴 글은 500자 이하로 입력해 주세요.").default(""),
      tone: toneEnum,
      cadence: z.enum(["매일 1편", "주 3편", "주 1편"]),
    }),
    async handler(ctx, args) {
      const [row] = await ctx.db.insert(schema.blogs).values({ ...args, userId: ctx.userId }).returning();
      if (!row) throw new Error("블로그를 등록하지 못했어요.");
      return { id: row.id };
    },
  }),

  deleteBlog: defineAction({
    description: "내가 등록한 블로그를 삭제합니다.",
    request: z.object({ id: z.number().int().positive() }),
    async handler(ctx, args) {
      await ctx.db.delete(schema.blogs).where(and(eq(schema.blogs.id, args.id), eq(schema.blogs.userId, ctx.userId)));
      return { ok: true };
    },
  }),

  toggleSave: defineAction({
    description: "키워드를 저장하거나 저장을 취소합니다.",
    request: z.object({
      blogKey,
      keyword: z.string().trim().min(1).max(80),
      title: z.string().max(120).default(""),
    }),
    async handler(ctx, args) {
      const blog = await resolveBlog(ctx, args.blogKey);
      const where = and(
        eq(schema.savedKeywords.userId, ctx.userId),
        eq(schema.savedKeywords.blogKey, blog.key),
        eq(schema.savedKeywords.keyword, args.keyword),
      );
      const existing = await ctx.db.select({ id: schema.savedKeywords.id }).from(schema.savedKeywords).where(where);
      if (existing.length > 0) {
        await ctx.db.delete(schema.savedKeywords).where(where);
        return { saved: false };
      }
      await ctx.db.insert(schema.savedKeywords).values({
        userId: ctx.userId, blogKey: blog.key, blogName: blog.name, keyword: args.keyword, title: args.title,
      });
      return { saved: true };
    },
  }),

  setFeedback: defineAction({
    description: "키워드를 완료나 패스로 표시해 추천에서 빼거나, 표시를 풉니다.",
    request: z.object({
      blogKey,
      keyword: z.string().trim().min(1).max(80),
      kind: z.enum(["written", "notfit", "clear"]),
    }),
    async handler(ctx, args) {
      const blog = await resolveBlog(ctx, args.blogKey);
      await ctx.db.delete(schema.keywordFeedback).where(and(
        eq(schema.keywordFeedback.userId, ctx.userId),
        eq(schema.keywordFeedback.blogKey, blog.key),
        eq(schema.keywordFeedback.keyword, args.keyword),
      ));
      if (args.kind !== "clear") {
        await ctx.db.insert(schema.keywordFeedback).values({ userId: ctx.userId, blogKey: blog.key, keyword: args.keyword, kind: args.kind });
      }
      return { ok: true };
    },
  }),

  addNote: defineAction({
    description: "써 보며 발견한 개선점을 메모로 남깁니다.",
    request: z.object({ text: z.string().trim().min(1, "개선점을 입력해 주세요.").max(300, "메모는 300자 이하로 입력해 주세요.") }),
    async handler(ctx, args) {
      const [row] = await ctx.db.insert(schema.improvementNotes).values({ userId: ctx.userId, text: args.text }).returning();
      if (!row) throw new Error("메모를 저장하지 못했어요.");
      return { id: row.id };
    },
  }),

  deleteNote: defineAction({
    description: "개선 메모를 삭제합니다.",
    request: z.object({ id: z.number().int().positive() }),
    async handler(ctx, args) {
      await ctx.db.delete(schema.improvementNotes)
        .where(and(eq(schema.improvementNotes.id, args.id), eq(schema.improvementNotes.userId, ctx.userId)));
      return { ok: true };
    },
  }),
} satisfies ActionsModule;

export type Actions = typeof Actions;
