import { and, eq, lt } from "drizzle-orm";
import { z } from "zod";
import type { DB } from "./db";
import { ActionError } from "./errors";
import * as schema from "./schema";
import { isPlan, type Plan } from "../../shared/plans";

export const SESSION_DAYS = 30;
export const SESSION_COOKIE = "sid";

export const credentials = z.object({
  email: z.string().trim().toLowerCase().max(254, "이메일이 너무 길어요.").email("이메일 형식을 확인해 주세요."),
  password: z.string().min(8, "비밀번호는 8자 이상으로 정해 주세요.").max(128, "비밀번호는 128자 이하로 정해 주세요."),
});

export interface SessionUser { id: number; email: string; plan: Plan }

function sha256(text: string): string {
  return new Bun.CryptoHasher("sha256").update(text).digest("hex");
}

function newToken(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  return Buffer.from(bytes).toString("base64url");
}

export async function signup(db: DB, input: unknown): Promise<SessionUser> {
  const parsed = credentials.safeParse(input);
  if (!parsed.success) throw new ActionError("BAD_REQUEST", parsed.error.issues[0]?.message ?? "입력을 확인해 주세요.");
  const { email, password } = parsed.data;
  const existing = await db.select({ id: schema.users.id }).from(schema.users).where(eq(schema.users.email, email));
  if (existing.length > 0) throw new ActionError("CONFLICT", "이미 가입된 이메일이에요. 로그인해 주세요.");
  const passwordHash = await Bun.password.hash(password, { algorithm: "argon2id" });
  // 새 계정은 언제나 Free로 시작합니다. 유료 전환은 결제 확인 뒤 서버에서만 합니다.
  const [row] = await db.insert(schema.users).values({ email, passwordHash, plan: "free" }).returning();
  if (!row) throw new Error("가입하지 못했어요.");
  return { id: row.id, email: row.email, plan: "free" };
}

// 가입되지 않은 이메일도 같은 시간이 걸리게 해, 응답 시간으로 가입 여부를 알 수 없게 합니다.
const DUMMY_HASH = await Bun.password.hash("dummy-password-for-timing", { algorithm: "argon2id" });

export async function login(db: DB, input: unknown): Promise<SessionUser> {
  const parsed = credentials.safeParse(input);
  if (!parsed.success) throw new ActionError("UNAUTHORIZED", "이메일이나 비밀번호가 맞지 않아요.");
  const { email, password } = parsed.data;
  const [row] = await db.select().from(schema.users).where(eq(schema.users.email, email));
  const ok = await Bun.password.verify(password, row?.passwordHash ?? DUMMY_HASH);
  if (!row || !ok) throw new ActionError("UNAUTHORIZED", "이메일이나 비밀번호가 맞지 않아요.");
  return { id: row.id, email: row.email, plan: isPlan(row.plan) ? row.plan : "free" };
}

export async function createSession(db: DB, userId: number): Promise<{ token: string; expiresAt: Date }> {
  const token = newToken();
  const expiresAt = new Date(Date.now() + SESSION_DAYS * 24 * 60 * 60 * 1000);
  await db.insert(schema.sessions).values({ id: sha256(token), userId, expiresAt });
  return { token, expiresAt };
}

export async function userFromToken(db: DB, token: string | undefined): Promise<SessionUser | null> {
  if (!token || token.length > 100) return null;
  const [row] = await db
    .select({ id: schema.users.id, email: schema.users.email, plan: schema.users.plan, expiresAt: schema.sessions.expiresAt })
    .from(schema.sessions)
    .innerJoin(schema.users, eq(schema.users.id, schema.sessions.userId))
    .where(eq(schema.sessions.id, sha256(token)));
  if (!row) return null;
  if (row.expiresAt.getTime() <= Date.now()) {
    await db.delete(schema.sessions).where(eq(schema.sessions.id, sha256(token)));
    return null;
  }
  return { id: row.id, email: row.email, plan: isPlan(row.plan) ? row.plan : "free" };
}

export async function deleteSession(db: DB, token: string | undefined): Promise<void> {
  if (!token) return;
  await db.delete(schema.sessions).where(eq(schema.sessions.id, sha256(token)));
}

export async function purgeExpiredSessions(db: DB): Promise<void> {
  await db.delete(schema.sessions).where(lt(schema.sessions.expiresAt, new Date()));
}

/** 요금제는 결제 확인이나 관리자 스크립트에서만 바꿉니다. 사용자가 호출하는 액션에는 없습니다. */
export async function setUserPlan(db: DB, email: string, plan: Plan): Promise<boolean> {
  const rows = await db.update(schema.users).set({ plan }).where(and(eq(schema.users.email, email.trim().toLowerCase()))).returning();
  return rows.length > 0;
}

/** 로그인 실패를 IP와 이메일별로 세어 무차별 대입을 늦춥니다. 서버 한 대 기준의 메모리 카운터입니다. */
export class LoginLimiter {
  private hits = new Map<string, { count: number; until: number }>();
  constructor(private max = 10, private windowMs = 15 * 60 * 1000) {}
  blocked(key: string, now = Date.now()): boolean {
    const h = this.hits.get(key);
    if (!h) return false;
    if (h.until <= now) { this.hits.delete(key); return false; }
    return h.count >= this.max;
  }
  fail(key: string, now = Date.now()): void {
    const h = this.hits.get(key);
    if (!h || h.until <= now) this.hits.set(key, { count: 1, until: now + this.windowMs });
    else h.count += 1;
  }
  reset(key: string): void { this.hits.delete(key); }
}
