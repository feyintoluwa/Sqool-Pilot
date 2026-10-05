import { QueryClient } from '@tanstack/react-query';

export const queryClientInstance = new QueryClient({
	defaultOptions: {
		queries: {
			// Reuse cached data when navigating between pages instead of refetching
			refetchOnWindowFocus: false,
			refetchOnReconnect: true,
			refetchOnMount: false,
			// Consider data fresh for 60s — reduces redundant network calls on navigation
			staleTime: 60_000,
			gcTime: 5 * 60_000,
			retry: 1,
		},
	},
});