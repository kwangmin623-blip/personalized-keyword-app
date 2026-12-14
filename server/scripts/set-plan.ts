// 결제 연동 전까지 요금제를 바꾸는 관리자 스크립트입니다. 화면이나 API로는 바꿀 수 없습니다.
//   bun server/scripts/set-plan.ts someone@example.com basic
import { setUserPlan } from "../src/auth";
import { openDb } from "../src/db";
import { isPlan } from "../../shared/plans";

const [email, plan] = process.argv.slice(2);
if (!email || !isPlan(plan)) {
  console.error("사용법: bun server/scripts/set-plan.ts <이메일> <free|basic|pro>");
  process.exit(1);
}
const ok = await setUserPlan(openDb(), email, plan);
console.log(ok ? `${email} → ${plan}` : `${email} 계정을 찾지 못했어요.`);
process.exit(ok ? 0 : 1);
