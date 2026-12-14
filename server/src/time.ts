/** 한도는 한국 시간 자정에 초기화됩니다. 서버가 어느 시간대에 있든 같은 날짜를 씁니다. */
export function seoulDay(now = Date.now()): string {
  return new Date(now + 9 * 60 * 60 * 1000).toISOString().slice(0, 10);
}
