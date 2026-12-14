export type ErrorCode = "UNAUTHORIZED" | "BAD_REQUEST" | "NOT_FOUND" | "QUOTA" | "CONFLICT" | "RATE_LIMIT" | "FORBIDDEN";

const STATUS: Record<ErrorCode, number> = {
  UNAUTHORIZED: 401, BAD_REQUEST: 400, NOT_FOUND: 404, QUOTA: 402, CONFLICT: 409, RATE_LIMIT: 429, FORBIDDEN: 403,
};

/** 사용자에게 그대로 보여 줄 수 있는 오류입니다. message는 화면 문구로 씁니다. */
export class ActionError extends Error {
  constructor(public code: ErrorCode, message: string) { super(message); }
  get status() { return STATUS[this.code]; }
}
