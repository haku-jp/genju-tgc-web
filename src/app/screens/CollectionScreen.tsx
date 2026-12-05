import { useMemo, useState } from "react";
import { CARDS, type CardDef, type CardType } from "../../data/cards";
import { useAppStore } from "../store";
import { CardDetailModal, RARITY_BORDER, TYPE_BAND, TYPE_LABEL } from "./CardDetailModal";

type TypeFilter = "all" | CardType;

const FILTERS: { id: TypeFilter; label: string }[] = [
  { id: "all", label: "すべて" },
  { id: "genju", label: "幻獣" },
  { id: "spell", label: "魔術" },
  { id: "equip", label: "装備" },
];

export function CollectionScreen() {
  const setScreen = useAppStore((state) => state.setScreen);
  const [filter, setFilter] = useState<TypeFilter>("all");
  const [selectedCard, setSelectedCard] = useState<CardDef | null>(null);

  const visibleCards = useMemo(
    () => (filter === "all" ? CARDS : CARDS.filter((c) => c.type === filter)),
    [filter],
  );

  return (
    <section
      style={{
        position: "relative",
        width: "100%",
        height: "100%",
        background:
          "radial-gradient(120% 80% at 50% 0%, rgba(61,169,252,0.08), rgba(11,14,20,0) 55%), #0b0e14",
        color: "#e8e0d0",
        display: "flex",
        flexDirection: "column",
        gap: 14,
        padding: 20,
        boxSizing: "border-box",
        overflow: "hidden",
      }}
    >
      <header
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 14,
          flexWrap: "wrap",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 14, flexWrap: "wrap" }}>
          <h1
            style={{
              margin: 0,
              fontFamily: '"Hiragino Mincho ProN", "Yu Mincho", Georgia, serif',
              fontSize: 30,
              lineHeight: 1.1,
              color: "#f7efe0",
            }}
          >
            コレクション（図鑑）
          </h1>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
            {FILTERS.map((f) => (
              <button
                key={f.id}
                type="button"
                className={`g-tab ${filter === f.id ? "g-tab--active" : ""}`}
                onClick={() => setFilter(f.id)}
              >
                {f.label}
              </button>
            ))}
            <span style={{ color: "#8b97a6", fontSize: 12, fontWeight: 700, marginLeft: 4 }}>
              {visibleCards.length}枚
            </span>
          </div>
        </div>
        <button type="button" className="g-btn" onClick={() => setScreen("lobby")}>
          ロビーへ戻る
        </button>
      </header>

      <div
        style={{
          flex: 1,
          minHeight: 0,
          display: "grid",
          gridTemplateColumns: "repeat(auto-fill, minmax(176px, 1fr))",
          gridAutoRows: "268px",
          gap: 14,
          overflowY: "auto",
          padding: "4px 4px 12px",
          alignContent: "start",
        }}
      >
        {visibleCards.map((card) => (
          <CardTile key={card.id} card={card} onClick={() => setSelectedCard(card)} />
        ))}
      </div>

      {selectedCard && <CardDetailModal card={selectedCard} onClose={() => setSelectedCard(null)} />}
    </section>
  );
}

interface CardTileProps {
  card: CardDef;
  onClick(): void;
}

function CardTile({ card, onClick }: CardTileProps) {
  return (
    <button
      type="button"
      className="g-card-tile"
      onClick={onClick}
      style={{
        position: "relative",
        width: "100%",
        height: "100%",
        boxSizing: "border-box",
        border: `2px solid ${RARITY_BORDER[card.rarity]}`,
        borderRadius: 11,
        background: "linear-gradient(180deg, #161e2e 0%, #0d121d 100%)",
        color: "#e8e0d0",
        padding: 8,
        cursor: "pointer",
        overflow: "hidden",
        boxShadow: "inset 0 1px 0 rgba(255,255,255,0.16), 0 10px 24px rgba(0,0,0,0.36)",
        display: "grid",
        gridTemplateRows: "minmax(0, 1fr) auto",
        gap: 7,
        font: "700 13px 'Hiragino Kaku Gothic ProN', 'Yu Gothic', system-ui, sans-serif",
        textAlign: "left",
      }}
    >
      <div
        style={{
          position: "absolute",
          top: 6,
          left: 6,
          zIndex: 2,
          minWidth: 30,
          height: 30,
          borderRadius: 999,
          border: "1.5px solid rgba(228, 245, 255, 0.9)",
          background: "#2684d4",
          color: "#ffffff",
          display: "grid",
          placeItems: "center",
          fontFamily: 'Georgia, "Times New Roman", serif',
          fontSize: 16,
          fontWeight: 900,
          boxShadow: "0 3px 10px rgba(0,0,0,0.5)",
        }}
      >
        {card.cost}
      </div>

      <div
        style={{
          position: "absolute",
          top: 8,
          right: 8,
          zIndex: 2,
          padding: "2px 8px",
          borderRadius: 999,
          background: TYPE_BAND[card.type],
          color: card.type === "equip" ? "#0b0e14" : "#ffffff",
          fontSize: 11,
          fontWeight: 800,
          boxShadow: "0 2px 6px rgba(0,0,0,0.45)",
        }}
      >
        {TYPE_LABEL[card.type]}
      </div>

      <div
        style={{
          position: "relative",
          width: "100%",
          height: "100%",
          minHeight: 0,
          border: "1px solid #2e3b52",
          borderRadius: 7,
          background: "#090d14",
          overflow: "hidden",
          display: "grid",
          placeItems: "center",
        }}
      >
        {card.art ? (
          <img
            src={card.art}
            alt={card.name}
            style={{
              position: "absolute",
              inset: 0,
              width: "100%",
              height: "100%",
              objectFit: "cover",
              objectPosition: "50% 30%",
              display: "block",
            }}
          />
        ) : (
          <span style={{ color: "#8b97a6", fontSize: 13 }}>No Art</span>
        )}
      </div>

      <div
        style={{
          display: "grid",
          gap: 5,
          padding: "4px 6px",
          borderRadius: 6,
          background: "rgba(18, 26, 40, 0.9)",
          border: "1px solid rgba(212, 178, 98, 0.22)",
        }}
      >
        <div
          style={{
            lineHeight: 1.25,
            fontSize: 14,
            fontWeight: 800,
            color: "#f7efe0",
            whiteSpace: "nowrap",
            overflow: "hidden",
            textOverflow: "ellipsis",
          }}
        >
          {card.name}
        </div>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 6 }}>
          <span style={{ color: "#8b97a6", fontSize: 11, fontWeight: 700 }}>
            {card.piece ?? card.subtype ?? card.rarity}
          </span>
          {card.type === "genju" && (
            <div style={{ display: "flex", gap: 5, fontSize: 12 }}>
              <span
                style={{
                  padding: "1px 6px",
                  borderRadius: 4,
                  background: "#8a2434",
                  border: "1px solid rgba(242,227,179,0.5)",
                  color: "#ffffff",
                }}
              >
                {card.attack}
              </span>
              <span
                style={{
                  padding: "1px 6px",
                  borderRadius: 4,
                  background: "#226044",
                  border: "1px solid rgba(242,227,179,0.5)",
                  color: "#e8fff0",
                }}
              >
                {card.health}
              </span>
            </div>
          )}
        </div>
      </div>
    </button>
  );
}
