import { safeGetJSON, safeSetJSON, safeRemoveItem } from './safeStorage';

/** Words left in the current shuffle-bag cycle, in draw order. */
export interface WordDeck {
  remaining: string[];
  drawn: string[];
  lastKey: string | null;
}

/**
 * Spy fairness is tracked as a rate, not a raw lifetime count.
 *
 * `expectedSpyTurns` accumulates each player's chance of being a spy in every
 * game they actually attend. `spyTurns` is what they really got. Comparing the
 * two means a player who plays rarely is not treated as "owed" spy turns just
 * because they were absent.
 */
export interface SpyStat {
  expectedSpyTurns: number;
  spyTurns: number;
}

export type SpyStats = Record<string, SpyStat>;

interface RoundHistory {
  version: number;
  wordDeck: WordDeck;
  spyStats: SpyStats;
}

const STORAGE_KEY = 'spy-circle-round-history';
const VERSION = 2;

function emptyWordDeck(): WordDeck {
  return { remaining: [], drawn: [], lastKey: null };
}

function isStringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((item) => typeof item === 'string');
}

function isWordDeck(value: unknown): value is WordDeck {
  if (!value || typeof value !== 'object') return false;
  const deck = value as Record<string, unknown>;
  return (
    isStringArray(deck.remaining) &&
    isStringArray(deck.drawn) &&
    (deck.lastKey === null || typeof deck.lastKey === 'string')
  );
}

function isSpyStat(value: unknown): value is SpyStat {
  if (!value || typeof value !== 'object') return false;
  const stat = value as Record<string, unknown>;
  return (
    typeof stat.expectedSpyTurns === 'number' &&
    Number.isFinite(stat.expectedSpyTurns) &&
    stat.expectedSpyTurns >= 0 &&
    typeof stat.spyTurns === 'number' &&
    Number.isFinite(stat.spyTurns) &&
    stat.spyTurns >= 0
  );
}

function isSpyStats(value: unknown): value is SpyStats {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  return Object.values(value).every(isSpyStat);
}

function isRoundHistory(value: unknown): value is RoundHistory {
  if (!value || typeof value !== 'object') return false;
  const history = value as Record<string, unknown>;
  return (
    history.version === VERSION &&
    isWordDeck(history.wordDeck) &&
    isSpyStats(history.spyStats)
  );
}

function emptyHistory(): RoundHistory {
  return { version: VERSION, wordDeck: emptyWordDeck(), spyStats: {} };
}

/**
 * Version 1 stored raw spy counts. Those counts systematically over-favoured
 * occasional players (they never accumulated enough turns to catch up), so we
 * keep the word bag but start spy fairness fresh with the rate-based model.
 */
function migrateV1(value: unknown): RoundHistory | null {
  if (!value || typeof value !== 'object') return null;
  const history = value as Record<string, unknown>;
  if (history.version !== 1 || !isWordDeck(history.wordDeck)) return null;
  return { version: VERSION, wordDeck: history.wordDeck, spyStats: {} };
}

function loadRoundHistory(): RoundHistory {
  const stored = safeGetJSON<unknown>(STORAGE_KEY, null);
  if (isRoundHistory(stored)) return stored;

  const migrated = migrateV1(stored);
  if (migrated) {
    saveRoundHistory(migrated);
    return migrated;
  }

  return emptyHistory();
}

function saveRoundHistory(history: RoundHistory): void {
  safeSetJSON(STORAGE_KEY, history);
}

/** Read the word bag. */
export function loadWordDeck(): WordDeck {
  return loadRoundHistory().wordDeck;
}

/** Persist the word bag without touching spy fairness. */
export function saveWordDeck(deck: WordDeck): void {
  const history = loadRoundHistory();
  history.wordDeck = deck;
  saveRoundHistory(history);
}

/** Read how each player has fared relative to their own attendance. */
export function loadSpyStats(): SpyStats {
  return loadRoundHistory().spyStats;
}

/** Persist spy fairness without touching the word bag. */
export function saveSpyStats(stats: SpyStats): void {
  const history = loadRoundHistory();
  history.spyStats = stats;
  saveRoundHistory(history);
}

/** Clear all fairness history (used by "Reset all data"). */
export function resetRoundHistory(): void {
  safeRemoveItem(STORAGE_KEY);
}
