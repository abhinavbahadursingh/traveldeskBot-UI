import { describe, expect, it } from 'vitest';
import { SEARCH_POLL_MS } from '../polling';

describe('search polling', () => {
  it('asks for results every second', () => {
    // Measured 2026-12-02: at 2.5 s the page saw finished results 1.6 s late on average.
    expect(SEARCH_POLL_MS).toBe(1000);
  });
});
