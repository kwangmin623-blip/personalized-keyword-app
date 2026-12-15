// Failure notice, shown when an action call fails.
//
// The host SDK renders its own notice bar. Outside the Muse runtime we mount a
// small fixed div so a failed save is not silent.

let message = "저장하지 못했어요. 잠시 뒤 다시 눌러 주세요.";
let hideTimer: ReturnType<typeof setTimeout> | undefined;

export function setFailureNoticeText(next: () => string): void {
  message = next();
}

function noticeElement(): HTMLElement {
  const existing = document.querySelector<HTMLElement>("[data-space-failure-notice]");
  if (existing) return existing;
  const el = document.createElement("div");
  el.dataset.spaceFailureNotice = "";
  el.setAttribute("role", "status");
  el.style.cssText = [
    "position:fixed",
    "left:50%",
    "bottom:24px",
    "transform:translateX(-50%)",
    "z-index:60",
    "max-width:min(92vw,28rem)",
    "border-radius:12px",
    "padding:10px 16px",
    "font-size:14px",
    "line-height:20px",
    "font-weight:600",
    "text-align:center",
    "background:#1f2734",
    "color:#f6f8fb",
    "box-shadow:0 8px 24px rgba(0,0,0,0.28)",
  ].join(";");
  document.body.appendChild(el);
  return el;
}

export function showFailureNotice(text: string = message): void {
  if (typeof document === "undefined") return;
  const el = noticeElement();
  el.textContent = text;
  el.style.display = "block";
  if (hideTimer) clearTimeout(hideTimer);
  hideTimer = setTimeout(() => {
    el.style.display = "none";
  }, 3200);
}
