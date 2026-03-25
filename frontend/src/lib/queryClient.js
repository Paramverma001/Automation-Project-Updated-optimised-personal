import { QueryClient } from "@tanstack/react-query";

function shouldRetryQuery(failureCount, error) {
  const status = error?.response?.status;
  if (status === 401 || status === 403 || status === 404 || status === 422) return false;
  if (failureCount >= 2) return false;
  return true;
}

/**
 * Shared TanStack Query defaults: resilient to transient network / 502–504, no retry on auth errors.
 */
export function createAppQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 60 * 1000,
        gcTime: 10 * 60 * 1000,
        refetchOnWindowFocus: (query) => query.state.status === "success" && query.isStale(),
        refetchOnReconnect: true,
        networkMode: "online",
        retry: shouldRetryQuery,
        retryDelay: (attempt) => Math.min(1000 * 2 ** attempt, 12_000),
      },
      mutations: {
        retry: 0,
        networkMode: "online",
      },
    },
  });
}
