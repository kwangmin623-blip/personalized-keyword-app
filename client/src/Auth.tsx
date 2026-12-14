import { useState, type FormEvent } from "react";
import { auth } from "./api";

export function AuthScreen({ onDone }: { onDone: () => void }) {
  const [mode, setMode] = useState<"login" | "signup">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError("");
    if (mode === "signup" && password.length < 8) { setError("비밀번호는 8자 이상으로 정해 주세요."); return; }
    setBusy(true);
    try {
      await (mode === "login" ? auth.login(email, password) : auth.signup(email, password));
      onDone();
    } catch (err) {
      setError(err instanceof Error ? err.message : "잠시 문제가 생겼어요.");
    } finally {
      setBusy(false);
    }
  };

  const inputCls = "mt-1.5 w-full rounded-lg bg-[var(--surface2)] px-3 py-2.5 text-base ring-1 ring-[var(--border)]";
  return (
    <main className="mx-auto flex min-h-screen w-full max-w-sm flex-col justify-center px-5 py-10 text-[var(--text)]">
      <p className="text-2xl font-extrabold">키워드<span className="text-[var(--gold)]">픽</span> 스튜디오</p>
      <p className="mt-1 text-sm text-[var(--dim)]">블로그 조건에 맞춘 오늘의 키워드를 골라 드려요.</p>
      <div className="mt-6 flex rounded-full border border-[var(--border)] bg-[var(--surface)] p-1" role="group" aria-label="로그인 또는 가입">
        {([["login", "로그인"], ["signup", "가입하기"]] as const).map(([key, label]) => (
          <button key={key} type="button" aria-pressed={mode === key} onClick={() => { setMode(key); setError(""); }}
            className={`flex-1 rounded-full py-2 text-sm font-extrabold ${mode === key ? "bg-[var(--text)] text-[var(--bg)]" : "text-[var(--dim)]"}`}>{label}</button>
        ))}
      </div>
      <form className="mt-5 space-y-4" onSubmit={submit}>
        <div>
          <label htmlFor="auth-email" className="text-sm font-bold">이메일</label>
          <input id="auth-email" type="email" required autoComplete="email" maxLength={254}
            value={email} onChange={(e) => setEmail(e.target.value)} className={inputCls} />
        </div>
        <div>
          <label htmlFor="auth-password" className="text-sm font-bold">비밀번호</label>
          <input id="auth-password" type="password" required minLength={mode === "signup" ? 8 : undefined} maxLength={128}
            autoComplete={mode === "login" ? "current-password" : "new-password"}
            value={password} onChange={(e) => setPassword(e.target.value)} className={inputCls} />
          {mode === "signup" && <p className="mt-1 text-xs text-[var(--dim)]">8자 이상으로 정해 주세요.</p>}
        </div>
        {error && <p role="alert" className="text-sm font-semibold text-[var(--coral)]">{error}</p>}
        <button type="submit" disabled={busy}
          className="w-full rounded-full bg-[var(--text)] py-3 text-sm font-extrabold text-[var(--bg)] disabled:opacity-50">
          {mode === "login" ? "로그인" : "가입하고 무료로 시작하기"}
        </button>
      </form>
      <p className="mt-4 text-xs leading-relaxed text-[var(--dim)]">가입하면 Free 요금제로 시작해요. 카드 등록은 필요 없어요.</p>
    </main>
  );
}
