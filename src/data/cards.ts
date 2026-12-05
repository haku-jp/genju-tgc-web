import data from "./cards.json";
import type { MoveProfile, AttackProfile } from "../core/state";

declare global {
  interface ImportMetaEnv {
    readonly BASE_URL: string;
  }

  interface ImportMeta {
    readonly env: ImportMetaEnv;
  }
}

export type CardType = "genju" | "spell" | "equip";
export type Rarity = "S" | "R" | "L" | "I";

export interface CardDef {
  id: string;
  name: string;
  type: CardType;
  subtype?: string;
  rarity: Rarity;
  cost: number;
  attack?: number;
  health?: number;
  piece?: string;
  movement?: string;
  attackRange?: string;
  move?: MoveProfile;
  attackProfile?: AttackProfile;
  target?: string;
  rulesText: string;
  role?: string;
  flavorText?: string;
  art: string | null;
  fullArt: string | null;
}

type RawCardDef = Omit<CardDef, "art" | "fullArt">;

const ART_BY_ID: Partial<Record<string, string | null>> = {
  "GENJU-001": "GENJU-001.webp",
  "GENJU-002": "GENJU-002.webp",
  "GENJU-003": "GENJU-003.webp",
  "GENJU-004": "GENJU-004.webp",
  "GENJU-005": "GENJU-005.webp",
  "GENJU-006": "GENJU-006.webp",
  "GENJU-007": "GENJU-007.webp",
  "GENJU-008": "GENJU-008.webp",
  "GENJU-009": "GENJU-009.webp",
  "GENJU-010": "GENJU-010.webp",
  "SPELL-001": "SPELL-001.webp",
  "SPELL-002": "SPELL-002.webp",
  "SPELL-003": "SPELL-003.webp",
  "SPELL-004": "SPELL-004.webp",
  "SPELL-005": "SPELL-005.webp",
  "SPELL-006": "SPELL-006.webp",
  "SPELL-007": "SPELL-007.webp",
  "SPELL-008": "SPELL-008.webp",
  "SPELL-009": "SPELL-009.webp",
  "SPELL-010": "SPELL-010.webp",
};

const withArt = (card: RawCardDef): CardDef => {
  const artFile = ART_BY_ID[card.id];

  return {
    ...card,
    art: artFile ? `${import.meta.env.BASE_URL}cards/${artFile}` : null,
    fullArt: artFile ? `${import.meta.env.BASE_URL}cards/full/${artFile}` : null,
  };
};

export const CARDS: CardDef[] = [
  ...(data.genjuCards as RawCardDef[]),
  ...(data.spellCards as RawCardDef[]),
].map(withArt);

export const CARD_BY_ID: Record<string, CardDef> = Object.fromEntries(
  CARDS.map((card) => [card.id, card]),
);
