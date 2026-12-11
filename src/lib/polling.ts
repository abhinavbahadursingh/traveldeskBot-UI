/**
 * How often the /book page asks the bot about a running search, in ms.
 * The bot answers from memory in about 1 ms, so polling every second is cheap,
 * and results show up to 1.5 s sooner than with the old 2.5 s.
 */
export const SEARCH_POLL_MS = 1000;
