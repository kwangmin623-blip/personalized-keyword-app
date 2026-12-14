import { describe, expect, test } from "bun:test";
import { Client, newUser, setup } from "./helpers";

describe("계정과 세션", () => {
  test("새 계정은 Free로 시작하고, 쿠키는 HttpOnly다", async () => {
    const app = setup();
    const c = new Client(app.fetch);
    const res = await c.raw("/api/auth/signup", { email: "A@Example.com ", password: "correct-horse-1" });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ user: { email: "a@example.com", plan: "free" } });
    const cookie = res.headers.get("set-cookie") ?? "";
    expect(cookie).toContain("HttpOnly");
    expect(cookie).toContain("SameSite=Lax");
    expect(cookie).toContain("Secure");
    const me = await c.raw("/api/me");
    expect(me.status).toBe(200);
  });

  test("짧은 비밀번호와 중복 가입을 막는다", async () => {
    const app = setup();
    const c = new Client(app.fetch);
    expect((await c.raw("/api/auth/signup", { email: "b@example.com", password: "short" })).status).toBe(400);
    expect((await c.raw("/api/auth/signup", { email: "b@example.com", password: "long-enough-1" })).status).toBe(200);
    expect((await new Client(app.fetch).raw("/api/auth/signup", { email: "B@example.com", password: "long-enough-2" })).status).toBe(409);
  });

  test("로그인 실패는 같은 문구이고, 여러 번 틀리면 잠시 막는다", async () => {
    const app = setup();
    await new Client(app.fetch).raw("/api/auth/signup", { email: "c@example.com", password: "long-enough-1" });
    const c = new Client(app.fetch);
    const wrong: any = await (await c.raw("/api/auth/login", { email: "c@example.com", password: "wrong-pass-1" })).json();
    const none: any = await (await c.raw("/api/auth/login", { email: "nobody@example.com", password: "wrong-pass-1" })).json();
    expect(wrong.error).toBe(none.error);
    for (let i = 0; i < 9; i++) await c.raw("/api/auth/login", { email: "c@example.com", password: "wrong-pass-1" });
    const blocked = await c.raw("/api/auth/login", { email: "c@example.com", password: "long-enough-1" });
    expect(blocked.status).toBe(429);
  });

  test("로그아웃하면 세션이 끊긴다", async () => {
    const app = setup();
    const { c } = await newUser(app);
    const cookie = c.cookie;
    await c.raw("/api/auth/logout", {});
    const again = new Client(app.fetch);
    again.cookie = cookie;
    expect((await again.call("getState")).status).toBe(401);
  });

  test("로그인 없이, 또는 다른 사이트에서 온 요청은 거절한다", async () => {
    const app = setup();
    expect((await new Client(app.fetch).call("getState")).status).toBe(401);
    const { c } = await newUser(app);
    expect((await c.raw("/api/actions", { action: "getState", args: {} }, { origin: "https://evil.example" })).status).toBe(403);
  });

  test("요금제를 바꾸는 액션은 없다", async () => {
    const app = setup();
    const { c } = await newUser(app);
    const res = await c.call("setPlan", { plan: "pro" });
    expect(res.status).toBe(404);
    expect((await c.call("getState")).data.plan).toBe("free");
  });
});
