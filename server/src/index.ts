// 독립 실행 서버: 로그인, 서버 액션, 빌드된 화면 파일을 한 곳에서 제공합니다.
//   bun run start            (기본 포트 3000, DB는 data/app.db)
// 환경 변수: PORT, DB_PATH, COOKIE_SECURE=0(로컬 http 테스트용), TRUST_PROXY=1(프록시 뒤에서 실제 IP 사용)
import { existsSync } from "node:fs";
import { join, normalize, resolve } from "node:path";
import { Actions } from "./actions";
import {
  LoginLimiter, SESSION_COOKIE, SESSION_DAYS, createSession, deleteSession, login, purgeExpiredSessions,
  signup, userFromToken,
} from "./auth";
import { openDb, type DB } from "./db";
import { ActionError } from "./errors";

const DIST = resolve(import.meta.dir, "../../client/dist");

const SECURITY_HEADERS: Record<string, string> = {
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "DENY",
  "Referrer-Policy": "same-origin",
  "Content-Security-Policy": "default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",
};

function json(data: unknown, status = 200, extra: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", ...SECURITY_HEADERS, ...extra },
  });
}

function readCookie(req: Request, name: string): string | undefined {
  const header = req.headers.get("cookie");
  if (!header) return undefined;
  for (const part of header.split(";")) {
    const [k, ...v] = part.trim().split("=");
    if (k === name) return decodeURIComponent(v.join("="));
  }
  return undefined;
}

function isLocal(req: Request): boolean {
  const host = new URL(req.url).hostname;
  return host === "localhost" || host === "127.0.0.1" || host === "[::1]";
}

function sessionCookie(req: Request, token: string, maxAgeSec: number): string {
  const secure = process.env.COOKIE_SECURE === "0" || (process.env.COOKIE_SECURE !== "1" && isLocal(req)) ? "" : "; Secure";
  return `${SESSION_COOKIE}=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAgeSec}${secure}`;
}

/** 다른 사이트에서 보낸 요청(CSRF)을 막습니다. 브라우저는 POST에 Origin을 붙입니다. */
function sameOrigin(req: Request): boolean {
  const origin = req.headers.get("origin");
  if (!origin) return false;
  try {
    const allowed = process.env.APP_ORIGIN;
    if (allowed) return origin === allowed;
    return new URL(origin).host === (req.headers.get("host") ?? new URL(req.url).host);
  } catch {
    return false;
  }
}

async function readJson(req: Request): Promise<unknown> {
  const text = await req.text();
  if (text.length > 20_000) throw new ActionError("BAD_REQUEST", "요청이 너무 커요.");
  try { return text ? JSON.parse(text) : {}; } catch { throw new ActionError("BAD_REQUEST", "요청 형식이 잘못됐어요."); }
}

export interface AppOptions { clientIp?: (req: Request) => string }

export function createApp(db: DB, opts: AppOptions = {}) {
  const limiter = new LoginLimiter();
  const ipOf = (req: Request) =>
    (process.env.TRUST_PROXY === "1" ? req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() : undefined)
    ?? opts.clientIp?.(req) ?? "unknown";

  async function handleApi(req: Request, path: string): Promise<Response> {
    if (req.method !== "GET" && !sameOrigin(req)) return json({ error: "허용되지 않은 요청이에요." }, 403);
    const token = readCookie(req, SESSION_COOKIE);

    if (path === "/api/auth/signup" && req.method === "POST") {
      const user = await signup(db, await readJson(req));
      const s = await createSession(db, user.id);
      return json({ user: { email: user.email, plan: user.plan } }, 200, { "Set-Cookie": sessionCookie(req, s.token, SESSION_DAYS * 86400) });
    }
    if (path === "/api/auth/login" && req.method === "POST") {
      const body = (await readJson(req)) as { email?: unknown };
      const key = `${ipOf(req)}|${String(body?.email ?? "").trim().toLowerCase()}`;
      if (limiter.blocked(key)) throw new ActionError("RATE_LIMIT", "로그인 시도가 너무 많아요. 15분 뒤에 다시 해 주세요.");
      try {
        const user = await login(db, body);
        limiter.reset(key);
        const s = await createSession(db, user.id);
        return json({ user: { email: user.email, plan: user.plan } }, 200, { "Set-Cookie": sessionCookie(req, s.token, SESSION_DAYS * 86400) });
      } catch (e) {
        limiter.fail(key);
        throw e;
      }
    }
    if (path === "/api/auth/logout" && req.method === "POST") {
      await deleteSession(db, token);
      return json({ ok: true }, 200, { "Set-Cookie": sessionCookie(req, "", 0) });
    }

    const user = await userFromToken(db, token);
    if (path === "/api/me" && req.method === "GET") {
      return user ? json({ user: { email: user.email, plan: user.plan } }) : json({ user: null }, 401);
    }
    if (path === "/api/actions" && req.method === "POST") {
      if (!user) throw new ActionError("UNAUTHORIZED", "로그인이 필요해요.");
      const body = (await readJson(req)) as { action?: unknown; args?: unknown };
      const name = typeof body?.action === "string" ? body.action : "";
      if (!Object.hasOwn(Actions, name)) throw new ActionError("NOT_FOUND", "알 수 없는 요청이에요.");
      const def = Actions[name as keyof typeof Actions];
      const parsed = def.request.safeParse(body.args ?? {});
      if (!parsed.success) throw new ActionError("BAD_REQUEST", parsed.error.issues[0]?.message ?? "입력을 확인해 주세요.");
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const result = await (def.handler as any)({ db, userId: user.id, plan: user.plan }, parsed.data);
      return json(result);
    }
    return json({ error: "찾을 수 없어요." }, 404);
  }

  function serveStatic(path: string): Response {
    let decoded: string;
    try { decoded = decodeURIComponent(path); } catch { return new Response("잘못된 주소예요.", { status: 400, headers: SECURITY_HEADERS }); }
    const rel = normalize(decoded).replace(/^(\.\.[/\\])+/, "");
    let file = join(DIST, rel);
    if (!file.startsWith(DIST) || rel.endsWith("/") || !existsSync(file)) file = join(DIST, "index.html");
    if (!existsSync(file)) return new Response("화면 파일이 없어요. 먼저 bun run build를 실행해 주세요.", { status: 503 });
    const immutable = /\/assets\//.test(file);
    return new Response(Bun.file(file), {
      headers: { ...SECURITY_HEADERS, "Cache-Control": immutable ? "public, max-age=31536000, immutable" : "no-cache" },
    });
  }

  return async function fetch(req: Request): Promise<Response> {
    const path = new URL(req.url).pathname;
    if (!path.startsWith("/api/")) return serveStatic(path);
    try {
      return await handleApi(req, path);
    } catch (e) {
      if (e instanceof ActionError) return json({ error: e.message, code: e.code }, e.status);
      console.error(e);
      return json({ error: "잠시 문제가 생겼어요. 다시 시도해 주세요." }, 500);
    }
  };
}

if (import.meta.main) {
  const db = openDb();
  await purgeExpiredSessions(db);
  setInterval(() => { void purgeExpiredSessions(db); }, 6 * 60 * 60 * 1000);
  let server: ReturnType<typeof Bun.serve> | undefined;
  const handler = createApp(db, { clientIp: (r) => server?.requestIP(r)?.address ?? "unknown" });
  server = Bun.serve({ port: Number(process.env.PORT ?? 3000), fetch: handler });
  console.log(`키워드 앱 서버: http://localhost:${server.port}`);
}
