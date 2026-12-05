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
  spell: "#3da9fc",
  equip: "#e8c870",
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
          <h2 style={{ margin: 0, fontSize: compact ? 20 : 28, lineHeight: 1.18 }}>{card.name}</h2>
          <div style={{ marginTop: 4, color: "#8b97a6", fontSize: 12 }}>{card.id}</div>
        </div>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label="閉じる"
            style={{
              width: 34,
              height: 34,
              flex: "0 0 auto",
              border: "1px solid #2a3344",
              borderRadius: 6,
              background: "#0b0e14",
              color: "#e8e0d0",
              cursor: "pointer",
              fontSize: 20,
              lineHeight: 1,
            }}
          >
            x
          </button>
        )}
      </div>

      <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
        <DetailPill label="Cost" value={String(card.cost)} />
        <DetailPill label="Type" value={TYPE_LABEL[card.type]} />
        <DetailPill label="Rare" value={card.rarity} />
        {card.type === "genju" && <DetailPill label="ATK" value={String(card.attack ?? 0)} />}
        {card.type === "genju" && <DetailPill label="HP" value={String(card.health ?? 0)} />}
      </div>

      {card.subtype && <p style={{ margin: 0, color: "#8b97a6", fontSize: 12 }}>{card.subtype}</p>}
      {card.type === "genju" && card.piece && <DetailText title="駒種" text={card.piece} />}
      {card.type === "genju" && card.movement && <DetailText title="移動" text={card.movement} />}
      {card.type === "genju" && card.attackRange && <DetailText title="攻撃範囲" text={card.attackRange} />}
      {card.target && <DetailText title="対象" text={card.target} />}

      <section style={{ display: "grid", gap: 4 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
          <h3 style={{ margin: 0, color: "#3da9fc", fontSize: 12 }}>効果</h3>
          {!implemented ? (
            <span style={{ color: "#e8c870", fontSize: 11, fontWeight: 700 }}>
              ※魔術はS5/V2で順次実装
            </span>
          ) : (
            card.rulesText && (
              <span style={{ color: "#8b97a6", fontSize: 11 }}>
                ※固有能力はS5/V2で順次実装
              </span>
            )
          )}
        </div>
        <p style={{ margin: 0, lineHeight: 1.55, color: "#e8e0d0", fontSize: compact ? 13 : 14 }}>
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
        background: "rgba(0,0,0,0.72)",
        display: "grid",
        placeItems: "center",
        padding: 20,
      }}
    >
      <article
        onClick={(event) => event.stopPropagation()}
        style={{
          width: "min(760px, 100%)",
          maxHeight: "min(760px, 92vh)",
          overflowY: "auto",
          border: `2px solid ${RARITY_BORDER[card.rarity]}`,
          borderRadius: 8,
          background: "#141a24",
          color: "#e8e0d0",
          boxShadow: "0 24px 70px rgba(0,0,0,0.55)",
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(min(220px, 100%), 1fr))",
          gap: 18,
          padding: 18,
        }}
      >
        <div
          style={{
            aspectRatio: "2 / 3",
            border: "1px solid #2a3344",
            borderRadius: 6,
            background: "#0b0e14",
            overflow: "hidden",
            display: "grid",
            placeItems: "center",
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

function DetailPill({ label, value }: { label: string; value: string }) {
  return (
    <span
      style={{
        border: "1px solid #2a3344",
        borderRadius: 999,
        background: "#0b0e14",
        padding: "4px 8px",
        fontSize: 12,
        fontWeight: 800,
      }}
    >
      <span style={{ color: "#8b97a6", marginRight: 5 }}>{label}</span>
      {value}
    </span>
  );
}

function DetailText({ title, text, muted = false }: { title: string; text: string; muted?: boolean }) {
  return (
    <section style={{ display: "grid", gap: 4 }}>
      <h3 style={{ margin: 0, color: "#3da9fc", fontSize: 12 }}>{title}</h3>
      <p style={{ margin: 0, lineHeight: 1.55, color: muted ? "#8b97a6" : "#e8e0d0", fontSize: 13 }}>
        {text}
      </p>
    </section>
  );
}
