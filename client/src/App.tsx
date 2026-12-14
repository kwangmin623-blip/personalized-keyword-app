import { useEffect, useMemo, useState, type FormEvent, type ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { SafeAreaTopScrim, setFailureNoticeText } from "@hatch/space-sdk/client";
import { actionFields } from "@hatch/space-sdk/fields" with { type: "macro" };
import type { Actions } from "../../server/src/actions";
import { api } from "./api";
import {
  Baby, Bookmark, CalendarDays, Coins, HeartPulse, Home, Lock, MapPin, Search,
  Smartphone, Sparkles, TrendingUp, type LucideIcon,
} from "lucide-react";
import {
  AVOID_BY_CAT, CATEGORIES, CATEGORY_META, EXAMPLE_BLOGS, KEYWORD_POOL, LEVELS,
  LEVEL_DESC, TONES, TONE_DESC, analysisFor, cpcFor, customKeywordItem,
  detectCategory, googleMetricsFor, googleTitlesFor, hashtagsFor, hookTypeFor,
  introFor, metaDescriptionFor, naverTitlesFor, outlineFor, relatedFor, slugFor,
  type BlogProfile, type Category, type KeywordItem, type Level,
} from "./data";

const FIELDS = actionFields<typeof Actions>();
setFailureNoticeText(() => "저장하지 못했어요. 잠시 뒤 다시 눌러 주세요.");

type Tab = "home" | "scan" | "saved" | "pricing";
type Plan = "free" | "basic" | "pro";
type Filter = "all" | "deadline" | "blue" | "chance";

const PLAN: Record<Plan, {
  name: string; price: number; priceYear: number; tagline: string;
  recs: number; titles: number; scans: number; slug: boolean; cpc: boolean; weekly: boolean;
  features: string[];
}> = {
  free: { name: "Free", price: 0, priceYear: 0, tagline: "가볍게 하루 세 개", recs: 3, titles: 1, scans: 3, slug: false, cpc: false, weekly: false,
    features: ["맞춤 키워드 3개", "네이버·구글 제목 각 1개", "해시태그 10개", "직접 검사 하루 3회", "완료·패스 기록"] },
  basic: { name: "베이직", price: 9900, priceYear: 99000, tagline: "매일 쓰는 블로거", recs: 8, titles: 3, scans: 10, slug: true, cpc: false, weekly: false,
    features: ["맞춤 키워드 8개", "네이버·구글 제목 각 3개", "영문 슬러그·메타 설명", "H2 목차와 도입 문장", "기한·금액 후킹 라벨", "직접 검사 하루 10회"] },
  pro: { name: "프로", price: 19900, priceYear: 199000, tagline: "수익까지 계산하는 운영자", recs: 12, titles: 3, scans: Infinity, slug: true, cpc: true, weekly: true,
    features: ["맞춤 키워드 전체", "예상 CPC와 수익성 점수", "주간 발행표 자동 편성", "직접 검사 무제한", "베이직의 모든 기능"] },
};

const CATEGORY_ICONS: Record<Category, LucideIcon> = {
  경제: Coins, 여행맛집: MapPin, 생활: Home, 건강: HeartPulse,
  투자: TrendingUp, 육아: Baby, IT테크: Smartphone, 뷰티: Sparkles,
};

const fmt = (n: number) => n.toLocaleString("ko-KR");

function overlapsWritten(kw: string, written: string): boolean {
  return written.split(",").map((s) => s.trim()).filter(Boolean)
    .some((w) => kw.includes(w) || w.includes(kw));
}

interface Scored { item: KeywordItem; fit: number; reason: string }

function recommend(blog: BlogProfile, excluded: Set<string>): { list: Scored[]; excludedCount: number } {
  const power: Record<Level, number> = { 신생: 0, 성장: 1, 준최적: 2, 최적: 3 };
  const p = power[blog.level] ?? 1;
  let excludedCount = 0;
  const scored: (Scored & { score: number })[] = [];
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
  return { list: scored.map(({ item, fit, reason }) => ({ item, fit, reason })), excludedCount };
}

export function App() {
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<Tab>("home");
  const [selectedKey, setSelectedKey] = useState(EXAMPLE_BLOGS[0]?.key ?? "");
  const [openKw, setOpenKw] = useState("");
  const [notice, setNotice] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [levelOverride, setLevelOverride] = useState<Level | "">("");
  const [toneOverride, setToneOverride] = useState("");
  const [experienced, setExperienced] = useState(false);
  const [showBlogForm, setShowBlogForm] = useState(false);
  const [scanCount, setScanCount] = useState(0);
  const [scanHistory, setScanHistory] = useState<string[]>([]);

  useEffect(() => { window.scrollTo({ top: 0 }); }, [tab]);
  useEffect(() => {
    if (!notice) return;
    const t = setTimeout(() => setNotice(""), 2600);
    return () => clearTimeout(t);
  }, [notice]);

  const state = useQuery({ queryKey: ["state"], queryFn: () => api.getState({}) });
  const invalidate = () => queryClient.invalidateQueries({ queryKey: ["state"] });

  const myBlogs: BlogProfile[] = (state.data?.blogs ?? []).map((b) => ({
    key: `my-${b.id}`, name: b.name,
    topic: (CATEGORIES as string[]).includes(b.topic) ? (b.topic as Category) : "경제",
    level: (LEVELS as string[]).includes(b.level) ? (b.level as Level) : "성장",
    writtenTopics: b.writtenTopics,
    tone: TONES.includes(b.tone) ? b.tone : "담백한 정보형",
    cadence: b.cadence,
  }));
  const allBlogs = [...EXAMPLE_BLOGS, ...myBlogs];
  const baseBlog = allBlogs.find((b) => b.key === selectedKey) ?? allBlogs[0];
  const blog: BlogProfile | undefined = baseBlog
    ? { ...baseBlog, level: levelOverride || baseBlog.level, tone: toneOverride || baseBlog.tone }
    : undefined;
  const plan: Plan = state.data?.plan === "free" || state.data?.plan === "basic" ? state.data.plan : "pro";
  const planConf = PLAN[plan];

  const excluded = useMemo(() => {
    const set = new Set<string>();
    for (const f of state.data?.feedback ?? []) if (blog && f.blogKey === blog.key) set.add(f.keyword);
    return set;
  }, [state.data?.feedback, blog]);

  const { list, excludedCount } = useMemo(
    () => (blog ? recommend(blog, excluded) : { list: [], excludedCount: 0 }),
    [blog, excluded],
  );
  const savedSet = useMemo(() => {
    const set = new Set<string>();
    for (const s of state.data?.saved ?? []) set.add(`${s.blogKey}::${s.keyword}`);
    return set;
  }, [state.data?.saved]);

  const toggleSave = useMutation({
    mutationFn: (args: { blogKey: string; blogName: string; keyword: string; title: string }) => api.toggleSave(args),
    onSuccess: (res, args) => setNotice(res.saved ? `「${args.keyword}」 저장했어요.` : `「${args.keyword}」 저장을 취소했어요.`),
    onError: () => setNotice("저장하지 못했어요. 다시 눌러 주세요."),
    onSettled: invalidate,
  });
  const setFeedback = useMutation({
    mutationFn: (args: { blogKey: string; keyword: string; kind: "written" | "notfit" | "clear" }) => api.setFeedback(args),
    onSuccess: (_res, args) => {
      setOpenKw("");
      setNotice(args.kind === "written" ? `「${args.keyword}」 완료로 표시해 추천에서 뺐어요.`
        : args.kind === "notfit" ? `「${args.keyword}」 패스하고 다음 순위를 올렸어요.`
        : `「${args.keyword}」 제외를 풀었어요.`);
    },
    onError: () => setNotice("표시하지 못했어요. 다시 눌러 주세요."),
    onSettled: invalidate,
  });
  const deleteBlog = useMutation({
    mutationFn: (id: number) => api.deleteBlog({ id }),
    onSuccess: () => { setSelectedKey(EXAMPLE_BLOGS[0]?.key ?? ""); setNotice("블로그를 삭제했어요."); },
    onError: () => setNotice("삭제하지 못했어요."),
    onSettled: invalidate,
  });
  const setPlan = useMutation({
    mutationFn: (p: Plan) => api.setPlan({ plan: p }),
    onSuccess: (_res, p) => setNotice(`${PLAN[p].name} 요금제로 전환했어요. 프로토타입이라 결제는 없어요.`),
    onError: () => setNotice("요금제를 바꾸지 못했어요."),
    onSettled: invalidate,
  });

  const copyText = async (text: string, label: string) => {
    try { await navigator.clipboard.writeText(text); setNotice(`${label} 복사했어요.`); }
    catch { setNotice("복사가 막혔어요. 글자를 길게 눌러 직접 복사해 주세요."); }
  };

  if (!blog) return null;
  const today = new Date();
  const dateLine = `${today.getFullYear()}.${String(today.getMonth() + 1).padStart(2, "0")}.${String(today.getDate()).padStart(2, "0")} (${"일월화수목금토"[today.getDay()]})`;
  const filtered = list.filter((s) => {
    if (filter === "deadline") return Boolean(s.item.deadline);
    if (filter === "blue") return s.item.comp <= 42;
    if (filter === "chance") return analysisFor(s.item, blog).chance === "높음";
    return true;
  });
  const visible = filtered.slice(0, planConf.recs);
  const lockedCount = Math.max(0, filtered.length - visible.length);
  const deadlineCount = list.filter((s) => s.item.deadline).length;
  const doneCount = (state.data?.feedback ?? []).filter((f) => f.blogKey === blog.key && f.kind === "written").length;

  const cardProps = (s: Scored) => ({
    scored: s, blog, plan, experienced,
    saved: savedSet.has(`${blog.key}::${s.item.kw}`),
    onSave: () => toggleSave.mutate({ blogKey: blog.key, blogName: blog.name, keyword: s.item.kw, title: naverTitlesFor(s.item, blog.tone, { experienced })[0] ?? "" }),
    onFeedback: (kind: "written" | "notfit") => setFeedback.mutate({ blogKey: blog.key, keyword: s.item.kw, kind }),
    onCopy: copyText, onPricing: () => setTab("pricing"),
  });

  return (
    <div className="min-h-screen bg-[var(--bg)] text-[var(--text)]">
      <SafeAreaTopScrim backgroundColor="var(--bg)" />
      <header className="sticky top-0 z-30 border-b border-[var(--border)] bg-[var(--bg)]/95 backdrop-blur">
        <div className="mx-auto flex w-full max-w-5xl items-center gap-3 px-4 py-3">
          <span aria-hidden="true" className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] bg-[var(--text)] text-base font-extrabold text-[var(--bg)]">픽</span>
          <div className="min-w-0">
            <p className="mono text-[10px] tracking-[0.16em] text-[var(--dim)]">KEYWORD DESK</p>
            <p className="truncate text-lg font-extrabold leading-tight">키워드<span className="text-[var(--gold)]">픽</span> 스튜디오</p>
          </div>
          <div className="ml-auto flex shrink-0 flex-col items-end gap-1">
            <button type="button" onClick={() => setTab("pricing")} aria-label={`${planConf.name} 요금제, 눌러서 변경`}
              className="mono rounded-full border border-[var(--border)] bg-[var(--surface)] px-3 py-1 text-[11px] font-bold">
              ● {plan === "free" ? "FREE" : planConf.name}
            </button>
            <span className="mono text-[10px] text-[var(--dim)]">{dateLine}</span>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-5xl px-4 pb-32">
        {tab === "home" && (
          <>
            <section className="pt-6">
              <p className="mono text-[11px] tracking-[0.16em] text-[var(--dim)]">DESK 01 · 오늘의 키워드 · 샘플 데이터로 체험 중</p>
              <h1 className="mt-2 text-[30px] font-extrabold leading-[1.2] tracking-tight">
                오늘, 이 키워드로<br />쓰면 됩니다
              </h1>
              <p className="mt-2 max-w-xl text-[15px] leading-relaxed text-[var(--dim)]">
                카테고리와 지수, 이미 쓴 글, 말투에 맞춰 골라요.
                <strong className="text-[var(--text)]"> 왜 오늘 이 키워드인지</strong>와 네이버·구글 제목을 함께 보여 드려요.
                제목은 마감·금액이 실제 사실일 때만 후킹하고, 나머지는 짧고 자연스럽게 뽑아요.
              </p>
              <div className="mt-4 flex items-center gap-3">
                <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-[var(--surface2)]" role="progressbar" aria-label="오늘 작성 진행" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.min(100, Math.round((doneCount / Math.max(1, Math.min(planConf.recs, list.length))) * 100))}>
                  <div className="h-full rounded-full bg-[var(--text)] transition-all" style={{ width: `${Math.min(100, (doneCount / Math.max(1, Math.min(planConf.recs, list.length))) * 100)}%` }} />
                </div>
                <span className="mono text-xs text-[var(--dim)]">완료 {doneCount} / {Math.min(planConf.recs, list.length)}</span>
              </div>
              <dl className="mt-4 grid grid-cols-3 gap-2 text-center">
                {[["8개", "카테고리"], [`${list.length}개`, "맞춤 키워드"], [`${deadlineCount}개`, "기한 걸린 키워드"]].map(([v, l]) => (
                  <div key={l} className="rounded-[var(--radius)] bg-[var(--surface)] px-2 py-3 ring-1 ring-[var(--border)]">
                    <dd className="text-xl font-extrabold">{v}</dd>
                    <dt className="text-xs font-semibold text-[var(--dim)]">{l}</dt>
                  </div>
                ))}
              </dl>
            </section>

            <section aria-label="카테고리 선택" className="mt-7">
              <div className="flex items-baseline justify-between gap-3">
                <h2 className="text-xl font-extrabold">어떤 주제로 쓰세요?</h2>
                <button type="button" onClick={() => setShowBlogForm((v) => !v)} aria-expanded={showBlogForm} className="shrink-0 text-sm font-extrabold text-[var(--accent)]">
                  {showBlogForm ? "등록 접기" : "내 블로그 등록하기"}
                </button>
              </div>
              <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
                {EXAMPLE_BLOGS.map((b) => {
                  const Icon = CATEGORY_ICONS[b.topic];
                  const meta = CATEGORY_META[b.topic];
                  const active = b.key === blog.key;
                  return (
                    <button key={b.key} type="button" aria-pressed={active}
                      onClick={() => { setSelectedKey(b.key); setOpenKw(""); setLevelOverride(""); setToneOverride(""); setFilter("all"); }}
                      className={`rounded-[var(--radius)] p-3.5 text-left ring-1 transition ${active ? "bg-[var(--text)] text-[var(--bg)] ring-[var(--text)]" : "bg-[var(--surface)] ring-[var(--border)]"}`}>
                      <span className="flex h-9 w-9 items-center justify-center rounded-lg text-white" style={{ background: meta.color }}>
                        <Icon aria-hidden="true" className="h-5 w-5" />
                      </span>
                      <span className="mt-2 block font-extrabold">{meta.label}</span>
                      <span className={`mt-0.5 block text-xs leading-relaxed ${active ? "opacity-70" : "text-[var(--dim)]"}`}>{meta.desc}</span>
                    </button>
                  );
                })}
              </div>
              {myBlogs.length > 0 && (
                <div className="mt-3 flex flex-wrap gap-2">
                  {myBlogs.map((b) => (
                    <span key={b.key} className="flex gap-1.5">
                    <button type="button" aria-pressed={b.key === blog.key}
                      onClick={() => { setSelectedKey(b.key); setOpenKw(""); setLevelOverride(""); setToneOverride(""); }}
                      className={`rounded-full px-4 py-2 text-sm font-bold ${b.key === blog.key ? "bg-[var(--text)] text-[var(--bg)]" : "bg-[var(--surface)] ring-1 ring-[var(--border)]"}`}>
                      내 블로그 · {b.name}
                    </button>
                    <button key={`${b.key}-del`} type="button" aria-label={`${b.name} 삭제`}
                      onClick={() => deleteBlog.mutate(Number(b.key.replace("my-", "")))}
                      className="rounded-full px-3 py-2 text-sm font-bold text-[var(--coral)] ring-1 ring-[var(--border)]">삭제</button>
                    </span>
                  ))}
                </div>
              )}
              {showBlogForm && (
                <BlogForm
                  onCreated={(id) => { setSelectedKey(`my-${id}`); setShowBlogForm(false); setNotice("블로그를 등록했어요. 맞춤 키워드를 새로 골랐어요."); }}
                  invalidate={invalidate}
                />
              )}
              <div className="mt-3 rounded-[var(--radius)] bg-[var(--surface)] p-4 ring-1 ring-[var(--border)]">
                <p className="font-extrabold">
                  {blog.name} 맞춤 조건
                  <span className="ml-2 text-sm font-semibold text-[var(--dim)]">겹치는 키워드 {excludedCount}개를 뺐어요</span>
                </p>
                <div className="mt-3 grid gap-3 sm:grid-cols-2">
                  <fieldset>
                    <legend className="text-xs font-extrabold text-[var(--dim)]">블로그 지수</legend>
                    <div className="mt-1.5 flex flex-wrap gap-1.5">
                      {LEVELS.map((l) => (
                        <button key={l} type="button" aria-pressed={blog.level === l} onClick={() => setLevelOverride(l)}
                          className={`rounded-full px-3 py-1.5 text-sm font-bold ${blog.level === l ? "bg-[var(--accent)] text-[var(--on-accent)]" : "bg-[var(--surface2)]"}`}>{l}</button>
                      ))}
                    </div>
                    <p className="mt-1.5 text-xs text-[var(--dim)]">{LEVEL_DESC[blog.level]}</p>
                  </fieldset>
                  <div>
                    <label htmlFor="tone-select" className="text-xs font-extrabold text-[var(--dim)]">말투</label>
                    <select id="tone-select" value={blog.tone} onChange={(e) => setToneOverride(e.target.value)}
                      className="mt-1.5 w-full rounded-lg bg-[var(--surface2)] px-3 py-2 text-sm font-bold">
                      {TONES.map((t) => <option key={t} value={t}>{t}</option>)}
                    </select>
                    <p className="mt-1.5 text-xs text-[var(--dim)]">{TONE_DESC[blog.tone]}</p>
                    <label className="mt-2 flex items-center gap-2 text-sm font-semibold">
                      <input type="checkbox" checked={experienced} onChange={(e) => setExperienced(e.target.checked)} className="h-4 w-4" />
                      이 주제, 직접 경험했어요
                    </label>
                    <p className="mt-1 text-xs leading-relaxed text-[var(--dim)]">표시했을 때만 경험담형 제목을 만들어요. 안 했으면 경험한 것처럼 쓰지 않아요.</p>
                  </div>
                </div>
                <p className="mt-3 text-sm leading-relaxed text-[var(--dim)]">이미 쓴 글: {blog.writtenTopics || "없음"}</p>
              </div>
            </section>

            <section aria-label="맞춤 키워드 추천" className="mt-6">
              <div className="flex items-baseline justify-between gap-2">
                <h2 className="text-xl font-extrabold">맞춤 키워드 {visible.length}개</h2>
                <span className="text-xs font-semibold text-[var(--dim)]">{planConf.name} 요금제 · 최대 {planConf.recs}개</span>
              </div>
              <div className="mt-3 flex flex-wrap gap-1.5" role="group" aria-label="키워드 필터">
                {([["all", "전체"], ["deadline", "기한 걸린 것"], ["blue", "경쟁 낮은 것"], ["chance", "노출 가능성 높음"]] as [Filter, string][]).map(([key, label]) => (
                  <button key={key} type="button" aria-pressed={filter === key} onClick={() => setFilter(key)}
                    className={`rounded-full px-3.5 py-2 text-sm font-bold ${filter === key ? "bg-[var(--text)] text-[var(--bg)]" : "bg-[var(--surface)] ring-1 ring-[var(--border)]"}`}>{label}</button>
                ))}
              </div>
              {state.isPending ? <p className="mt-4 text-sm text-[var(--dim)]">불러오는 중이에요…</p>
                : visible.length === 0 ? (
                  <p className="mt-4 rounded-[var(--radius)] bg-[var(--surface)] p-5 text-sm leading-relaxed text-[var(--dim)] ring-1 ring-[var(--border)]">
                    이 조건에 맞는 키워드가 없어요. 필터를 전체로 바꿔 보세요.
                  </p>
                ) : (
                  <ol className="mt-3 grid gap-3 md:grid-cols-2">
                    {visible.map((s, i) => (
                      <KeywordCard key={s.item.kw} {...cardProps(s)} rank={i + 1}
                        open={openKw === s.item.kw}
                        onToggle={() => setOpenKw(openKw === s.item.kw ? "" : s.item.kw)} />
                    ))}
                  </ol>
                )}
              {lockedCount > 0 && (
                <div className="mt-3 rounded-[var(--radius)] border border-dashed border-[var(--border)] bg-[var(--surface)] p-5 text-center">
                  <Lock aria-hidden="true" className="mx-auto h-5 w-5 text-[var(--dim)]" />
                  <p className="mt-2 text-sm font-bold">나머지 {lockedCount}개는 {plan === "free" ? "베이직" : "프로"}부터 열려요</p>
                  <p className="mt-1 text-sm text-[var(--dim)]">{filtered.slice(visible.length, visible.length + 3).map((s) => s.item.kw).join(", ")} …</p>
                  <button type="button" onClick={() => setTab("pricing")} className="mt-3 rounded-full bg-[var(--text)] px-5 py-2.5 text-sm font-bold text-[var(--bg)]">요금제 보기</button>
                </div>
              )}
            </section>

            <section aria-label="주간 발행표" className="mt-8">
              <h2 className="flex items-center gap-2 text-xl font-extrabold">
                <CalendarDays aria-hidden="true" className="h-5 w-5 text-[var(--accent)]" /> 주간 발행표
                <span className="mono text-[10px] tracking-widest text-[var(--gold)]">PRO</span>
              </h2>
              <p className="mt-1 text-sm leading-relaxed text-[var(--dim)]">기한이 가까운 키워드부터 요일별로 나눴어요.</p>
              <div className="relative mt-3">
                <ol className={`grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-7 ${planConf.weekly ? "" : "pointer-events-none select-none blur-[3px]"}`} aria-hidden={!planConf.weekly}>
                  {["월", "화", "수", "목", "금", "토", "일"].map((day, i) => {
                    const kw = [...list].sort((a, b) => Number(Boolean(b.item.deadline)) - Number(Boolean(a.item.deadline)))[i]?.item;
                    const isToday = day === "일월화수목금토"[today.getDay()];
                    return (
                      <li key={day} className={`rounded-[var(--radius)] p-3 ring-1 ${isToday ? "bg-[var(--accent)] text-[var(--on-accent)] ring-[var(--accent)]" : "bg-[var(--surface)] ring-[var(--border)]"}`}>
                        <p className={`text-xs font-extrabold ${isToday ? "" : "text-[var(--dim)]"}`}>{day}요일{isToday ? " · 오늘" : ""}</p>
                        <p className="mt-1.5 text-sm font-extrabold leading-snug">{kw?.kw ?? "쉬는 날"}</p>
                        {kw?.deadline && <p className={`mt-1 text-xs font-bold ${isToday ? "" : "text-[var(--coral)]"}`}>{kw.deadline}</p>}
                      </li>
                    );
                  })}
                </ol>
                {!planConf.weekly && (
                  <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 rounded-[var(--radius)] bg-[var(--bg)]/60 p-4 text-center">
                    <p className="text-sm font-bold">프로에서 7일치 발행 순서를 자동으로 짜 드려요.</p>
                    <button type="button" onClick={() => setTab("pricing")} className="rounded-full bg-[var(--text)] px-5 py-2.5 text-sm font-bold text-[var(--bg)]">프로로 열기</button>
                  </div>
                )}
              </div>
            </section>

            <section aria-label="피할 키워드" className="mt-8">
              <h2 className="text-xl font-extrabold">오늘 피할 키워드</h2>
              <ul className="mt-3 divide-y divide-[var(--border)] rounded-[var(--radius)] bg-[var(--surface)] px-4 ring-1 ring-[var(--border)]">
                {AVOID_BY_CAT[blog.topic].map((a) => (
                  <li key={a.kw} className="py-3">
                    <p className="font-bold"><span className="mr-2 text-[var(--coral)]" aria-hidden="true">✕</span>{a.kw}</p>
                    <p className="mt-0.5 pl-6 text-sm text-[var(--dim)]">{a.reason}</p>
                  </li>
                ))}
              </ul>
            </section>
          </>
        )}

        {tab === "scan" && (
          <ScanTab blog={blog} plan={plan} experienced={experienced} setExperienced={setExperienced}
            scanCount={scanCount} setScanCount={setScanCount}
            history={scanHistory} setHistory={setScanHistory}
            savedSet={savedSet} cardProps={cardProps} onPricing={() => setTab("pricing")} onNotice={setNotice} />
        )}

        {tab === "saved" && (
          <SavedTab state={state.data} blog={blog} onCopy={copyText}
            onUnsave={(s) => toggleSave.mutate(s)}
            onClearFeedback={(keyword) => setFeedback.mutate({ blogKey: blog.key, keyword, kind: "clear" })}
            invalidate={invalidate} onNotice={setNotice} />
        )}

        {tab === "pricing" && (
          <PricingTab plan={plan} onPick={(p) => setPlan.mutate(p)} />
        )}

        {notice && (
          <p role="status" className="fixed inset-x-4 bottom-24 z-40 mx-auto max-w-md rounded-full bg-[var(--text)] px-4 py-3 text-center text-sm font-bold text-[var(--bg)] shadow-lg">{notice}</p>
        )}
      </main>

      <nav aria-label="주요 화면" className="fixed inset-x-0 bottom-0 z-30 border-t border-[var(--border)] bg-[var(--surface)] pb-safe">
        <div className="mx-auto grid max-w-5xl grid-cols-4">
          {([["home", "추천"], ["scan", "직접 검사"], ["saved", "저장함"], ["pricing", "요금제"]] as [Tab, string][]).map(([key, label]) => (
            <button key={key} type="button" aria-current={tab === key ? "page" : undefined} onClick={() => setTab(key)}
              className={`py-3.5 text-sm font-extrabold ${tab === key ? "text-[var(--accent)]" : "text-[var(--dim)]"}`}>{label}</button>
          ))}
        </div>
      </nav>
    </div>
  );
}

function LockedBox({ feature, planName, onPricing }: { feature: string; planName: string; onPricing: () => void }) {
  return (
    <div className="rounded-lg border border-dashed border-[var(--border)] bg-[var(--surface2)] p-3.5">
      <p className="flex items-center gap-1.5 text-sm font-semibold text-[var(--dim)]">
        <Lock aria-hidden="true" className="h-4 w-4" /> <strong className="text-[var(--text)]">{planName}</strong>에서 열려요 — {feature}
      </p>
      <p className="mono mt-2 text-xs tracking-[0.2em] text-[var(--dim)]" aria-hidden="true">••••••••••••••••</p>
      <button type="button" onClick={onPricing} className="mt-2.5 rounded-full bg-[var(--surface)] px-4 py-1.5 text-xs font-extrabold ring-1 ring-[var(--border)]">요금제 보기</button>
    </div>
  );
}

function SectionTitle({ children, right }: { children: ReactNode; right?: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-2">
      <h3 className="mono text-[11px] font-bold tracking-[0.14em] text-[var(--dim)]">{children}</h3>
      {right}
    </div>
  );
}

interface CardProps {
  scored: Scored; rank: number; blog: BlogProfile; plan: Plan; experienced: boolean;
  open: boolean; saved: boolean;
  onToggle: () => void; onSave: () => void;
  onFeedback: (kind: "written" | "notfit") => void;
  onCopy: (text: string, label: string) => void; onPricing: () => void;
}

function KeywordCard({ scored, rank, blog, plan, experienced, open, saved, onToggle, onSave, onFeedback, onCopy, onPricing }: CardProps) {
  const { item, fit, reason } = scored;
  const conf = PLAN[plan];
  const meta = CATEGORY_META[item.cat];
  const naver = naverTitlesFor(item, blog.tone, { experienced }).slice(0, conf.titles);
  const google = googleTitlesFor(item).slice(0, conf.titles);
  const hashtags = hashtagsFor(item);
  const analysis = analysisFor(item, blog);
  const gMetrics = googleMetricsFor(item, blog);
  const cpc = cpcFor(item);
  const outline = outlineFor(item);
  const related = relatedFor(item);

  const titleList = (titles: string[], name: string, badge: string, color: string, sub: string, footer: ReactNode) => (
    <div className="rounded-lg bg-[var(--surface2)] p-3.5 ring-1 ring-[var(--border)]">
      <p className="flex items-center gap-2">
        <span aria-hidden="true" className="flex h-6 w-6 items-center justify-center rounded-md text-sm font-extrabold text-white" style={{ background: color }}>{badge}</span>
        <span className="font-extrabold">{name} 제목 {titles.length}개</span>
        <button type="button" onClick={() => onCopy(titles.join("\n"), `${name} 제목 전체`)} className="ml-auto rounded-full bg-[var(--surface)] px-3 py-1 text-xs font-extrabold ring-1 ring-[var(--border)]">전체 복사</button>
      </p>
      <p className="mt-1 text-xs font-semibold text-[var(--dim)]">{sub}</p>
      <ul className="mt-3 space-y-2.5">
        {titles.map((t, i) => {
          const hook = conf.slug ? hookTypeFor(t, item) : null;
          return (
            <li key={t} className="flex items-start justify-between gap-2">
              <span className="text-sm leading-relaxed">
                <span className="mono mr-1.5 text-xs text-[var(--dim)]">{String(i + 1).padStart(2, "0")}</span>
                {t}
                {hook && <span className="ml-2 inline-block rounded px-1.5 py-0.5 align-middle text-[11px] font-extrabold" style={{ background: "var(--lime)", color: "var(--lime-ink)" }}>{hook}</span>}
              </span>
              <button type="button" aria-label={`${name} 제목 복사: ${t}`} onClick={() => onCopy(t, `${name} 제목`)}
                className="shrink-0 rounded-full bg-[var(--surface)] px-3 py-1.5 text-xs font-extrabold ring-1 ring-[var(--border)]">복사</button>
            </li>
          );
        })}
      </ul>
      {conf.titles === 1 && <p className="mt-2.5 text-xs text-[var(--dim)]">베이직부터 제목 3개씩 열려요.</p>}
      <div className="mt-3 border-t border-[var(--border)] pt-3">{footer}</div>
    </div>
  );

  return (
    <li className="relative overflow-hidden rounded-[var(--radius)] bg-[var(--surface)] p-4 pl-5 ring-1 ring-[var(--border)]">
      <span aria-hidden="true" className="absolute inset-y-0 left-0 w-1" style={{ background: meta.color }} />
      <div className="flex flex-wrap items-center gap-2">
        <span className="mono text-[11px] text-[var(--dim)]">{rank === 0 ? "SCAN" : String(rank).padStart(2, "0")}</span>
        <span className="rounded px-2 py-0.5 text-xs font-extrabold" style={{ color: meta.color, background: "var(--surface2)" }}>{meta.label}</span>
        {item.deadline && <span className="mono ml-auto -rotate-1 rounded border border-[var(--coral)] px-2 py-0.5 text-[11px] font-bold text-[var(--coral)]">{item.deadline}</span>}
      </div>
      <button type="button" aria-expanded={open} aria-label={`${item.kw} 제목과 목차 ${open ? "접기" : "열기"}`} onClick={onToggle} className="mt-1 w-full text-left">
        <span className="flex items-start justify-between gap-3">
          <span className="text-lg font-extrabold leading-snug">{item.kw}</span>
          <span className="shrink-0 rounded-full px-2.5 py-1 text-sm font-extrabold" style={{ background: "var(--lime)", color: "var(--lime-ink)" }}>맞춤 {fit}점</span>
        </span>
        <span className="mt-1.5 block text-sm leading-relaxed text-[var(--dim)]">{item.why}</span>
        <span className="mt-2.5 flex flex-wrap gap-x-4 gap-y-1 text-sm font-semibold">
          <span>네이버 검색량 {fmt(item.vol)} <span className="font-normal text-[var(--dim)]">(샘플)</span></span>
          <span>구글 {fmt(gMetrics.vol)}</span>
          <span>경쟁도 {item.comp}</span>
          <span className={analysis.chance === "높음" ? "text-[var(--accent)]" : "text-[var(--dim)]"}>노출 가능성 {analysis.chance}</span>
        </span>
        <span className="mt-2 block h-1.5 overflow-hidden rounded-full bg-[var(--surface2)]" aria-hidden="true">
          <span className="block h-full rounded-full" style={{ width: `${item.comp}%`, background: item.comp >= 60 ? "var(--coral)" : "var(--accent)" }} />
        </span>
        <span className="mt-2 block text-xs font-semibold text-[var(--dim)]">{reason}</span>
      </button>
      <div className="mt-2.5 flex flex-wrap items-center gap-1.5" aria-label="함께 볼 키워드">
        <span className="mono text-[10px] font-bold tracking-widest text-[var(--dim)]">함께 볼 키워드</span>
        {related.map((r) => <span key={r} className="rounded bg-[var(--surface2)] px-2 py-1 text-xs font-semibold text-[var(--dim)]">{r}</span>)}
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-dashed border-[var(--border)] pt-3">
        <button type="button" onClick={() => onFeedback("written")} className="rounded-full px-4 py-2 text-sm font-extrabold ring-1 ring-[var(--border)]">완료</button>
        <button type="button" onClick={() => onFeedback("notfit")} className="rounded-full px-4 py-2 text-sm font-extrabold ring-1 ring-[var(--border)]">패스</button>
        <button type="button" onClick={onSave} aria-pressed={saved} className={`flex items-center gap-1 rounded-full px-4 py-2 text-sm font-extrabold ring-1 ring-[var(--border)] ${saved ? "bg-[var(--surface2)]" : ""}`}>
          <Bookmark aria-hidden="true" className="h-4 w-4" />{saved ? "저장됨" : "저장"}
        </button>
        <button type="button" onClick={onToggle} aria-expanded={open} className="ml-auto rounded-full bg-[var(--text)] px-4 py-2 text-sm font-extrabold text-[var(--bg)]">
          {open ? "접기" : "키워드 열기"}
        </button>
      </div>

      {open && (
        <div className="mt-4 border-t border-[var(--border)] pt-4">
          <div className="rounded-lg bg-[var(--surface2)] p-3.5">
            <p className="text-sm font-extrabold">{analysis.verdict}</p>
            <p className="mt-1 text-sm leading-relaxed text-[var(--dim)]">{analysis.verdictDetail} 수치는 샘플 데이터예요.</p>
            <dl className="mt-3 grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
              <div><dt className="text-xs font-bold text-[var(--dim)]">월 검색량</dt><dd className="mt-0.5 font-extrabold">{fmt(item.vol)}회</dd><dd className="text-xs text-[var(--dim)]">모바일 {fmt(analysis.mobileVol)}</dd></div>
              <div><dt className="text-xs font-bold text-[var(--dim)]">최근 30일 발행</dt><dd className="mt-0.5 font-extrabold">{fmt(analysis.recent30Docs)}개</dd></div>
              <div><dt className="text-xs font-bold text-[var(--dim)]">첫 화면 블로그</dt><dd className="mt-0.5 font-extrabold">{analysis.firstPageBlogs}개</dd><dd className="text-xs text-[var(--dim)]">위 {analysis.topBlogs} · 아래 {analysis.bottomBlogs}</dd></div>
              <div><dt className="text-xs font-bold text-[var(--dim)]">최근 트렌드</dt><dd className="mt-0.5 font-extrabold" style={{ color: analysis.trendPct >= 0 ? "var(--accent)" : "var(--coral)" }}>{analysis.trendPct >= 0 ? "+" : ""}{analysis.trendPct}%</dd></div>
            </dl>
          </div>

          <h3 className="mt-5 text-base font-extrabold">네이버용 · 구글용 제목</h3>
          <p className="mt-1 text-sm leading-relaxed text-[var(--dim)]">
            네이버는 검색어를 앞에 두고 짧게, 구글은 검색 의도에 답하는 설명형으로 뽑았어요.
            후킹 라벨은 마감·금액이 실제 사실인 제목에만 붙어요.
          </p>
          <div className="mt-3 grid gap-3 lg:grid-cols-2">
            {titleList(naver, "네이버용", "N", "#03c75a", "네이버 블로그 · 짧고 자연스러운 한 문장",
              <div>
                <p className="text-xs font-extrabold">해시태그 10개 · 해시태그란에만 넣으세요</p>
                <p className="mt-1.5 flex flex-wrap gap-1">
                  {hashtags.map((h) => <span key={h} className="rounded-full bg-[var(--surface)] px-2 py-0.5 text-xs font-bold ring-1 ring-[var(--border)]">{h}</span>)}
                </p>
                <button type="button" onClick={() => onCopy(hashtags.join(" "), "해시태그 10개")} className="mt-2 rounded-full bg-[var(--surface)] px-3 py-1.5 text-xs font-extrabold ring-1 ring-[var(--border)]">해시태그 복사</button>
              </div>)}
            {titleList(google, "구글용", "G", "#4285f4", "워드프레스 · 티스토리 · 검색 의도 설명형",
              conf.slug ? (
                <div className="space-y-2.5 text-sm leading-relaxed">
                  <div>
                    <p className="text-xs font-extrabold">영문 슬러그</p>
                    <p className="mt-1 flex items-center justify-between gap-2">
                      <code className="mono break-all text-[13px] font-semibold">/{slugFor(item)}</code>
                      <button type="button" aria-label="영문 슬러그 복사" onClick={() => onCopy(slugFor(item), "슬러그")} className="shrink-0 rounded-full bg-[var(--surface)] px-3 py-1.5 text-xs font-extrabold ring-1 ring-[var(--border)]">복사</button>
                    </p>
                  </div>
                  <div>
                    <p className="text-xs font-extrabold">메타 설명 ({metaDescriptionFor(item).length}자)</p>
                    <p className="mt-1 text-[var(--dim)]">{metaDescriptionFor(item)}</p>
                    <button type="button" onClick={() => onCopy(metaDescriptionFor(item), "메타 설명")} className="mt-1.5 rounded-full bg-[var(--surface)] px-3 py-1.5 text-xs font-extrabold ring-1 ring-[var(--border)]">메타 설명 복사</button>
                  </div>
                </div>
              ) : <LockedBox feature="영문 슬러그와 메타 설명" planName="베이직" onPricing={onPricing} />)}
          </div>

          <div className="mt-5 grid gap-4 sm:grid-cols-2">
            <div>
              <SectionTitle right={conf.slug ? <button type="button" onClick={() => onCopy(outline.map((o) => `## ${o}`).join("\n"), "목차")} className="rounded-full bg-[var(--surface2)] px-3 py-1 text-xs font-extrabold">전체 복사</button> : undefined}>H2 목차</SectionTitle>
              {conf.slug ? (
                <ol className="mt-2 list-decimal space-y-1 pl-5 text-sm leading-relaxed">
                  {outline.map((o) => <li key={o}>{o}</li>)}
                </ol>
              ) : <div className="mt-2"><LockedBox feature="바로 쓰는 H2 목차" planName="베이직" onPricing={onPricing} /></div>}
            </div>
            <div>
              <SectionTitle>도입 첫 문장 · {blog.tone}</SectionTitle>
              {conf.slug ? (
                <p className="mt-2 rounded-lg bg-[var(--surface2)] p-3 text-sm leading-relaxed" style={{ borderLeft: `3px solid ${meta.color}` }}>
                  {introFor(item, blog.tone, experienced)}
                </p>
              ) : <div className="mt-2"><LockedBox feature="말투에 맞춘 도입 문장" planName="베이직" onPricing={onPricing} /></div>}
            </div>
          </div>

          <div className="mt-5">
            <SectionTitle>수익성 · 예상 CPC</SectionTitle>
            {conf.cpc ? (
              <div className="mt-2 grid grid-cols-3 gap-2">
                <div className="rounded-lg bg-[var(--surface2)] p-3"><p className="mono text-[10px] tracking-widest text-[var(--dim)]">예상 CPC</p><p className="mono mt-1 text-lg font-extrabold">{fmt(cpc.est)}<span className="text-xs font-semibold text-[var(--dim)]">원</span></p></div>
                <div className="rounded-lg bg-[var(--surface2)] p-3"><p className="mono text-[10px] tracking-widest text-[var(--dim)]">단가 범위</p><p className="mono mt-1 text-sm font-extrabold">{fmt(cpc.low)}~{fmt(cpc.high)}원</p></div>
                <div className="rounded-lg bg-[var(--surface2)] p-3">
                  <p className="mono text-[10px] tracking-widest text-[var(--dim)]">수익성 점수</p>
                  <p className="mono mt-1 text-lg font-extrabold">{cpc.profitability}<span className="text-xs font-semibold text-[var(--dim)]">/100</span></p>
                  <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-[var(--surface)]"><div className="h-full rounded-full bg-[var(--gold)]" style={{ width: `${cpc.profitability}%` }} /></div>
                </div>
                <p className="col-span-3 text-xs text-[var(--dim)]">분야별 광고 단가 범위로 계산한 추정치예요. 실제 수익은 순위와 클릭에 따라 달라져요.</p>
              </div>
            ) : <div className="mt-2"><LockedBox feature="예상 CPC 단가와 수익성 점수" planName="프로" onPricing={onPricing} /></div>}
          </div>

          <p className="mt-4 rounded-lg bg-[var(--surface2)] p-3 text-sm leading-relaxed"><strong>주의:</strong> {item.avoid}</p>
          <button type="button"
            onClick={() => onCopy(`[네이버용 제목]\n${naver[0] ?? item.kw}\n[해시태그]\n${hashtags.join(" ")}\n\n[구글용 제목]\n${google[0] ?? item.kw}${conf.slug ? `\n[슬러그] ${slugFor(item)}\n[메타 설명] ${metaDescriptionFor(item)}\n\n[H2 목차]\n${outline.map((o) => `- ${o}`).join("\n")}` : ""}`, "제목과 목차")}
            className="mt-3 rounded-full bg-[var(--surface2)] px-4 py-2 text-sm font-extrabold">
            네이버·구글 제목 한 번에 복사
          </button>
        </div>
      )}
    </li>
  );
}

function ScanTab({ blog, plan, experienced, setExperienced, scanCount, setScanCount, history, setHistory, savedSet, cardProps, onPricing, onNotice }: {
  blog: BlogProfile; plan: Plan; experienced: boolean; setExperienced: (v: boolean) => void;
  scanCount: number; setScanCount: (fn: (n: number) => number) => void;
  history: string[]; setHistory: (fn: (h: string[]) => string[]) => void;
  savedSet: Set<string>;
  cardProps: (s: Scored) => Omit<CardProps, "rank" | "open" | "onToggle">;
  onPricing: () => void; onNotice: (msg: string) => void;
}) {
  const [input, setInput] = useState("");
  const [catOverride, setCatOverride] = useState<Category | "auto">("auto");
  const [result, setResult] = useState<{ item: KeywordItem; detected: Category; confidence: number } | null>(null);
  const [open, setOpen] = useState(true);
  const conf = PLAN[plan];
  const remaining = conf.scans === Infinity ? "무제한" : `${Math.max(0, conf.scans - scanCount)}회 남음`;

  const runScan = (kwRaw: string) => {
    const kw = kwRaw.trim();
    if (kw.length < 2) { onNotice("키워드를 두 글자 이상 입력해 주세요."); return; }
    if (scanCount >= conf.scans) { onNotice(`${conf.name} 요금제는 하루 ${conf.scans}회까지 검사할 수 있어요.`); onPricing(); return; }
    const detected = detectCategory(kw);
    const cat = catOverride === "auto" ? detected.cat : catOverride;
    const item = customKeywordItem(kw, cat);
    setResult({ item: { ...item, cat }, detected: detected.cat, confidence: detected.confidence });
    setOpen(true);
    setScanCount((n) => n + 1);
    setHistory((h) => [kw, ...h.filter((x) => x !== kw)].slice(0, 8));
  };

  return (
    <section className="pt-6" aria-label="직접 검사">
      <p className="mono text-[11px] tracking-[0.16em] text-[var(--dim)]">DESK 02 · 직접 검사</p>
      <h1 className="mt-2 text-[28px] font-extrabold leading-tight tracking-tight">키워드 하나를 넣어 보세요</h1>
      <p className="mt-2 max-w-xl text-[15px] leading-relaxed text-[var(--dim)]">
        분야를 자동으로 판별해 네이버·구글 제목, 해시태그, 영문 슬러그까지 만들어요.
        함께 볼 키워드는 같은 분야에서 기한 걸린 것부터 보여 드려요.
      </p>
      <form className="mt-5 rounded-[var(--radius)] bg-[var(--surface)] p-4 ring-1 ring-[var(--border)]"
        onSubmit={(e: FormEvent) => { e.preventDefault(); runScan(input); }}>
        <label htmlFor="scan-kw" className="sr-only">검사할 키워드</label>
        <div className="flex gap-2">
          <div className="relative min-w-0 flex-1">
            <Search aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--dim)]" />
            <input id="scan-kw" value={input} onChange={(e) => setInput(e.target.value)} maxLength={40}
              placeholder="예: 자동차세 연납" enterKeyHint="search"
              className="w-full rounded-xl bg-[var(--surface2)] py-3 pl-9 pr-3 text-base ring-1 ring-[var(--border)]" />
          </div>
          <button type="submit" className="shrink-0 rounded-xl bg-[var(--text)] px-5 py-3 text-sm font-extrabold text-[var(--bg)]">검사</button>
        </div>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <div>
            <label htmlFor="scan-cat" className="text-xs font-extrabold text-[var(--dim)]">분야</label>
            <select id="scan-cat" value={catOverride} onChange={(e) => setCatOverride(e.target.value as Category | "auto")}
              className="mt-1.5 w-full rounded-lg bg-[var(--surface2)] px-3 py-2 text-sm font-bold">
              <option value="auto">자동 판별</option>
              {CATEGORIES.map((c) => <option key={c} value={c}>{CATEGORY_META[c].label}</option>)}
            </select>
          </div>
          <div>
            <p className="text-xs font-extrabold text-[var(--dim)]">지금 조건</p>
            <p className="mt-1.5 text-sm font-semibold">{blog.name} · {blog.level} · {blog.tone}</p>
            <label className="mt-2 flex items-center gap-2 text-sm font-semibold">
              <input type="checkbox" checked={experienced} onChange={(e) => setExperienced(e.target.checked)} className="h-4 w-4" />
              이 주제, 직접 경험했어요
            </label>
          </div>
        </div>
        <p className="mono mt-3 text-right text-[11px] text-[var(--dim)]">오늘 검사 {scanCount}회 · {remaining}</p>
      </form>

      {result && (
        <div className="mt-5">
          <p className="mb-2 flex flex-wrap items-center gap-2 text-sm">
            <span className="font-extrabold">판별 결과</span>
            <span className="rounded-full bg-[var(--surface)] px-2.5 py-1 text-xs font-extrabold ring-1 ring-[var(--border)]">
              {CATEGORY_META[result.item.cat].label}{catOverride === "auto" ? (result.confidence > 0 ? " · 자동 판별" : " · 기본값, 분야를 직접 골라 보세요") : " · 직접 지정"}
            </span>
            <span className="text-xs text-[var(--dim)]">수치는 샘플 분석값이에요</span>
          </p>
          <ol className="grid gap-3">
            <KeywordCard
              {...cardProps({ item: result.item, fit: Math.max(55, Math.min(97, 100 - result.item.comp)), reason: "직접 검사한 키워드예요" })}
              rank={0} open={open} onToggle={() => setOpen((v) => !v)}
              saved={savedSet.has(`${blog.key}::${result.item.kw}`)} />
          </ol>
        </div>
      )}

      {history.length > 0 && (
        <div className="mt-7">
          <h2 className="text-lg font-extrabold">최근 검사</h2>
          <ul className="mt-2 divide-y divide-[var(--border)] rounded-[var(--radius)] bg-[var(--surface)] px-4 ring-1 ring-[var(--border)]">
            {history.map((h) => (
              <li key={h}>
                <button type="button" onClick={() => { setInput(h); runScan(h); }} className="flex w-full items-center justify-between py-3 text-left text-sm font-bold">
                  {h}<span className="text-xs font-semibold text-[var(--dim)]">다시 검사</span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}

interface SavedState {
  saved: { id: number; blogKey: string; blogName: string; keyword: string; title: string }[];
  feedback: { blogKey: string; keyword: string; kind: string }[];
  notes: { id: number; text: string }[];
}

function SavedTab({ state, blog, onCopy, onUnsave, onClearFeedback, invalidate, onNotice }: {
  state: SavedState | undefined; blog: BlogProfile;
  onCopy: (text: string, label: string) => void;
  onUnsave: (s: { blogKey: string; blogName: string; keyword: string; title: string }) => void;
  onClearFeedback: (keyword: string) => void;
  invalidate: () => void; onNotice: (msg: string) => void;
}) {
  const [noteText, setNoteText] = useState("");
  const [noteError, setNoteError] = useState("");
  const addNote = useMutation({
    mutationFn: (text: string) => api.addNote({ text }),
    onSuccess: () => { setNoteText(""); onNotice("개선 메모를 남겼어요."); },
    onError: () => setNoteError("메모를 저장하지 못했어요."),
    onSettled: invalidate,
  });
  const deleteNote = useMutation({
    mutationFn: (id: number) => api.deleteNote({ id }),
    onError: () => onNotice("메모를 지우지 못했어요."),
    onSettled: invalidate,
  });
  const saved = state?.saved ?? [];
  const excludedHere = (state?.feedback ?? []).filter((f) => f.blogKey === blog.key);

  return (
    <section className="pt-6" aria-label="저장함">
      <p className="mono text-[11px] tracking-[0.16em] text-[var(--dim)]">DESK 03 · 저장함</p>
      <h1 className="mt-2 text-[28px] font-extrabold leading-tight tracking-tight">저장한 키워드</h1>
      {saved.length === 0 ? (
        <p className="mt-4 rounded-[var(--radius)] bg-[var(--surface)] p-5 text-sm leading-relaxed text-[var(--dim)] ring-1 ring-[var(--border)]">
          아직 저장한 키워드가 없어요. 추천 카드에서 「저장」을 눌러 보세요.
        </p>
      ) : (
        <ul className="mt-4 grid gap-3 md:grid-cols-2">
          {saved.map((s) => (
            <li key={s.id} className="rounded-[var(--radius)] bg-[var(--surface)] p-4 ring-1 ring-[var(--border)]">
              <p className="text-xs font-bold text-[var(--accent)]">{s.blogName}</p>
              <p className="mt-1 text-lg font-extrabold">{s.keyword}</p>
              {s.title && <p className="mt-1 text-sm leading-relaxed text-[var(--dim)]">{s.title}</p>}
              <div className="mt-3 flex gap-2">
                <button type="button" onClick={() => onCopy(s.title || s.keyword, "제목")} className="rounded-full bg-[var(--surface2)] px-4 py-2 text-sm font-bold">제목 복사</button>
                <button type="button" aria-label={`${s.keyword} 저장 취소`}
                  onClick={() => onUnsave({ blogKey: s.blogKey, blogName: s.blogName, keyword: s.keyword, title: s.title })}
                  className="rounded-full px-4 py-2 text-sm font-bold text-[var(--coral)] ring-1 ring-[var(--border)]">저장 취소</button>
              </div>
            </li>
          ))}
        </ul>
      )}

      <h2 className="mt-9 text-xl font-extrabold">{blog.name}에서 뺀 키워드</h2>
      {excludedHere.length === 0 ? (
        <p className="mt-2 text-sm text-[var(--dim)]">완료나 패스로 표시한 키워드가 여기 모여요.</p>
      ) : (
        <ul className="mt-3 divide-y divide-[var(--border)] rounded-[var(--radius)] bg-[var(--surface)] px-4 ring-1 ring-[var(--border)]">
          {excludedHere.map((f) => (
            <li key={`${f.blogKey}-${f.keyword}`} className="flex items-center justify-between gap-3 py-3">
              <span className="min-w-0 text-sm font-bold">{f.keyword}
                <span className="ml-2 text-xs font-semibold text-[var(--dim)]">{f.kind === "written" ? "완료" : "패스"}</span>
              </span>
              <button type="button" onClick={() => onClearFeedback(f.keyword)} aria-label={`${f.keyword} 제외 풀기`}
                className="shrink-0 rounded-full bg-[var(--surface2)] px-3.5 py-1.5 text-xs font-extrabold">다시 추천받기</button>
            </li>
          ))}
        </ul>
      )}

      <h2 className="mt-9 text-xl font-extrabold">써 보며 찾은 개선점</h2>
      <p className="mt-1 text-sm text-[var(--dim)]">아쉬운 점을 적어 두면 다음 개선에 바로 반영할 수 있어요.</p>
      <form className="mt-3" onSubmit={(e: FormEvent) => {
        e.preventDefault();
        if (!noteText.trim()) { setNoteError("개선점을 한 줄 적어 주세요."); return; }
        setNoteError(""); addNote.mutate(noteText.trim());
      }}>
        <label htmlFor="note" className="text-sm font-bold">개선 메모</label>
        <div className="mt-1.5 flex gap-2">
          <input {...FIELDS.addNote.text} id="note" value={noteText} onChange={(e) => setNoteText(e.target.value)}
            placeholder="예: 경쟁도가 뭔지 설명이 필요해요"
            className="min-w-0 flex-1 rounded-[var(--radius)] bg-[var(--surface)] px-3 py-2.5 ring-1 ring-[var(--border)]" />
          <button type="submit" disabled={addNote.isPending} className="shrink-0 rounded-[var(--radius)] bg-[var(--accent)] px-5 py-2.5 font-bold text-[var(--on-accent)] disabled:opacity-50">남기기</button>
        </div>
        {noteError && <p role="alert" className="mt-1.5 text-sm font-semibold text-[var(--coral)]">{noteError}</p>}
      </form>
      <ul className="mt-4 space-y-2">
        {(state?.notes ?? []).map((n) => (
          <li key={n.id} className="flex items-start justify-between gap-3 rounded-[var(--radius)] bg-[var(--surface)] p-3.5 ring-1 ring-[var(--border)]">
            <span className="text-sm leading-relaxed">{n.text}</span>
            <button type="button" aria-label="개선 메모 삭제" onClick={() => deleteNote.mutate(n.id)} className="shrink-0 px-2 text-sm font-bold text-[var(--dim)]">삭제</button>
          </li>
        ))}
      </ul>
    </section>
  );
}

function PricingTab({ plan, onPick }: { plan: Plan; onPick: (p: Plan) => void }) {
  const [yearly, setYearly] = useState(false);
  const rows: [string, string, string, string][] = [
    ["맞춤 키워드", "3개", "8개", "전체"],
    ["네이버·구글 제목", "각 1개", "각 3개", "각 3개"],
    ["해시태그 10개", "열림", "열림", "열림"],
    ["영문 슬러그·메타 설명", "—", "열림", "열림"],
    ["H2 목차·도입 문장", "—", "열림", "열림"],
    ["기한·금액 후킹 라벨", "—", "열림", "열림"],
    ["예상 CPC·수익성", "—", "—", "열림"],
    ["주간 발행표", "—", "—", "열림"],
    ["직접 검사", "하루 3회", "하루 10회", "무제한"],
  ];
  return (
    <section className="pt-6" aria-label="요금제">
      <p className="mono text-[11px] tracking-[0.16em] text-[var(--dim)]">DESK 04 · 요금제</p>
      <h1 className="mt-2 text-[28px] font-extrabold leading-tight tracking-tight">쓰는 만큼 열립니다</h1>
      <p className="mt-2 max-w-xl text-[15px] leading-relaxed text-[var(--dim)]">
        하루 세 개로 시작해도 되고, 매일 쓰는 사람은 베이직부터, 수익까지 계산하는 운영자는 프로예요.
        프로토타입이라 실제 결제는 없어요. 바꿔 보면 잠금이 어떻게 풀리는지 확인할 수 있어요.
      </p>
      <div className="mt-4 flex items-center gap-3">
        <div className="flex rounded-full border border-[var(--border)] bg-[var(--surface)] p-1" role="group" aria-label="결제 주기">
          {([["월간", false], ["연간", true]] as [string, boolean][]).map(([label, value]) => (
            <button key={label} type="button" aria-pressed={yearly === value} onClick={() => setYearly(value)}
              className={`rounded-full px-4 py-1.5 text-sm font-extrabold ${yearly === value ? "bg-[var(--text)] text-[var(--bg)]" : "text-[var(--dim)]"}`}>{label}</button>
          ))}
        </div>
        <span className="mono text-[11px] font-bold text-[var(--gold)]">연간 결제 시 2개월 무료</span>
      </div>

      <div className="mt-5 grid gap-3 md:grid-cols-3">
        {(Object.keys(PLAN) as Plan[]).map((key) => {
          const p = PLAN[key];
          const current = plan === key;
          const price = yearly ? p.priceYear : p.price;
          return (
            <article key={key} className={`relative flex flex-col rounded-[var(--radius)] bg-[var(--surface)] p-5 ring-1 ${current ? "ring-2 ring-[var(--text)]" : "ring-[var(--border)]"}`}>
              {current && <span className="mono absolute right-4 top-4 text-[10px] font-bold tracking-widest text-[var(--accent)]">CURRENT</span>}
              <p className="mono text-[10px] tracking-[0.14em] text-[var(--dim)]">{key === "pro" ? "MOST POWERFUL" : key === "basic" ? "FOR DAILY WRITERS" : "START"}</p>
              <h2 className="mt-1.5 text-xl font-extrabold">{p.name}</h2>
              <p className="mt-0.5 text-sm text-[var(--dim)]">{p.tagline}</p>
              <p className="mono mt-3 text-[26px] font-extrabold leading-none">
                {p.price === 0 ? "0원" : `${fmt(price)}원`}
                {p.price > 0 && <span className="ml-1 text-sm font-semibold text-[var(--dim)]">/ {yearly ? "년" : "월"}</span>}
              </p>
              <p className="mono mt-1.5 h-4 text-[11px] text-[var(--dim)]">
                {p.price === 0 ? "카드 등록 없이 시작" : yearly ? `월 ${fmt(Math.round(p.priceYear / 12))}원꼴` : `연간 ${fmt(p.priceYear)}원`}
              </p>
              <ul className="mt-4 flex-1 space-y-2">
                {p.features.map((f) => (
                  <li key={f} className="flex gap-2 text-sm leading-relaxed">
                    <span aria-hidden="true" className="font-extrabold text-[var(--accent)]">✓</span>{f}
                  </li>
                ))}
              </ul>
              <button type="button" disabled={current} onClick={() => onPick(key)}
                className={`mt-5 w-full rounded-full py-3 text-sm font-extrabold ${current ? "bg-[var(--surface2)] text-[var(--dim)]" : key === "pro" ? "bg-[var(--text)] text-[var(--bg)]" : "ring-1 ring-[var(--border)]"}`}>
                {current ? "사용 중" : key === "free" ? "무료로 전환" : "이 플랜으로 체험"}
              </button>
              {p.price > 0 && <p className="mt-2 text-center text-xs text-[var(--dim)]">14일 무료 체험 후 월 {fmt(p.price)}원</p>}
            </article>
          );
        })}
      </div>

      <div className="mt-6 overflow-hidden rounded-[var(--radius)] bg-[var(--surface)] ring-1 ring-[var(--border)]">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-[var(--border)] text-left">
              <th className="mono px-4 py-3 text-[11px] tracking-widest text-[var(--dim)]">기능</th>
              <th className="px-2 py-3 text-center font-extrabold">Free</th>
              <th className="px-2 py-3 text-center font-extrabold">베이직</th>
              <th className="px-2 py-3 text-center font-extrabold">프로</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(([label, free, basic, pro]) => (
              <tr key={label} className="border-b border-[var(--border)] last:border-0">
                <td className="px-4 py-2.5 font-semibold">{label}</td>
                {[free, basic, pro].map((v, i) => (
                  <td key={i} className={`px-2 py-2.5 text-center ${v === "—" ? "text-[var(--dim)]" : "font-bold"}`}>{v}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="mt-6 grid gap-2.5">
        {[
          ["요금제를 바꾸면 기록은 어떻게 되나요?", "저장한 키워드, 완료·패스 표시, 개선 메모는 그대로 남고 열리는 범위만 달라져요."],
          ["네이버와 구글 제목은 어떻게 다른가요?", "네이버는 검색어를 앞에 두고 짧게, 구글은 검색 의도에 답하는 설명형으로 따로 뽑아요. 후킹은 마감·금액이 실제 사실일 때만 걸어요."],
          ["예상 CPC와 수익성 점수는 무엇인가요?", "분야별 광고 단가 범위와 기한 여부를 함께 계산한 추정치예요. 실제 수익은 순위와 광고 클릭에 따라 달라져요."],
          ["연관검색어는 실시간인가요?", "아직 아니에요. 네이버 자동완성 직접 호출은 약관 위험이 있어, 지금은 같은 분야 키워드를 함께 보여 드리고 실제 데이터 연결 단계에서 출처와 함께 교체할 예정이에요."],
        ].map(([q, a]) => (
          <details key={q} className="rounded-[var(--radius)] bg-[var(--surface)] px-4 py-3 ring-1 ring-[var(--border)]">
            <summary className="cursor-pointer text-sm font-extrabold">{q}</summary>
            <p className="mt-2 text-sm leading-relaxed text-[var(--dim)]">{a}</p>
          </details>
        ))}
      </div>
      <p className="mt-5 text-sm leading-relaxed text-[var(--dim)]">
        키워드 분석과 AI 글쓰기를 묶은 기존 도구는 월 37,900원부터예요.
        이 앱은 키워드 판단 하나로 좁혀 절반 이하 가격을 노려요.
      </p>
    </section>
  );
}

function BlogForm({ onCreated, invalidate }: { onCreated: (id: number) => void; invalidate: () => void }) {
  const [name, setName] = useState("");
  const [topic, setTopic] = useState<Category>("경제");
  const [level, setLevel] = useState<Level>("성장");
  const [written, setWritten] = useState("");
  const [tone, setTone] = useState(TONES[0] ?? "담백한 정보형");
  const [cadence, setCadence] = useState("매일 1편");
  const [error, setError] = useState("");
  const create = useMutation({
    mutationFn: () => api.createBlog({ name: name.trim(), topic, level, writtenTopics: written, tone, cadence }),
    onSuccess: (res) => onCreated(res.id),
    onError: () => setError("등록하지 못했어요. 다시 눌러 주세요."),
    onSettled: invalidate,
  });
  const inputCls = "mt-1.5 w-full rounded-lg bg-[var(--surface2)] px-3 py-2.5 ring-1 ring-[var(--border)]";
  return (
    <form className="mt-3 rounded-[var(--radius)] bg-[var(--surface)] p-4 ring-1 ring-[var(--border)]"
      onSubmit={(e: FormEvent) => {
        e.preventDefault();
        if (!name.trim()) { setError("블로그 이름을 입력해 주세요."); return; }
        setError(""); create.mutate();
      }}>
      <h3 className="font-extrabold">새 블로그 등록</h3>
      <p className="mt-1 text-sm text-[var(--dim)]">등록하면 이미 쓴 글까지 반영해 키워드를 골라 드려요. 이름은 나만 봐요.</p>
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <div>
          <label htmlFor="blog-name" className="text-sm font-bold">블로그 이름</label>
          <input {...FIELDS.createBlog.name} id="blog-name" value={name} onChange={(e) => setName(e.target.value)}
            placeholder="예: 내 여행 블로그" className={inputCls} />
        </div>
        <div>
          <label htmlFor="blog-topic" className="text-sm font-bold">주제</label>
          <select id="blog-topic" value={topic} onChange={(e) => setTopic(e.target.value as Category)} className={inputCls}>
            {CATEGORIES.map((c) => <option key={c} value={c}>{CATEGORY_META[c].label}</option>)}
          </select>
        </div>
        <div>
          <label htmlFor="blog-level" className="text-sm font-bold">지수 수준</label>
          <select id="blog-level" value={level} onChange={(e) => setLevel(e.target.value as Level)} className={inputCls}>
            {LEVELS.map((l) => <option key={l} value={l}>{l} · {LEVEL_DESC[l]}</option>)}
          </select>
        </div>
        <div>
          <label htmlFor="blog-tone" className="text-sm font-bold">말투</label>
          <select id="blog-tone" value={tone} onChange={(e) => setTone(e.target.value)} className={inputCls}>
            {TONES.map((t) => <option key={t} value={t}>{t}</option>)}
          </select>
        </div>
        <div className="sm:col-span-2">
          <label htmlFor="blog-written" className="text-sm font-bold">이미 쓴 글 (쉼표로 구분)</label>
          <input {...FIELDS.createBlog.writtenTopics} id="blog-written" value={written} onChange={(e) => setWritten(e.target.value)}
            placeholder="예: 연말정산, 종부세" className={inputCls} />
        </div>
        <div>
          <label htmlFor="blog-cadence" className="text-sm font-bold">발행 주기</label>
          <select id="blog-cadence" value={cadence} onChange={(e) => setCadence(e.target.value)} className={inputCls}>
            {["매일 1편", "주 3편", "주 1편"].map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
        </div>
      </div>
      {error && <p role="alert" className="mt-2 text-sm font-semibold text-[var(--coral)]">{error}</p>}
      <button type="submit" disabled={create.isPending} className="mt-4 rounded-full bg-[var(--accent)] px-6 py-2.5 text-sm font-extrabold text-[var(--on-accent)] disabled:opacity-50">
        등록하고 추천 보기
      </button>
    </form>
  );
}
