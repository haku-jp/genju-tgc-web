import { BattleState, HandCard, Owner, cloneState } from "./state";
import { CommandResult, fail, succeed } from "./result";

export function applyMulligan(
  state: BattleState,
  owner: Owner,
  replaceIndices: readonly number[],
  shuffle?: <T>(arr: T[]) => T[],
): CommandResult {
  if (state.turnNumber > 1) {
    return fail(state, "Mulligan is only allowed on turn 1.");
  }
  if (state.mulliganDone[owner]) {
    return fail(state, "Mulligan has already been used.");
  }

  const currentHand = owner === "player" ? state.playerHand : state.enemyHand;
  const currentLibrary = owner === "player" ? state.playerLibrary : state.enemyLibrary;

  const uniqueIndices = [...new Set(replaceIndices)].sort((a, b) => a - b);
  if (uniqueIndices.length !== replaceIndices.length) {
    return fail(state, "Duplicate mulligan indices.");
  }
  for (const index of uniqueIndices) {
    if (!Number.isInteger(index) || index < 0 || index >= currentHand.length) {
      return fail(state, "Invalid mulligan hand index.");
    }
  }

  const next = cloneState(state);
  if (uniqueIndices.length === 0) {
    next.mulliganDone = { ...state.mulliganDone, [owner]: true };
    return succeed(next, []);
  }

  const replaceSet = new Set(uniqueIndices);
  const keptHand: HandCard[] = [];
  const returnedCards: HandCard[] = [];
  currentHand.forEach((card, index) => {
    if (replaceSet.has(index)) {
      returnedCards.push(card);
    } else {
      keptHand.push(card);
    }
  });

  const combinedPool = [...currentLibrary, ...returnedCards];
  const nextPool = shuffle ? shuffle(combinedPool) : combinedPool;
  const drawCount = returnedCards.length;
  const drawn = nextPool.slice(0, drawCount);
  const remainingLibrary = nextPool.slice(drawCount);
  const newHand = [...keptHand, ...drawn];

  if (owner === "player") {
    next.playerHand = newHand;
    next.playerLibrary = remainingLibrary;
  } else {
    next.enemyHand = newHand;
    next.enemyLibrary = remainingLibrary;
  }
  next.mulliganDone = { ...state.mulliganDone, [owner]: true };

  return succeed(next, []);
}
