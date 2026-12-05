import { describe, it, expect } from "vitest";
import { chooseNextAiAction } from "../ai/heuristicAi";
import { buildGuildStarterEnemyDeck } from "../game/catalogToCore";
import { createInitialBattleState } from "./factory";
import { createSeededRng, createSeededShuffle } from "./rng";
import { tryAttack, tryAttackHeadquarters } from "./rules.attack";
import { tryMove } from "./rules.move";
import { trySummon } from "./rules.summon";
import { endTurn } from "./rules.turn";
import { DEFAULT_RULE_CONFIG, HqAttackRule, Owner } from "./state";
import { getWinner } from "./winloss";

interface MatchResult {
  readonly winner: Owner | null;
  readonly firstPlayer: Owner;
  readonly plies: number;
  readonly rounds: number;
  readonly moves: number;
  readonly deaths: number;
  readonly timedOut: boolean;
}

interface SimSummary {
  readonly hqRule: HqAttackRule;
  readonly startingLife: number;
  readonly games: number;
  readonly avgRounds: number;
  readonly medianRounds: number;
  readonly avgPlies: number;
  readonly timeoutPct: number;
  readonly p1WinPct: number;
  readonly avgMoves: number;
  readonly avgDeaths: number;
}

const MAX_PLIES = 60;
const MAX_ACTIONS_PER_TURN = 25;

function simulateMatch(
  seed: number,
  hqRule: HqAttackRule,
  startingLife: number,
  startingTurn: Owner,
): MatchResult {
  const deck = buildGuildStarterEnemyDeck();
  const rng = createSeededRng(seed);
  let state = createInitialBattleState({
    startingTurn,
    playerDeck: deck,
    enemyDeck: deck,
    shuffle: createSeededShuffle(seed + 17),
    rng,
    rules: {
      hqRule,
      startingLife,
      secondPlayerExtraCard: false,
    },
  });

  let moves = 0;
  let deaths = 0;

  while (state.turnNumber <= MAX_PLIES && !getWinner(state)) {
    const actor = state.currentTurn;
    let steps = 0;
    while (state.currentTurn === actor && steps < MAX_ACTIONS_PER_TURN && !getWinner(state)) {
      steps += 1;
      const action = chooseNextAiAction(state, actor, rng);
      if (action.type === "endTurn") {
        state = endTurn(state).state;
        break;
      }
      if (action.type === "summon") {
        const res = trySummon(state, action.handIndex, action.target);
        if (!res.ok) {
          state = endTurn(state).state;
          break;
        }
        state = res.state;
      } else if (action.type === "move") {
        const res = tryMove(state, action.unitId, action.target);
        if (!res.ok) {
          state = endTurn(state).state;
          break;
        }
        moves += 1;
        state = res.state;
      } else if (action.type === "attack") {
        const res = tryAttack(state, action.attackerId, action.targetId);
        if (!res.ok) {
          state = endTurn(state).state;
          break;
        }
        deaths += res.actions.filter((a) => a.type === "death").length;
        state = res.state;
      } else if (action.type === "attackHq") {
        const res = tryAttackHeadquarters(state, action.attackerId);
        if (!res.ok) {
          state = endTurn(state).state;
          break;
        }
        state = res.state;
      }
    }

    if (state.currentTurn === actor && !getWinner(state)) {
      state = endTurn(state).state;
    }
  }

  const winner = getWinner(state);
  const plies = Math.min(state.turnNumber, MAX_PLIES);
  return {
    winner,
    firstPlayer: startingTurn,
    plies,
    rounds: Math.ceil(plies / 2),
    moves,
    deaths,
    timedOut: winner === null,
  };
}

function runBatch(hqRule: HqAttackRule, startingLife: number, count: number): SimSummary {
  const results: MatchResult[] = [];
  for (let i = 0; i < count; i += 1) {
    const firstPlayer: Owner = i % 2 === 0 ? "player" : "enemy";
    results.push(simulateMatch(1000 + i * 31, hqRule, startingLife, firstPlayer));
  }

  const finished = results.filter((r) => !r.timedOut);
  const sortedRounds = results.map((r) => r.rounds).sort((a, b) => a - b);
  const medianRounds = sortedRounds[Math.floor(sortedRounds.length / 2)] ?? 0;
  const p1Wins = finished.filter((r) => r.winner === r.firstPlayer).length;

  return {
    hqRule,
    startingLife,
    games: count,
    avgRounds: Number((results.reduce((s, r) => s + r.rounds, 0) / count).toFixed(2)),
    medianRounds,
    avgPlies: Number((results.reduce((s, r) => s + r.plies, 0) / count).toFixed(2)),
    timeoutPct: Number(((results.filter((r) => r.timedOut).length / count) * 100).toFixed(1)),
    p1WinPct: finished.length > 0 ? Number(((p1Wins / finished.length) * 100).toFixed(1)) : 0,
    avgMoves: Number((results.reduce((s, r) => s + r.moves, 0) / count).toFixed(1)),
    avgDeaths: Number((results.reduce((s, r) => s + r.deaths, 0) / count).toFixed(1)),
  };
}

const nodeProc = (globalThis as {
  process?: { env?: Record<string, string | undefined>; argv?: string[] };
}).process;

const isFullMatrixRun =
  nodeProc?.env?.npm_lifecycle_event === "sim:balance" ||
  (nodeProc?.argv?.some((arg) => arg.includes("balance.sim")) ?? false);

describe("AI vs AI balance simulation", () => {
  if (isFullMatrixRun) {
    it("evaluates 500 games across 4 HQ rules x 4 starting life values", () => {
      const rules: HqAttackRule[] = [
        "frontline-backrow",
        "frontline-enemyzone",
        "hq-cells",
        "hs-guard",
      ];
      const lives = [8, 10, 12, 15];
      const rows: SimSummary[] = [];

      for (const rule of rules) {
        for (const life of lives) {
          rows.push(runBatch(rule, life, 500));
        }
      }

      console.log("\n=== 500-Game AI vs AI Matrix (60-ply cap, P2 single draw) ===");
      console.table(rows);
      expect(rows).toHaveLength(16);
    }, 60000);
  } else {
    it("validates default rule config meets GDD balance sanity", () => {
      const summary = runBatch(DEFAULT_RULE_CONFIG.hqRule, DEFAULT_RULE_CONFIG.startingLife, 200);
      expect(summary.timeoutPct).toBeLessThan(10);
      expect(summary.avgRounds).toBeGreaterThanOrEqual(7);
      expect(summary.avgRounds).toBeLessThanOrEqual(18);
      expect(summary.p1WinPct).toBeGreaterThanOrEqual(40);
      expect(summary.p1WinPct).toBeLessThanOrEqual(60);
      expect(summary.avgMoves).toBeGreaterThan(2);
    });
  }
});
