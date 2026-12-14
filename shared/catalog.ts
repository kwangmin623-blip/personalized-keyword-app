// 화면에 공개해도 되는 분류 정보입니다. 클라이언트와 서버가 함께 씁니다.
// 유료 기능에 해당하는 키워드 풀, 제목, CPC 계산은 server/src/keywords/data.ts에만 둡니다.

export type Category =
  | "경제"
  | "여행맛집"
  | "생활"
  | "건강"
  | "투자"
  | "육아"
  | "IT테크"
  | "뷰티";
export type Level = "신생" | "성장" | "준최적" | "최적";

export interface BlogProfile {
  key: string;
  name: string;
  topic: Category;
  level: Level;
  writtenTopics: string;
  tone: string;
  cadence: string;
  example?: boolean;
}


export const EXAMPLE_BLOGS: BlogProfile[] = [
  { key: "cat-economy", name: "경제·금융", topic: "경제", level: "준최적", writtenTopics: "연말정산 총정리", tone: "담백한 정보형", cadence: "매일 1편", example: true },
  { key: "cat-travel", name: "여행·맛집", topic: "여행맛집", level: "준최적", writtenTopics: "서울빛초롱축제", tone: "친근한 수다형", cadence: "매일 1편", example: true },
  { key: "cat-life", name: "생활·살림", topic: "생활", level: "성장", writtenTopics: "욕실 곰팡이 제거", tone: "친근한 수다형", cadence: "주 3편", example: true },
  { key: "cat-health", name: "건강·보험", topic: "건강", level: "신생", writtenTopics: "건강검진 결과 해석", tone: "담백한 정보형", cadence: "주 3편", example: true },
  { key: "cat-invest", name: "투자·주식", topic: "투자", level: "성장", writtenTopics: "코스피 전망 총정리", tone: "날카로운 분석형", cadence: "매일 1편", example: true },
  { key: "cat-parenting", name: "육아·교육", topic: "육아", level: "성장", writtenTopics: "아기 이유식 시작 시기", tone: "친근한 수다형", cadence: "주 3편", example: true },
  { key: "cat-it", name: "IT·테크", topic: "IT테크", level: "준최적", writtenTopics: "아이폰 배터리 오래 쓰는 법", tone: "날카로운 분석형", cadence: "주 3편", example: true },
  { key: "cat-beauty", name: "뷰티·패션", topic: "뷰티", level: "신생", writtenTopics: "겨울 쿠션 추천", tone: "친근한 수다형", cadence: "주 3편", example: true },
];

export const CATEGORY_META: Record<Category, { label: string; desc: string; color: string }> = {
  경제: { label: "경제·금융", desc: "세금·지원금·생활경제", color: "#245bff" },
  여행맛집: { label: "여행·맛집", desc: "축제·숙소·데이트 코스", color: "#ff5a3c" },
  생활: { label: "생활·살림", desc: "청소·수납·생활꿀팁", color: "#0e9f6e" },
  건강: { label: "건강·보험", desc: "질병·검진·실손보험", color: "#e0245e" },
  투자: { label: "투자·주식", desc: "시장·배당·ETF", color: "#7c3aed" },
  육아: { label: "육아·교육", desc: "이유식·어린이집·지원금", color: "#f59e0b" },
  IT테크: { label: "IT·테크", desc: "스마트폰·AI·가전", color: "#0891b2" },
  뷰티: { label: "뷰티·패션", desc: "스킨케어·메이크업·코디", color: "#db2777" },
};

export const AVOID_BY_CAT: Record<Category, { kw: string; reason: string }[]> = {
  경제: [
    { kw: "종부세 납부유예", reason: "신청 마감이 지나 각도가 식었어요." },
    { kw: "연말정산 총정리", reason: "대형 블로그가 이미 잡은 고경쟁 키워드예요." },
    { kw: "코스피 급락 이유", reason: "이유만 나열한 글은 체류 시간이 짧아요." },
  ],
  여행맛집: [
    { kw: "서울 가볼만한곳 총정리", reason: "범위가 넓어 내 블로그 색이 안 살아요." },
    { kw: "겨울 휴양림 예약 방법", reason: "예약 오픈 날짜가 시설마다 달라 확인이 필요해요." },
    { kw: "크리스마스 맛집 추천", reason: "날짜가 지나면 검색이 급히 식어요." },
  ],
  생활: [
    { kw: "욕실 곰팡이 제거", reason: "이미 쓴 글과 같은 방법 반복이에요." },
    { kw: "청소업체 추천", reason: "광고로 읽혀 신뢰를 깎을 수 있어요." },
    { kw: "겨울철 난방비 총정리", reason: "범위가 넓어 제목이 흐려져요." },
  ],
  건강: [
    { kw: "독감 치료법", reason: "의료 행위를 안내하는 표현은 위험해요." },
    { kw: "건강검진 결과 해석", reason: "이미 쓴 글과 겹쳐요." },
    { kw: "면역력 높이는 음식 총정리", reason: "효능 과장으로 읽히기 쉬워요." },
  ],
  투자: [
    { kw: "코스피 전망 총정리", reason: "이미 썼고 대형 채널과 정면 경쟁이에요." },
    { kw: "급등주 추천", reason: "투자 권유로 읽힐 수 있어요." },
    { kw: "내일 주가 전망", reason: "단정 표현이 들어가기 쉬워요." },
  ],
  육아: [
    { kw: "아기 이유식 시작 시기", reason: "이미 쓴 글과 겹쳐요." },
    { kw: "아기 열 치료법", reason: "의료 행위를 안내하는 표현은 위험해요." },
    { kw: "육아용품 총정리", reason: "범위가 넓어 광고로 읽히기 쉬워요." },
  ],
  IT테크: [
    { kw: "아이폰 배터리 오래 쓰는 법", reason: "이미 쓴 글과 겹쳐요." },
    { kw: "가성비 노트북 순위", reason: "순위형 제목은 광고로 읽힐 수 있어요." },
    { kw: "AI 도구 총정리", reason: "범위가 넓어 제목이 흐려져요." },
  ],
  뷰티: [
    { kw: "겨울 쿠션 추천", reason: "이미 쓴 글과 겹쳐요." },
    { kw: "피부 좋아지는 법 총정리", reason: "효능 과장으로 읽히기 쉬워요." },
    { kw: "올리브영 추천템 순위", reason: "순위형 제목은 광고로 읽힐 수 있어요." },
  ],
};

export const CATEGORIES: Category[] = ["경제", "여행맛집", "생활", "건강", "투자", "육아", "IT테크", "뷰티"];
export const LEVELS: Level[] = ["신생", "성장", "준최적", "최적"];
export const TONES = ["담백한 정보형", "친근한 수다형", "날카로운 분석형", "따뜻한 경험담형"];
export const TONE_DESC: Record<string, string> = {
  "담백한 정보형": "군더더기 없이 사실과 기준만",
  "친근한 수다형": "이웃에게 말하듯 편하게",
  "날카로운 분석형": "차이와 손해를 짚어서",
  "따뜻한 경험담형": "직접 겪은 일에서 시작 (경험 표시 때만)",
};
export const LEVEL_DESC: Record<Level, string> = {
  신생: "개설 6개월 이내 · 경쟁 낮은 롱테일부터",
  성장: "일 방문 100~500 · 롱테일에서 중간 키워드로",
  준최적: "일 방문 500~2,000 · 경쟁 키워드까지",
  최적: "일 방문 2,000 이상 · 메인 키워드 선점",
};
