// Design tokens — the single source of truth for colors and layout.
// Mirrors Docs/BATTLE_VISUAL_STYLE_GUIDE.md. Do NOT hard-code colors elsewhere;
// add/adjust here so the look stays coherent (the legacy-web failure was
// stacked, conflicting style overrides — this prevents that).

/** Numeric colors for Phaser graphics/fills. */
export const COLOR = {
  bgDeep: 0x0b0e14,
  panel: 0x141a24,
  ink: 0xe8e0d0,
  muted: 0x8b97a6,
  accent: 0x3da9fc, // selection / movable / mana
  danger: 0xe5484d, // attack / damage
  tileLight: 0x1b2331,
  tileDark: 0x141a24,
  tileBorder: 0x2a3344,
  playerUnit: 0x2f6f4f,
  enemyUnit: 0x7a2330,
  hq: 0xe8c870,
  selected: 0xffffff, // selected-unit ring
} as const;

export const RARITY_COLOR: Record<string, number> = {
  I: 0xf2e3b3,
  L: 0xe8c870,
  R: 0x3da9fc,
  S: 0x8b97a6,
};

export const UI_SURFACE = {
  glassDark: 0x0c111b,
  glassMid: 0x151e2e,
  glassLight: 0x1f2d42,
  borderSoft: 0x354660,
  borderGold: 0xd4b262,
  atkFill: 0x8a2434,
  hpFill: 0x226044,
  hpDamaged: 0xa63434,
  manaFill: 0x2684d4,
} as const;

/** CSS color strings for Phaser text styles. */
export const TEXT_COLOR = {
  ink: "#e8e0d0",
  muted: "#8b97a6",
  accent: "#3da9fc",
  danger: "#ff8a8a",
  health: "#9fe6b0",
  hq: "#e8c870",
} as const;

export const LAYOUT = {
  /** Fraction of the smaller viewport dimension the 6x6 board occupies. */
  boardFraction: 0.82,
  /** Fraction of viewport height reserved for the hand tray. */
  handTrayFraction: 0.26,
  /** Unit token size as a fraction of a tile. */
  unitFraction: 0.82,
} as const;

export const FONT_FAMILY = '"Hiragino Kaku Gothic ProN", "Yu Gothic", "Meiryo", system-ui, sans-serif';
export const FONT_UI = '"Hiragino Kaku Gothic ProN", "Yu Gothic", "Meiryo", system-ui, sans-serif';
export const FONT_TITLE = '"Hiragino Mincho ProN", "Yu Mincho", "MS PMincho", Georgia, serif';
export const FONT_BODY = '"Hiragino Mincho ProN", "Yu Mincho", "MS PMincho", Georgia, serif';
export const FONT_NUM = 'Georgia, "Times New Roman", serif';
