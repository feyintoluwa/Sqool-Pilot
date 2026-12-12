import { QueryClient } from '@tanstack/react-query';

export const queryClientInstance = new QueryClient({
	defaultOptions: {
		queries: {
			// Revisiting a page renders its cached data immediately, then refreshes
			// stale data in the background — a spinner only ever appears when a page
			// has no usable data yet.
			refetchOnWindowFocus: false,
			refetchOnReconnect: true,
			refetchOnMount: true,
			// Consider data fresh for 60s — reduces redundant network calls on navigation
			staleTime: 60_000,
			// Keep visited pages in memory for 30 minutes so normal navigation never
			// re-blocks on data that was already fetched once.
			gcTime: 30 * 60_000,
			retry: 1,
		},
	},
});