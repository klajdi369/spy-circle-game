import { beforeEach, describe, expect, it } from 'vitest';
import {
  loadFairnessStatus,
  loadSpyStats,
  loadWordDeck,
  resetRoundHistory,
  ROUND_HISTORY_TTL_MS,
  saveSpyStats,
  saveWordDeck,
} from '../../storage/roundHistory';

const STORAGE_KEY = 'spy-circle-round-history';

describe('round history storage', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('returns empty fairness state when nothing is stored', () => {
    expect(loadWordDeck()).toEqual({ remaining: [], drawn: [], lastKey: null });
    expect(loadSpyStats()).toEqual({});
  });

  it('persists the word deck without touching spy stats', () => {
    saveSpyStats({ 'p:alex': { expectedSpyTurns: 3, spyTurns: 2 } });
    saveWordDeck({ remaining: ['dog'], drawn: ['cat'], lastKey: 'cat' });

    expect(loadWordDeck()).toEqual({ remaining: ['dog'], drawn: ['cat'], lastKey: 'cat' });
    expect(loadSpyStats()).toEqual({
      'p:alex': { expectedSpyTurns: 3, spyTurns: 2 },
    });
  });

  it('persists spy stats without touching the word deck', () => {
    saveWordDeck({ remaining: ['dog'], drawn: [], lastKey: 'cat' });
    saveSpyStats({
      'p:alex': { expectedSpyTurns: 2, spyTurns: 1 },
      'p:blair': { expectedSpyTurns: 2, spyTurns: 3 },
    });

    expect(loadWordDeck()).toEqual({ remaining: ['dog'], drawn: [], lastKey: 'cat' });
    expect(loadSpyStats()).toEqual({
      'p:alex': { expectedSpyTurns: 2, spyTurns: 1 },
      'p:blair': { expectedSpyTurns: 2, spyTurns: 3 },
    });
  });

  it('expires fairness history after the inactivity window', () => {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        version: 3,
        updatedAt: Date.now() - ROUND_HISTORY_TTL_MS - 1000,
        wordDeck: { remaining: ['dog'], drawn: ['cat'], lastKey: 'cat' },
        spyStats: { 'p:alex': { expectedSpyTurns: 5, spyTurns: 1 } },
      }),
    );

    expect(loadWordDeck()).toEqual({ remaining: [], drawn: [], lastKey: null });
    expect(loadSpyStats()).toEqual({});
  });

  it('reports when the stored fairness history expires', () => {
    const now = Date.now();
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        version: 3,
        updatedAt: now,
        wordDeck: { remaining: ['dog'], drawn: [], lastKey: null },
        spyStats: {},
      }),
    );

    const status = loadFairnessStatus();
    expect(status).not.toBeNull();
    expect(status?.expiresAt).toBe(now + ROUND_HISTORY_TTL_MS);
    expect(status?.expired).toBe(false);
  });

  it('reports expired history before it is cleared', () => {
    const now = Date.now();
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        version: 3,
        updatedAt: now - ROUND_HISTORY_TTL_MS - 1000,
        wordDeck: { remaining: ['dog'], drawn: [], lastKey: null },
        spyStats: {},
      }),
    );

    expect(loadFairnessStatus()?.expired).toBe(true);
  });

  it('returns no status when there is no stored history', () => {
    expect(loadFairnessStatus()).toBeNull();
  });

  it('keeps fairness history inside the inactivity window', () => {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        version: 3,
        updatedAt: Date.now() - 1000,
        wordDeck: { remaining: ['dog'], drawn: ['cat'], lastKey: 'cat' },
        spyStats: { 'p:alex': { expectedSpyTurns: 5, spyTurns: 1 } },
      }),
    );

    expect(loadWordDeck()).toEqual({ remaining: ['dog'], drawn: ['cat'], lastKey: 'cat' });
    expect(loadSpyStats()).toEqual({
      'p:alex': { expectedSpyTurns: 5, spyTurns: 1 },
    });
  });

  it('migrates v2 history while keeping the word deck and spy stats', () => {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        version: 2,
        wordDeck: { remaining: ['dog'], drawn: ['cat'], lastKey: 'cat' },
        spyStats: { 'p:alex': { expectedSpyTurns: 5, spyTurns: 1 } },
      }),
    );

    expect(loadWordDeck()).toEqual({ remaining: ['dog'], drawn: ['cat'], lastKey: 'cat' });
    expect(loadSpyStats()).toEqual({
      'p:alex': { expectedSpyTurns: 5, spyTurns: 1 },
    });
  });

  it('migrates a v1 word deck while resetting the old spy counts', () => {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        version: 1,
        wordDeck: { remaining: ['dog', 'cat'], drawn: ['wolf'], lastKey: 'wolf' },
        spyCounts: { 'p:alex': 20, 'p:blair': 1 },
      }),
    );

    expect(loadWordDeck()).toEqual({
      remaining: ['dog', 'cat'],
      drawn: ['wolf'],
      lastKey: 'wolf',
    });
    expect(loadSpyStats()).toEqual({});
  });

  it('falls back to empty state when stored data is malformed', () => {
    localStorage.setItem(STORAGE_KEY, '{not json');
    expect(loadWordDeck()).toEqual({ remaining: [], drawn: [], lastKey: null });
    expect(loadSpyStats()).toEqual({});
  });

  it('rejects stored data with an unexpected version', () => {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        version: 99,
        wordDeck: { remaining: ['dog'], drawn: [], lastKey: null },
        spyStats: { 'p:alex': { expectedSpyTurns: 5, spyTurns: 1 } },
      }),
    );

    expect(loadWordDeck()).toEqual({ remaining: [], drawn: [], lastKey: null });
    expect(loadSpyStats()).toEqual({});
  });

  it('reset clears both pieces of state', () => {
    saveWordDeck({ remaining: ['dog'], drawn: [], lastKey: 'dog' });
    saveSpyStats({ 'p:alex': { expectedSpyTurns: 1, spyTurns: 1 } });

    resetRoundHistory();

    expect(loadWordDeck()).toEqual({ remaining: [], drawn: [], lastKey: null });
    expect(loadSpyStats()).toEqual({});
  });
});
