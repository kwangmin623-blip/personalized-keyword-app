// 서버 액션을 부르는 얇은 클라이언트입니다. 타입은 server/src/actions.ts에서 가져오고,
// `import type`만 쓰므로 서버 코드(키워드 풀, DB)는 화면 번들에 들어가지 않습니다.
import type { Actions } from "../../server/src/actions";
import type { ActionRequest, ActionResponse } from "../../server/src/action-kit";

export class ApiError extends Error {
  constructor(public status: number, message: string) { super(message); }
}

export async function post<T>(path: string, body: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(path, {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
  } catch {
    throw new ApiError(0, "인터넷 연결을 확인해 주세요.");
  }
  const data = (await res.json().catch(() => ({}))) as { error?: string };
  if (!res.ok) throw new ApiError(res.status, data.error ?? "잠시 문제가 생겼어요. 다시 시도해 주세요.");
  return data as T;
}

type Api = {
  [K in keyof Actions]: (args: ActionRequest<Actions, K>) => Promise<ActionResponse<Actions, K>>;
};

export const api = new Proxy({} as Api, {
  get: (_target, action: string) => (args: unknown) => post("/api/actions", { action, args }),
});

export type ApiResponse<K extends keyof Actions> = ActionResponse<Actions, K>;

export interface Me { email: string; plan: string }

export async function fetchMe(): Promise<Me | null> {
  const res = await fetch("/api/me", { credentials: "same-origin" });
  if (res.status === 401) return null;
  if (!res.ok) throw new ApiError(res.status, "잠시 문제가 생겼어요.");
  return ((await res.json()) as { user: Me }).user;
}

export const auth = {
  signup: (email: string, password: string) => post<{ user: Me }>("/api/auth/signup", { email, password }),
  login: (email: string, password: string) => post<{ user: Me }>("/api/auth/login", { email, password }),
  logout: () => post<{ ok: boolean }>("/api/auth/logout", {}),
};
