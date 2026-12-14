import { describe, expect, test } from "bun:test";
import { newUser, setup } from "./helpers";

const economy = { blogKey: "cat-economy", filter: "all" };

describe("사용자별 데이터", () => {
  test("다른 사용자의 블로그·저장·메모는 보이지도 지워지지도 않는다", async () => {
    const app = setup();
    const a = await newUser(app);
    const b = await newUser(app);
    const blog = await a.c.call("createBlog", { name: "내 블로그", topic: "경제", level: "성장", writtenTopics: "", tone: "담백한 정보형", cadence: "매일 1편" });
    await a.c.call("toggleSave", { blogKey: "cat-economy", keyword: "아무 키워드", title: "" });
    const note = await a.c.call("addNote", { text: "메모" });

    const bs = (await b.c.call("getState")).data;
    expect(bs.blogs).toHaveLength(0);
    expect(bs.saved).toHaveLength(0);
    expect(bs.notes).toHaveLength(0);

    await b.c.call("deleteBlog", { id: blog.data.id });
    await b.c.call("deleteNote", { id: note.data.id });
    expect((await b.c.call("getHome", { ...economy, blogKey: `my-${blog.data.id}` })).status).toBe(404);
    const as = (await a.c.call("getState")).data;
    expect(as.blogs).toHaveLength(1);
    expect(as.notes).toHaveLength(1);
  });
});

describe("요금제 잠금", () => {
  test("Free는 분야별 3개만 받고, 잠긴 키워드 이름·CPC·목차·주간표는 응답에 없다", async () => {
    const app = setup();
    const { c } = await newUser(app);
    const res = await c.raw("/api/actions", { action: "getHome", args: economy });
    const text = await res.text();
    const home = JSON.parse(text);
    expect(home.cards).toHaveLength(3);
    expect(home.lockedCount).toBeGreaterThan(0);
    expect(home.weekly).toBeNull();
    for (const card of home.cards) {
      expect(card.cpc).toBeNull();
      expect(card.seo).toBeNull();
      expect(card.naverTitles).toHaveLength(1);
      for (const r of card.related) expect(home.cards.map((x: any) => x.kw)).toContain(r);
    }
    // 프로 계정으로 본 같은 분야의 나머지 키워드가 Free 응답 어디에도 없어야 합니다.
    const pro = await newUser(app, "pro");
    const all = (await pro.c.call("getHome", economy)).data.cards.map((x: any) => x.kw);
    const locked = all.filter((kw: string) => !home.cards.some((x: any) => x.kw === kw));
    expect(locked.length).toBeGreaterThan(0);
    for (const kw of locked) expect(text).not.toContain(kw);
  });

  test("완료·패스로 빼도 그날 새 키워드는 더 열리지 않는다", async () => {
    const app = setup();
    const { c } = await newUser(app);
    const first = (await c.call("getHome", economy)).data;
    const seen = new Set<string>(first.cards.map((x: any) => x.kw));
    for (let round = 0; round < 4; round++) {
      const h = (await c.call("getHome", economy)).data;
      for (const card of h.cards) {
        seen.add(card.kw);
        await c.call("setFeedback", { blogKey: "cat-economy", keyword: card.kw, kind: round % 2 ? "notfit" : "written" });
      }
    }
    for (const f of ["deadline", "blue", "chance", "all"]) {
      for (const card of (await c.call("getHome", { ...economy, filter: f })).data.cards) seen.add(card.kw);
    }
    for (const level of ["신생", "성장", "준최적", "최적"]) {
      for (const card of (await c.call("getHome", { ...economy, level })).data.cards) seen.add(card.kw);
    }
    expect(seen.size).toBe(3);
  });

  test("베이직은 슬러그·목차가 열리고 CPC·주간표는 잠겨 있다", async () => {
    const app = setup();
    const { c } = await newUser(app, "basic");
    const home = (await c.call("getHome", economy)).data;
    expect(home.cards.length).toBeLessThanOrEqual(8);
    expect(home.cards[0].seo?.slug).toBeTruthy();
    expect(home.cards[0].naverTitles.length).toBe(3);
    expect(home.cards[0].cpc).toBeNull();
    expect(home.weekly).toBeNull();
  });

  test("프로는 CPC와 주간표를 받는다", async () => {
    const app = setup();
    const { c } = await newUser(app, "pro");
    const home = (await c.call("getHome", economy)).data;
    expect(home.cards[0].cpc?.est).toBeGreaterThan(0);
    expect(home.weekly).toHaveLength(7);
  });
});

describe("직접 검사 한도", () => {
  test("Free는 하루 3회, 같은 키워드 재검사는 횟수를 쓰지 않는다", async () => {
    const app = setup();
    const { c } = await newUser(app);
    const scan = (keyword: string) => c.call("scanKeyword", { blogKey: "cat-economy", keyword });
    expect((await scan("자동차세 연납")).status).toBe(200);
    expect((await scan("자동차세 연납")).status).toBe(200);
    expect((await scan("자동차세  연납")).status).toBe(200);
    expect((await scan("아이폰 배터리")).status).toBe(200);
    const third = await scan("겨울 결로");
    expect(third.status).toBe(200);
    expect(third.data.scansToday).toBe(3);
    const fourth = await scan("노트북 추천");
    expect(fourth.status).toBe(402);
    expect((await c.call("getState")).data.scansToday).toBe(3);
  });

  test("글자 없는 입력은 받지 않는다", async () => {
    const app = setup();
    const { c } = await newUser(app);
    expect((await c.call("scanKeyword", { blogKey: "cat-economy", keyword: "!!@@##" })).status).toBe(400);
  });
});
