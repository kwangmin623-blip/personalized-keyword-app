import { MutationCache, QueryCache, QueryClient, QueryClientProvider, useQuery, useQueryClient } from "@tanstack/react-query";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import { AuthScreen } from "./Auth";
import { ApiError, auth, fetchMe } from "./api";

// 세션이 끝나면(401) 로그인 화면으로 돌려보냅니다.
const onError = (e: unknown) => {
  if (e instanceof ApiError && e.status === 401) void queryClient.invalidateQueries({ queryKey: ["me"] });
};
const queryClient = new QueryClient({
  queryCache: new QueryCache({ onError }),
  mutationCache: new MutationCache({ onError }),
  defaultOptions: { queries: { retry: (n, e) => !(e instanceof ApiError && e.status < 500) && n < 2, refetchOnWindowFocus: false } },
});

// 로그인·로그아웃 때 이전 사용자의 화면 데이터를 지우고 내 정보를 다시 불러옵니다.
async function resetSession(qc: QueryClient) {
  qc.removeQueries({ predicate: (q) => q.queryKey[0] !== "me" });
  await qc.resetQueries({ queryKey: ["me"] });
}

function Root() {
  const qc = useQueryClient();
  const me = useQuery({ queryKey: ["me"], queryFn: fetchMe, staleTime: Infinity });
  if (me.isPending) return <p className="p-6 text-sm text-[var(--dim)]">불러오는 중이에요…</p>;
  if (me.isError) return <p role="alert" className="p-6 text-sm">서버에 연결하지 못했어요. 잠시 뒤 새로고침해 주세요.</p>;
  if (!me.data) return <AuthScreen onDone={() => { void resetSession(qc); }} />;
  return (
    <App
      email={me.data.email}
      onLogout={async () => { await auth.logout().catch(() => undefined); await resetSession(qc); }}
    />
  );
}

const rootEl = document.getElementById("root");
if (!rootEl) throw new Error("missing #root");
createRoot(rootEl).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <Root />
    </QueryClientProvider>
  </StrictMode>,
);
