// React Query client for the app.
//
// The host SDK provides one shared QueryClient per space. Outside the Muse
// runtime we create our own with the same practical defaults.
import { QueryClient } from "@tanstack/react-query";

export const spaceQueryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      staleTime: 0,
      refetchOnWindowFocus: false,
    },
  },
});
