import { loadSpyStats, saveSpyStats } from '../storage/roundHistory';
import { randomInt } from './random';

/** Cap how much a player can be favoured or penalised by old history. */
const MAX_DEFICIT = 3;

/**
 * A player who is one spy turn "behind" their attendance-adjusted expectation
 * gets a higher weight; a player who is ahead gets a lower one. The curve is
 * soft enough that the role is still unpredictable.
 */
function spyWeight(deficit: number): number {
  const clamped = Math.min(Math.max(deficit, -MAX_DEFICIT), MAX_DEFICIT);
  return Math.exp(1.5 * clamped);
}

/** Weighted random in [0, 1) backed by the crypto RNG. */
function randomFloat(): number {
  return randomInt(0, 1_000_000) / 1_000_000;
}

/** Weighted pick without replacement. */
function pickWeightedIndex(available: number[], weights: number[]): number {
  const total = weights.reduce((sum, weight) => sum + weight, 0);
  let roll = randomFloat() * total;

  for (let i = 0; i < available.length; i++) {
    roll -= weights[i];
    if (roll < 0) return i;
  }
  return available.length - 1;
}

/**
 * Build a stable identity for every seat.
 *
 * Names are normalized so the same person is recognized across sessions and
 * changes to the player count. Duplicate names get a seat suffix so two
 * players called "Alex" still rotate independently. The "p:" prefix keeps
 * names such as "__proto__" from colliding with object prototype keys.
 */
function playerIdentities(names: string[]): string[] {
  const seen = new Map<string, number>();
  return names.map((name, index) => {
    const base = `p:${name.trim().toLowerCase() || `player ${index + 1}`}`;
    const occurrences = seen.get(base) ?? 0;
    seen.set(base, occurrences + 1);
    return occurrences === 0 ? base : `${base}#${occurrences + 1}`;
  });
}

/**
 * Pick spies with a weighted preference for players who are below their own
 * attendance-adjusted spy rate, randomising the rest.
 *
 * Each present player's expectation grows by the current game's spy odds
 * (spyCount / playerCount). A player who was absent accumulates nothing, so
 * they are never treated as "owed" turns when they come back. Actual spy
 * turns are stored separately, so the comparison stays fair even when the
 * group size or spy count changes between games.
 */
export function pickBalancedSpies(names: string[], spyCount: number): number[] {
  if (names.length === 0 || spyCount <= 0) return [];

  const stats = loadSpyStats();
  const identities = playerIdentities(names);
  const count = Math.min(spyCount, identities.length);
  const expectedThisGame = count / identities.length;

  for (const identity of identities) {
    const stat = stats[identity] ?? { expectedSpyTurns: 0, spyTurns: 0 };
    stat.expectedSpyTurns += expectedThisGame;
    stats[identity] = stat;
  }

  const available = identities.map((_, index) => index);
  const chosen: number[] = [];

  for (let i = 0; i < count; i++) {
    const weights = available.map((index) => {
      const stat = stats[identities[index]];
      return spyWeight(stat.expectedSpyTurns - stat.spyTurns);
    });
    const pickedIndex = pickWeightedIndex(available, weights);
    chosen.push(available[pickedIndex]);
    available.splice(pickedIndex, 1);
  }

  for (const index of chosen) {
    stats[identities[index]].spyTurns += 1;
  }
  saveSpyStats(stats);

  return chosen.sort((a, b) => a - b);
}

export interface SpyOddsEntry {
  index: number;
  name: string;
  expectedSpyTurns: number;
  spyTurns: number;
  deficit: number;
  weight: number;
  probability: number;
}

/**
 * Debug preview of the next round's weighted pick without mutating history.
 * The percentages are the odds of being the first spy; additional spies are
 * drawn without replacement after that.
 */
export function previewSpyOdds(names: string[], spyCount: number): SpyOddsEntry[] {
  if (names.length === 0 || spyCount <= 0) {
    return names.map((name, index) => ({
      index,
      name,
      expectedSpyTurns: 0,
      spyTurns: 0,
      deficit: 0,
      weight: 0,
      probability: 0,
    }));
  }

  const stats = loadSpyStats();
  const identities = playerIdentities(names);
  const count = Math.min(spyCount, identities.length);
  const expectedThisGame = count / identities.length;

  const rows: SpyOddsEntry[] = identities.map((identity, index) => {
    const stat = stats[identity] ?? { expectedSpyTurns: 0, spyTurns: 0 };
    const expectedSpyTurns = stat.expectedSpyTurns + expectedThisGame;
    const spyTurns = stat.spyTurns;
    const deficit = expectedSpyTurns - spyTurns;
    return {
      index,
      name: names[index],
      expectedSpyTurns,
      spyTurns,
      deficit,
      weight: spyWeight(deficit),
      probability: 0,
    };
  });

  const totalWeight = rows.reduce((sum, row) => sum + row.weight, 0);
  if (totalWeight > 0) {
    for (const row of rows) {
      row.probability = row.weight / totalWeight;
    }
  }

  return rows;
}
