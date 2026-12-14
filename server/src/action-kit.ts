import type { z } from "zod";
import type { DB } from "./db";
import type { Plan } from "../../shared/plans";

export interface ActionContext { db: DB; userId: number; plan: Plan }

export interface ActionDef<Req extends z.ZodType, Res> {
  description: string;
  request: Req;
  handler: (ctx: ActionContext, args: z.infer<Req>) => Promise<Res>;
}

/** 서버 액션 하나를 정의합니다. 요청은 zod로 검사한 뒤에만 handler에 들어갑니다. */
export function defineAction<Req extends z.ZodType, Res>(def: ActionDef<Req, Res>): ActionDef<Req, Res> {
  return def;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type ActionsModule = Record<string, ActionDef<any, any>>;

export type ActionRequest<A extends ActionsModule, K extends keyof A> = z.input<A[K]["request"]>;
export type ActionResponse<A extends ActionsModule, K extends keyof A> = Awaited<ReturnType<A[K]["handler"]>>;
