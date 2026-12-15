// Typed RPC client for the app's actions.
//
// In the Muse (말랑이) artifact runtime the host SDK ships this helper. Outside
// that sandbox the package cannot be installed, so the app carries its own
// implementation here. The wire protocol follows the host: POST
// `{action, args, actionCallId}` to `./actions`, send the same id in the
// `x-request-id` header (the host ties query invalidation to it), and read the
// JSON answer, which is what the host serves for `server/src/actions.ts`.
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

/** The host reports failures as a string or as `{code, message}`. */
type ActionError = string | { code?: string; message?: string } | null;

type ActionEnvelope = {
  ok?: boolean;
  data?: unknown;
  error?: ActionError;
  message?: string;
};

/** Properties that must not look like actions, so the proxy is not thenable. */
const RESERVED_KEYS = new Set(["then", "catch", "finally"]);

/** One id per call, shared by the body and the `x-request-id` header. */
function createActionCallId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `act_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
}

/** Pulls a readable message out of a host error, whatever shape it arrived in. */
function messageFromError(error: unknown): string | undefined {
  if (typeof error === "string") {
    return error.trim().length > 0 ? error : undefined;
  }
  if (error !== null && typeof error === "object") {
    const { message } = error as { message?: unknown };
    if (typeof message === "string" && message.trim().length > 0) return message;
    try {
      const json = JSON.stringify(error);
      if (json && json !== "{}") return json;
    } catch {
      // Circular or otherwise unserialisable: fall through to the generic text.
    }
  }
  return undefined;
}

async function callAction(action: string, args: unknown): Promise<unknown> {
  const actionCallId = createActionCallId();

  let response: Response;
  try {
    response = await fetch("./actions", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-request-id": actionCallId,
      },
      credentials: "same-origin",
      // `args` always goes out, even when the action takes none: the host
      // validates the request body against the action's schema.
      body: JSON.stringify({ action, args: args ?? {}, actionCallId }),
    });
  } catch (error) {
    showFailureNotice();
    throw error;
  }

  let payload: unknown = null;
  try {
    payload = await response.json();
  } catch {
    payload = null;
  }

  const envelope: ActionEnvelope =
    payload !== null && typeof payload === "object" ? (payload as ActionEnvelope) : {};

  // A 200 does not mean success: the host can put `{error: {code, message}}` in
  // the body of a successful HTTP response, and that is still a failed action.
  const failure =
    messageFromError(envelope.error) ??
    (typeof envelope.message === "string" && envelope.message.length > 0
      ? envelope.message
      : undefined);

  if (!response.ok || envelope.error != null || envelope.ok === false) {
    showFailureNotice();
    throw new Error(failure ?? `액션 호출 실패 (${response.status})`);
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
      // Awaiting the client, or handing it to Promise.resolve, must not treat it
      // as a thenable: `then`/`catch`/`finally` read as absent.
      if (typeof key !== "string" || RESERVED_KEYS.has(key)) return undefined;
      return (args?: unknown) => callAction(key, args);
    },
  });
}
