// Typed RPC client for the app's actions.
//
// In the Muse (말랑이) artifact runtime the host SDK ships this helper. Outside
// that sandbox the package cannot be installed, so the app carries its own
// implementation here. The wire protocol is unchanged: POST `{action, args}`
// to `./actions` and read the JSON answer, which is what the host serves for
// `server/src/actions.ts`.
//
// `import type { Actions }` stays type-only on purpose: the client bundle never
// pulls in any server runtime (bun:sqlite, file APIs, ...).

import type { z, ZodType } from "zod";

import { showFailureNotice } from "./notice";

export type ActionLike = { request: ZodType; response: ZodType };
export type ActionMap = Record<string, ActionLike>;

type ArgsOf<T> = T extends { request: infer TRequest extends ZodType } ? z.input<TRequest> : never;
type ResultOf<T> = T extends { response: infer TResponse extends ZodType } ? z.output<TResponse> : never;

/** One async function per action, request and response typed from its schemas. */
export type ActionClient<TMap extends ActionMap> = {
  [K in keyof TMap]: (args: ArgsOf<TMap[K]>) => Promise<ResultOf<TMap[K]>>;
};

export type ApiRequest<TClient, TKey extends keyof TClient> = TClient[TKey] extends (
  args: infer TArgs,
) => unknown
  ? TArgs
  : never;

export type ApiResponse<TClient, TKey extends keyof TClient> = TClient[TKey] extends (
  ...args: never[]
) => infer TResult
  ? Awaited<TResult>
  : never;

type ActionEnvelope = { ok?: boolean; data?: unknown; error?: string; message?: string };

async function callAction(action: string, args: unknown): Promise<unknown> {
  let response: Response;
  try {
    response = await fetch("./actions", {
      method: "POST",
      headers: { "content-type": "application/json" },
      credentials: "same-origin",
      body: JSON.stringify({ action, args }),
    });
  } catch (error) {
    showFailureNotice();
    throw error;
  }

  let payload: ActionEnvelope | unknown = null;
  try {
    payload = await response.json();
  } catch {
    payload = null;
  }

  const envelope = (payload ?? {}) as ActionEnvelope;
  if (!response.ok) {
    showFailureNotice();
    throw new Error(envelope.error ?? envelope.message ?? `액션 호출 실패 (${response.status})`);
  }
  if (typeof envelope.error === "string" && envelope.error.length > 0) {
    showFailureNotice();
    throw new Error(envelope.error);
  }
  // The host wraps results in `{ok, data}`; a bare payload is accepted too so a
  // simple static server can answer directly.
  if (payload !== null && typeof payload === "object" && "data" in envelope) {
    return envelope.data;
  }
  return payload;
}

export function createActionClient<TMap extends ActionMap>(): ActionClient<TMap> {
  const target = {} as ActionClient<TMap>;
  return new Proxy(target, {
    get(_target, key) {
      if (typeof key !== "string") return undefined;
      return (args: unknown) => callAction(key, args);
    },
  });
}
