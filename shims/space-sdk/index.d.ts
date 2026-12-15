// Host SDK type stand-in (declarations only — never runs).
//
// The real `@hatch/space-sdk` package lives only inside the Muse (말랑이) web
// artifact runtime, at `file:/opt/hatch/...`, and is not published on npm. A
// clone outside that sandbox therefore cannot install it.
//
// Both tsconfigs map the `@hatch/space-sdk` specifier to this file, so
// `bun run typecheck` works on a plain clone: `server/src/actions.ts` keeps its
// original imports and still gets real types (zod request/response schemas,
// drizzle `db()` for the action's schema, `invalidateQueries()`).
//
// The browser code never imports this specifier: `client/src/space/` is the
// portable runtime used by the app.
import type { BunSQLiteDatabase } from "drizzle-orm/bun-sqlite";
import { z, type ZodType } from "zod";

export { z };
export type { ZodType };

/** Context the host passes to an action handler. */
export interface ActionContext {
  /** Drizzle client bound to the database this action's schema describes. */
  db<TSchema extends Record<string, unknown>>(): BunSQLiteDatabase<TSchema>;
  /** Asks the host to refetch queries after a write. */
  invalidateQueries(): void;
}

export interface ActionDefinition<
  TRequest extends ZodType = ZodType,
  TResponse extends ZodType = ZodType,
> {
  description: string;
  request: TRequest;
  response: TResponse;
  handler: (
    ctx: ActionContext,
    args: z.output<TRequest>,
  ) => z.output<TResponse> | Promise<z.output<TResponse>>;
}

export declare function defineAction<TRequest extends ZodType, TResponse extends ZodType>(
  definition: ActionDefinition<TRequest, TResponse>,
): ActionDefinition<TRequest, TResponse>;

/** Shape of a module exported as the host's action set. */
export type ActionsModule = Record<
  string,
  {
    description: string;
    request: ZodType;
    response: ZodType;
    handler: (ctx: ActionContext, args: never) => unknown;
  }
>;
