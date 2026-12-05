// Externalized tuning constants and default rule configuration.
// Timings mirror Docs/BATTLE_INTERACTION_SPEC.md; keep numbers here rather
// than hard-coding magic numbers inside views or scenes.

import { DEFAULT_RULE_CONFIG, type BattleRuleConfig, type HqAttackRule } from "../core/state";

export type { BattleRuleConfig, HqAttackRule };

export const DEFAULT_BATTLE_RULES: BattleRuleConfig = DEFAULT_RULE_CONFIG;

export const ANIM_TIMING = {
  moveMsPerCell: 180,
  lungeMs: 120,
  hitstopMs: 60,
  deathFadeMs: 200,
  shakeNormalPx: 3,
  shakeHqPx: 6,
  shakeDurationMs: 120,
  damagePopRisePx: 18,
  damagePopMs: 500,
  spawnPopMs: 150,
  cardReturnMs: 200,
  cardShrinkMs: 250,
  zoomMs: 150,
  aiStepDelayMs: 260,
  aiMaxTurnMs: 6000,
} as const;

export const HAND_LAYOUT = {
  maxFanAngleDeg: 13,
  cardRatio: 7 / 5,
  dragScale: 1.08,
  dragThresholdPx: 6,
  artInsetRatio: 0.06,
} as const;
