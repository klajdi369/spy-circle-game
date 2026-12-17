import { beforeEach, describe, expect, it } from 'vitest';
import {
  loadFairnessStatus,
  loadSpyStats,
  loadWordDeck,
  resetRoundHistory,
  SPY_FAIRNESS_TTL_MS,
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

  it('expires spy fairness but keeps the word bag after inactivity', () => {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        version: 4,
        spyStatsUpdatedAt: Date.now() - SPY_FAIRNESS_TTL_MS - 1000,
        wordDeck: { remaining: ['dog'], drawn: ['cat'], lastKey: 'cat' },
        spyStats: { 'p:alex': { expectedSpyTurns: 5, spyTurns: 1 } },
      }),
    );

    expect(loadWordDeck()).toEqual({ remaining: ['dog'], drawn: ['cat'], lastKey: 'cat' });
    expect(loadSpyStats()).toEqual({});
  });

  it('reports when the stored spy fairness expires', () => {
    const now = Date.now();
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        version: 4,
        spyStatsUpdatedAt: now,
        wordDeck: { remaining: ['dog'], drawn: [], lastKey: null },
        spyStats: {},
      }),
    );

    const status = loadFairnessStatus();
    expect(status).not.toBeNull();
    expect(status?.expiresAt).toBe(now + SPY_FAIRNESS_TTL_MS);
    expect(status?.expired).toBe(false);
  });

  it('reports expired spy fairness before it is cleared', () => {
    const now = Date.now();
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        version: 4,
        spyStatsUpdatedAt: now - SPY_FAIRNESS_TTL_MS - 1000,
        wordDeck: { remaining: ['dog'], drawn: [], lastKey: null },
        spyStats: {},
      }),
    );

    expect(loadFairnessStatus()?.expired).toBe(true);
  });

  it('returns no status when there is no stored history', () => {
    expect(loadFairnessStatus()).toBeNull();
  });

  it('keeps spy fairness inside the inactivity window', () => {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        version: 4,
        spyStatsUpdatedAt: Date.now() - 1000,
        wordDeck: { remaining: ['dog'], drawn: ['cat'], lastKey: 'cat' },
        spyStats: { 'p:alex': { expectedSpyTurns: 5, spyTurns: 1 } },
      }),
    );

    expect(loadWordDeck()).toEqual({ remaining: ['dog'], drawn: ['cat'], lastKey: 'cat' });
    expect(loadSpyStats()).toEqual({
      'p:alex': { expectedSpyTurns: 5, spyTurns: 1 },
    });
  });

  it('migrates v3 history and keeps the word bag forever', () => {
    const recent = Date.now() - 1000;
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        version: 3,
        updatedAt: recent,
        wordDeck: { remaining: ['dog'], drawn: ['cat'], lastKey: 'cat' },
        spyStats: { 'p:alex': { expectedSpyTurns: 5, spyTurns: 1 } },
      }),
    );

    expect(loadWordDeck()).toEqual({ remaining: ['dog'], drawn: ['cat'], lastKey: 'cat' });
    expect(loadSpyStats()).toEqual({
      'p:alex': { expectedSpyTurns: 5, spyTurns: 1 },
    });
  });

  it('migrates stale v3 spy fairness without dropping the word bag', () => {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        version: 3,
        updatedAt: Date.now() - SPY_FAIRNESS_TTL_MS - 1000,
        wordDeck: { remaining: ['dog'], drawn: ['cat'], lastKey: 'cat' },
        spyStats: { 'p:alex': { expectedSpyTurns: 5, spyTurns: 1 } },
      }),
    );

    expect(loadWordDeck()).toEqual({ remaining: ['dog'], drawn: ['cat'], lastKey: 'cat' });
    expect(loadSpyStats()).toEqual({});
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
