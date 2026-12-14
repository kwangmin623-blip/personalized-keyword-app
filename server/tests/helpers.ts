import { openDb } from "../src/db";
import { createApp } from "../src/index";
import { setUserPlan } from "../src/auth";
import type { Plan } from "../../shared/plans";

export const ORIGIN = "http://app.test";

export function setup() {
  const db = openDb(":memory:");
  const fetch = createApp(db, { clientIp: () => "1.2.3.4" });
  return { db, fetch };
}

export class Client {
  cookie = "";
  constructor(private fetch: (r: Request) => Promise<Response>) {}

  async raw(path: string, body?: unknown, headers: Record<string, string> = {}): Promise<Response> {
    const res = await this.fetch(new Request(ORIGIN + path, {
      method: body === undefined ? "GET" : "POST",
      headers: { origin: ORIGIN, host: "app.test", "content-type": "application/json", ...(this.cookie ? { cookie: this.cookie } : {}), ...headers },
      body: body === undefined ? undefined : JSON.stringify(body),
    }));
    const set = res.headers.get("set-cookie");
    if (set) this.cookie = set.split(";")[0] ?? "";
    return res;
  }

  async call<T = any>(action: string, args: unknown = {}): Promise<{ status: number; data: T }> {
    const res = await this.raw("/api/actions", { action, args });
    return { status: res.status, data: (await res.json()) as T };
  }
}

let n = 0;
export async function newUser(app: ReturnType<typeof setup>, plan: Plan = "free") {
  const c = new Client(app.fetch);
  const email = `user${++n}@example.com`;
  const res = await c.raw("/api/auth/signup", { email, password: "correct-horse-1" });
  if (res.status !== 200) throw new Error(`signup ${res.status} ${await res.text()}`);
  if (plan !== "free") await setUserPlan(app.db, email, plan);
  return { c, email };
}
