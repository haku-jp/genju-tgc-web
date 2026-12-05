import type { CSSProperties } from "react";
import type { CardDef, CardType, Rarity } from "../../data/cards";
import { isCardImplementedInBattle } from "../../game/catalogToCore";

export const RARITY_BORDER: Record<Rarity, string> = {
  I: "#f2e3b3",
  L: "#e8c870",
  R: "#3da9fc",
  S: "#8b97a6",
};

export const TYPE_LABEL: Record<CardType, string> = {
  genju: "幻獣",
  spell: "魔術",
  equip: "装備",
};

export const TYPE_BAND: Record<CardType, string> = {
  genju: "#2f6f4f",
  spell: "#2c7ac9",
  equip: "#d6ad4e",
};

export function CardPreviewBody({
  card,
  onClose,
  compact = false,
}: {
  card: CardDef;
  onClose?: () => void;
  compact?: boolean;
}) {
  const implemented = isCardImplementedInBattle(card.id);

  return (
    <div style={{ display: "grid", gap: compact ? 10 : 12, alignContent: "start", minWidth: 0 }}>
      <div style={{ display: "flex", alignItems: "start", justifyContent: "space-between", gap: 10 }}>
        <div style={{ minWidth: 0 }}>
          <h2
            style={{
              margin: 0,
              fontFamily: '"Hiragino Mincho ProN", "Yu Mincho", Georgia, serif',
              fontSize: compact ? 20 : 26,
              lineHeight: 1.2,
              color: "#f7efe0",
            }}
          >
            {card.name}
          </h2>
          <div style={{ marginTop: 4, color: "#8b97a6", fontSize: 12 }}>
            {card.id}
            {card.subtype ? ` ・ ${card.subtype}` : ""}
          </div>
        </div>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label="閉じる"
            className="g-btn g-btn--ghost g-btn--icon"
            style={{ width: 34, height: 34, flex: "0 0 auto", fontSize: 18, lineHeight: 1 }}
          >
            ×
          </button>
        )}
      </div>

      <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
        <DetailPill label="Cost" value={String(card.cost)} tone="mana" />
        <DetailPill label="Type" value={TYPE_LABEL[card.type]} tone="neutral" />
        <DetailPill label="Rare" value={card.rarity} tone="gold" />
        {card.type === "genju" && <DetailPill label="ATK" value={String(card.attack ?? 0)} tone="atk" />}
        {card.type === "genju" && <DetailPill label="HP" value={String(card.health ?? 0)} tone="hp" />}
      </div>

      {card.type === "genju" && card.piece && <DetailText title="駒種" text={card.piece} />}
      {card.type === "genju" && card.movement && <DetailText title="移動" text={card.movement} />}
      {card.type === "genju" && card.attackRange && <DetailText title="攻撃範囲" text={card.attackRange} />}
      {card.target && <DetailText title="対象" text={card.target} />}

      <section
        style={{
          display: "grid",
          gap: 5,
          padding: compact ? "9px 10px" : "10px 12px",
          borderRadius: 8,
          background: "rgba(11, 15, 24, 0.72)",
          border: "1px solid rgba(58, 76, 104, 0.65)",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
          <h3 style={{ margin: 0, color: "#6cc2ff", fontSize: 12 }}>効果</h3>
          {!implemented && (
            <span
              style={{
                borderRadius: 999,
                padding: "1px 8px",
                background: "rgba(232, 200, 112, 0.14)",
                border: "1px solid rgba(232, 200, 112, 0.45)",
                color: "#e8c870",
                fontSize: 11,
                fontWeight: 700,
              }}
            >
              効果準備中
            </span>
          )}
        </div>
        <p style={{ margin: 0, lineHeight: 1.6, color: "#e8e0d0", fontSize: compact ? 13 : 14 }}>
          {card.rulesText}
        </p>
      </section>

      {card.flavorText && <DetailText title="フレーバー" text={card.flavorText} muted />}
    </div>
  );
}

export function CardDetailModal({ card, onClose }: { card: CardDef; onClose(): void }) {
  return (
    <div
      role="dialog"
      aria-modal="true"
      onClick={onClose}
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 20,
        background: "rgba(4, 6, 12, 0.78)",
        backdropFilter: "blur(6px)",
        display: "grid",
        placeItems: "center",
        padding: 20,
      }}
    >
      <article
        className="g-panel"
        onClick={(event) => event.stopPropagation()}
        style={{
          width: "min(760px, 100%)",
          maxHeight: "min(760px, 92vh)",
          overflowY: "auto",
          border: `2px solid ${RARITY_BORDER[card.rarity]}`,
          borderRadius: 14,
          background: "rgba(15, 21, 33, 0.96)",
          color: "#e8e0d0",
          boxShadow: `0 24px 70px rgba(0,0,0,0.65), 0 0 28px ${RARITY_BORDER[card.rarity]}22`,
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(min(220px, 100%), 1fr))",
          gap: 20,
          padding: 20,
        }}
      >
        <div
          style={{
            aspectRatio: "2 / 3",
            border: `1px solid ${RARITY_BORDER[card.rarity]}66`,
            borderRadius: 10,
            background: "#090d14",
            overflow: "hidden",
            display: "grid",
            placeItems: "center",
            boxShadow: "inset 0 0 24px rgba(0,0,0,0.6)",
          }}
        >
          {card.art ? (
            <img
              src={card.fullArt ?? card.art}
              alt={card.name}
              style={{ width: "100%", height: "100%", objectFit: "contain", display: "block" }}
            />
          ) : (
            <span style={{ color: "#8b97a6", fontSize: 18, fontWeight: 800 }}>No Art</span>
          )}
        </div>
        <CardPreviewBody card={card} onClose={onClose} />
      </article>
    </div>
  );
}

type PillTone = "mana" | "atk" | "hp" | "gold" | "neutral";

const PILL_STYLES: Record<PillTone, CSSProperties> = {
  mana: {
    border: "1px solid rgba(114, 198, 255, 0.65)",
    background: "rgba(26, 86, 148, 0.45)",
    color: "#dff3ff",
  },
  atk: {
    border: "1px solid rgba(240, 140, 150, 0.65)",
    background: "rgba(138, 36, 52, 0.55)",
    color: "#ffffff",
  },
  hp: {
    border: "1px solid rgba(130, 224, 168, 0.65)",
    background: "rgba(34, 96, 68, 0.55)",
    color: "#e8fff0",
  },
  gold: {
    border: "1px solid rgba(232, 200, 112, 0.6)",
    background: "rgba(62, 50, 26, 0.55)",
    color: "#f6e4b2",
  },
  neutral: {
    border: "1px solid #2e3b52",
    background: "#0d121c",
    color: "#e8e0d0",
  },
};

function DetailPill({ label, value, tone }: { label: string; value: string; tone: PillTone }) {
  return (
    <span
      style={{
        ...PILL_STYLES[tone],
        borderRadius: 999,
        padding: "4px 10px",
        fontSize: 12,
        fontWeight: 800,
      }}
    >
      <span style={{ opacity: 0.78, marginRight: 5 }}>{label}</span>
      {value}
    </span>
  );
}

function DetailText({ title, text, muted = false }: { title: string; text: string; muted?: boolean }) {
  return (
    <section style={{ display: "grid", gap: 3 }}>
      <h3 style={{ margin: 0, color: "#6cc2ff", fontSize: 12 }}>{title}</h3>
      <p style={{ margin: 0, lineHeight: 1.55, color: muted ? "#9ba8b8" : "#e8e0d0", fontSize: 13 }}>
        {text}
      </p>
    </section>
  );
}
