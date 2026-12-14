// 추천 계산과 요금제별 공개 범위를 서버에서 정합니다.
// 화면에는 아래 DTO만 내려가고, 잠긴 키워드의 이름·제목·CPC는 응답에 담지 않습니다.
import { and, eq } from "drizzle-orm";
import type { DB } from "./db";
import * as schema from "./schema";
import { seoulDay } from "./time";
import { PLAN, type Plan } from "../../shared/plans";
import {
  AVOID_BY_CAT, KEYWORD_POOL, analysisFor, cpcFor, googleMetricsFor, googleTitlesFor,
  hashtagsFor, hookTypeFor, introFor, metaDescriptionFor, naverTitlesFor, outlineFor,
  relatedFor, slugFor,
  type BlogProfile, type KeywordItem, type Level,
} from "./keywords/data";

export type Filter = "all" | "deadline" | "blue" | "chance";

export interface TitleDTO { text: string; hook: string | null }

export interface CardDTO {
  kw: string;
  cat: KeywordItem["cat"];
  deadline: string | null;
  why: string;
  avoid: string;
  fit: number;
  reason: string;
  vol: number;
  comp: number;
  googleVol: number;
  chance: "높음" | "보통" | "낮음";
  analysis: {
    verdict: string; verdictDetail: string; mobileVol: number; recent30Docs: number;
    firstPageBlogs: number; topBlogs: number; bottomBlogs: number; trendPct: number;
  };
  related: string[];
  naverTitles: TitleDTO[];
  googleTitles: TitleDTO[];
  hashtags: string[];
  /** 베이직부터 */
  seo: { slug: string; meta: string; outline: string[]; intro: string } | null;
  /** 프로만 */
  cpc: { low: number; high: number; est: number; profitability: number } | null;
}

interface Scored { item: KeywordItem; score: number; fit: number; reason: string }

const POWER: Record<Level, number> = { 신생: 0, 성장: 1, 준최적: 2, 최적: 3 };

function overlapsWritten(kw: string, written: string): boolean {
  return written.split(",").map((s) => s.trim()).filter(Boolean)
    .some((w) => kw.includes(w) || w.includes(kw));
}

/** 블로그 조건에 맞는 키워드를 점수순으로 고릅니다. 제외된 것은 개수만 셉니다. */
export function rank(blog: BlogProfile, excluded: Set<string>): { list: Scored[]; excludedCount: number } {
  const p = POWER[blog.level] ?? 1;
  let excludedCount = 0;
  const scored: Scored[] = [];
  for (const item of KEYWORD_POOL) {
    if (item.cat !== blog.topic) continue;
    const avoidHere = AVOID_BY_CAT[blog.topic].some((a) => item.kw.includes(a.kw) || a.kw.includes(item.kw));
    if (avoidHere || overlapsWritten(item.kw, blog.writtenTopics) || excluded.has(item.kw)) { excludedCount += 1; continue; }
    const score = Math.log10(item.vol) * 18 + Math.min(16, (item.vol / Math.max(1, item.docs)) * 1.6)
      + (item.deadline ? 12 : 0) - Math.max(0, item.comp - (30 + p * 14)) * 0.9;
    scored.push({
      item, score,
      fit: Math.max(55, Math.min(97, Math.round(28 + score * 0.6))),
      reason: item.comp <= 30 + p * 14 ? `${blog.level} 블로그가 노려 볼 만한 경쟁도예요` : "검색량은 크지만 경쟁이 센 편이에요",
    });
  }
  scored.sort((a, b) => b.score - a.score);
  return { list: scored, excludedCount };
}

function matchesFilter(s: Scored, filter: Filter, blog: BlogProfile): boolean {
  if (filter === "deadline") return Boolean(s.item.deadline);
  if (filter === "blue") return s.item.comp <= 42;
  if (filter === "chance") return analysisFor(s.item, blog).chance === "높음";
  return true;
}

export function buildCard(
  item: KeywordItem, fit: number, reason: string, blog: BlogProfile, plan: Plan,
  experienced: boolean, openKeywords: Set<string>,
): CardDTO {
  const conf = PLAN[plan];
  const a = analysisFor(item, blog);
  const g = googleMetricsFor(item, blog);
  const hook = (t: string) => (conf.slug ? hookTypeFor(t, item) : null);
  return {
    kw: item.kw,
    cat: item.cat,
    deadline: item.deadline ?? null,
    why: item.why,
    avoid: item.avoid,
    fit, reason,
    vol: item.vol,
    comp: item.comp,
    googleVol: g.vol,
    chance: a.chance,
    analysis: {
      verdict: a.verdict, verdictDetail: a.verdictDetail, mobileVol: a.mobileVol, recent30Docs: a.recent30Docs,
      firstPageBlogs: a.firstPageBlogs, topBlogs: a.topBlogs, bottomBlogs: a.bottomBlogs, trendPct: a.trendPct,
    },
    // 함께 볼 키워드는 이미 열린 키워드 안에서만 보여 줍니다. 잠긴 키워드 이름이 새지 않게 합니다.
    related: relatedFor(item).filter((r) => openKeywords.has(r)),
    naverTitles: naverTitlesFor(item, blog.tone, { experienced }).slice(0, conf.titles).map((t) => ({ text: t, hook: hook(t) })),
    googleTitles: googleTitlesFor(item).slice(0, conf.titles).map((t) => ({ text: t, hook: hook(t) })),
    hashtags: hashtagsFor(item),
    seo: conf.slug
      ? { slug: slugFor(item), meta: metaDescriptionFor(item), outline: outlineFor(item), intro: introFor(item, blog.tone, experienced) }
      : null,
    cpc: conf.cpc ? cpcFor(item) : null,
  };
}

export interface HomeDTO {
  cards: CardDTO[];
  /** 오늘 더 열 수 없어 잠긴 키워드 수. 이름은 보내지 않습니다. */
  lockedCount: number;
  excludedCount: number;
  totalCount: number;
  deadlineCount: number;
  doneCount: number;
  dailyLimit: number;
  revealedToday: number;
  weekly: { day: string; kw: string | null; deadline: string | null }[] | null;
}

/**
 * 오늘의 추천을 만듭니다. 분야별로 하루에 새로 여는 키워드 수를 서버에 기록해,
 * 완료·패스로 빼도 그날 한도 안에서만 다음 순위가 열립니다.
 */
export async function home(
  db: DB, userId: number, plan: Plan, blog: BlogProfile, filter: Filter, experienced: boolean,
  feedback: { keyword: string; kind: string }[], now = Date.now(),
): Promise<HomeDTO> {
  const conf = PLAN[plan];
  const day = seoulDay(now);
  const excluded = new Set(feedback.map((f) => f.keyword));
  const { list, excludedCount } = rank(blog, excluded);

  const revealedRows = await db.select({ keyword: schema.dailyReveals.keyword }).from(schema.dailyReveals)
    .where(and(eq(schema.dailyReveals.userId, userId), eq(schema.dailyReveals.day, day), eq(schema.dailyReveals.category, blog.topic)));
  const revealed = new Set(revealedRows.map((r) => r.keyword));

  const filtered = list.filter((s) => matchesFilter(s, filter, blog));
  // 아직 한도가 남았으면 지금 보는 목록의 순위대로 새로 엽니다.
  for (const s of filtered) {
    if (revealed.size >= conf.recs) break;
    if (revealed.has(s.item.kw)) continue;
    await db.insert(schema.dailyReveals)
      .values({ userId, day, category: blog.topic, keyword: s.item.kw })
      .onConflictDoNothing();
    revealed.add(s.item.kw);
  }

  const visible = filtered.filter((s) => revealed.has(s.item.kw));
  const lockedCount = filtered.length - visible.length;
  const open = new Set(list.filter((s) => revealed.has(s.item.kw)).map((s) => s.item.kw));
  const cards = visible.map((s) => buildCard(s.item, s.fit, s.reason, blog, plan, experienced, open));

  let weekly: HomeDTO["weekly"] = null;
  if (conf.weekly) {
    const openList = list.filter((s) => open.has(s.item.kw));
    const ordered = [...openList].sort((a, b) => Number(Boolean(b.item.deadline)) - Number(Boolean(a.item.deadline)));
    weekly = ["월", "화", "수", "목", "금", "토", "일"].map((d, i) => ({
      day: d, kw: ordered[i]?.item.kw ?? null, deadline: ordered[i]?.item.deadline ?? null,
    }));
  }

  return {
    cards,
    lockedCount,
    excludedCount,
    totalCount: list.length,
    deadlineCount: list.filter((s) => s.item.deadline).length,
    doneCount: feedback.filter((f) => f.kind === "written").length,
    dailyLimit: conf.recs,
    revealedToday: revealed.size,
    weekly,
  };
}

/** 한 분야에서 오늘 열린 키워드 이름 집합 (직접 검사의 함께 볼 키워드용) */
export async function openKeywordsToday(db: DB, userId: number, category: string, now = Date.now()): Promise<Set<string>> {
  const rows = await db.select({ keyword: schema.dailyReveals.keyword }).from(schema.dailyReveals)
    .where(and(eq(schema.dailyReveals.userId, userId), eq(schema.dailyReveals.day, seoulDay(now)), eq(schema.dailyReveals.category, category)));
  return new Set(rows.map((r) => r.keyword));
}
