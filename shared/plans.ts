// 요금제별 한도와 화면 표시 정보입니다.
// 한도는 서버(server/src/reco.ts, server/src/actions.ts)가 실제로 적용하고,
// 클라이언트는 요금제 화면을 그리는 데만 씁니다. 클라이언트에서 이 값을 바꿔도
// 열리는 범위는 달라지지 않습니다.

export type Plan = "free" | "basic" | "pro";
export const PLANS: Plan[] = ["free", "basic", "pro"];

export interface PlanConfig {
  name: string;
  price: number;
  priceYear: number;
  tagline: string;
  /** 분야별로 하루에 새로 열 수 있는 키워드 수 */
  recs: number;
  /** 네이버·구글 제목 각 몇 개 */
  titles: number;
  /** 하루 직접 검사 횟수 (null = 무제한) */
  scans: number | null;
  /** 영문 슬러그, 메타 설명, H2 목차, 도입 문장, 후킹 라벨 */
  slug: boolean;
  /** 예상 CPC와 수익성 점수 */
  cpc: boolean;
  /** 주간 발행표 */
  weekly: boolean;
  features: string[];
}

export const PLAN: Record<Plan, PlanConfig> = {
  free: {
    name: "Free", price: 0, priceYear: 0, tagline: "가볍게 하루 세 개",
    recs: 3, titles: 1, scans: 3, slug: false, cpc: false, weekly: false,
    features: ["분야별 맞춤 키워드 하루 3개", "네이버·구글 제목 각 1개", "해시태그 10개", "직접 검사 하루 3회", "완료·패스 기록"],
  },
  basic: {
    name: "베이직", price: 9900, priceYear: 99000, tagline: "매일 쓰는 블로거",
    recs: 8, titles: 3, scans: 10, slug: true, cpc: false, weekly: false,
    features: ["분야별 맞춤 키워드 하루 8개", "네이버·구글 제목 각 3개", "영문 슬러그·메타 설명", "H2 목차와 도입 문장", "기한·금액 후킹 라벨", "직접 검사 하루 10회"],
  },
  pro: {
    name: "프로", price: 19900, priceYear: 199000, tagline: "수익까지 계산하는 운영자",
    recs: 12, titles: 3, scans: null, slug: true, cpc: true, weekly: true,
    features: ["분야별 맞춤 키워드 하루 12개", "예상 CPC와 수익성 점수", "주간 발행표 자동 편성", "직접 검사 무제한", "베이직의 모든 기능"],
  },
};

export function isPlan(v: unknown): v is Plan {
  return v === "free" || v === "basic" || v === "pro";
}
