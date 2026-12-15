export function SafeAreaTopScrim({ backgroundColor }: { backgroundColor?: string }) {
  // Fills the notch / status bar area behind the sticky header. On a device
  // without a safe-area inset `env()` resolves to 0 and nothing is drawn.
  return (
    <div
      aria-hidden="true"
      className="hatch-safe-area-top-scrim"
      style={{
        position: "fixed",
        top: 0,
        left: 0,
        right: 0,
        height: "env(safe-area-inset-top, 0px)",
        background: backgroundColor ?? "transparent",
        pointerEvents: "none",
        zIndex: 50,
      }}
    />
  );
}

export { setFailureNoticeText, showFailureNotice } from "./notice";
