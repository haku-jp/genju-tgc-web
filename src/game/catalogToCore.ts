import { validateDeck } from "../app/save/deck";
import type { Deck } from "../app/save/types";
import type { AttackProfile, CardDefinition, MoveProfile } from "../core/state";
import { CARD_BY_ID } from "../data/cards";

const DEFAULT_MOVE: MoveProfile = { options: [] };
const DEFAULT_ATTACK_PROFILE: AttackProfile = {
  pattern: "adjacent",
  range: 1,
  lineOfSight: false,
};

export const IMPLEMENTED_CARD_IDS = new Set<string>([
  "GENJU-001",
  "GENJU-002",
  "GENJU-003",
  "GENJU-004",
  "GENJU-005",
  "GENJU-006",
  "GENJU-007",
  "GENJU-008",
  "GENJU-009",
  "GENJU-010",
]);

export function isCardImplementedInBattle(cardId: string): boolean {
  return IMPLEMENTED_CARD_IDS.has(cardId);
}

export function toCardDefinition(cardId: string): CardDefinition | null {
  const card = CARD_BY_ID[cardId];
  if (!card || card.type !== "genju" || !isCardImplementedInBattle(cardId)) {
    return null;
  }

  return {
    cardId: card.id,
    displayName: card.name,
    manaCost: card.cost,
    attack: card.attack ?? 0,
    life: card.health ?? 1,
    move: card.move ?? DEFAULT_MOVE,
    attackProfile: card.attackProfile ?? DEFAULT_ATTACK_PROFILE,
    art: card.art ?? undefined,
  };
}

export function deckToCoreDefs(deck: Deck): CardDefinition[] {
  return deck.cards.flatMap((entry) => {
    const definition = toCardDefinition(entry.cardId);
    return definition ? Array.from({ length: entry.count }, () => definition) : [];
  });
}

const STARTER_GENJU_ENTRIES: ReadonlyArray<{ cardId: string; count: number }> = [
  { cardId: "GENJU-003", count: 1 },
  { cardId: "GENJU-002", count: 2 },
  { cardId: "GENJU-005", count: 2 },
  { cardId: "GENJU-006", count: 2 },
  { cardId: "GENJU-008", count: 2 },
  { cardId: "GENJU-009", count: 2 },
  { cardId: "GENJU-001", count: 3 },
  { cardId: "GENJU-007", count: 3 },
  { cardId: "GENJU-010", count: 3 },
];

/** Balanced 20-card Genju deck built exclusively from cards.json implemented Genju. */
export function buildGuildStarterEnemyDeck(): CardDefinition[] {
  return STARTER_GENJU_ENTRIES.flatMap((entry) => {
    const def = toCardDefinition(entry.cardId);
    return def ? Array.from({ length: entry.count }, () => def) : [];
  });
}

export interface ResolvedBattleDeck {
  readonly deck: CardDefinition[];
  readonly usedFallback: boolean;
  readonly reason?: string;
}

export function resolveBattleDeck(
  deck: Deck | null,
  collection?: Record<string, number>,
): ResolvedBattleDeck {
  if (!deck) {
    return {
      deck: buildGuildStarterEnemyDeck(),
      usedFallback: true,
      reason: "有効なデッキが未選択のためギルド標準幻獣デッキを使用します。",
    };
  }

  const validation = validateDeck(deck, collection);
  const defs = deckToCoreDefs(deck);
  if (!validation.ok || defs.length === 0) {
    return {
      deck: buildGuildStarterEnemyDeck(),
      usedFallback: true,
      reason: validation.ok
        ? "バトル対応済みの幻獣カードが含まれないため標準幻獣デッキを使用します。"
        : `デッキ規則未達成のため標準幻獣デッキを使用します (${validation.errors[0] ?? "invalid"})。`,
    };
  }

  return {
    deck: defs,
    usedFallback: false,
  };
}
